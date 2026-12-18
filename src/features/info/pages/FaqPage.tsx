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
      'Add items to your bag, proceed to checkout and choose a delivery method. After placing your order, open Telegram and send the prepared message to our seller to confirm availability and discuss payment and delivery.',
  },
  {
    question: 'HOW MUCH DOES SHIPPING COST?',
    answer:
      'Delivery is available through CDEK and Yandex Delivery. The shipping cost is displayed at checkout. Delivery details are agreed with the seller.',
  },
  {
    question: 'CAN I RETURN OR EXCHANGE AN ITEM?',
    answer:
      'Please see the SHIPPING & RETURNS section for information about your return rights. Contact our seller to discuss the return procedure.',
  },
]

const ruQuestions = [
  ['КАК ВЫБРАТЬ РАЗМЕР?', 'Для футболок выберите размер в карточке товара. Кепки представлены в едином размере.'],
  ['ГДЕ ПОСМОТРЕТЬ ЦЕНЫ?', 'Актуальные цены указаны в каталоге и на страницах товаров.'],
  ['МОЖНО ЛИ ИЗМЕНИТЬ КОРЗИНУ?', 'Да. Количество товаров можно изменить или удалить товар из корзины.'],
  ['КАК ОФОРМИТЬ ЗАКАЗ?', 'Добавьте товары в корзину, перейдите к оформлению заказа и выберите способ доставки. После оформления перейдите в Telegram и отправьте готовое сообщение продавцу для подтверждения наличия, согласования оплаты и доставки.'],
  ['СКОЛЬКО СТОИТ ДОСТАВКА?', 'Доставка осуществляется через СДЭК и Яндекс Доставку. Стоимость отображается при оформлении заказа. Детали доставки согласовываются с продавцом.'],
  ['МОЖНО ЛИ ВЕРНУТЬ ТОВАР?', 'Информация о правах покупателя при возврате товара находится в разделе «Доставка и возврат». Для согласования порядка возврата свяжитесь с продавцом.'],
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