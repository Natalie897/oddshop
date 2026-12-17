import type { Product, ProductVariant } from '../../../types/product'
import { assetUrl } from '../../../utils/assetUrl'

interface ApiProduct {
  id: string
  name: string
  price: number | null
  discountPercent: number
  description: string | null
  category: string
  sku: string
  images: string[]
  sizes: string[]
  inStock: boolean
  variants: ProductVariant[]
}

interface CatalogApiResponse {
  items: ApiProduct[]
  nextCursor: string | null
}

const API_URL =
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.DEV ? 'http://localhost:3001' : window.location.origin)

function toProduct(item: ApiProduct): Product {
  return {
    ...item,
    description: item.description ?? undefined,
    images: item.images.map((image) =>
      image.startsWith('/images/')
        ? assetUrl(image)
        : image
    ),
  }
}

export async function fetchCatalog(
  signal?: AbortSignal
): Promise<Product[]> {
  if (!API_URL) {
    throw new Error('VITE_API_BASE_URL is not configured')
  }

  const products: Product[] = []
  const visitedCursors = new Set<string>()
  let cursor: string | null = null

  do {
    const url = new URL('/api/products', API_URL)

    if (cursor) {
      url.searchParams.set('cursor', cursor)
    }

    const response = await fetch(url.toString(), { signal })

    if (!response.ok) {
      throw new Error(
        `Failed to load products: HTTP ${response.status}`
      )
    }

    const data = (await response.json()) as CatalogApiResponse

    if (
      !Array.isArray(data.items) ||
      (data.nextCursor !== null &&
        typeof data.nextCursor !== 'string')
    ) {
      throw new Error('Invalid catalog API response')
    }

    products.push(...data.items.map(toProduct))

    cursor = data.nextCursor

    if (cursor) {
      if (visitedCursors.has(cursor)) {
        throw new Error('Repeated catalog cursor')
      }

      visitedCursors.add(cursor)
    }
  } while (cursor)

  return products
}
