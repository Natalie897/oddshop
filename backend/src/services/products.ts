import type { Prisma, ProductImage, ProductVariant, Product } from '@prisma/client'

export type ProductRecord = Product & {
  images: ProductImage[]
  variants: ProductVariant[]
}

export function toPublicProduct(product: ProductRecord) {
  const variants = product.variants.filter(v => v.active)
  return {
    id: product.id,
    name: product.name,
    description: product.description,
    category: product.category,
    sku: product.sku,
    discountPercent: product.discountPercent,
    images: [...product.images].sort((a, b) => a.position - b.position).map(image => image.url),
    // Compatible with the frontend's original Product fields.
    price: variants.length ? Math.min(...variants.map(v => v.priceRub)) : null,
    sizes: variants.map(v => v.size).filter((size): size is string => size !== null),
    inStock: variants.some(v => v.stock > 0),
    variants: variants.map(v => ({ id: v.id, sku: v.sku, size: v.size, priceRub: v.priceRub, stock: v.stock, inStock: v.stock > 0 })),
  }
}

export function toAdminProduct(product: ProductRecord) {
  return {
    ...toPublicProduct(product),
    active: product.active,
    variants: product.variants.map(v => ({ id: v.id, sku: v.sku, size: v.size, priceRub: v.priceRub, stock: v.stock, active: v.active })),
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
  }
}

export const relations = {
  images: { orderBy: { position: 'asc' as const } },
  variants: { orderBy: { sku: 'asc' as const } },
} satisfies Prisma.ProductInclude
