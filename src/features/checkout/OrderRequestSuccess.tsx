import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle, ArrowUpRight } from 'lucide-react'
import { useLanguage } from '../../i18n/LanguageContext'
import { buildTelegramMessage, buildTelegramUrl } from './telegram'
import type { TelegramRequestLine } from './telegram'

interface OrderRequestSuccessProps {
  requestNumber: number
  estimatedTotalKop: number
  items?: TelegramRequestLine[]
}

const SELLER_USERNAME =
  import.meta.env.VITE_SELLER_TELEGRAM_USERNAME ?? ''

export default function OrderRequestSuccess({
  requestNumber,
  estimatedTotalKop,
  items = [],
}: OrderRequestSuccessProps) {
  const { t } = useLanguage()
  const [copyStatus, setCopyStatus] =
    useState<'idle' | 'copied' | 'error'>('idle')

  const message = buildTelegramMessage({
    requestNumber,
    totalKop: estimatedTotalKop,
    items,
  })

  const telegramUrl = buildTelegramUrl(
    SELLER_USERNAME,
    message,
  )

  const total = new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(estimatedTotalKop / 100) + ' ₽'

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
      className="mx-auto w-full max-w-lg py-8 sm:py-12"
    >
      <div className="text-center">
        <CheckCircle
          size={44}
          strokeWidth={1.4}
          className="mx-auto mb-5"
        />

        <h1
          id="request-success-title"
          className="text-4xl font-black uppercase sm:text-5xl"
        >
          {t('ORDER PLACED', 'ЗАКАЗ ОФОРМЛЕН')}
        </h1>

        <p className="mt-2 text-sm uppercase text-neutral-400">
          {t('One last step', 'Остался последний шаг')}
        </p>
      </div>

      <dl className="my-7 space-y-4 border-y border-neutral-700 py-5">
        <div className="flex items-center justify-between gap-4">
          <dt className="text-sm uppercase text-neutral-400">
            {t('Order number', 'Номер заказа')}
          </dt>
          <dd className="text-xl font-black">
            #{requestNumber}
          </dd>
        </div>

        <div className="flex items-center justify-between gap-4">
          <dt className="text-sm uppercase text-neutral-400">
            {t('Estimated total', 'Предварительная сумма')}
          </dt>
          <dd className="text-2xl font-black">
            {total}
          </dd>
        </div>
      </dl>

      <p className="mb-6 text-center text-sm leading-relaxed text-neutral-300">
        {t(
          'Open Telegram to confirm your order and arrange delivery and payment.',
          'Перейдите в Telegram, чтобы подтвердить заказ, согласовать доставку и оплату.'
        )}
      </p>

      <div className="space-y-3">
        {telegramUrl ? (
          <a
            href={telegramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[54px] w-full items-center justify-center gap-2 bg-white px-4 py-4 font-black uppercase text-black hover:bg-neutral-300"
          >
            {t('OPEN TELEGRAM', 'ПЕРЕЙТИ В TELEGRAM')}
            <ArrowUpRight size={18} />
          </a>
        ) : (
          <p role="status" className="text-center text-sm text-neutral-400">
            {t(
              'Telegram is temporarily unavailable.',
              'Переход в Telegram пока недоступен.'
            )}
          </p>
        )}

        <button
          type="button"
          onClick={() => void copyMessage()}
          className="min-h-[48px] w-full border border-neutral-600 px-4 py-3 text-sm font-bold uppercase hover:border-white"
        >
          {copyStatus === 'copied'
            ? t('COPIED', 'СКОПИРОВАНО')
            : t('COPY ORDER DETAILS', 'СКОПИРОВАТЬ ДАННЫЕ ЗАКАЗА')}
        </button>

        {copyStatus === 'error' && (
          <p role="alert" className="text-sm text-neutral-400">
            {t(
              'Select and copy the message below.',
              'Выделите и скопируйте сообщение ниже.'
            )}
          </p>
        )}

        <details className="text-sm text-neutral-400">
          <summary className="cursor-pointer py-2 text-center">
            {t('View order message', 'Посмотреть текст заказа')}
          </summary>
          <pre className="mt-3 whitespace-pre-wrap break-words border border-neutral-700 p-4 font-sans">
            {message}
          </pre>
        </details>
      </div>

      <p className="mt-6 text-center text-xs leading-relaxed text-neutral-400">
        {t(
          'Items are reserved after the seller confirms your order.',
          'Товары резервируются после подтверждения заказа продавцом.'
        )}
      </p>

      <div className="mt-7 text-center">
        <Link
          to="/"
          className="text-sm font-bold uppercase underline"
        >
          {t('CONTINUE SHOPPING', 'ПРОДОЛЖИТЬ ПОКУПКИ')}
        </Link>
      </div>
    </section>
  )
}