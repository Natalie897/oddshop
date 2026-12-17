
import { Prisma } from '@prisma/client'
import { prisma } from '../../lib/db.js'

import {
  calculateOrderQuote,
  OrderQuoteError,
} from '../orders/pricing.js'

import { hashOrderRequest } from './idempotency.js'
import type { CreateOrderRequestInput } from './schema.js'

const MAX_INT = 2_147_483_647

export class OrderRequestConflictError extends Error {}

export type StoredOrderRequest =
  Prisma.OrderRequestGetPayload<{
    include: { items: true }
  }>

function findRequestByKey(key: string) {
  return prisma.orderRequest.findUnique({
    where: { idempotencyKey: key },
    include: {
      items: {
        orderBy: { variantId: 'asc' },
      },
    },
  })
}

function resolveExistingRequest(
  request: StoredOrderRequest,
  requestHash: string,
) {
  if (request.requestHash !== requestHash) {
    throw new OrderRequestConflictError(
      'Idempotency key already used for a different request',
    )
  }

  return {
    request,
    created: false,
  }
}

export async function createOrderRequest(
  input: CreateOrderRequestInput,
): Promise<{
  request: StoredOrderRequest
  created: boolean
}> {
  const ids = input.items.map(item => item.variantId)

  if (new Set(ids).size !== ids.length) {
    throw new OrderQuoteError('Duplicate variant')
  }

  const requestHash = hashOrderRequest(input)

  const existing = await findRequestByKey(
    input.idempotencyKey,
  )

  if (existing) {
    return resolveExistingRequest(existing, requestHash)
  }

  try {
    const request = await prisma.$transaction(async tx => {
      // Claim the unique idempotency key first.
      const claimed = await tx.orderRequest.create({
        data: {
          idempotencyKey: input.idempotencyKey,
          requestHash,
          status: 'NEW',

          customerName: input.customerName ?? null,
          customerPhone: input.customerPhone ?? null,
          customerEmail: input.customerEmail ?? null,

          deliveryMethod: input.deliveryMethod,
          deliveryCity: input.deliveryCity ?? null,
          deliveryType: input.deliveryType ?? null,
          deliveryAddress: input.deliveryAddress ?? null,
          pickupPointId: input.pickupPointId ?? null,

          subtotal: 0,
          discountTotal: 0,
          deliveryPrice: 0,
          total: 0,

          notificationStatus: 'PENDING',
          notificationAttempts: 0,
          nextNotificationAt: new Date(),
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
          discountPercent: variant.product.discountPercent,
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
        throw new OrderQuoteError(
          'Order amount exceeds allowed range',
        )
      }

      // Save the quote without reserving any inventory.
      return tx.orderRequest.update({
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

              nameSnapshot: item.name,
              sizeSnapshot: item.size,

              quantity: item.quantity,
              unitPriceKop: item.unitPriceKop,
              discountKop: item.discountKop,
              lineTotalKop: item.lineTotalKop,
            })),
          },
        },
        include: {
          items: {
            orderBy: { variantId: 'asc' },
          },
        },
      })
    }, {
      maxWait: 5000,
      timeout: 10000,
    })

    return {
      request,
      created: true,
    }
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      const committed = await findRequestByKey(
        input.idempotencyKey,
      )

      if (committed) {
        return resolveExistingRequest(
          committed,
          requestHash,
        )
      }
    }

    throw error
  }
}
