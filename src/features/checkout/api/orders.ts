
export type DeliveryMethod = 'cdek' | 'yandex'

export interface CheckoutItem {
  productId: string
  variantId: string
  quantity: number
}

export interface OrderQuoteRequest {
  items: CheckoutItem[]
  deliveryMethod: DeliveryMethod
}

export interface OrderQuote {
  status: string
  currency: string
  deliveryMethod: DeliveryMethod
  discountPercent: number | null
  subtotalKop: number
  discountTotalKop: number
  deliveryPriceKop: number
  totalKop: number
  items: Array<CheckoutItem & {
    name: string
    size: string | null
    unitPriceKop: number
    originalTotalKop: number
    discountKop: number
    lineTotalKop: number
    discountPercent: number
  }>
}

export interface CreatedOrder {
  id: string
  status: string
  paymentStatus: string
  subtotalKop: number
  discountTotalKop: number
  deliveryPriceKop: number
  totalKop: number
  expiresAt: string
  items: Array<CheckoutItem & {
    unitPriceKop: number
    lineTotalKop: number
  }>
}

export interface CreateOrderRequest extends OrderQuoteRequest {
  idempotencyKey: string
}

export class OrderApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'OrderApiError'
    this.status = status
  }
}

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ??
  (import.meta.env.DEV ? 'http://localhost:3001' : '')
).replace(/\/+$/, '')

async function postJson<T>(
  path: string,
  payload: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
    signal,
  })

  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null)

    const message =
      body &&
      typeof body === 'object' &&
      'error' in body &&
      typeof body.error === 'string'
        ? body.error
        : `Request failed (${response.status})`

    throw new OrderApiError(response.status, message)
  }

  return (await response.json()) as T
}

export function fetchOrderQuote(
  request: OrderQuoteRequest,
  signal?: AbortSignal,
): Promise<OrderQuote> {
  return postJson<OrderQuote>(
    '/api/orders/quote',
    request,
    signal,
  )
}

export function createOrder(
  request: CreateOrderRequest,
  signal?: AbortSignal,
): Promise<CreatedOrder> {
  return postJson<CreatedOrder>(
    '/api/orders',
    request,
    signal,
  )
}
