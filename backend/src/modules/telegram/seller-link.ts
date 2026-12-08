
export function buildSellerTelegramUrl(
  requestNumber: number,
  sellerUsername: string | undefined,
): string | null {
  const username = sellerUsername
    ?.trim()
    .replace(/^@/, '')

  if (!username) {
    return null
  }

  if (!/^[A-Za-z0-9_]{5,32}$/.test(username)) {
    return null
  }

  const message =
    `Здравствуйте! Хочу оформить заявку ODD SHOP №${requestNumber}.`

  return `https://t.me/${username}?text=${encodeURIComponent(message)}`
}
