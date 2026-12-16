import { useState } from 'react'
import { useLanguage, productName } from '../../../i18n/LanguageContext'
import { assetUrl } from '../../../utils/assetUrl'

import type { Product } from '../../../types/product'

interface ProductCardProps {
  product: Product
  onClick?: () => void
}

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
        <div className="flex aspect-[450/458] w-full items-center justify-center overflow-hidden bg-white">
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

          <p className="mt-3 font-['Barlow_Condensed'] text-[12px] font-semibold uppercase leading-tight md:mt-1 md:text-[13px]">
            {product.price === null
              ? t('PRICE TBC', 'ЦЕНА УТОЧНЯЕТСЯ')
              : product.price.toLocaleString('ru-RU') + ' ₽'}
          </p>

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
