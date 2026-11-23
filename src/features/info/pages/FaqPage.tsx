import { useLanguage } from '../../../i18n/LanguageContext'
import AnimatedAccordion from '../../../components/ui/AnimatedAccordion'

const questions = [
  {
    question: 'HOW DO I CHOOSE MY SIZE?',
    answer:
      'For T-shirts, select your size on the product page before adding the item to your bag. Caps are available in ONE SIZE.',
  },
  {
    question: 'HOW CAN I CHECK PRODUCT PRICES?',
    answer:
      'Current product prices are displayed in the catalog and on each product page.',
  },
  {
    question: 'CAN I CHANGE MY BAG?',
    answer:
      'Yes. You can change quantities and remove items directly from your bag.',
  },
  {
    question: 'HOW DO I PLACE AN ORDER?',
    answer:
      'We are preparing checkout through Telegram. Ordering will become available when the checkout process is ready.',
  },
  {
    question: 'HOW MUCH DOES SHIPPING COST?',
    answer:
      'Shipping methods and costs will be announced before checkout opens.',
  },
  {
    question: 'CAN I RETURN OR EXCHANGE AN ITEM?',
    answer:
      'Return and exchange conditions will be published in our SHIPPING & RETURNS section before launch.',
  },
]

const ruQuestions = [
  ['КАК ВЫБРАТЬ РАЗМЕР?', 'Для футболок выберите размер в карточке товара. Кепки представлены в едином размере.'],
  ['ГДЕ ПОСМОТРЕТЬ ЦЕНЫ?', 'Актуальные цены указаны в каталоге и на страницах товаров.'],
  ['МОЖНО ЛИ ИЗМЕНИТЬ КОРЗИНУ?', 'Да. Количество товаров можно изменить или удалить товар из корзины.'],
  ['КАК ОФОРМИТЬ ЗАКАЗ?', 'Мы готовим оформление через Telegram. Заказы станут доступны после подключения процесса оформления.'],
  ['СКОЛЬКО СТОИТ ДОСТАВКА?', 'Способы и стоимость доставки будут объявлены до запуска продаж.'],
  ['МОЖНО ЛИ ВЕРНУТЬ ТОВАР?', 'Условия возврата и обмена появятся в разделе «Доставка и возврат» до запуска заказов.'],
]

export default function FaqPage() {
  const { language, t } = useLanguage()
  return (
    <main className="min-h-screen bg-black text-white">
      <div className="mx-auto max-w-4xl px-5 py-14 md:px-9 md:py-20">
        <h1 className="font-['Barlow_Condensed'] text-5xl font-black uppercase md:text-7xl">
          FAQ.
        </h1>

        <p className="mt-5 text-sm uppercase text-neutral-500">
          {t("FREQUENTLY ASKED QUESTIONS", "ЧАСТЫЕ ВОПРОСЫ")}
        </p>

        <div className="mt-14 border-t border-neutral-600">
            {questions.map((item, index) => (
                <AnimatedAccordion
                key={item.question}
                title={language === "ru" ? ruQuestions[index][0] : item.question}
                >
                <p className="max-w-2xl">
                    {language === "ru" ? ruQuestions[index][1] : item.answer}
                </p>
                </AnimatedAccordion>
            ))}
        </div>
      </div>
    </main>
  )
}