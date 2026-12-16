import { useEffect, useState } from 'react'
import type { Product } from '../../../types/product'
import { fetchCatalog } from '../api/fetchCatalog'
import { useCartStore } from '../../cart/store/useCartStore'

export function useCatalogProducts() {
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()

    fetchCatalog(controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) {
          useCartStore.getState().syncWithCatalog(items)
          setProducts(items)
        }
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setError(
            reason instanceof Error
              ? reason.message
              : 'Failed to load products'
          )
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      })

    return () => controller.abort()
  }, [])

  return { products, loading, error }
}
