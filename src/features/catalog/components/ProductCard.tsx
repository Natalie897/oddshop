import { useState } from 'react'
import { useLanguage, productName } from '../../../i18n/LanguageContext'
import { assetUrl } from '../../../utils/assetUrl'

import type { Product } from '../../../types/product'
import { getDiscountedPriceRub } from '../../../utils/pricing'

interface ProductCardProps {
  product: Product
  onClick?: () => void
}

const formatPrice = (price: number): string =>
  `${new Intl.NumberFormat('ru-RU', {
    maximumFractionDigits: 2,
  }).format(price)} ₽`

export function ProductCard({
  product,
  onClick,
}: ProductCardProps) {
  const { language, t } = useLanguage()
  const [isHovered, setIsHovered] = useState(false)
  const primaryImage = product.images[0] ?? assetUrl(`/images/products/detail/${product.id}.png`)
  const hoverImage = product.images[2] ?? primaryImage
  const image = isHovered ? hoverImage : primaryImage

  return (
    <article className="min-w-0 w-full text-center">
      <button
        type="button"
        onClick={onClick}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onFocus={() => setIsHovered(true)}
        onBlur={() => setIsHovered(false)}
        className="block w-full cursor-pointer text-center"
        aria-label={t(`View ${productName(product, language)}`, `Посмотреть ${productName(product, language)}`)}
      >
        <div className="relative flex aspect-[450/458] w-full items-center justify-center overflow-hidden bg-white">
          {(product.variants
            ? !product.variants.some(variant => variant.stock > 0)
            : product.inStock === false) && (
            <span className="absolute left-2 top-2 z-10 bg-black px-3 py-1.5 font-['Barlow_Condensed'] text-[13px] font-bold uppercase tracking-wide text-white">
              SOLD OUT
            </span>
          )}
          <img
            src={image}
            alt={productName(product, language)}
            loading="lazy"
            className="h-full w-full scale-[0.92] object-contain transition-transform duration-300 ease-out hover:scale-[0.97] motion-reduce:transition-none"
          />
        </div>

        <div className="mt-5 flex min-w-0 flex-col items-center px-1 text-center md:mt-3">
          <h2 className="font-['Barlow_Condensed'] text-[13px] font-bold uppercase leading-[1.15] sm:text-[14px] md:text-[15px]">
            {productName(product, language)}
          </h2>

          <div className="mt-3 font-['Barlow_Condensed'] text-[13px] font-semibold uppercase leading-tight md:mt-1">
            {product.price === null ? (
              <span>{t('PRICE TBC', 'ЦЕНА УТОЧНЯЕТСЯ')}</span>
            ) : (
              <div className="flex flex-wrap items-center justify-center gap-2">
                {product.discountPercent > 0 && (
                  <span className="text-neutral-500 line-through">
                    {formatPrice(product.price)}
                  </span>
                )}

                <span className="text-[15px] font-bold text-black">
                  {formatPrice(
                    getDiscountedPriceRub(
                      product.price,
                      product.discountPercent
                    ) ?? product.price
                  )}
                </span>

                {product.discountPercent > 0 && (
                  <span className="text-[12px] font-bold text-black">
                    −{product.discountPercent}%
                  </span>
                )}
              </div>
            )}
          </div>

          {product.sku && (
            <p className="mt-2 hidden font-['Barlow_Condensed'] text-[10px] uppercase tracking-[1.2px] text-neutral-500 md:block">
              {product.sku}
            </p>
          )}
        </div>
      </button>
    </article>
  )
}
