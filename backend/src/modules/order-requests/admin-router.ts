import { confirmOrderRequest } from './confirm-service.js'
import {
  changeRequestStatus,
  AdminRequestError,
} from './status-service.js'
import { Router } from 'express'
import { z } from 'zod'
import { requireAdmin } from '../../lib/security.js'
import {
  listOrderRequests,
  getOrderRequest,
} from './admin-service.js'

export const adminOrderRequestsRouter = Router()

adminOrderRequestsRouter.use(requireAdmin)

adminOrderRequestsRouter.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store')
  next()
})

const listQuerySchema = z.object({
  status: z.enum([
    'NEW',
    'CONTACTED',
    'CONFIRMED',
    'CANCELLED',
  ]).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string()
    .regex(/^[1-9][0-9]*$/)
    .transform(Number)
    .pipe(z.number().int().min(1).max(2147483647))
    .optional(),
})

type AdminOrderRequest = NonNullable<
  Awaited<ReturnType<typeof getOrderRequest>>
>

function serializeAdminRequest(request: AdminOrderRequest) {
  return {
    id: request.id,
    requestNumber: request.requestNumber,
    status: request.status,
    orderId: request.orderId,
    orderStatus: request.order?.status ?? null,
    paymentStatus: request.order?.paymentStatus ?? null,
    expiresAt: request.order?.expiresAt ?? null,

    customerName: request.customerName,
    customerPhone: request.customerPhone,
    customerEmail: request.customerEmail,

    deliveryMethod: request.deliveryMethod,
    deliveryCity: request.deliveryCity,
    deliveryType: request.deliveryType,
    deliveryAddress: request.deliveryAddress,
    pickupPointId: request.pickupPointId,

    currency: 'RUB',
    subtotalKop: request.subtotal,
    discountTotalKop: request.discountTotal,
    deliveryPriceKop: request.deliveryPrice,
    totalKop: request.total,

    createdAt: request.createdAt,
    updatedAt: request.updatedAt,
    confirmedAt: request.confirmedAt,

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

adminOrderRequestsRouter.get('/', async (req, res) => {
  const input = listQuerySchema.parse(req.query)
  const result = await listOrderRequests(input)

  res.json({
    items: result.items.map(request => ({
      id: request.id,
      requestNumber: request.requestNumber,
      status: request.status,
      customerName: request.customerName,
      totalKop: request.total,
      currency: 'RUB',
      deliveryMethod: request.deliveryMethod,
      createdAt: request.createdAt,
      orderId: request.orderId,
      orderStatus: request.order?.status ?? null,
      paymentStatus: request.order?.paymentStatus ?? null,
      expiresAt: request.order?.expiresAt ?? null,
      itemCount: request.items.reduce(
        (sum, item) => sum + item.quantity,
        0,
      ),
    })),
    nextCursor: result.nextCursor,
  })
})

adminOrderRequestsRouter.get('/:id', async (req, res) => {
  const request = await getOrderRequest(req.params.id)

  if (!request) {
    res.status(404).json({
      error: 'Order request not found',
    })
    return
  }

  res.json({
    request: serializeAdminRequest(request),
  })
})


adminOrderRequestsRouter.post('/:id/contact', async (req, res, next) => {
  try {
    const request = await changeRequestStatus(
      req.params.id,
      'contact',
    )

    res.json({
      request: serializeAdminRequest(request),
    })
  } catch (error) {
    if (error instanceof AdminRequestError) {
      res.status(error.statusCode).json({
        error: error.message,
        code: error.code,
      })
      return
    }

    next(error)
  }
})

adminOrderRequestsRouter.post('/:id/cancel', async (req, res, next) => {
  try {
    const request = await changeRequestStatus(
      req.params.id,
      'cancel',
    )

    res.json({
      request: serializeAdminRequest(request),
    })
  } catch (error) {
    if (error instanceof AdminRequestError) {
      res.status(error.statusCode).json({
        error: error.message,
        code: error.code,
      })
      return
    }

    next(error)
  }
})

adminOrderRequestsRouter.post('/:id/confirm', async (req, res, next) => {
  try {
    const request = await confirmOrderRequest(req.params.id)

    res.json({
      request: serializeAdminRequest(request),
    })
  } catch (error) {
    if (error instanceof AdminRequestError) {
      res.status(error.statusCode).json({
        error: error.message,
        code: error.code,
      })
      return
    }

    next(error)
  }
})