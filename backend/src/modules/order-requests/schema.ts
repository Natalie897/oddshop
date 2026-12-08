
import { z } from 'zod'

export const createOrderRequestSchema = z.strictObject({
  idempotencyKey: z.string()
    .min(16)
    .max(128)
    .regex(/^[A-Za-z0-9_-]+$/),

  items: z.array(z.strictObject({
    productId: z.string().min(1).max(80),
    variantId: z.string().min(1).max(100),
    quantity: z.number().int().min(1).max(20),
  })).min(1).max(20),

  deliveryMethod: z.enum(['cdek', 'yandex']),

  customerName: z.string().trim().min(1).max(200).optional(),
  customerPhone: z.string().trim().min(1).max(32).optional(),
  customerEmail: z.email().max(254).optional(),

  deliveryCity: z.string().trim().min(1).max(120).optional(),
  deliveryType: z.enum(['pickup', 'courier']).optional(),
  deliveryAddress: z.string().trim().min(1).max(500).optional(),
  pickupPointId: z.string().trim().min(1).max(200).optional(),
}).superRefine((input, ctx) => {
  const seen = new Set<string>()

  input.items.forEach((item, index) => {
    if (seen.has(item.variantId)) {
      ctx.addIssue({
        code: 'custom',
        path: ['items', index, 'variantId'],
        message: 'Duplicate variant',
      })
    }

    seen.add(item.variantId)
  })
})

export type CreateOrderRequestInput =
  z.infer<typeof createOrderRequestSchema>
