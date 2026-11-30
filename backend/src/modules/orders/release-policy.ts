export type ReleasableOrder = {
  status: string
  paymentStatus: string
  expiresAt: Date
}

export function canReleaseReservation(
  order: ReleasableOrder,
  expiredOnly: boolean,
  now: Date = new Date(),
): boolean {
  if (order.status !== 'NEW') return false
  if (order.paymentStatus !== 'NOT_STARTED') return false

  if (expiredOnly && order.expiresAt.getTime() > now.getTime()) {
    return false
  }

  return true
}
