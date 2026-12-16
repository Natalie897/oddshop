export function getTelegramReservationMinutes(): number {
  const raw = process.env.TELEGRAM_RESERVATION_MINUTES ?? '1440'

  if (!/^[1-9][0-9]*$/.test(raw)) {
    throw new Error('Invalid TELEGRAM_RESERVATION_MINUTES')
  }

  const minutes = Number(raw)

  if (!Number.isSafeInteger(minutes) || minutes > 10080) {
    throw new Error('Invalid TELEGRAM_RESERVATION_MINUTES')
  }

  return minutes
}
