
import { OrderApiError } from './orders'
import type { CheckoutItem, DeliveryMethod } from './orders'

export interface CreateOrderRequestPayload {
  idempotencyKey: string
  items: CheckoutItem[]
  deliveryMethod: DeliveryMethod

  customerName?: string
  customerPhone?: string
  customerEmail?: string

  deliveryCity?: string
  deliveryType?: 'pickup' | 'courier'
  deliveryAddress?: string
  pickupPointId?: string
}

export interface CreatedOrderRequest {
  id: string
  requestNumber: number
  status: string

  currency: string
  subtotalKop: number
  discountTotalKop: number
  deliveryPriceKop: number
  totalKop: number

  deliveryMethod: DeliveryMethod
  createdAt: string

  items: Array<CheckoutItem & {
    name: string
    size: string | null
    unitPriceKop: number
    discountKop: number
    lineTotalKop: number
  }>
}

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ??
  (import.meta.env.DEV ? 'http://localhost:3001' : '')
).replace(/\/+$/, '')

export async function createOrderRequest(
  payload: CreateOrderRequestPayload,
  signal?: AbortSignal,
): Promise<CreatedOrderRequest> {
  const response = await fetch(
    `${API_BASE_URL}/api/order-requests`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal,
    },
  )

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

  return (await response.json()) as CreatedOrderRequest
}
