
import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  buildTelegramMessage,
  buildTelegramUrl,
} from './telegram'
import type { TelegramRequestLine } from './telegram'

interface OrderRequestSuccessProps {
  requestNumber: number
  estimatedTotalKop: number
  items?: TelegramRequestLine[]
}

const SELLER_USERNAME =
  import.meta.env.VITE_SELLER_TELEGRAM_USERNAME ?? ''

const formatRub = (kopecks: number): string =>
  `${new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(kopecks / 100)} ₽`

export default function OrderRequestSuccess({
  requestNumber,
  estimatedTotalKop,
  items = [],
}: OrderRequestSuccessProps) {
  const [copyStatus, setCopyStatus] = useState<
    'idle' | 'copied' | 'error'
  >('idle')

  const message = buildTelegramMessage({
    requestNumber,
    totalKop: estimatedTotalKop,
    items,
  })

  const telegramUrl = buildTelegramUrl(
    SELLER_USERNAME,
    message,
  )

  async function copyMessage() {
    try {
      await navigator.clipboard.writeText(message)
      setCopyStatus('copied')
    } catch {
      setCopyStatus('error')
    }
  }

  return (
    <section
      aria-labelledby="request-success-title"
      className="mt-10 max-w-2xl space-y-6"
    >
      <div>
        <p className="text-sm font-bold uppercase text-neutral-400">
          ODD CLOTHES / CHECKOUT
        </p>

        <h2
          id="request-success-title"
          className="mt-4 text-4xl font-black uppercase sm:text-6xl"
        >
          REQUEST CREATED.
        </h2>

        <p className="mt-4 text-sm uppercase text-neutral-400">
          Your request has been saved successfully.
        </p>
      </div>

      <dl className="space-y-6 border-y border-neutral-700 py-8">
        <div className="flex items-center justify-between gap-4">
          <dt className="text-sm font-bold uppercase text-neutral-400">
            Request number
          </dt>
          <dd className="text-3xl font-black">
            #{requestNumber}
          </dd>
        </div>

        <div className="flex items-center justify-between gap-4">
          <dt className="text-sm font-bold uppercase text-neutral-400">
            Estimated total
          </dt>
          <dd className="text-2xl font-black">
            {formatRub(estimatedTotalKop)}
          </dd>
        </div>
      </dl>

      <p className="text-sm uppercase leading-relaxed text-neutral-300">
        Send your request to our seller in Telegram to
        confirm availability, payment and delivery.
      </p>

      <div className="space-y-3">
        {telegramUrl ? (
          <a
            href={telegramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-14 items-center justify-center bg-white px-6 py-4 text-center text-base font-black uppercase text-black hover:bg-neutral-300"
          >
            OPEN TELEGRAM ↗
          </a>
        ) : (
          <p role="status" className="text-sm uppercase text-amber-300">
            Seller Telegram is not configured yet.
          </p>
        )}

        <button
          type="button"
          onClick={() => void copyMessage()}
          className="min-h-14 w-full border border-white px-6 py-4 text-base font-black uppercase text-white hover:bg-neutral-800"
        >
          {copyStatus === 'copied'
            ? 'COPIED!'
            : 'COPY REQUEST TEXT'}
        </button>

        {copyStatus === 'error' && (
          <p role="alert" className="text-sm text-amber-300">
            Could not copy automatically. Select and copy
            the text below.
          </p>
        )}
      </div>

      <div>
        <label
          htmlFor="telegram-request-message"
          className="text-sm font-bold uppercase text-neutral-400"
        >
          Your message
        </label>

        <textarea
          id="telegram-request-message"
          readOnly
          value={message}
          rows={9}
          className="mt-3 w-full resize-y border border-neutral-700 bg-neutral-950 p-4 text-sm leading-relaxed text-white"
        />
      </div>

      <p className="text-xs uppercase leading-relaxed text-amber-300">
        This is a request, not a confirmed order.
        Items are not reserved yet. Final delivery cost
        will be confirmed by the seller.
      </p>

      <Link
        to="/"
        className="inline-block text-sm font-bold uppercase underline underline-offset-4"
      >
        CONTINUE SHOPPING
      </Link>
    </section>
  )
}
