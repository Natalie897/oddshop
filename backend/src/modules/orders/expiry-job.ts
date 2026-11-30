import { prisma } from '../../lib/db.js'
import {
  releaseOrderReservation,
  ReleaseError,
} from './release-service.js'

export async function sweepExpiredReservations(): Promise<number> {
  const expired = await prisma.order.findMany({
    where: {
      status: 'NEW',
      paymentStatus: 'NOT_STARTED',
      expiresAt: { lte: new Date() },
    },
    select: { id: true },
    orderBy: { expiresAt: 'asc' },
    take: 50,
  })

  let released = 0

  for (const order of expired) {
    try {
      await releaseOrderReservation(order.id, true)
      released++
    } catch (error) {
      // Another process may have cancelled or changed this order.
      if (error instanceof ReleaseError && error.statusCode === 409) {
        continue
      }

      console.error('Failed to release expired order', order.id, error)
    }
  }

  return released
}
