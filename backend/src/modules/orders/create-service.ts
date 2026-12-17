
import { Prisma } from '@prisma/client'
import { prisma } from '../../lib/db.js'
import { calculateOrderQuote, OrderQuoteError } from './pricing.js'
import {
  hashOrderRequest,
  type IdempotentOrderInput,
} from './idempotency.js'

const MAX_INT = 2_147_483_647

export class OrderConflictError extends Error {}

export type StoredOrder = Prisma.OrderGetPayload<{
  include: { items: true }
}>

function findOrderByKey(key: string) {
  return prisma.order.findUnique({
    where: { idempotencyKey: key },
    include: { items: true },
  })
}

function resolveExistingOrder(
  order: StoredOrder,
  requestHash: string,
) {
  if (order.requestHash !== requestHash) {
    throw new OrderConflictError(
      'Idempotency key already used for a different request',
    )
  }

  return {
    order,
    created: false,
  }
}

export async function createReservedOrder(
  tx: Prisma.TransactionClient,
  input: IdempotentOrderInput,
  requestHash: string,
): Promise<StoredOrder> {
  const ids = input.items.map(item => item.variantId)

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
      throw new OrderConflictError('Not enough stock')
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
}

export async function createOrder(
  input: IdempotentOrderInput,
): Promise<{ order: StoredOrder; created: boolean }> {
  const ids = input.items.map(item => item.variantId)

  if (new Set(ids).size !== ids.length) {
    throw new OrderQuoteError('Duplicate variant')
  }

  const requestHash = hashOrderRequest(input)

  const existing = await findOrderByKey(
    input.idempotencyKey,
  )

  if (existing) {
    return resolveExistingOrder(existing, requestHash)
  }

  try {
    const order = await prisma.$transaction(
      tx => createReservedOrder(tx, input, requestHash),
      {
        maxWait: 5000,
        timeout: 10000,
      },
    )

    return {
      order,
      created: true,
    }
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      const committed = await findOrderByKey(
        input.idempotencyKey,
      )

      if (committed) {
        return resolveExistingOrder(committed, requestHash)
      }
    }

    throw error
  }
}
