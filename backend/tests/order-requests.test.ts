
import { describe, expect, it } from 'vitest'

import {
  createOrderRequestSchema,
  type CreateOrderRequestInput,
} from '../src/modules/order-requests/schema.js'

import {
  hashOrderRequest,
} from '../src/modules/order-requests/idempotency.js'

const input: CreateOrderRequestInput = {
  idempotencyKey: 'test-request-key-123456',
  deliveryMethod: 'cdek',
  items: [
    {
      productId: 'product-1',
      variantId: 'variant-1',
      quantity: 2,
    },
    {
      productId: 'product-2',
      variantId: 'variant-2',
      quantity: 1,
    },
  ],
}

describe('Order request validation', () => {
  it('accepts a request without contact details', () => {
    expect(
      createOrderRequestSchema.safeParse(input).success,
    ).toBe(true)
  })

  it('rejects duplicate variants', () => {
    const result = createOrderRequestSchema.safeParse({
      ...input,
      items: [input.items[0], input.items[0]],
    })

    expect(result.success).toBe(false)
  })

  it('rejects prices supplied by the client', () => {
    const result = createOrderRequestSchema.safeParse({
      ...input,
      total: 1,
    })

    expect(result.success).toBe(false)
  })

  it('rejects invalid quantities', () => {
    const result = createOrderRequestSchema.safeParse({
      ...input,
      items: [
        {
          ...input.items[0],
          quantity: 0,
        },
      ],
    })

    expect(result.success).toBe(false)
  })
})

describe('Order request idempotency', () => {
  it('ignores item ordering', () => {
    expect(hashOrderRequest(input)).toBe(
      hashOrderRequest({
        ...input,
        items: [...input.items].reverse(),
      }),
    )
  })

  it('detects changed quantities', () => {
    expect(hashOrderRequest(input)).not.toBe(
      hashOrderRequest({
        ...input,
        items: [
          { ...input.items[0]!, quantity: 3 },
          input.items[1]!,
        ],
      }),
    )
  })

  it('detects changed customer details', () => {
    expect(hashOrderRequest(input)).not.toBe(
      hashOrderRequest({
        ...input,
        customerName: 'Test customer',
      }),
    )
  })

  it('detects changed delivery details', () => {
    expect(hashOrderRequest(input)).not.toBe(
      hashOrderRequest({
        ...input,
        deliveryCity: 'Test city',
      }),
    )
  })
})
