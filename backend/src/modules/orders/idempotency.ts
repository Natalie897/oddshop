import { createHash } from 'node:crypto'

export type IdempotentOrderInput = {
  idempotencyKey: string
  deliveryMethod: 'cdek' | 'yandex'
  items: {
    productId: string
    variantId: string
    quantity: number
  }[]
}

export function hashOrderRequest(
  input: Pick<IdempotentOrderInput, 'items' | 'deliveryMethod'>,
): string {
  const items = input.items
    .map(item => ({
      productId: item.productId,
      variantId: item.variantId,
      quantity: item.quantity,
    }))
    .sort((a, b) =>
      a.variantId.localeCompare(b.variantId) ||
      a.productId.localeCompare(b.productId)
    )

  const canonical = JSON.stringify({
    deliveryMethod: input.deliveryMethod,
    items,
  })

  return createHash('sha256').update(canonical).digest('hex')
}
