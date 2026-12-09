
export interface TelegramRequestLine {
  name: string
  size: string | null
  quantity: number
}

interface TelegramMessageData {
  requestNumber: number
  totalKop: number
  items: TelegramRequestLine[]
}

export function buildTelegramMessage({
  requestNumber,
  totalKop,
  items,
}: TelegramMessageData): string {
  const total = new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: 'RUB',
  }).format(totalKop / 100)

  const productLines = items.map((item) => {
    const size = item.size ? ` (${item.size})` : ''
    return `• ${item.name}${size} — ${item.quantity} шт.`
  })

  return [
    'Здравствуйте! Хочу оформить заявку в ODD.',
    '',
    `Заявка №${requestNumber}`,
    '',
    ...(productLines.length > 0
        ? ['Товары:', ...productLines, '']
        : []),
    `Предварительная сумма: ${total}`,
    '',
    'Подскажите, пожалуйста, как подтвердить заказ?',
  ].join('\n')
}

export function buildTelegramUrl(
  username: string,
  message: string,
): string | null {
  const cleanUsername = username.trim().replace(/^@/, '')

  if (!/^[a-zA-Z0-9_]{5,32}$/.test(cleanUsername)) {
    return null
  }

  return `https://t.me/${cleanUsername}?text=${encodeURIComponent(message)}`
}
