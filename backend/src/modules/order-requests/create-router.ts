import { buildSellerTelegramUrl } from '../telegram/seller-link.js'
import { Router } from 'express'
import { OrderQuoteError } from '../orders/pricing.js'

import {
  createOrderRequest,
  OrderRequestConflictError,
  type StoredOrderRequest,
} from './create-service.js'

import { createOrderRequestSchema } from './schema.js'

export const orderRequestsCreateRouter = Router()

function serializeOrderRequest(
  request: StoredOrderRequest,
) {
  return {
    id: request.id,
    requestNumber: request.requestNumber,
    status: request.status,
    
    telegramUrl: buildSellerTelegramUrl(
    request.requestNumber,
    process.env.TELEGRAM_SELLER_USERNAME,
  ),

    currency: 'RUB',
    subtotalKop: request.subtotal,
    discountTotalKop: request.discountTotal,
    deliveryPriceKop: request.deliveryPrice,
    totalKop: request.total,

    deliveryMethod: request.deliveryMethod,
    createdAt: request.createdAt,

    items: request.items.map(item => ({
      productId: item.productId,
      variantId: item.variantId,
      name: item.nameSnapshot,
      size: item.sizeSnapshot,
      quantity: item.quantity,
      unitPriceKop: item.unitPriceKop,
      discountKop: item.discountKop,
      lineTotalKop: item.lineTotalKop,
    })),
  }
}

orderRequestsCreateRouter.post('/', async (req, res, next) => {
  try {
    const input = createOrderRequestSchema.parse(req.body)

    const result = await createOrderRequest(input)

    res
      .status(result.created ? 201 : 200)
      .json(serializeOrderRequest(result.request))

  } catch (error) {
    if (error instanceof OrderRequestConflictError) {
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
