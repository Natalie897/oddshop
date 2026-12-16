
import { useLanguage } from '../../../i18n/LanguageContext'

type Section = {
  heading: string
  body: string
}

export default function ShippingReturnsPage() {
  const { language } = useLanguage()
  const ru = language === 'ru'

  const sections: Section[] = ru
    ? [
        {
          heading: '01 / ДОСТАВКА',
          body:
            'Способы доставки, доступные регионы, сроки и стоимость будут указаны до подтверждения заказа. Приём заказов на сайте пока не запущен.',
        },
        {
          heading: '02 / ОТСЛЕЖИВАНИЕ',
          body:
            'После запуска продаж покупателю будет предоставляться информация о подтверждении заказа и доступных способах отслеживания доставки.',
        },
        {
          heading: '03 / ВОЗВРАТ ТОВАРА',
          body:
            'При дистанционной покупке покупатель вправе отказаться от товара в любое время до его передачи, а после получения — в течение 7 дней. Если информация о порядке и сроках возврата не была предоставлена в письменной форме при доставке, срок отказа может составлять 3 месяца. Для возврата товара надлежащего качества должны быть сохранены его товарный вид и потребительские свойства. Отсутствие документа о покупке само по себе не лишает покупателя возможности подтвердить её другими доказательствами.',
        },
        {
          heading: '04 / ВОЗВРАТ ДЕНЕГ',
          body:
            'При правомерном отказе от товара продавец возвращает уплаченную сумму не позднее 10 дней со дня предъявления соответствующего требования. В предусмотренных законом случаях могут удерживаться расходы продавца на доставку возвращённого товара от покупателя. Права покупателя при обнаружении недостатков товара определяются законодательством Российской Федерации.',
        },
        {
          heading: '05 / КАК ОФОРМИТЬ ВОЗВРАТ',
          body:
            'Контактный адрес, способы отправки возврата и порядок подачи обращения будут опубликованы до начала продаж. Покупателю будет доступен законный способ возврата товара, в том числе дистанционно.',
        },
        {
          heading: '06 / ПОДДЕРЖКА',
          body:
            'Продавец: [ИП ФАМИЛИЯ ИМЯ ОТЧЕСТВО]. Email: [EMAIL]. Адрес для обращений и возвратов: [АДРЕС]. Реквизиты будут заполнены после регистрации ИП.',
        },
      ]
    : [
        {
          heading: '01 / SHIPPING',
          body:
            'Delivery methods, destinations, estimated delivery times and costs will be provided before order confirmation. Online checkout is not yet available.',
        },
        {
          heading: '02 / TRACKING',
          body:
            'Once sales begin, customers will receive order confirmation and available delivery tracking information.',
        },
        {
          heading: '03 / RETURNS',
          body:
            'For distance purchases in Russia, customers generally have the right to cancel before delivery and within 7 days after receipt. If written return information is not provided upon delivery, the cancellation period may extend to 3 months. Returned goods of satisfactory quality must retain their saleable condition and consumer properties. Other evidence of purchase may be used when a receipt is unavailable.',
        },
        {
          heading: '04 / REFUNDS',
          body:
            'Refunds following a valid cancellation are generally issued within 10 days of the relevant request. Where permitted by law, the seller may deduct expenses incurred in collecting returned goods from the customer. Statutory rights regarding defective goods remain unaffected.',
        },
        {
          heading: '05 / HOW TO RETURN',
          body:
            'Return contact information, shipping instructions and the procedure for submitting a request will be published before sales begin. Customers will have access to legally permitted return methods, including remote returns.',
        },
        {
          heading: '06 / SUPPORT',
          body:
            'Seller: [SOLE PROPRIETOR FULL NAME]. Email: [EMAIL]. Correspondence and returns address: [ADDRESS]. Seller details will be completed following business registration.',
        },
      ]

  return (
    <main className="min-h-screen bg-black text-white">
      <div className="mx-auto max-w-4xl px-5 py-14 md:px-9 md:py-20">
        <p className="font-['Barlow_Condensed'] text-sm font-bold uppercase tracking-wide text-neutral-400">
          ODD CLOTHES / INFORMATION
        </p>

        <h1 className="mt-5 font-['Barlow_Condensed'] text-5xl font-black uppercase leading-tight md:text-7xl">
          {ru ? 'ДОСТАВКА И ВОЗВРАТ.' : 'SHIPPING & RETURNS.'}
        </h1>

        <p className="mt-6 text-sm uppercase leading-6 text-neutral-400">
          {ru
            ? 'ИНФОРМАЦИЯ ДЛЯ ПОКУПАТЕЛЕЙ'
            : 'CUSTOMER INFORMATION'}
        </p>

        <div className="mt-10 border border-neutral-600 px-5 py-4 text-sm leading-6 text-neutral-300">
          {ru
            ? 'ПРОЕКТ ДОКУМЕНТА. Продажи пока не запущены. Контакты и условия доставки необходимо уточнить до приёма заказов.'
            : 'DRAFT DOCUMENT. Sales are not yet open. Contact details and delivery terms must be confirmed before orders are accepted.'}
        </div>

        <div className="mt-14 space-y-12">
          {sections.map((section) => (
            <section
              key={section.heading}
              className="border-t border-neutral-700 pt-6"
            >
              <h2 className="font-['Barlow_Condensed'] text-2xl font-bold uppercase">
                {section.heading}
              </h2>

              <p className="mt-4 text-sm leading-7 text-neutral-300">
                {section.body}
              </p>
            </section>
          ))}
        </div>
      </div>
    </main>
  )
}
