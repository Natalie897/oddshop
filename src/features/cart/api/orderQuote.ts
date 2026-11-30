import type { CartItem } from '../../../types/cart'

type ApiVariant = {
  id: string
  size: string | null
  priceRub: number
  stock: number
}

type ApiProduct = {
  id: string
  variants: ApiVariant[]
}

type ProductsResponse = {
  items: ApiProduct[]
}

export type OrderQuote = {
  currency: string
  discountPercent: number
  subtotalKop: number
  discountTotalKop: number
  deliveryPriceKop: number
  totalKop: number
}

async function parseResponse<T>(response: Response): Promise<T> {
  const data = await response.json()

  if (!response.ok) {
    throw new Error(
      typeof data?.error === 'string'
        ? data.error
        : 'Не удалось получить данные сервера',
    )
  }

  return data as T
}

export async function fetchCartQuote(
  items: CartItem[],
  signal?: AbortSignal,
): Promise<OrderQuote> {
  if (!items.length) {
    throw new Error('Корзина пуста')
  }

  const productsResponse = await fetch('/api/products?limit=100', {
    signal,
  })

  const catalog = await parseResponse<ProductsResponse>(
    productsResponse,
  )

  const orderItems = items.map(item => {
    const product = catalog.items.find(
      candidate => candidate.id === item.product.id,
    )

    if (!product) {
      throw new Error(`Товар ${item.product.name} недоступен`)
    }

    const selectedSize = item.size ?? null

    const variant = product.variants.find(candidate =>
      candidate.size === selectedSize
      || (
        !item.size
        && product.variants.length === 1
      ),
    )

    if (!variant) {
      throw new Error(`Размер товара ${item.product.name} недоступен`)
    }

    if (variant.stock < item.quantity) {
      throw new Error(`Недостаточно товара: ${item.product.name}`)
    }

    return {
      productId: product.id,
      variantId: variant.id,
      quantity: item.quantity,
    }
  })

  const quoteResponse = await fetch('/api/orders/quote', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      items: orderItems,
      deliveryMethod: 'cdek',
    }),
    signal,
  })

  return parseResponse<OrderQuote>(quoteResponse)
}
