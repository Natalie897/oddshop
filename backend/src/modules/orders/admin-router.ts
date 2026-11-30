import { Router } from 'express'
import { prisma } from '../../lib/db.js'
import { requireAdmin } from '../../lib/security.js'

export const adminOrdersRouter = Router()

adminOrdersRouter.use(requireAdmin)

class CancelError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message)
  }
}

adminOrdersRouter.post('/:id/cancel', async (req, res, next) => {
  try {
    const id = req.params.id

    const result = await prisma.$transaction(async tx => {
      const order = await tx.order.findUnique({
        where: { id },
        include: { items: true },
      })

      if (!order) {
        throw new CancelError(404, 'Order not found')
      }

      // Do not release stock belonging to paid or processing orders.
      if (
        order.status !== 'NEW' ||
        order.paymentStatus !== 'NOT_STARTED'
      ) {
        throw new CancelError(409, 'Order cannot be cancelled')
      }

      if (
        order.items.length === 0 ||
        order.items.some(item =>
          item.reservationStatus !== 'ACTIVE'
        )
      ) {
        throw new CancelError(409, 'Reservation cannot be released')
      }

      // Claim the cancellation exactly once.
      const changed = await tx.order.updateMany({
        where: {
          id,
          status: 'NEW',
          paymentStatus: 'NOT_STARTED',
        },
        data: {
          status: 'CANCELLED',
        },
      })

      if (changed.count !== 1) {
        throw new CancelError(409, 'Order already changed')
      }

      for (const item of order.items) {
        const released = await tx.orderItem.updateMany({
          where: {
            id: item.id,
            reservationStatus: 'ACTIVE',
          },
          data: {
            reservationStatus: 'RELEASED',
          },
        })

        if (released.count !== 1) {
          throw new CancelError(409, 'Reservation already changed')
        }

        await tx.productVariant.update({
          where: { id: item.variantId },
          data: {
            stock: { increment: item.quantity },
          },
        })
      }

      return {
        id: order.id,
        status: 'CANCELLED',
        releasedItems: order.items.length,
      }
    })

    res.json(result)
  } catch (error) {
    if (error instanceof CancelError) {
      res.status(error.statusCode).json({
        error: error.message,
      })
      return
    }

    next(error)
  }
})
