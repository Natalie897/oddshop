export function getDiscountedPriceRub(
  priceRub: number | null,
  discountPercent: number,
): number | null {
  if (priceRub === null) {
    return null
  }

  const originalKop = Math.round(priceRub * 100)
  const discountKop = Math.round(
    originalKop * discountPercent / 100
  )

  return (originalKop - discountKop) / 100
}