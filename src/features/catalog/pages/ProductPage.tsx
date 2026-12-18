import { useLanguage, productName } from '../../../i18n/LanguageContext'
import { assetUrl } from '../../../utils/assetUrl'

import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { Product } from '../../../types/product'
import { useCartStore } from '../../cart/store/useCartStore'
import AnimatedAccordion from '../../../components/ui/AnimatedAccordion'
import { getDiscountedPriceRub } from '../../../utils/pricing'

interface ProductPageProps {
  product: Product
  onBack?: () => void
}

export function ProductPage({ product, onBack }: ProductPageProps) {
  const { language, t } = useLanguage()
  const navigate = useNavigate()

  const [selectedSize, setSelectedSize] = useState<string | null>(null)
  const [openSection, setOpenSection] = useState<string | null>(null)
  const [addedToBag, setAddedToBag] = useState(false)

  const addItem = useCartStore((state) => state.addItem)

  const sizes = product.sizes ?? []
  const requiresSize = sizes.length > 1

  const sizeForCart =
    sizes.length === 1
      ? sizes[0]
      : selectedSize ?? undefined

  const isTshirt = product.category === 't-shirts'
  const isCap = product.category === 'caps'

  const galleryImages = product.images.length > 0
    ? product.images
    : [assetUrl(`/images/products/detail/${product.id}.png`)]

  const selectedVariant = product.variants?.find(
    (variant) => variant.size === (sizeForCart ?? null)
  )

  const canAddToBag =
    product.price !== null &&
    (!requiresSize || selectedSize !== null) &&
    Boolean(selectedVariant && selectedVariant.stock > 0)

  const formatPrice = (price: number): string =>
    `${new Intl.NumberFormat('ru-RU', {
      maximumFractionDigits: 2,
    }).format(price)} ₽`

  const discountedPrice = getDiscountedPriceRub(
    product.price,
    product.discountPercent
  )
  
  function toggleSection(section: string) {
    setOpenSection((current) =>
      current === section ? null : section
    )
  }

  function handleSelectSize(size: string) {
    setSelectedSize(size)
    setAddedToBag(false)
  }

  function handleAddToBag() {
    if (!canAddToBag) return

    if (addItem(product, sizeForCart)) {
      setAddedToBag(true)
    }
  }

  function handleBuyNow() {
    if (!canAddToBag) return

    if (!addItem(product, sizeForCart)) return
    navigate('/cart')
    window.scrollTo(0, 0)
  }

  function handleBack() {
    if (onBack) {
      onBack()
    } else {
      navigate('/')
    }
  }

  const imageSection = (
    <section
      key={product.id}
      aria-label={t(`${productName(product, language)} gallery`, `Галерея ${productName(product, language)}`)}
      tabIndex={0}
      className="relative h-[55vh] min-h-[340px] max-h-[620px] snap-y snap-mandatory overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:min-h-[440px] lg:min-h-[520px]"
    >
      {galleryImages.map((image, index) => (
        <div
          key={`${product.id}-${index}`}
          className="flex h-full w-full snap-start snap-always items-center justify-center"
        >
          <img
            src={image}
            alt={`${productName(product, language)} — ${t('photo', 'фото')} ${index + 1}`}
            loading={index === 0 ? 'eager' : 'lazy'}
            className="relative h-auto max-h-[90%] w-[90%] max-w-[470px] object-contain"
            style={{
              filter: [
                'drop-shadow(1px 0 0 rgba(160,160,160,0.65))',
                'drop-shadow(-1px 0 0 rgba(160,160,160,0.65))',
                'drop-shadow(0 1px 0 rgba(160,160,160,0.65))',
                'drop-shadow(0 -1px 0 rgba(160,160,160,0.65))',
                'drop-shadow(0 0 5px rgba(150,150,150,0.22))',
              ].join(' '),
            }}
          />
        </div>
      ))}
    </section>
  )

  const purchaseSection = (
    <section className="font-['Barlow_Condensed'] lg:self-center">
      {/* PRODUCT NAME ON MOBILE */}
      <div className="mb-6 lg:hidden">
        <h1 className="text-[24px] font-bold uppercase leading-tight">
          {productName(product, language)}
        </h1>
      </div>

      {/* PRICE */}
      <div className="font-['Barlow_Condensed'] lg:text-right">
        {product.price === null || discountedPrice === null ? (
          <p className="text-[18px] font-bold uppercase">
            {t('PRICE TBC', 'ЦЕНА УТОЧНЯЕТСЯ')}
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-3 lg:justify-end">
            {product.discountPercent > 0 && (
              <span className="text-[15px] text-neutral-400 line-through">
                {formatPrice(product.price)}
              </span>
            )}

            <span className="text-[22px] font-bold text-white">
              {formatPrice(discountedPrice)}
            </span>

            {product.discountPercent > 0 && (
              <span className="text-[14px] font-bold text-white">
                −{product.discountPercent}%
              </span>
            )}
          </div>
        )}
      </div>

      {/* SINGLE SIZE */}
      {sizes.length === 1 && (
        <p className="mt-5 text-[14px] font-bold uppercase">
          {t("SIZE:", "РАЗМЕР:")} {sizes[0] === "ONE SIZE" ? t("ONE SIZE", "ЕДИНЫЙ") : sizes[0]}
        </p>
      )}

      {/* SIZE SELECTION */}
      {requiresSize && (
        <div className="mt-7">
          <p className="mb-3 text-[14px] font-bold uppercase">
            {t("SELECT SIZE", "ВЫБЕРИТЕ РАЗМЕР")}
          </p>

          <div className="flex flex-wrap gap-2">
            {sizes.map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => handleSelectSize(size)}
                aria-pressed={selectedSize === size}
                className={
                  'min-h-11 min-w-11 cursor-pointer border px-4 py-3 text-[14px] font-bold uppercase transition-colors ' +
                  (selectedSize === size
                    ? 'border-white bg-white text-black'
                    : 'border-neutral-500 bg-black text-white hover:border-white')
                }
              >
                {size}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* PURCHASE BUTTONS */}
      <div className="mt-7 flex flex-col gap-3">
        <button
          type="button"
          onClick={handleAddToBag}
          disabled={!canAddToBag}
          className="min-h-[52px] w-full cursor-pointer bg-white px-5 py-4 text-[17px] font-bold uppercase text-black transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {(product.variants
            ? !product.variants.some(variant => variant.stock > 0)
            : product.inStock === false) ||
          (selectedVariant && selectedVariant.stock <= 0)
            ? 'SOLD OUT'
            : addedToBag
              ? t('ADDED TO BAG ✓', 'ДОБАВЛЕНО ✓')
              : t('ADD TO BAG', 'В КОРЗИНУ')}
        </button>

        <button
          type="button"
          onClick={handleBuyNow}
          disabled={!canAddToBag}
          className="min-h-[52px] w-full cursor-pointer border border-white bg-black px-5 py-4 text-[17px] font-bold uppercase text-white transition-colors hover:bg-white hover:text-black disabled:cursor-not-allowed disabled:opacity-40"
        >
          {(product.variants
            ? !product.variants.some(variant => variant.stock > 0)
            : product.inStock === false) ||
          (selectedVariant && selectedVariant.stock <= 0)
            ? 'SOLD OUT'
            : t("BUY NOW", "КУПИТЬ СЕЙЧАС")}
        </button>
      </div>

      <p className="mt-5 text-center text-[12px] font-bold uppercase tracking-wide text-neutral-400">
        {product.price === null
          ? t('PRICE WILL BE CONFIRMED BEFORE LAUNCH', 'ЦЕНА БУДЕТ ПОДТВЕРЖДЕНА ПЕРЕД СТАРТОМ ПРОДАЖ')
          : t('BUY NOW OPENS YOUR SHOPPING BAG', 'КНОПКА ОТКРЫВАЕТ КОРЗИНУ')}
      </p>
    </section>
  )

  const descriptionSection = (
    <section className="font-['Barlow_Condensed']">
      {/* PRODUCT NAME ON DESKTOP */}
      <h1 className="hidden text-[22px] font-bold uppercase leading-tight lg:block">
        {productName(product, language)}
      </h1>

      <div className="lg:mt-11">
        <p className="text-[17px] font-bold uppercase leading-tight">
{t("A PIECE FOR MOVEMENT. FOR THE CLASS, FOR THE STREET, FOR EVERYWHERE BETWEEN.", "ВЕЩИ ДЛЯ ДВИЖЕНИЯ. ДЛЯ ЗАЛА, ДЛЯ УЛИЦЫ И ВСЕГО МЕЖДУ НИМИ.")}
        </p>

        <p className="mt-6 max-w-[440px] text-[14px] leading-relaxed text-neutral-300 lg:mt-9">
          {language === 'ru' ? 'Создано для сообщества ODD. Подробности и размеры товара будут добавлены после финальной съёмки.' : (product.description ?? 'Designed for the ODD community. Product details and measurements will be added after the final shoot.') }
        </p>
      </div>

      {/* DETAILS / CARE */}
      <div className="mt-9 lg:mt-12">
        <h2 className="mb-3 text-[15px] font-bold uppercase">
          {t("DETAILS / CARE", "ОПИСАНИЕ / УХОД")}
        </h2>

        <ul className="list-disc space-y-1 pl-5 text-[13px] uppercase leading-relaxed">
          {isTshirt ? (
            <>
              <li>{t("COTTON T-SHIRT", "ХЛОПКОВАЯ ФУТБОЛКА")}</li>
              <li>{t("PRINTED GRAPHIC", "ПРИНТ")}</li>
              <li>{t("SIZE GUIDE TO FOLLOW", "ТАБЛИЦА РАЗМЕРОВ БУДЕТ ДОБАВЛЕНА")}</li>
            </>
          ) : isCap ? (
            <>
              <li>{t("ODD CAP", "КЕПКА ODD")}</li>
              <li>{t("ONE SIZE", "ЕДИНЫЙ РАЗМЕР")}</li>
              <li>{t("CARE INSTRUCTIONS TO FOLLOW", "РЕКОМЕНДАЦИИ ПО УХОДУ БУДУТ ДОБАВЛЕНЫ")}</li>
            </>
          ) : (
            <>
              <li>{t("ODD CLOTHES MERCH", "МЕРЧ ODD CLOTHES")}</li>
              <li>{t("PRODUCT DETAILS TO FOLLOW", "ОПИСАНИЕ БУДЕТ ДОБАВЛЕНО")}</li>
              <li>CARE INSTRUCTIONS TO FOLLOW</li>
            </>
          )}
        </ul>
      </div>
    </section>
  )

  const informationSection = (
    <section className="font-['Barlow_Condensed']">
      <div className="border-t border-neutral-600">
        <AnimatedAccordion
          variant="product"
          title={t("SHIPPING + RETURNS", "ДОСТАВКА И ВОЗВРАТ")}
          open={openSection === 'shipping'}
          onToggle={() => toggleSection('shipping')}
        >
          <p>
{t("Delivery options, shipping costs and return conditions will be confirmed before checkout opens.", "Способы доставки, её стоимость и условия возврата будут уточнены до запуска оформления заказов.")}
          </p>

          <Link
            to="/shipping-returns"
            className="mt-4 inline-block font-bold uppercase text-white underline underline-offset-4 transition-colors hover:text-neutral-400"
            onClick={() => window.scrollTo(0, 0)}
          >
            {t("VIEW SHIPPING & RETURNS →", "ДОСТАВКА И ВОЗВРАТ →")}
          </Link>
        </AnimatedAccordion>

        <AnimatedAccordion
          variant="product"
          title={t("SIZE GUIDE", "ТАБЛИЦА РАЗМЕРОВ")}
          open={openSection === 'size'}
          onToggle={() => toggleSection('size')}
        >
          <p>
{t("Size measurements will be added before launch.", "Точные замеры появятся перед запуском продаж.")}
          </p>
        </AnimatedAccordion>
      </div>
    </section>
  )

  return (
    <main className="min-h-[calc(100vh-112px)] overflow-x-clip bg-black text-white">
      <div className="mx-auto max-w-[1440px] px-5 pb-16 pt-5 md:px-9 lg:pb-14 lg:pt-7">
        {/* BACK BUTTON */}
        <button
          type="button"
          onClick={handleBack}
          className="cursor-pointer font-['Barlow_Condensed'] text-xs uppercase text-neutral-400 transition-colors hover:text-white"
        >
          {t("← BACK TO SHOP", "← В КАТАЛОГ")}
        </button>

        {/* MOBILE AND TABLET */}
        <div className="mt-6 flex flex-col gap-9 lg:hidden">
          {imageSection}
          {purchaseSection}
          {descriptionSection}
          {informationSection}
        </div>

        {/* DESKTOP */}
        <div className="mt-10 hidden grid-cols-[1fr_1.65fr_1fr] items-center gap-6 lg:grid">
          {descriptionSection}

          {imageSection}

          <div className="flex flex-col gap-8">
            {purchaseSection}
            {informationSection}
          </div>
        </div>
      </div>
    </main>
  )
}
