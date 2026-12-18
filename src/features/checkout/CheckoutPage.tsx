import { useLanguage, productName } from '../../i18n/LanguageContext'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  selectCanCheckout,
  useCartStore,
} from '../cart/store/useCartStore'
import {
  createOrder,
  fetchOrderQuote,
  OrderApiError,
} from './api/orders'
import type {
  CheckoutItem,
  CreatedOrder,
  CreateOrderRequest,
  DeliveryMethod,
  OrderQuote,
} from './api/orders'

import OrderRequestSuccess from './OrderRequestSuccess'
import { createOrderRequest } from './api/orderRequests'
import type {
  CreatedOrderRequest,
  CreateOrderRequestPayload,
} from './api/orderRequests'
import type { TelegramRequestLine } from './telegram'
import { getDiscountedPriceRub } from '../../utils/pricing'

const INTENT_STORAGE_KEY = 'odd-checkout-intent-v1'
const RECEIPT_STORAGE_KEY = 'odd-checkout-receipt-v1'
const TELEGRAM_RECEIPT_KEY = 'odd-telegram-request-receipt-v1'
const TELEGRAM_INTENT_KEY = 'odd-telegram-request-intent-v1'

const TELEGRAM_CHECKOUT_ENABLED =
  import.meta.env.VITE_TELEGRAM_CHECKOUT_ENABLED === 'true'

type StoredIntent = {
  fingerprint: string
  request: CreateOrderRequest
}

type StoredReceipt = {
  order: CreatedOrder
}

type StoredTelegramReceipt = CreatedOrderRequest & {
  items: TelegramRequestLine[]
}

type StoredTelegramIntent = {
  fingerprint: string
  request: CreateOrderRequestPayload
}

const formatRub = (kopecks: number): string =>
  `${new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(kopecks / 100)} ₽`

