import { Link } from 'react-router-dom'
import { useLanguage } from '../../../i18n/LanguageContext'

type Section = { heading: string; body: string }

const privacyRu: Section[] = [
  { heading: '01 / Кто обрабатывает данные', body: 'Оператор: [ИП ФАМИЛИЯ ИМЯ ОТЧЕСТВО]. Адрес: [АДРЕС]. Контакт по вопросам персональных данных: [EMAIL]. Эти сведения необходимо заполнить до начала обработки персональных данных покупателей.' },
  { heading: '02 / Какие данные могут обрабатываться', body: 'При оформлении заказа на сайте покупатель может указать имя и город. Также обрабатываются сведения о товарах, количестве, стоимости, способе доставки и номере заказа. Дополнительные контактные данные и адрес доставки могут быть сообщены продавцу при общении в Telegram. В браузере сохраняются настройки языка, корзина и сведения о попытке оформления заказа. Инфраструктура сайта может обрабатывать технические сетевые данные.' },
  { heading: '03 / Цели и правовые основания', body: 'Подготовка и исполнение договора покупки, связь с покупателем, доставка, выполнение обязанностей по закону и ответы на обращения. Для обработки, требующей отдельного согласия (например, рекламные сообщения), оформляется отдельное добровольное согласие.' },
  { heading: '04 / Сроки хранения', body: 'Данные хранятся не дольше, чем это необходимо для соответствующей цели, с учётом обязательных сроков хранения документов. Конкретные сроки и критерии удаления оператор должен определить и указать до запуска заказов.' },
  { heading: '05 / Получатели и хранение', body: 'Данные заказов хранятся в базе PostgreSQL на сервере в России. Для восстановления работоспособности создаются резервные копии. При переходе в Telegram используется заранее сформированное сообщение с номером заказа, перечнем товаров и предварительной стоимостью. Данные, необходимые для доставки, могут передаваться соответствующей службе доставки. Условия передачи данных сторонним сервисам требуют окончательного согласования.' },
  { heading: '06 / Права пользователей', body: 'Вы можете запросить сведения об обработке, уточнение, блокирование или удаление данных в предусмотренных законом случаях, а также отозвать согласие там, где обработка основана на согласии. Направляйте запросы по адресу [EMAIL ОПЕРАТОРА].' },
  { heading: '07 / Защита данных и изменения', body: 'Оператор должен применять необходимые организационные и технические меры защиты. Политика пересматривается при изменении процессов обработки; дата актуальной редакции указывается перед публикацией.' },
]
const privacyEn: Section[] = [
  { heading: '01 / Data controller', body: 'Controller: [SOLE PROPRIETOR FULL NAME, INN, OGRNIP]. Address: [ADDRESS]. Privacy contact: [EMAIL]. These details must be completed before customer data is collected.' },
  { heading: '02 / Data collected', body: 'Customers may optionally provide their name and city at checkout. Product details, quantities, prices, delivery method and order number are also processed. Additional contact details and delivery addresses may be provided to the seller through Telegram. Language preferences, shopping bag contents and checkout attempt details are stored in the browser. Website infrastructure may process technical network data.' },
  { heading: '03 / Purposes and lawful bases', body: 'Order preparation and fulfilment, customer support, delivery and legal compliance. Separate consent should be sought for activities that require it, such as marketing.' },
  { heading: '04 / Retention', body: 'Information is retained only as necessary for each purpose, subject to legal retention requirements. Actual retention periods must be specified before launch.' },
  { heading: '05 / Recipients and location', body: 'Order data is stored in a PostgreSQL database hosted in Russia. Backups are created for recovery purposes. The Telegram link contains a prepared message with the order number, product details and estimated total. Information necessary for delivery may be shared with the relevant delivery provider. Third-party data transfer arrangements require final confirmation.' },
  { heading: '06 / Your rights', body: 'You may request access, correction, blocking or deletion where provided by applicable law, or withdraw consent where relevant. Contact [CONTROLLER EMAIL].' },
  { heading: '07 / Security and updates', body: 'The controller must implement necessary security measures. The policy should be updated when processing changes and dated before publication.' },
]
const offerRu: Section[] = [
  { heading: '01 / Продавец и статус документа', body: 'Продавец: [ИП ФАМИЛИЯ ИМЯ ОТЧЕСТВО, ИНН, ОГРНИП, АДРЕС, EMAIL]. Эта редакция — черновик условий дистанционной продажи. Документ требует заполнения реквизитов продавца и согласования окончательных условий продажи до использования в качестве действующей оферты.' },
  { heading: '02 / Товары и цены', body: 'Наименование, основные свойства, варианты и цена товара указываются на его странице. Цена выражена в рублях. Наличие товара, комплектацию, полную стоимость заказа и существенные условия продажи необходимо подтверждать покупателю до заключения договора.' },
  { heading: '03 / Заказ и заключение договора', body: 'Покупатель добавляет товары в корзину, выбирает способ доставки и оформляет заказ на сайте. Заказ получает индивидуальный номер. Для дальнейшего общения покупатель переходит в Telegram продавца и отправляет подготовленное сообщение. Наличие и детали заказа уточняются продавцом. Автоматическое резервирование при оформлении не производится. Порядок заключения договора и оплаты требует окончательного согласования.' },
  { heading: '04 / Оплата и чек', body: 'Доступные методы оплаты и порядок выдачи кассовых чеков будут опубликованы до запуска. Продавец обязан соблюдать применимые требования законодательства об оплате и кассовой технике.' },
  { heading: '05 / Доставка', body: 'Предусмотрена доставка по России через СДЭК и Яндекс Доставку. Стоимость отображается при оформлении заказа. Адрес и сроки доставки согласовываются с продавцом. Окончательные условия доставки требуют подтверждения.' },
  { heading: '06 / Отказ, возврат, недостатки', body: 'Покупатель сохраняет права, предусмотренные законодательством РФ, включая правила отказа от товара при дистанционной продаже, возврата денег и требования в отношении товаров ненадлежащего качества. Конкретный адрес и порядок возврата будут указаны до приёма заказов. Условия оферты не могут ограничивать обязательные права потребителей.' },
  { heading: '07 / Связь и претензии', body: 'Претензии и вопросы направляются продавцу по адресу [EMAIL], почтовый адрес: [АДРЕС]. Обращения рассматриваются в сроки, предусмотренные законом. Для разрешения споров применяется действующее законодательство.' },
]
const offerEn: Section[] = [
  { heading: '01 / Seller and draft status', body: 'Seller: [SOLE PROPRIETOR FULL NAME, INN, OGRNIP, ADDRESS, EMAIL]. This is a working draft of distance-sale terms, not a ready-to-use public offer. Seller details and final sales terms must be confirmed before this document can be used as a public offer.' },
  { heading: '02 / Products and prices', body: 'Products, main features, options and prices in Russian roubles are shown on product pages. Availability, final cost and material terms must be confirmed before a contract is concluded.' },
  { heading: '03 / Orders and contract', body: 'Customers add products to their bag, select a delivery method and place an order on the website. Each order receives a unique number. Customers then open Telegram and send the prepared message to the seller. Availability and order details are reviewed by the seller. Stock is not automatically reserved at checkout. Contract formation and payment terms require final confirmation.' },
  { heading: '04 / Payment and receipts', body: 'Available payment methods and legally required receipts must be described before orders open.' },
  { heading: '05 / Delivery', body: 'Delivery within Russia is available through CDEK and Yandex Delivery. Shipping costs are displayed at checkout. Delivery address and timing are agreed with the seller. Final delivery terms require confirmation.' },
  { heading: '06 / Returns and defective goods', body: 'Consumers retain mandatory statutory cancellation, refund and defective-goods rights. The seller must provide the returns address and procedure before accepting orders. These terms cannot override statutory consumer protection.' },
  { heading: '07 / Contact and complaints', body: 'Contact: [EMAIL], correspondence address: [ADDRESS]. Claims and disputes are handled according to applicable law.' },
]

