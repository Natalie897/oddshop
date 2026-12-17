import { z } from 'zod'

// Accept own static URLs or HTTPS only. Never accept javascript: or data: schemes.
const imagePath = z.string().trim().max(500).refine(
  value => /^\/images\/products\/[a-zA-Z0-9_./-]+\.(png|jpe?g|webp)$/i.test(value)
    || /^https:\/\/[a-zA-Z0-9.-]+(?::443)?\/[a-zA-Z0-9_./%?=&-]+$/i.test(value),
  'Image URL must be an /images/products path or HTTPS URL',
)

const productId = z.string().trim().min(3).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
const variantSku = z.string().trim().min(2).max(100)
const productSku = z.string().trim().min(2).max(80)
const size = z.string().trim().min(1).max(30).nullable()
const amount = z.number().int().min(0).max(10_000_000)
const discountPercent = z.number().int().min(0).max(100)

export const createVariantSchema = z.strictObject({
  sku: variantSku,
  size,
  priceRub: amount,
  stock: z.number().int().min(0).max(1_000_000).default(0),
  active: z.boolean().default(true),
})

export const createProductSchema = z.strictObject({
  id: productId,
  name: z.string().trim().min(2).max(200),
  description: z.string().trim().max(2000).nullable().optional(),
  category: z.string().trim().min(2).max(50),
  sku: productSku,
  active: z.boolean().default(true),
  discountPercent: discountPercent.default(15),
  images: z.array(imagePath).max(20).default([]),
  variants: z.array(createVariantSchema).min(1).max(30),
}).superRefine((data, ctx) => {
  const sizes = data.variants.map(v => v.size ?? '__no_size__')
  if (new Set(sizes).size !== sizes.length) {
    ctx.addIssue({ code: 'custom', path: ['variants'], message: 'Variant sizes must be unique within a product' })
  }
  const skus = data.variants.map(v => v.sku)
  if (new Set(skus).size !== skus.length) {
    ctx.addIssue({ code: 'custom', path: ['variants'], message: 'Variant SKUs must be unique' })
  }
})

export const updateProductSchema = z.strictObject({
  name: z.string().trim().min(2).max(200).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  category: z.string().trim().min(2).max(50).optional(),
  sku: productSku.optional(),
  active: z.boolean().optional(),
  discountPercent: discountPercent.optional(),
}).refine(value => Object.keys(value).length > 0, 'At least one field is required')

export const updateVariantSchema = z.strictObject({
  sku: variantSku.optional(),
  size: size.optional(),
  priceRub: amount.optional(),
  active: z.boolean().optional(),
}).refine(value => Object.keys(value).length > 0, 'At least one field is required')

export const stockChangeSchema = z.strictObject({
  delta: z.number().int().min(-1_000_000).max(1_000_000).refine(value => value !== 0),
})

export const replaceImagesSchema = z.strictObject({ images: z.array(imagePath).max(20) })

export const listProductsSchema = z.object({
  category: z.string().trim().max(50).optional(),
  search: z.string().trim().max(100).optional(),
  cursor: productId.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
})
