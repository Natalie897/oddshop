import { useLanguage } from '../../../i18n/LanguageContext'

export default function ShippingReturnsPage() {
  const { t } = useLanguage()
  const sections = [
    [t('01 / SHIPPING', '01 / ДОСТАВКА'), t('Delivery methods, available regions, estimated delivery times and shipping costs will be confirmed before checkout becomes available.', 'Способы доставки, регионы, сроки и стоимость будут опубликованы до запуска оформления заказов.')],
    [t('02 / TRACKING', '02 / ОТСЛЕЖИВАНИЕ'), t('Tracking information will be provided when order processing launches.', 'Информация об отслеживании появится после запуска обработки заказов.')],
    [t('03 / RETURNS & EXCHANGES', '03 / ВОЗВРАТ И ОБМЕН'), t('The procedure and the applicable statutory rights for returns and exchanges will be explained before orders are accepted.', 'Порядок возврата и обмена с учётом законных прав потребителей будет опубликован до начала приёма заказов.')],
    [t('04 / SUPPORT', '04 / ПОДДЕРЖКА'), t('Official seller and support contact details will be published before checkout opens.', 'Реквизиты продавца и контакты поддержки будут опубликованы до запуска заказов.')],
  ]
  return <main className="min-h-screen bg-black text-white"><div className="mx-auto max-w-4xl px-5 py-14 md:px-9 md:py-20">
    <h1 className="font-['Barlow_Condensed'] text-5xl font-black uppercase md:text-7xl">{t('SHIPPING & RETURNS.', 'ДОСТАВКА И ВОЗВРАТ.')}</h1>
    <p className="mt-5 text-sm uppercase text-neutral-400">{t('ORDERING IS NOT YET AVAILABLE.', 'ОФОРМЛЕНИЕ ЗАКАЗОВ ПОКА НЕ ДОСТУПНО.')}</p>
    <div className="mt-14 space-y-12">{sections.map(([heading, body]) => <section key={heading} className="border-t border-neutral-700 pt-6"><h2 className="text-2xl font-bold uppercase">{heading}</h2><p className="mt-4 text-sm leading-7 text-neutral-300">{body}</p></section>)}</div>
  </div></main>
}
