export interface ProductVariant {
  id: string
  sku: string
  size: string | null
  priceRub: number
  stock: number
  inStock: boolean
}

export interface Product {
  id: string
  name: string
  price: number | null
  discountPercent: number
  images: string[]
  description?: string
  category?: string
  sizes?: string[]
  sku?: string
  inStock?: boolean
  variants?: ProductVariant[]
}
