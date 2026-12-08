
import { createHash } from 'node:crypto'
import type { CreateOrderRequestInput } from './schema.js'

export function hashOrderRequest(
  input: CreateOrderRequestInput,
): string {
  const items = input.items
    .map(item => ({
      productId: item.productId,
      variantId: item.variantId,
      quantity: item.quantity,
    }))
    .sort((a, b) => {
      if (a.variantId < b.variantId) return -1
      if (a.variantId > b.variantId) return 1
      return 0
    })

  const canonical = JSON.stringify({
    items,
    deliveryMethod: input.deliveryMethod,

    customerName: input.customerName ?? null,
    customerPhone: input.customerPhone ?? null,
    customerEmail: input.customerEmail ?? null,

    deliveryCity: input.deliveryCity ?? null,
    deliveryType: input.deliveryType ?? null,
    deliveryAddress: input.deliveryAddress ?? null,
    pickupPointId: input.pickupPointId ?? null,
  })

  return createHash('sha256')
    .update(canonical)
    .digest('hex')
}
