import { markOrderPaid, PaymentError } from './payment-service.js'
import { Router } from 'express'
import { requireAdmin } from '../../lib/security.js'
import {
  releaseOrderReservation,
  ReleaseError,
} from './release-service.js'

export const adminOrdersRouter = Router()

adminOrdersRouter.use(requireAdmin)

adminOrdersRouter.post('/:id/cancel', async (req, res, next) => {
  try {
    const result = await releaseOrderReservation(req.params.id)
    res.json(result)
  } catch (error) {
    if (error instanceof ReleaseError) {
      res.status(error.statusCode).json({ error: error.message })
      return
    }

    next(error)
  }
})


adminOrdersRouter.post('/:id/pay', async (req, res, next) => {
  try {
    const result = await markOrderPaid(req.params.id)
    res.json(result)
  } catch (error) {
    if (error instanceof PaymentError) {
      res.status(error.statusCode).json({
        error: error.message,
        code: error.code,
      })
      return
    }

    next(error)
  }
})