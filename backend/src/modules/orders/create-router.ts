
import { Router } from 'express'
import { z } from 'zod'
import { OrderQuoteError } from './pricing.js'
import {
  createOrder,
  OrderConflictError,
  type StoredOrder,
} from './create-service.js'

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

    const result = await createOrder(input)

    res
      .status(result.created ? 201 : 200)
      .json(serializeOrder(result.order))

  } catch (error) {
    if (error instanceof OrderConflictError) {
      res.status(409).json({
        error: error.message,
      })
      return
    }

    if (error instanceof OrderQuoteError) {
      res.status(422).json({
        error: error.message,
      })
      return
    }

    next(error)
  }
})
