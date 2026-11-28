import { describe, expect, it } from 'vitest'
import { createProductSchema, stockChangeSchema } from '../src/lib/validation.js'
import { toPublicProduct } from '../src/services/products.js'
import type { ProductRecord } from '../src/services/products.js'

const now = new Date('2026-11-28T00:00:00Z')
const mock: ProductRecord = {
  id: 'odd-tee-black', name: 'T-SHIRT', description: null, category: 't-shirts', sku: 'TEE / ODD 001', active: true,
  createdAt: now, updatedAt: now,
  images: [{ id: 2, productId: 'odd-tee-black', position: 1, url: '/images/products/gallery/odd-tee-black-02.webp' },
    { id: 1, productId: 'odd-tee-black', position: 0, url: '/images/products/gallery/odd-tee-black-01.webp' }],
  variants: [
    { id: 's', productId: 'odd-tee-black', size: 'S', priceRub: 4900, stock: 3, active: true, sku: 'TEE-S', createdAt: now, updatedAt: now },
    { id: 'm', productId: 'odd-tee-black', size: 'M', priceRub: 5200, stock: 0, active: true, sku: 'TEE-M', createdAt: now, updatedAt: now },
    { id: 'l', productId: 'odd-tee-black', size: 'L', priceRub: 5000, stock: 20, active: false, sku: 'TEE-L', createdAt: now, updatedAt: now },
  ],
}

describe('public product DTO', () => {
  it('preserves image order, existing product fields and active sizes', () => {
    const p = toPublicProduct(mock)
    expect(p.images[0]).toContain('-01.webp')
    expect(p.price).toBe(4900)
    expect(p.sizes).toEqual(['S', 'M'])
    expect(p.inStock).toBe(true)
    expect(p.variants).toHaveLength(2)
  })
  it('uses null price for a product without active variants', () => {
    const p = toPublicProduct({ ...mock, variants: mock.variants.map(v => ({ ...v, active: false })) })
    expect(p.price).toBeNull()
    expect(p.inStock).toBe(false)
  })
})

describe('validation', () => {
  it('rejects negative stock and prices', () => {
    const result = createProductSchema.safeParse({ id: 'odd-new', name: 'New Product', category: 'caps', sku: 'SKU', variants: [{ sku: 'NEW', size: 'ONE SIZE', priceRub: -1, stock: -2 }] })
    expect(result.success).toBe(false)
  })
  it('rejects duplicate variant sizes', () => {
    const result = createProductSchema.safeParse({ id: 'odd-new', name: 'New Product', category: 'caps', sku: 'SKU', variants: [
      { sku: 'A', size: 'ONE SIZE', priceRub: 100 }, { sku: 'B', size: 'ONE SIZE', priceRub: 100 },
    ] })
    expect(result.success).toBe(false)
  })
  it('rejects HTML or javascript URLs as product images', () => {
    const result = createProductSchema.safeParse({ id: 'odd-new', name: 'New Product', category: 'caps', sku: 'SKU', images: ['javascript:alert(1)'], variants: [{ sku: 'A', size: null, priceRub: 100 }] })
    expect(result.success).toBe(false)
  })
  it('rejects zero or fractional inventory adjustments', () => {
    expect(stockChangeSchema.safeParse({ delta: 0 }).success).toBe(false)
    expect(stockChangeSchema.safeParse({ delta: 1.5 }).success).toBe(false)
    expect(stockChangeSchema.safeParse({ delta: -2 }).success).toBe(true)
  })
})
