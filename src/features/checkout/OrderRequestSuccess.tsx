
import { Link } from 'react-router-dom'

interface OrderRequestSuccessProps {
  requestNumber: number
  estimatedTotalKop: number
  telegramUrl: string
}

const formatRub = (kopecks: number): string =>
  `${new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(kopecks / 100)} ₽`

export default function OrderRequestSuccess({
  requestNumber,
  estimatedTotalKop,
  telegramUrl,
}: OrderRequestSuccessProps) {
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

      <div className="space-y-4">
        <p className="text-sm uppercase leading-relaxed text-neutral-300">
          Continue in Telegram to discuss payment and delivery
          with the seller.
        </p>

        <a
          href={telegramUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-14 w-full items-center justify-center bg-white px-6 py-4 text-center text-base font-black uppercase text-black transition-colors hover:bg-neutral-300"
        >
          Continue in Telegram ↗
        </a>

        <p className="text-xs uppercase leading-relaxed text-neutral-400">
          Telegram will open in a new tab or app.
          Please send your message to the seller.
        </p>

        <p className="text-xs uppercase leading-relaxed text-amber-300">
          This is a request, not a confirmed order.
          Items are not reserved yet.
          Final delivery cost will be confirmed by the seller.
        </p>
      </div>

      <Link
        to="/"
        className="inline-block text-sm font-bold uppercase underline underline-offset-4 hover:text-neutral-300"
      >
        Continue shopping
      </Link>
    </section>
  )
}
