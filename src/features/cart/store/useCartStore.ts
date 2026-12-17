import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

import type { CartItem } from '../../../types/cart'
import type { Product, ProductVariant } from '../../../types/product'
import { getDiscountedPriceRub } from '../../../utils/pricing'

interface CartStore {
  items: CartItem[]
  catalog: Product[]
  catalogReady: boolean
  pendingItems: CartItem[] | null

  syncWithCatalog: (products: Product[]) => void
  addItem: (
    product: Product,
    size?: string,
    quantity?: number
  ) => boolean
  removeItem: (productId: string, size?: string) => void
  updateQuantity: (
    productId: string,
    quantity: number,
    size?: string
  ) => void
  clearCart: () => void
}

function resolveSize(
  product: Product,
  size?: string
): string | undefined {
  return size ?? (
    product.sizes?.length === 1
      ? product.sizes[0]
      : undefined
  )
}

function findVariant(
  product: Product,
  size?: string
): ProductVariant | undefined {
  return product.variants?.find(
    (variant) => variant.size === (size ?? null)
  )
}

function isAvailable(
  variant: ProductVariant | undefined
): variant is ProductVariant {
  return Boolean(
    variant &&
    variant.inStock &&
    Number.isInteger(variant.stock) &&
    variant.stock > 0 &&
    Number.isInteger(variant.priceRub) &&
    variant.priceRub >= 0
  )
}

function syncCartItems(
  items: CartItem[],
  catalog: Product[]
): CartItem[] {
  const result: CartItem[] = []

  for (const item of items) {
    if (
      !item ||
      typeof item.product?.id !== 'string' ||
      !Number.isSafeInteger(item.quantity) ||
      item.quantity <= 0
    ) {
      continue
    }

    const product = catalog.find(
      (current) => current.id === item.product.id
    )

    const savedSize =
      typeof item.size === 'string' ? item.size : undefined

    // Keep removed products visible, but never trust their old price.
    if (!product) {
      result.push({
        ...item,
        size: savedSize,
        product: {
          ...item.product,
          price: null,
          variants: [],
          inStock: false,
        },
      })
      continue
    }

    const size = resolveSize(product, savedSize)
    const variant = findVariant(product, size)
    const available = isAvailable(variant)

    const existing = result.find(
      (entry) =>
        entry.product.id === product.id &&
        entry.size === size
    )

    if (existing) {
      const combined = existing.quantity + item.quantity
      existing.quantity = available
        ? Math.min(combined, variant.stock)
        : combined
      continue
    }

    result.push({
      product: {
        ...product,
        price: variant?.priceRub ?? null,
      },
      size,
      quantity: available
        ? Math.min(item.quantity, variant.stock)
        : item.quantity,
    })
  }

  return result
}

export const useCartStore = create<CartStore>()(
  persist(
    (set, get) => ({
      items: [],
      catalog: [],
      catalogReady: false,
      pendingItems: null,

      syncWithCatalog: (products) => {
        set((state) => ({
          catalog: products,
          catalogReady: true,
          items: syncCartItems(
            state.pendingItems ?? state.items,
            products
          ),
          pendingItems: null,
        }))
      },

      addItem: (product, size, quantity = 1) => {
        const state = get()

        if (
          !state.catalogReady ||
          !Number.isInteger(quantity) ||
          quantity <= 0
        ) {
          return false
        }

        const currentProduct = state.catalog.find(
          (current) => current.id === product.id
        )

        if (!currentProduct || currentProduct.price === null) {
          return false
        }

        const resolvedSize = resolveSize(currentProduct, size)
        const variant = findVariant(currentProduct, resolvedSize)

        if (!isAvailable(variant)) return false

        const existing = state.items.find(
          (item) =>
            item.product.id === currentProduct.id &&
            item.size === resolvedSize
        )

        if ((existing?.quantity ?? 0) + quantity > variant.stock) {
          return false
        }

        const currentItemProduct = {
          ...currentProduct,
          price: variant.priceRub,
        }

        set((current) => ({
          items: existing
            ? current.items.map((item) =>
                item.product.id === currentProduct.id &&
                item.size === resolvedSize
                  ? {
                      ...item,
                      product: currentItemProduct,
                      quantity: item.quantity + quantity,
                    }
                  : item
              )
            : [
                ...current.items,
                {
                  product: currentItemProduct,
                  size: resolvedSize,
                  quantity,
                },
              ],
        }))

        return true
      },

      removeItem: (productId, size) => {
        set((state) => ({
          items: state.items.filter(
            (item) =>
              !(
                item.product.id === productId &&
                item.size === size
              )
          ),
        }))
      },

      updateQuantity: (productId, quantity, size) => {
        if (!Number.isInteger(quantity) || quantity <= 0) {
          return
        }

        const state = get()
        if (!state.catalogReady) return

        const product = state.catalog.find(
          (item) => item.id === productId
        )
        const variant = product && findVariant(product, size)

        if (!isAvailable(variant) || quantity > variant.stock) {
          return
        }

        set((current) => ({
          items: current.items.map((item) =>
            item.product.id === productId &&
            item.size === size
              ? { ...item, quantity }
              : item
          ),
        }))
      },

      clearCart: () => {
        set({ items: [], pendingItems: null })
      },
    }),
    {
      name: 'odd-cart-v1',

      storage: createJSONStorage(() => localStorage),

      partialize: (state) => ({
        items: state.items,
      }),

      merge: (persistedState, currentState) => {
        const saved = persistedState as
          | { items?: unknown }
          | undefined

        return {
          ...currentState,
          items: [],
          pendingItems: Array.isArray(saved?.items)
            ? saved.items as CartItem[]
            : [],
        }
      },
    }
  )
)

export const selectCartTotal = (state: CartStore): number =>
  state.items.reduce(
    (total, item) =>
      total +
        (getDiscountedPriceRub(
          item.product.price,
          item.product.discountPercent,
        ) ?? 0) * item.quantity,
    0
  )

export const selectCanCheckout = (
  state: CartStore
): boolean =>
  state.catalogReady &&
  state.items.length > 0 &&
  state.items.every((item) => {
    const product = state.catalog.find(
      (current) => current.id === item.product.id
    )

    if (!product || product.price === null) return false

    const variant = findVariant(product, item.size)

    return (
      isAvailable(variant) &&
      item.quantity > 0 &&
      item.quantity <= variant.stock
    )
  })
