import { prisma } from '../../lib/db.js'
import { canReleaseReservation } from './release-policy.js'

export class ReleaseError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message)
  }
}

export async function releaseOrderReservation(
  id: string,
  expiredOnly = false,
) {
  return prisma.$transaction(async tx => {
    const now = new Date()

    const order = await tx.order.findUnique({
      where: { id },
      include: { items: true },
    })

    if (!order) {
      throw new ReleaseError(404, 'Order not found')
    }

    if (!canReleaseReservation(order, expiredOnly, now)) {
      throw new ReleaseError(409, 'Order cannot be cancelled')
    }

    if (
      order.items.length === 0 ||
      order.items.some(item => item.reservationStatus !== 'ACTIVE')
    ) {
      throw new ReleaseError(409, 'Reservation cannot be released')
    }

    const changed = await tx.order.updateMany({
      where: {
        id,
        status: 'NEW',
        paymentStatus: 'NOT_STARTED',
        ...(expiredOnly ? { expiresAt: { lte: now } } : {}),
      },
      data: { status: 'CANCELLED' },
    })

    if (changed.count !== 1) {
      throw new ReleaseError(409, 'Order already changed')
    }

    for (const item of order.items) {
      const released = await tx.orderItem.updateMany({
        where: {
          id: item.id,
          reservationStatus: 'ACTIVE',
        },
        data: { reservationStatus: 'RELEASED' },
      })

      if (released.count !== 1) {
        throw new ReleaseError(409, 'Reservation already changed')
      }

      await tx.productVariant.update({
        where: { id: item.variantId },
        data: { stock: { increment: item.quantity } },
      })
    }

    await tx.orderRequest.updateMany({
      where: {
        orderId: order.id,
        status: 'CONFIRMED',
      },
      data: {
        status: 'CANCELLED',
      },
    })

    return {
      id: order.id,
      status: 'CANCELLED' as const,
      releasedItems: order.items.length,
    }
  })
}
