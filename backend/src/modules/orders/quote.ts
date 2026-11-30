export type DeliveryMethod = "cdek" | "yandex";

type QuoteItem = {
  productId: string;
  size: string;
  quantity: number;
};

// ВРЕМЕННЫЕ тестовые товары.
// Позже получим цены и остатки из базы Наташи.
const demoProducts = {
  "demo-cap": {
    name: "ODD CAP",
    price: 4000,
    sizes: ["ONE SIZE"],
  },
  "demo-tee": {
    name: "ODD TEE",
    price: 6000,
    sizes: ["S", "M", "L", "XL"],
  },
};

const DISCOUNT_PERCENT = 15;
const DELIVERY_PRICE = 380;

export function calculateQuote(
  items: QuoteItem[],
  deliveryMethod: DeliveryMethod
) {
  const lines = items.map((item) => {
    const product = demoProducts[
      item.productId as keyof typeof demoProducts
    ];

    if (!product) {
      throw new Error(`Unknown product: ${item.productId}`);
    }

    if (!product.sizes.includes(item.size)) {
      throw new Error(`Invalid size for: ${item.productId}`);
    }

    const originalTotal = product.price * item.quantity;
    const discount = Math.round(
      originalTotal * DISCOUNT_PERCENT / 100
    );

    return {
      productId: item.productId,
      name: product.name,
      size: item.size,
      quantity: item.quantity,
      originalTotal,
      discount,
      finalTotal: originalTotal - discount,
    };
  });

  const subtotal = lines.reduce(
    (sum, line) => sum + line.originalTotal,
    0
  );

  const discountTotal = lines.reduce(
    (sum, line) => sum + line.discount,
    0
  );

  const itemsTotal = subtotal - discountTotal;

  return {
    currency: "RUB",
    status: "estimate",
    deliveryMethod,
    discountPercent: DISCOUNT_PERCENT,
    items: lines,
    subtotal,
    discountTotal,
    itemsTotal,
    deliveryPrice: DELIVERY_PRICE,
    total: itemsTotal + DELIVERY_PRICE,
  };
}
