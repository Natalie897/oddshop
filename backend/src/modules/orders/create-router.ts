import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../../lib/db.js'
import {
  calculateOrderQuote,
  OrderQuoteError,
} from './pricing.js'

export const ordersCreateRouter = Router()

const requestSchema = z.strictObject({
  items: z.array(z.strictObject({
    productId: z.string().min(1).max(80),
    variantId: z.string().min(1).max(100),
    quantity: z.number().int().min(1).max(20),
  })).min(1).max(20),
  deliveryMethod: z.enum(['cdek', 'yandex']),
})

class StockConflictError extends Error {}

const MAX_INT = 2_147_483_647

ordersCreateRouter.post('/', async (req, res, next) => {
  try {
    const input = requestSchema.parse(req.body)

    const ids = input.items.map(item => item.variantId)

    if (new Set(ids).size !== ids.length) {
      res.status(422).json({ error: 'Duplicate variant' })
      return
    }

    const order = await prisma.$transaction(async tx => {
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
        input.deliveryMethod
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

      // A conditional decrement prevents overselling, even when
      // two requests attempt to buy the same last item.
      for (const item of quote.items) {
        const result = await tx.productVariant.updateMany({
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

        if (result.count !== 1) {
          throw new StockConflictError('Not enough stock')
        }
      }

      return tx.order.create({
        data: {
          status: 'NEW',
          paymentStatus: 'NOT_STARTED',
          subtotal: quote.subtotalKop,
          discountTotal: quote.discountTotalKop,
          deliveryPrice: quote.deliveryPriceKop,
          total: quote.totalKop,
          deliveryMethod: quote.deliveryMethod,
          expiresAt: new Date(Date.now() + 15 * 60 * 1000),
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
    })

    res.status(201).json({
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
    })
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
