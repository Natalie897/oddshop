import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useLanguage, productName } from '../../i18n/LanguageContext'
import { selectCanCheckout, selectCartTotal, useCartStore } from '../cart/store/useCartStore'

const money = (value: number) => `${new Intl.NumberFormat('ru-RU').format(value)} ₽`

export default function CheckoutPage() {
  const { language, t } = useLanguage()
  const items = useCartStore((state) => state.items)
  const subtotal = useCartStore(selectCartTotal)
  const pricesConfirmed = useCartStore(selectCanCheckout)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [city, setCity] = useState('')
  const [delivery, setDelivery] = useState('')
  const [accepted, setAccepted] = useState(false)

  const label = "mb-2 block text-xs font-bold uppercase tracking-wider text-neutral-300"
  const input = "min-h-12 w-full border border-neutral-600 bg-black px-4 py-3 text-base text-white outline-none transition-colors placeholder:text-neutral-600 focus:border-white"
  const sectionTitle = "mb-6 text-xl font-black uppercase tracking-wide sm:text-2xl"

  return (
    <main className="min-h-screen bg-black px-4 pb-20 pt-8 font-['Barlow_Condensed'] text-white sm:px-7 lg:pt-12">
      <div className="mx-auto max-w-6xl">
        <Link to="/cart" className="text-xs font-bold uppercase text-neutral-400 underline-offset-4 hover:text-white hover:underline">
          {t('← BACK TO BAG', '← НАЗАД В КОРЗИНУ')}
        </Link>
        <div className="mt-7 border-b border-neutral-700 pb-8">
          <h1 className="text-[46px] font-black uppercase leading-none tracking-tight sm:text-7xl">
            {t('CHECKOUT.', 'ОФОРМЛЕНИЕ.')}
          </h1>
          <p className="mt-4 max-w-2xl text-sm uppercase leading-relaxed text-neutral-400">
            {t('PREVIEW ONLY. ORDERS AND PAYMENTS ARE NOT AVAILABLE YET.', 'ДЕМОНСТРАЦИЯ. ЗАКАЗЫ И ОПЛАТА ПОКА НЕДОСТУПНЫ.')}
          </p>
        </div>

        {items.length === 0 ? (
          <section className="py-20 text-center">
            <h2 className="text-2xl font-black uppercase">{t('YOUR BAG IS EMPTY', 'ВАША КОРЗИНА ПУСТА')}</h2>
            <Link to="/" className="mt-7 inline-flex min-h-12 items-center border border-white px-7 font-bold uppercase hover:bg-white hover:text-black">
              {t('EXPLORE PRODUCTS', 'СМОТРЕТЬ ТОВАРЫ')}
            </Link>
          </section>
        ) : (
          <div className="mt-10 grid gap-12 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-14">
            <div className="min-w-0 space-y-12">
              <section aria-labelledby="checkout-contact">
                <h2 id="checkout-contact" className={sectionTitle}>{t('01 / CONTACT DETAILS', '01 / КОНТАКТНЫЕ ДАННЫЕ')}</h2>
                <div className="grid gap-5 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className={label} htmlFor="checkout-name">{t('FULL NAME', 'ИМЯ И ФАМИЛИЯ')}</label>
                    <input id="checkout-name" className={input} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder={t('YOUR NAME', 'ВАШЕ ИМЯ')} />
                  </div>
                  <div>
                    <label className={label} htmlFor="checkout-phone">{t('PHONE', 'ТЕЛЕФОН')}</label>
                    <input id="checkout-phone" className={input} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" placeholder="+7" />
                  </div>
                  <div>
                    <label className={label} htmlFor="checkout-email">EMAIL</label>
                    <input id="checkout-email" className={input} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="name@example.com" />
                  </div>
                </div>
              </section>

              <section className="border-t border-neutral-700 pt-9" aria-labelledby="checkout-delivery">
                <h2 id="checkout-delivery" className={sectionTitle}>{t('02 / DELIVERY', '02 / ДОСТАВКА')}</h2>
                <p className="mb-5 text-sm leading-relaxed text-neutral-400">
                  {t('DELIVERY PARTNERS, TERMS AND PRICES WILL BE ANNOUNCED BEFORE CHECKOUT GOES LIVE.', 'СЛУЖБЫ ДОСТАВКИ, СРОКИ И ТАРИФЫ ПОЯВЯТСЯ ДО ЗАПУСКА ЗАКАЗОВ.')}
                </p>
                <label className={label} htmlFor="checkout-city">{t('CITY', 'ГОРОД')}</label>
                <input id="checkout-city" className={input} value={city} onChange={(e) => setCity(e.target.value)} autoComplete="address-level2" placeholder={t('YOUR CITY', 'ВАШ ГОРОД')} />
                <label className={`${label} mt-6`} htmlFor="checkout-method">{t('DELIVERY METHOD', 'СПОСОБ ДОСТАВКИ')}</label>
                <select id="checkout-method" className={input} value={delivery} onChange={(e) => setDelivery(e.target.value)}>
                  <option value="">{t('NOT AVAILABLE YET', 'ПОКА НЕ ДОСТУПНО')}</option>
                </select>
              </section>

              <section className="border-t border-neutral-700 pt-9" aria-labelledby="checkout-agreement">
                <h2 id="checkout-agreement" className={sectionTitle}>{t('03 / AGREEMENTS', '03 / СОГЛАСИЯ')}</h2>
                <label className="flex cursor-pointer items-start gap-3 text-sm leading-6 text-neutral-300">
                  <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-white" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
                  <span>
                    {t('I HAVE READ THE ', 'Я ОЗНАКОМИЛСЯ(-АСЬ) С ')}
                    <Link to="/offer" className="underline underline-offset-4 hover:text-white">{t('PUBLIC OFFER', 'ПУБЛИЧНОЙ ОФЕРТОЙ')}</Link>
                    {t(' AND ', ' И ')}
                    <Link to="/privacy" className="underline underline-offset-4 hover:text-white">{t('PRIVACY POLICY', 'ПОЛИТИКОЙ КОНФИДЕНЦИАЛЬНОСТИ')}</Link>.
                  </span>
                </label>
                <p className="mt-4 text-xs leading-5 text-neutral-500">
                  {t('THIS DEMO DOES NOT SEND OR SAVE YOUR CONTACT DETAILS. NO ORDER IS PLACED.', 'ЭТА ДЕМОФОРМА НЕ ОТПРАВЛЯЕТ И НЕ СОХРАНЯЕТ КОНТАКТНЫЕ ДАННЫЕ. ЗАКАЗ НЕ СОЗДАЁТСЯ.')}
                </p>
              </section>
            </div>

            <aside className="h-fit border border-neutral-700 bg-neutral-950 p-5 sm:p-7" aria-label={t('Order summary', 'Состав заказа')}>
              <h2 className="text-2xl font-black uppercase">{t('YOUR ORDER', 'ВАШ ЗАКАЗ')}</h2>
              <ul className="mt-7 divide-y divide-neutral-800 border-y border-neutral-800">
                {items.map(({ product, size, quantity }) => (
                  <li key={`${product.id}:${size ?? ''}`} className="flex gap-4 py-5">
                    {product.images[0] && <img src={product.images[0]} alt="" className="h-20 w-20 shrink-0 bg-white object-contain" />}
                    <div className="min-w-0 flex-1">
                      <Link to={`/product/${encodeURIComponent(product.id)}`} className="text-sm font-bold uppercase hover:underline">{productName(product, language)}</Link>
                      <p className="mt-1 text-xs uppercase text-neutral-400">{t('QTY', 'КОЛ-ВО')}: {quantity}{size ? ` · ${size === 'ONE SIZE' ? t('ONE SIZE', 'ЕДИНЫЙ') : size}` : ''}</p>
                      <p className="mt-2 text-sm font-bold">{product.price === null ? t('PRICE TBC', 'ЦЕНА УТОЧНЯЕТСЯ') : money(product.price * quantity)}</p>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="mt-6 space-y-4 text-sm font-bold uppercase">
                <div className="flex justify-between gap-4"><span className="text-neutral-400">{t('SUBTOTAL', 'ТОВАРЫ')}</span><span>{pricesConfirmed ? money(subtotal) : t('TBC', 'УТОЧНЯЕТСЯ')}</span></div>
                <div className="flex justify-between gap-4"><span className="text-neutral-400">{t('DELIVERY', 'ДОСТАВКА')}</span><span>{t('NOT CALCULATED', 'НЕ РАССЧИТАНА')}</span></div>
                <div className="flex justify-between gap-4 border-t border-neutral-700 pt-5 text-lg"><span>{t('TOTAL', 'ИТОГО')}</span><span>{t('PENDING DELIVERY', 'ПОСЛЕ РАСЧЁТА')}</span></div>
              </div>
              <button type="button" disabled className="mt-8 min-h-14 w-full cursor-not-allowed bg-white px-4 text-base font-black uppercase text-black opacity-50">
                {t('PAY & PLACE ORDER — COMING SOON', 'ОПЛАТИТЬ ЗАКАЗ — СКОРО')}
              </button>
              <p className="mt-4 text-center text-xs uppercase leading-5 text-neutral-400">
                {t('CHECKOUT WILL OPEN AFTER SELLER REGISTRATION, DELIVERY AND PAYMENT SETUP.', 'ОФОРМЛЕНИЕ ОТКРОЕТСЯ ПОСЛЕ РЕГИСТРАЦИИ ИП И ПОДКЛЮЧЕНИЯ ОПЛАТЫ И ДОСТАВКИ.')}
              </p>
            </aside>
          </div>
        )}
      </div>
    </main>
  )
}
