import { Router } from 'express'
import { Prisma } from '@prisma/client'
import { z } from 'zod'
import { prisma } from '../../lib/db.js'
import { calculateOrderQuote, OrderQuoteError } from './pricing.js'
import { hashOrderRequest } from './idempotency.js'

export const ordersCreateRouter = Router()

const requestSchema = z.strictObject({
  idempotencyKey: z.string()
    .min(16)
    .max(128)
    .regex(/^[A-Za-z0-9_-]+$/),
  items: z.array(z.strictObject({
    productId: z.string().min(1).max(80),
    variantId: z.string().min(1).max(100),
    quantity: z.number().int().min(1).max(20),
  })).min(1).max(20),
  deliveryMethod: z.enum(['cdek', 'yandex']),
})

class StockConflictError extends Error {}

const MAX_INT = 2_147_483_647

type StoredOrder = NonNullable<
  Awaited<ReturnType<typeof findOrderByKey>>
>

function findOrderByKey(key: string) {
  return prisma.order.findUnique({
    where: { idempotencyKey: key },
    include: { items: true },
  })
}

function serializeOrder(order: StoredOrder) {
  return {
    id: order.id,
    status: order.status,
    paymentStatus: order.paymentStatus,
    subtotalKop: order.subtotal,
    discountTotalKop: order.discountTotal,
    deliveryPriceKop: order.deliveryPrice,
    totalKop: order.total,
    expiresAt: order.expiresAt,
    items: order.items.map(item => ({
      productId: item.productId,
      variantId: item.variantId,
      quantity: item.quantity,
      unitPriceKop: item.unitPrice,
      lineTotalKop: item.lineTotal,
    })),
  }
}

ordersCreateRouter.post('/', async (req, res, next) => {
  try {
    const input = requestSchema.parse(req.body)
    const ids = input.items.map(item => item.variantId)

    if (new Set(ids).size !== ids.length) {
      res.status(422).json({ error: 'Duplicate variant' })
      return
    }

    const requestHash = hashOrderRequest(input)

    // Fast path: return an already committed order.
    const existing = await findOrderByKey(input.idempotencyKey)

    if (existing) {
      if (existing.requestHash !== requestHash) {
        res.status(409).json({
          error: 'Idempotency key already used for a different request',
        })
        return
      }

      res.status(200).json(serializeOrder(existing))
      return
    }

    try {
      const order = await prisma.$transaction(async tx => {
        // Claim the unique key before touching inventory.
        // Concurrent requests using the same key cannot both commit.
        const claimed = await tx.order.create({
          data: {
            idempotencyKey: input.idempotencyKey,
            requestHash,
            status: 'NEW',
            paymentStatus: 'NOT_STARTED',
            deliveryMethod: input.deliveryMethod,
            expiresAt: new Date(Date.now() + 15 * 60 * 1000),
          },
        })

        const variants = await tx.productVariant.findMany({
          where: {
            id: { in: ids },
            active: true,
            product: { active: true },
          },
          include: { product: true },
        })

        const quote = calculateOrderQuote(
          input.items,
          variants.map(variant => ({
            id: variant.id,
            productId: variant.productId,
            name: variant.product.name,
            size: variant.size,
            priceRub: variant.priceRub,
            stock: variant.stock,
          })),
          input.deliveryMethod,
        )

        const amounts = [
          quote.subtotalKop,
          quote.discountTotalKop,
          quote.deliveryPriceKop,
          quote.totalKop,
          ...quote.items.flatMap(item => [
            item.unitPriceKop,
            item.discountKop,
            item.lineTotalKop,
          ]),
        ]

        if (amounts.some(value =>
          !Number.isSafeInteger(value) ||
          value < 0 ||
          value > MAX_INT
        )) {
          throw new OrderQuoteError('Order amount exceeds allowed range')
        }

        // Every decrement belongs to the same database transaction.
        for (const item of quote.items) {
          const updated = await tx.productVariant.updateMany({
            where: {
              id: item.variantId,
              productId: item.productId,
              active: true,
              stock: { gte: item.quantity },
              product: { active: true },
            },
            data: {
              stock: { decrement: item.quantity },
            },
          })

          if (updated.count !== 1) {
            throw new StockConflictError('Not enough stock')
          }
        }

        return tx.order.update({
          where: { id: claimed.id },
          data: {
            subtotal: quote.subtotalKop,
            discountTotal: quote.discountTotalKop,
            deliveryPrice: quote.deliveryPriceKop,
            total: quote.totalKop,
            items: {
              create: quote.items.map(item => ({
                productId: item.productId,
                variantId: item.variantId,
                quantity: item.quantity,
                nameSnapshot: item.name,
                unitPrice: item.unitPriceKop,
                discountAmount: item.discountKop,
                lineTotal: item.lineTotalKop,
                reservationStatus: 'ACTIVE',
              })),
            },
          },
          include: { items: true },
        })
      }, {
        maxWait: 5000,
        timeout: 10000,
      })

      res.status(201).json(serializeOrder(order))
      return
    } catch (error) {
      // The other request may have committed the same key first.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const committed = await findOrderByKey(input.idempotencyKey)

        if (committed) {
          if (committed.requestHash !== requestHash) {
            res.status(409).json({
              error: 'Idempotency key already used for a different request',
            })
            return
          }

          res.status(200).json(serializeOrder(committed))
          return
        }
      }

      throw error
    }
  } catch (error) {
    if (error instanceof StockConflictError) {
      res.status(409).json({ error: error.message })
      return
    }

    if (error instanceof OrderQuoteError) {
      res.status(422).json({ error: error.message })
      return
    }

    next(error)
  }
})
