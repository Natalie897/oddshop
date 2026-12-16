import { prisma } from '../../lib/db.js'

export class PaymentError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'PaymentError'
  }
}

export async function markOrderPaid(id: string) {
  return prisma.$transaction(async tx => {
    const changed = await tx.order.updateMany({
      where: {
        id,
        status: 'NEW',
        paymentStatus: 'NOT_STARTED',
        expiresAt: { gt: new Date() },
        orderRequest: {
          is: { status: 'CONFIRMED' },
        },
      },
      data: {
        status: 'PAID',
        paymentStatus: 'SUCCEEDED',
      },
    })

    const order = await tx.order.findUnique({
      where: { id },
      include: {
        items: true,
        orderRequest: true,
      },
    })

    if (!order) {
      throw new PaymentError(
        404, 'ORDER_NOT_FOUND', 'Order not found',
      )
    }

    if (changed.count === 0) {
      if (
        order.orderRequest?.status === 'CONFIRMED' &&
        order.status === 'PAID' &&
        order.paymentStatus === 'SUCCEEDED' &&
        order.items.length > 0 &&
        order.items.every(
          item => item.reservationStatus === 'CONSUMED',
        )
      ) {
        return {
          id: order.id,
          status: order.status,
          paymentStatus: order.paymentStatus,
        }
      }

      throw new PaymentError(
        409, 'INVALID_STATUS', 'Order cannot be marked paid',
      )
    }

    if (
      order.items.length === 0 ||
      order.items.some(
        item => item.reservationStatus !== 'ACTIVE',
      )
    ) {
      throw new PaymentError(
        409, 'INVALID_RESERVATION', 'Invalid order reservation',
      )
    }

    const consumed = await tx.orderItem.updateMany({
      where: {
        orderId: id,
        reservationStatus: 'ACTIVE',
      },
      data: {
        reservationStatus: 'CONSUMED',
      },
    })

    if (consumed.count !== order.items.length) {
      throw new PaymentError(
        409, 'INVALID_RESERVATION', 'Reservation already changed',
      )
    }

    return {
      id: order.id,
      status: order.status,
      paymentStatus: order.paymentStatus,
    }
  }, { maxWait: 5000, timeout: 10000 })
}
