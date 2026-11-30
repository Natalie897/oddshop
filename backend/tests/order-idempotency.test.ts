import { describe, expect, it } from 'vitest'
import { hashOrderRequest } from '../src/modules/orders/idempotency.js'

const base = {
  deliveryMethod: 'cdek' as const,
  items: [
    { productId: 'cap', variantId: 'v1', quantity: 1 },
    { productId: 'tee', variantId: 'v2', quantity: 2 },
  ],
}

describe('order request idempotency hash', () => {
  it('creates a 64-character SHA-256 hash', () => {
    expect(hashOrderRequest(base)).toMatch(/^[a-f0-9]{64}$/)
  })

  it('ignores item ordering', () => {
    expect(hashOrderRequest(base)).toBe(
      hashOrderRequest({
        ...base,
        items: [...base.items].reverse(),
      }),
    )
  })

  it('changes when quantity changes', () => {
    expect(hashOrderRequest(base)).not.toBe(
      hashOrderRequest({
        ...base,
        items: [{ ...base.items[0]!, quantity: 3 }, base.items[1]!],
      }),
    )
  })

  it('changes when delivery method changes', () => {
    expect(hashOrderRequest(base)).not.toBe(
      hashOrderRequest({ ...base, deliveryMethod: 'yandex' }),
    )
  })
})