function readIntent(): StoredIntent | null {
  try {
    const raw = sessionStorage.getItem(INTENT_STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (
      parsed &&
      typeof parsed === 'object' &&
      'fingerprint' in parsed &&
      typeof parsed.fingerprint === 'string' &&
      'request' in parsed &&
      parsed.request &&
      typeof parsed.request === 'object' &&
      'idempotencyKey' in parsed.request &&
      typeof parsed.request.idempotencyKey === 'string'
    ) {
      return parsed as StoredIntent
    }
  } catch {
    // Storage can be disabled. Submission checks this separately.
  }
  return null
}

function readReceipt(): CreatedOrder | null {
  try {
    const raw = sessionStorage.getItem(RECEIPT_STORAGE_KEY)
    if (!raw) return null
    const value: unknown = JSON.parse(raw)
    if (
      value &&
      typeof value === 'object' &&
      'order' in value &&
      value.order &&
      typeof value.order === 'object' &&
      'id' in value.order &&
      typeof value.order.id === 'string'
    ) {
      return (value as StoredReceipt).order
    }
  } catch {
    // Ignore unavailable/corrupted receipt cache.
  }
  return null
}


function readTelegramReceipt(): StoredTelegramReceipt | null {
  try {
    const raw = sessionStorage.getItem(TELEGRAM_RECEIPT_KEY)
    if (!raw) return null

    const data: unknown = JSON.parse(raw)

    if (!data || typeof data !== 'object') {
      return null
    }

    if (
      !('id' in data) ||
      typeof data.id !== 'string' ||
      !('requestNumber' in data) ||
      typeof data.requestNumber !== 'number' ||
      !Number.isSafeInteger(data.requestNumber) ||
      data.requestNumber <= 0 ||
      !('status' in data) ||
      typeof data.status !== 'string' ||
      !('totalKop' in data) ||
      typeof data.totalKop !== 'number' ||
      !Number.isSafeInteger(data.totalKop) ||
      data.totalKop < 0 ||
      !('items' in data) ||
      !Array.isArray(data.items) ||
      !data.items.every(
        (item: unknown) =>
          item !== null &&
          typeof item === 'object' &&
          'name' in item &&
          typeof item.name === 'string' &&
          'size' in item &&
          (item.size === null || typeof item.size === 'string') &&
          'quantity' in item &&
          typeof item.quantity === 'number' &&
          Number.isSafeInteger(item.quantity) &&
          item.quantity > 0,
      )
    ) {
      return null
    }

    return data as StoredTelegramReceipt
  } catch {
    return null
  }
}


function readTelegramIntent(): StoredTelegramIntent | null {
  try {
    const raw = sessionStorage.getItem(TELEGRAM_INTENT_KEY)
    if (!raw) return null

    const data: unknown = JSON.parse(raw)

    if (
      data &&
      typeof data === 'object' &&
      'fingerprint' in data &&
      typeof data.fingerprint === 'string' &&
      'request' in data &&
      data.request &&
      typeof data.request === 'object' &&
      'idempotencyKey' in data.request &&
      typeof data.request.idempotencyKey === 'string'
    ) {
      return data as StoredTelegramIntent
    }
  } catch {
    // Storage may be unavailable.
  }

  return null
}


function fingerprintFor(
  lines: CheckoutItem[],
  deliveryMethod: DeliveryMethod,
): string {
  return JSON.stringify({
    deliveryMethod,
    items: [...lines].sort((a, b) =>
      a.variantId.localeCompare(b.variantId) ||
      a.productId.localeCompare(b.productId),
    ),
  })
}

function messageFor(error: unknown): string {
  if (error instanceof OrderApiError) {
    if (error.status === 409) {
      return `${error.message}. Check stock or retry with the same order details.`
    }
    if (error.status === 422) {
      return `${error.message}. Please review your bag.`
    }
    return `Server error (${error.status}): ${error.message}`
  }
  return 'Could not confirm the response. The order may have been created. Retry without changing the bag; the same key will be reused.'
}

export default function CheckoutPage({
  catalogError = null,
}: {
  catalogError?: string | null
}) {
  const { language, t } = useLanguage()
  const items = useCartStore((state) => state.items)
  const catalogReady = useCartStore((state) => state.catalogReady)
  const canCheckout = useCartStore(selectCanCheckout)
  const clearCart = useCartStore((state) => state.clearCart)

  const [deliveryMethod, setDeliveryMethod] =
    useState<DeliveryMethod>('cdek')
  const [customerName, setCustomerName] = useState('')
  const [deliveryCity, setDeliveryCity] = useState('')
  const [quoteState, setQuoteState] = useState<{
    fingerprint: string
    value: OrderQuote
  } | null>(null)
  const [loadingQuote, setLoadingQuote] = useState(false)
  const [quoteError, setQuoteError] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const submittingRef = useRef(false)
  const [intent, setIntent] = useState<StoredIntent | null>(readIntent)
  const [receipt, setReceipt] = useState<CreatedOrder | null>(readReceipt)
  const [telegramReceipt, setTelegramReceipt] =
  useState<StoredTelegramReceipt | null>(readTelegramReceipt)
  const [telegramIntent, setTelegramIntent] =
  useState<StoredTelegramIntent | null>(readTelegramIntent)

  const orderLines = useMemo(() => items.flatMap((item) => {
    const variant = item.product.variants?.find(
      (entry) => entry.size === (item.size ?? null),
    )
    if (!variant) return []
    return [{
      productId: item.product.id,
      variantId: variant.id,
      quantity: item.quantity,
    }]
  }), [items])

  const fingerprint = useMemo(
    () => fingerprintFor(orderLines, deliveryMethod),
    [orderLines, deliveryMethod],
  )

  const telegramFingerprint = useMemo(
    () =>
      JSON.stringify({
        cart: fingerprint,
        customerName: customerName.trim(),
        deliveryCity: deliveryCity.trim(),
      }),
    [fingerprint, customerName, deliveryCity],
  )

  const previousTelegramAttemptChanged =
    telegramIntent !== null &&
    telegramIntent.fingerprint !== telegramFingerprint

  const payloadValid =
    catalogReady &&
    !catalogError &&
    canCheckout &&
    orderLines.length === items.length &&
    orderLines.length > 0

  // Show the saved receipt after a successful reservation, including after reload.
  // When there are new cart items, allow creating a new checkout instead.
  const showReceipt =
    !TELEGRAM_CHECKOUT_ENABLED &&
    receipt !== null &&
    catalogReady &&
    items.length === 0

  const showTelegramReceipt =
    TELEGRAM_CHECKOUT_ENABLED &&
    telegramReceipt !== null &&
    items.length === 0
  const previousAttemptChanged =
    intent !== null && intent.fingerprint !== fingerprint
  const displayedQuote =
    quoteState?.fingerprint === fingerprint ? quoteState.value : null

  useEffect(() => {
    if (!payloadValid || showReceipt || showTelegramReceipt) {
      return
    }

    const controller = new AbortController()
    let active = true
    setLoadingQuote(true)
    setQuoteError(null)

    void fetchOrderQuote({ items: orderLines, deliveryMethod }, controller.signal)
      .then((result) => {
        if (active) setQuoteState({ fingerprint, value: result })
      })
      .catch((error: unknown) => {
        if (active && !controller.signal.aborted) {
          setQuoteError(messageFor(error))
        }
      })
      .finally(() => {
        if (active) setLoadingQuote(false)
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [fingerprint, payloadValid, showReceipt, showTelegramReceipt, deliveryMethod, orderLines])

  async function submitOrder() {
    if (
      submittingRef.current || !payloadValid || !displayedQuote ||
      loadingQuote || quoteError || previousAttemptChanged
    ) return

    setSubmitError(null)
    submittingRef.current = true
    setSubmitting(true)

    try {
      let current = intent
      if (!current) {
        const key = window.crypto.randomUUID()
        const request: CreateOrderRequest = {
          idempotencyKey: key,
          items: orderLines,
          deliveryMethod,
        }
        current = { fingerprint, request }
        // Persist BEFORE sending: network failure must not cause a new key.
        sessionStorage.setItem(INTENT_STORAGE_KEY, JSON.stringify(current))
        setIntent(current)
      }

      const result = await createOrder(current.request)
      // A server-confirmed order stays successful even if browser storage fails.
      setReceipt(result)
      clearCart()
      try {
        sessionStorage.setItem(
          RECEIPT_STORAGE_KEY,
          JSON.stringify({ order: result } satisfies StoredReceipt),
        )
        sessionStorage.removeItem(INTENT_STORAGE_KEY)
      } catch {
        // The confirmation is still available in this page's state.
      }
      setIntent(null)
    } catch (error) {
      setSubmitError(messageFor(error))
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }


async function submitTelegramRequest() {
  if (
    !TELEGRAM_CHECKOUT_ENABLED ||
    submittingRef.current ||
    !payloadValid ||
    !displayedQuote ||
    loadingQuote ||
    quoteError ||
    previousTelegramAttemptChanged
  ) {
    return
  }

  submittingRef.current = true
  setSubmitting(true)
  setSubmitError(null)

  try {
    let current = telegramIntent

    if (!current) {
      const request: CreateOrderRequestPayload = {
        idempotencyKey: window.crypto.randomUUID(),
        items: orderLines,
        deliveryMethod,
        ...(customerName.trim()
          ? { customerName: customerName.trim() }
          : {}),
        ...(deliveryCity.trim()
          ? { deliveryCity: deliveryCity.trim() }
          : {}),
      }

      current = {
        fingerprint: telegramFingerprint,
        request,
      }

      // Сначала сохраняем ключ, затем отправляем запрос.
      // Если сохранение не удалось, запрос не отправляем.
      sessionStorage.setItem(
        TELEGRAM_INTENT_KEY,
        JSON.stringify(current),
      )

      setTelegramIntent(current)
    }

    const result = await createOrderRequest(current.request)

    // Проверяем критичные поля ответа перед очисткой корзины.
    if (
      !result ||
      typeof result.id !== 'string' ||
      !Number.isSafeInteger(result.requestNumber) ||
      result.requestNumber <= 0 ||
      typeof result.status !== 'string' ||
      !Number.isSafeInteger(result.totalKop) ||
      !Array.isArray(result.items) ||
      !result.items.every(
        (item) =>
          typeof item.name === 'string' &&
          (item.size === null || typeof item.size === 'string') &&
          Number.isSafeInteger(item.quantity) &&
          item.quantity > 0,
      )
    ) {
      throw new Error('Invalid order request response')
    }

    const savedReceipt: StoredTelegramReceipt = {
      ...result,
      items: result.items,
    }

    // Сохраняем подтверждённую заявку до очистки корзины.
    sessionStorage.setItem(
      TELEGRAM_RECEIPT_KEY,
      JSON.stringify(savedReceipt),
    )

    setTelegramReceipt(savedReceipt)
    clearCart()

    try {
      sessionStorage.removeItem(TELEGRAM_INTENT_KEY)
    } catch {
      // Заявка уже создана и сохранена.
    }

    setTelegramIntent(null)
  } catch (error) {
    if (error instanceof OrderApiError) {
      setSubmitError(
        `Request failed (${error.status}): ${error.message}`,
      )
    } else {
      setSubmitError(
        'Could not confirm the request. It may have been saved. ' +
        'Retry without changing the details to reuse the same request key.',
      )
    }
  } finally {
    submittingRef.current = false
    setSubmitting(false)
  }
}


  function discardPreviousAttempt() {
    if (submittingRef.current) return
    try {
      sessionStorage.removeItem(INTENT_STORAGE_KEY)
      setIntent(null)
      setSubmitError(null)
    } catch {
      setSubmitError('Cannot clear the saved attempt in this browser.')
    }
  }

  return (
    <main className="min-h-screen bg-black font-['Barlow_Condensed'] text-white">
      <div className="mx-auto max-w-5xl px-4 pb-20 pt-6 sm:px-8 sm:pt-12">
        {!showTelegramReceipt && (<>
<Link
          to="/cart"
          className="text-sm font-bold uppercase text-neutral-400 underline underline-offset-4 hover:text-white"
        >
          {t('BACK TO BAG', 'НАЗАД В КОРЗИНУ')}
        </Link>

        <header className="mt-8 border-b border-neutral-700 pb-6">
          <h1 className="text-[46px] font-black uppercase leading-none sm:text-7xl">
            {showReceipt ? t('ORDER RESERVED.', 'ЗАКАЗ ЗАРЕЗЕРВИРОВАН.') : t('CHECKOUT.', 'ОФОРМЛЕНИЕ ЗАКАЗА.')}
          </h1>
          <p className="mt-3 text-sm uppercase text-neutral-400">
            {showReceipt
              ? t('Your reservation was saved.', 'Ваш резерв сохранён.')
              : TELEGRAM_CHECKOUT_ENABLED ? t('Confirm your order with our seller in Telegram.', 'Подтвердите заказ с продавцом в Telegram.') : t('Test reservation only.', 'Тестовое резервирование.')}
          </p>
        </header>
</>)}

        {showTelegramReceipt && telegramReceipt ? (
          <OrderRequestSuccess
            requestNumber={telegramReceipt.requestNumber}
            estimatedTotalKop={telegramReceipt.totalKop}
            items={telegramReceipt.items}
          />
        ) : showReceipt && receipt ? (
          <section aria-label="Order confirmation" className="mt-10 max-w-2xl space-y-5">
            <p className="text-xl font-black uppercase">{t('RESERVATION CREATED', 'РЕЗЕРВ СОЗДАН')}</p>
            <dl className="space-y-4 border border-neutral-700 p-6 text-sm sm:p-8">
              <div>
                <dt className="uppercase text-neutral-400">{t('ORDER ID', 'НОМЕР ЗАКАЗА')}</dt>
                <dd className="mt-1 break-all font-bold">{receipt.id}</dd>
              </div>
              <div>
                <dt className="uppercase text-neutral-400">{t('STATUS', 'СТАТУС')}</dt>
                <dd className="mt-1 font-bold uppercase">{receipt.status}</dd>
              </div>
              <div>
                <dt className="uppercase text-neutral-400">{t('TOTAL', 'ИТОГО')}</dt>
                <dd className="mt-1 text-2xl font-black">{formatRub(receipt.totalKop)}</dd>
              </div>
              <div>
                <dt className="uppercase text-neutral-400">{t('RESERVATION EXPIRES', 'РЕЗЕРВ ДЕЙСТВУЕТ ДО')}</dt>
                <dd className="mt-1 font-bold">
                  {new Date(receipt.expiresAt).toLocaleString('ru-RU')}
                </dd>
              </div>
            </dl>
            <p className="text-sm uppercase leading-relaxed text-amber-300">
              Payment is not connected. This is not a paid or confirmed delivery order.
              The unpaid reservation can expire automatically.
            </p>
            <Link
              to="/"
              className="inline-flex min-h-12 items-center justify-center bg-white px-7 text-sm font-black uppercase text-black"
            >
              {t('CONTINUE SHOPPING', 'ПРОДОЛЖИТЬ ПОКУПКИ')}
            </Link>
          </section>
        ) : !catalogReady ? (
          <p role="status" className="py-16 text-sm uppercase">{t('CHECKING PRODUCTS...', 'ПРОВЕРЯЕМ ТОВАРЫ...')}</p>
        ) : catalogError ? (
          <p role="alert" className="py-16 text-sm uppercase text-red-300">
            Could not load the catalog. Please refresh before checkout.
          </p>
        ) : !payloadValid ? (
          <section className="py-16">
            <p role="alert" className="text-sm uppercase">
              Your bag is empty or some items are unavailable. Review your bag.
            </p>
            <Link to="/cart" className="mt-6 inline-block font-bold uppercase underline">
              {t('REVIEW BAG', 'ПРОВЕРИТЬ КОРЗИНУ')}
            </Link>
          </section>
        ) : (
          <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_360px]">
            <section>
              <h2 className="text-2xl font-black uppercase">
                {t('CONTACT DETAILS', 'КОНТАКТНЫЕ ДАННЫЕ')}
              </h2>

              <p className="mt-2 text-sm uppercase text-neutral-400">
                {t('We will discuss your order in Telegram. These details are optional.', 'Детали заказа обсудим в Telegram. Заполнение этих полей необязательно.')}
              </p>

              <div className="mt-6 grid gap-5">
                <label className="block">
                  <span className="text-sm font-bold uppercase">
                    {t('YOUR NAME (OPTIONAL)', 'ВАШЕ ИМЯ (НЕОБЯЗАТЕЛЬНО)')}
                  </span>

                  <input
                    type="text"
                    autoComplete="name"
                    maxLength={200}
                    value={customerName}
                    onChange={(event) => setCustomerName(event.target.value)}
                    disabled={submitting}
                    placeholder={t('YOUR NAME', 'ВАШЕ ИМЯ')}
                    className="mt-2 min-h-12 w-full border border-neutral-600 bg-black px-4 text-white outline-none focus:border-white"
                  />
                </label>

                <label className="block">
                  <span className="text-sm font-bold uppercase">
                    {t('YOUR CITY (OPTIONAL)', 'ВАШ ГОРОД (НЕОБЯЗАТЕЛЬНО)')}
                  </span>

                  <input
                    type="text"
                    autoComplete="address-level2"
                    maxLength={120}
                    value={deliveryCity}
                    onChange={(event) => setDeliveryCity(event.target.value)}
                    disabled={submitting}
                    placeholder={t('YOUR CITY', 'ВАШ ГОРОД')}
                    className="mt-2 min-h-12 w-full border border-neutral-600 bg-black px-4 text-white outline-none focus:border-white"
                  />
                </label>
              </div>

              <h2 className="mt-10 text-2xl font-black uppercase">
                {t('DELIVERY METHOD', 'СПОСОБ ДОСТАВКИ')}
              </h2>
              <p className="mt-2 text-sm uppercase text-neutral-400">
                {t('Delivery details will be agreed with the seller.', 'Адрес и детали доставки согласуем с продавцом.')}
              </p>
              <fieldset disabled={submitting} className="mt-6 grid gap-3 sm:grid-cols-2">
                {([
                  { value: 'cdek', name: t('CDEK', 'СДЭК') },
                  { value: 'yandex', name: t('YANDEX DELIVERY', 'ЯНДЕКС ДОСТАВКА') },
                ] as const).map((option) => (
                  <label
                    key={option.value}
                    className={
                      'flex min-h-16 cursor-pointer items-center gap-3 border p-4 text-lg font-bold uppercase ' +
                      (deliveryMethod === option.value
                        ? 'border-white bg-neutral-800'
                        : 'border-neutral-600')
                    }
                  >
                    <input
                      type="radio"
                      name="delivery"
                      value={option.value}
                      checked={deliveryMethod === option.value}
                      onChange={() => {
                        setDeliveryMethod(option.value)
                        setSubmitError(null)
                      }}
                      className="accent-white"
                    />
                    {option.name}
                  </label>
                ))}
              </fieldset>

              <h2 className="mt-10 text-2xl font-black uppercase">{t('YOUR ITEMS', 'ВАШИ ТОВАРЫ')}</h2>
              <ul className="mt-5 divide-y divide-neutral-700 border-y border-neutral-700">
                {items.map((item) => (
                  <li
                    key={`${item.product.id}:${item.size ?? ''}`}
                    className="flex justify-between gap-5 py-4"
                  >
                    <div className="min-w-0">
                      <p className="break-words text-base font-black uppercase">
                        {productName(item.product, language)}
                      </p>
                      <p className="text-sm uppercase text-neutral-400">
                        {!item.size || item.size === 'ONE SIZE' ? t('ONE SIZE', 'ЕДИНЫЙ РАЗМЕР') : item.size} · {t('QTY', 'КОЛ-ВО')} {item.quantity}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      {item.product.discountPercent > 0 && (
                        <span className="text-neutral-400 line-through">
                          {item.product.price === null
                            ? null
                            : formatRub(item.product.price * item.quantity * 100)}
                        </span>
                      )}

                      <span className="font-bold text-white">
                        {formatRub(
                          Math.round(
                            (getDiscountedPriceRub(
                              item.product.price,
                              item.product.discountPercent
                            ) ?? 0) * item.quantity * 100
                          )
                        )}
                      </span>

                      {item.product.price !== null && item.product.discountPercent > 0 && (
                        <span className="text-[12px] text-neutral-300">
                          −{item.product.discountPercent}%
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <aside className="h-fit border-t border-neutral-600 bg-neutral-950 p-6 lg:border-t-0">
              <h2 className="text-2xl font-black uppercase">{t('ORDER SUMMARY', 'ВАШ ЗАКАЗ')}</h2>
              {loadingQuote && <p role="status" className="mt-6 text-sm">{t('UPDATING TOTAL...', 'РАССЧИТЫВАЕМ СТОИМОСТЬ...')}</p>}
              {quoteError && (
                <p role="alert" className="mt-5 text-sm text-red-300">{quoteError}</p>
              )}
              {displayedQuote && !quoteError && (
                <dl className="mt-6 space-y-4 text-base font-bold uppercase">
                  <div className="flex justify-between gap-4">
                    <dt className="text-neutral-400">{t('ITEMS', 'ТОВАРЫ')}</dt>
                    <dd>{formatRub(displayedQuote.subtotalKop)}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt>
                      {displayedQuote.discountPercent === null
                        ? t('DISCOUNT', 'СКИДКА')
                        : `${t('DISCOUNT', 'СКИДКА')} (${displayedQuote.discountPercent}%)`}
                    </dt>
                    <dd>-{formatRub(displayedQuote.discountTotalKop)}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-neutral-400">{t('SHIPPING', 'ДОСТАВКА')}</dt>
                    <dd>{formatRub(displayedQuote.deliveryPriceKop)}</dd>
                  </div>
                  <div className="flex justify-between gap-4 border-t border-neutral-600 pt-4 text-xl font-black">
                    <dt>{t('TOTAL', 'ИТОГО')}</dt>
                    <dd>{formatRub(displayedQuote.totalKop)}</dd>
                  </div>
                </dl>
              )}

              {previousAttemptChanged && (
                <div role="alert" className="mt-6 border border-amber-400 p-4 text-sm">
                  <p>
                    {t('A previous order may already have reserved items. Check it before starting a new order.', 'В предыдущем заказе товары уже могли быть зарезервированы. Проверьте его перед оформлением нового заказа.')}
                  </p>
                  <button
                    type="button"
                    onClick={discardPreviousAttempt}
                    className="mt-4 font-black uppercase underline underline-offset-4"
                  >
                    {t('DISCARD PREVIOUS ATTEMPT AND START NEW', 'ОФОРМИТЬ НОВЫЙ ЗАКАЗ')}
                  </button>
                </div>
              )}

              {TELEGRAM_CHECKOUT_ENABLED && previousTelegramAttemptChanged && (
                <div
                  role="alert"
                  className="mt-6 border border-amber-400 p-4 text-sm"
                >
                  <p>
                    {t('A previous order may already have been saved. Check it before starting a new order.', 'Предыдущий заказ уже мог быть сохранён. Проверьте его перед оформлением нового заказа.')}
                  </p>

                  <button
                    type="button"
                    onClick={() => {
                      if (submittingRef.current) return

                      try {
                        sessionStorage.removeItem(TELEGRAM_INTENT_KEY)
                        setTelegramIntent(null)
                        setSubmitError(null)
                      } catch {
                        setSubmitError(t('Could not clear the previous attempt.', 'Не удалось сбросить предыдущую попытку оформления.'))
                      }
                    }}
                    className="mt-4 font-black uppercase underline underline-offset-4"
                  >
                    {t('START A NEW ORDER', 'ОФОРМИТЬ НОВЫЙ ЗАКАЗ')}
                  </button>
                </div>
              )}

              {submitError && (
                <p role="alert" className="mt-5 text-sm text-red-300">
                  {submitError}
                </p>
              )}

              <div className="mt-6 space-y-3 text-sm leading-relaxed text-neutral-300">
                <p>
                  {t(
                    'Before placing your order, please review our legal documents.',
                    'Перед оформлением заказа ознакомьтесь с нашими документами.'
                  )}
                </p>
                <div className="flex flex-col items-start gap-2">
                  <Link
                    to="/privacy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline underline-offset-4 hover:text-white"
                  >
                    {t('Privacy policy', 'Политика конфиденциальности')}
                  </Link>
                  <Link
                    to="/offer"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline underline-offset-4 hover:text-white"
                  >
                    {t('Public offer', 'Публичная оферта')}
                  </Link>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (TELEGRAM_CHECKOUT_ENABLED) {
                    void submitTelegramRequest()
                  } else {
                    void submitOrder()
                  }
                }}
                disabled={
                  submitting ||
                  loadingQuote ||
                  !displayedQuote ||
                  Boolean(quoteError) ||
                  (TELEGRAM_CHECKOUT_ENABLED
                    ? previousTelegramAttemptChanged
                    : previousAttemptChanged)
                }
                className="mt-8 min-h-[54px] w-full bg-white px-4 py-4 text-base font-black uppercase text-black enabled:hover:bg-neutral-300 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {TELEGRAM_CHECKOUT_ENABLED
                  ? submitting
                    ? t('PLACING ORDER...', 'ОФОРМЛЯЕМ ЗАКАЗ...')
                    : t('PLACE ORDER', 'ОФОРМИТЬ ЗАКАЗ')
                  : submitting
                    ? t('CREATING RESERVATION...', 'СОЗДАЁМ РЕЗЕРВ...')
                    : t('RESERVE ITEMS (TEST)', 'ЗАРЕЗЕРВИРОВАТЬ (ТЕСТ)')}
              </button>
              <p className="mt-4 text-xs uppercase leading-relaxed text-neutral-400">
                {TELEGRAM_CHECKOUT_ENABLED
                  ? t('Place your order and confirm it with the seller in Telegram. Items are not reserved yet.', 'После оформления заказа перейдите в Telegram для подтверждения. Товары будут зарезервированы продавцом.')
                  : t('Creates an unpaid order with a 15-minute inventory reservation. No payment is taken.', 'Создаётся неоплаченный заказ с резервом на 15 минут. Оплата не списывается.')}
              </p>
              <Link to="/cart" className="mt-6 inline-block text-sm font-bold uppercase underline">
                {t('EDIT BAG', 'ИЗМЕНИТЬ КОРЗИНУ')}
              </Link>
            </aside>
          </div>
        )}
      </div>
    </main>
  )
}