export default function LegalPage({ kind }: { kind: 'privacy' | 'offer' }) {
  const { language, t } = useLanguage()
  const privacy = kind === 'privacy'
  const sections = privacy ? (language === 'ru' ? privacyRu : privacyEn) : (language === 'ru' ? offerRu : offerEn)
  return <main className="min-h-screen bg-black text-white"><article className="mx-auto max-w-4xl px-5 pb-20 pt-12 md:px-9 md:pt-20">
    <p className="font-['Barlow_Condensed'] text-sm font-bold tracking-wide text-neutral-400">ODD CLOTHES / LEGAL</p>
    <h1 className="mt-4 font-['Barlow_Condensed'] text-4xl font-black uppercase leading-tight md:text-6xl">{privacy ? t('PRIVACY POLICY', 'ПОЛИТИКА КОНФИДЕНЦИАЛЬНОСТИ') : t('PUBLIC OFFER', 'ПУБЛИЧНАЯ ОФЕРТА')}</h1>
    <div role="status" className="mt-8 border border-amber-500 px-5 py-4 text-sm leading-6 text-amber-200">
      {t('DRAFT — NOT READY FOR PUBLIC USE. Seller details and actual data/order flows must be verified before launch.','ЧЕРНОВИК — НЕ ГОТОВ К ПУБЛИКАЦИИ КАК ЮРИДИЧЕСКИЙ ДОКУМЕНТ. Необходимо заполнить реквизиты продавца и проверить реальные процессы обработки данных и заказов.')}
    </div>
    <div className="mt-12 space-y-10">{sections.map((section) => <section key={section.heading} className="border-t border-neutral-700 pt-5"><h2 className="font-['Barlow_Condensed'] text-xl font-bold uppercase">{section.heading}</h2><p className="mt-4 whitespace-pre-line text-sm leading-7 text-neutral-300">{section.body}</p></section>)}</div>
    <nav className="mt-14 flex flex-wrap gap-6 border-t border-neutral-700 pt-7 font-['Barlow_Condensed'] text-sm font-bold uppercase"><Link to="/privacy" className="underline underline-offset-4">{t('PRIVACY', 'КОНФИДЕНЦИАЛЬНОСТЬ')}</Link><Link to="/offer" className="underline underline-offset-4">{t('OFFER', 'ОФЕРТА')}</Link><Link to="/" className="underline underline-offset-4">{t('SHOP', 'В КАТАЛОГ')}</Link></nav>
  </article></main>
}
