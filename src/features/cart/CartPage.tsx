
import { useLanguage, productName } from '../../i18n/LanguageContext'
import { Minus, Plus, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  useCartStore,
  selectCartTotal,
  selectCanCheckout,
} from './store/useCartStore'
import { getDiscountedPriceRub } from '../../utils/pricing'


const formatPrice = (price: number): string =>
  `${new Intl.NumberFormat('ru-RU', {
    maximumFractionDigits: 2,
  }).format(price)} ₽`

export default function CartPage({ catalogError = null }: { catalogError?: string | null }) {
  const { language, t } = useLanguage()
  const items = useCartStore((state) => state.items)
  const catalogReady = useCartStore((state) => state.catalogReady)
  const total = useCartStore(selectCartTotal)
  const canCheckout = useCartStore(selectCanCheckout)

  const updateQuantity = useCartStore(
    (state) => state.updateQuantity
  )

  const removeItem = useCartStore(
    (state) => state.removeItem
  )

  const itemCount = items.reduce(
    (count, item) => count + item.quantity,
    0
  )

  return (
    <main className="min-h-screen w-full overflow-x-clip bg-black font-['Barlow_Condensed'] text-white">
      <div className="mx-auto max-w-6xl px-4 pb-16 pt-5 sm:px-8 sm:pt-10 lg:py-16">
        {/* PAGE TITLE */}
        <header className="border-b border-neutral-700 pb-5 sm:pb-7">
          <h1 className="m-0 text-[43px] font-black uppercase leading-none tracking-tight sm:text-7xl">
            {t("YOUR BAG.", "ВАША КОРЗИНА.")}
          </h1>

          <p className="mt-3 text-[12px] font-bold uppercase tracking-wide text-neutral-400">
            {String(itemCount).padStart(2, '0')} {t('ITEMS', 'ТОВАРОВ')}
          </p>
        </header>

        {catalogError ? (
          <section role="alert" className="py-20 text-center text-sm uppercase">
            {t('COULD NOT CHECK STOCK. PLEASE REFRESH THE PAGE.', 'НЕ УДАЛОСЬ ПРОВЕРИТЬ ОСТАТКИ. ОБНОВИТЕ СТРАНИЦУ.')}
          </section>
        ) : !catalogReady ? (
          <section role="status" className="py-20 text-center text-sm uppercase">
            {t('CHECKING YOUR BAG...', 'ПРОВЕРЯЕМ КОРЗИНУ...')}
          </section>
        ) : items.length === 0 ? (
          /* EMPTY BAG */
          <section className="flex flex-col items-center py-20 text-center sm:py-28">
            <p className="text-[25px] font-black uppercase">
              {t("YOUR BAG IS EMPTY", "КОРЗИНА ПУСТА")}
            </p>

            <p className="mt-3 text-[14px] uppercase text-neutral-400">
              {t("EXPLORE THE ODD COLLECTION.", "ПОСМОТРИТЕ КОЛЛЕКЦИЮ ODD.")}
            </p>

            <Link
              to="/"
              className="mt-8 inline-flex min-h-12 items-center justify-center border border-white px-8 text-[15px] font-bold uppercase text-white transition-colors hover:bg-white hover:text-black"
            >
              {t("CONTINUE SHOPPING", "ПРОДОЛЖИТЬ ПОКУПКИ")}
            </Link>
          </section>
        ) : (
          <div className="mt-3 grid gap-10 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-12">
            {/* PRODUCTS */}
            <section
              aria-label={t("Cart items", "Товары в корзине")}
              className="min-w-0"
            >
              <ul className="divide-y divide-neutral-700">
                {items.map((item) => {
                  const { product, size, quantity } = item
                  const variant = product.variants?.find(
                    (entry) => entry.size === (size ?? null)
                  )
                  const availableStock =
                    variant?.inStock ? variant.stock : 0

                  const productUrl =
                    `/product/${encodeURIComponent(product.id)}`

                  return (
                    <li
                      key={`${product.id}:${size ?? ''}`}
                      className="flex min-w-0 gap-3 py-5 sm:gap-6 sm:py-7"
                    >
                      {/* CLICKABLE PRODUCT IMAGE */}
                      <Link
                        to={productUrl}
                        aria-label={t(`View ${productName(product, language)}`, `Посмотреть ${productName(product, language)}`)}
                        className="block h-[105px] w-[105px] shrink-0 overflow-hidden bg-neutral-200 sm:h-32 sm:w-32"
                      >
                        {product.images[0] ? (
                          <img
                            src={product.images[0]}
                            alt={productName(product, language)}
                            loading="lazy"
                            className="h-full w-full object-contain transition-transform duration-300 hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-xs text-neutral-500">
                            {t("NO IMAGE", "НЕТ ФОТО")}
                          </div>
                        )}
                      </Link>

                      {/* PRODUCT INFO */}
                      <div className="flex min-w-0 flex-1 flex-col">
                        <h2 className="m-0 break-words text-[17px] font-black uppercase leading-tight sm:text-xl">
                          <Link
                            to={productUrl}
                            className="transition-colors hover:text-neutral-400 focus-visible:outline-2 focus-visible:outline-white"
                          >
                            {productName(product, language)}
                          </Link>
                        </h2>

                        <p className="mt-2 text-[12px] font-semibold uppercase text-neutral-400">
                          {size ? `${t('SIZE', 'РАЗМЕР')} ${size === 'ONE SIZE' ? t('ONE SIZE', 'ЕДИНЫЙ РАЗМЕР') : size}` : t('ONE SIZE', 'ЕДИНЫЙ РАЗМЕР')}
                        </p>

                        <div className="mt-2 flex flex-wrap items-center gap-2 text-[16px] font-bold uppercase">
                          {product.price === null ? (
                            <span>{t('PRICE TBC', 'ЦЕНА УТОЧНЯЕТСЯ')}</span>
                          ) : (
                            <>
                              {product.discountPercent > 0 && (
                                <span className="text-neutral-400 line-through">
                                  {formatPrice(product.price * quantity)}
                                </span>
                              )}

                              <span className="text-white">
                                {formatPrice(
                                  (getDiscountedPriceRub(
                                    product.price,
                                    product.discountPercent
                                  ) ?? 0) * quantity
                                )}
                              </span>

                              {product.discountPercent > 0 && (
                                <span className="text-[13px] text-white">
                                  −{product.discountPercent}%
                                </span>
                              )}
                            </>
                          )}
                        </div>

                        {availableStock === 0 && (
                          <p className="mt-3 text-xs font-bold uppercase text-red-400">
                            {t('PRODUCT OR SIZE UNAVAILABLE', 'ТОВАР ИЛИ РАЗМЕР НЕДОСТУПЕН')}
                          </p>
                        )}

                        {availableStock > 0 && quantity >= availableStock && (
                          <p className="mt-3 text-xs uppercase text-neutral-400">
                            {t('MAXIMUM AVAILABLE QUANTITY', 'МАКСИМАЛЬНОЕ ДОСТУПНОЕ КОЛИЧЕСТВО')}
                          </p>
                        )}

                        {/* QUANTITY AND REMOVE */}
                        <div className="mt-3 flex flex-wrap items-center gap-2 sm:mt-5 sm:gap-4">
                          <div className="flex items-center border border-neutral-600">
                            <button
                              type="button"
                              aria-label={t(`Decrease quantity of ${productName(product, language)}`, `Уменьшить количество ${productName(product, language)}`)}
                              onClick={() =>
                                quantity > 1
                                  ? updateQuantity(
                                      product.id,
                                      quantity - 1,
                                      size
                                    )
                                  : removeItem(
                                      product.id,
                                      size
                                    )
                              }
                              className="flex h-10 w-9 items-center justify-center transition-colors hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-white sm:h-11 sm:w-11"
                            >
                              <Minus size={15} />
                            </button>

                            <span className="min-w-6 text-center text-[14px] font-bold">
                              {quantity}
                            </span>

                            <button
                              type="button"
                              aria-label={t(`Increase quantity of ${productName(product, language)}`, `Увеличить количество ${productName(product, language)}`)}
                              onClick={() =>
                                updateQuantity(
                                  product.id,
                                  quantity + 1,
                                  size
                                )
                              }
                              disabled={quantity >= availableStock}
                              className="flex h-10 w-9 items-center justify-center transition-colors hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-white sm:h-11 sm:w-11"
                            >
                              <Plus size={15} />
                            </button>
                          </div>

                          <button
                            type="button"
                            aria-label={t(`Remove ${productName(product, language)}`, `Удалить ${productName(product, language)}`)}
                            onClick={() =>
                              removeItem(product.id, size)
                            }
                            className="flex h-10 w-10 items-center justify-center text-neutral-400 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-white sm:h-11 sm:w-11"
                          >
                            <Trash2 size={18} />
                          </button>
                        </div>
                      </div>
                    </li>
                  )
                })}
              </ul>

              <Link
                to="/"
                className="mt-6 inline-block text-[13px] font-bold uppercase tracking-wide text-neutral-400 underline underline-offset-4 transition-colors hover:text-white"
              >
                {t("← CONTINUE SHOPPING", "← ПРОДОЛЖИТЬ ПОКУПКИ")}
              </Link>
            </section>

            {/* ORDER SUMMARY */}
            <aside className="h-fit border-t border-neutral-600 bg-neutral-950 px-5 py-7 sm:p-7 lg:border-t-0">
              <h2 className="m-0 text-[23px] font-black uppercase">
                {t("YOUR ORDER", "ВАШ ЗАКАЗ")}
              </h2>

              <div className="mt-8 flex items-center justify-between text-[14px] font-bold uppercase">
                <span className="text-neutral-400">
                  {t("ITEMS", "ТОВАРОВ")}
                </span>

                <span>
                  {String(itemCount).padStart(2, '0')}
                </span>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-neutral-600 pt-5 text-[20px] font-black uppercase">
                <span>{t("TOTAL", "ИТОГО")}</span>

                <span>
                  {canCheckout
                    ? formatPrice(total)
                    : t('TBC', 'УТОЧНЯЕТСЯ')}
                </span>
              </div>

              {canCheckout && !catalogError ? (
                <Link
                  to="/checkout"
                  className="mt-8 flex min-h-[52px] w-full items-center justify-center bg-white px-4 py-4 text-base font-black uppercase text-black hover:bg-neutral-300"
                >
                  {t('PROCEED TO CHECKOUT', 'ПЕРЕЙТИ К ОФОРМЛЕНИЮ')}
                </Link>
              ) : (
                <button
                  type="button"
                  disabled
                  className="mt-8 min-h-[52px] w-full bg-white px-4 py-4 text-base font-black uppercase text-black opacity-50"
                >
                  {t('CHECKOUT UNAVAILABLE', 'ОФОРМЛЕНИЕ НЕДОСТУПНО')}
                </button>
              )}

              <p className="mt-5 text-[12px] uppercase leading-relaxed text-neutral-400">
                {canCheckout
                  ? t('SHIPPING IS CALCULATED AT CHECKOUT. DISCOUNT IS INCLUDED.', 'СКИДКА УЖЕ УЧТЕНА. ДОСТАВКА РАССЧИТЫВАЕТСЯ ПРИ ОФОРМЛЕНИИ.')
                  : t('SOME ITEMS ARE UNAVAILABLE.', 'НЕКОТОРЫЕ ТОВАРЫ НЕДОСТУПНЫ.')}
              </p>
            </aside>
          </div>
        )}
      </div>
    </main>
  )
}
