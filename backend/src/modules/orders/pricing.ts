export type OrderInput = {
  productId: string;
  variantId: string;
  quantity: number;
};

export type VariantSnapshot = {
  id: string;
  productId: string;
  name: string;
  size: string | null;
  priceRub: number;
  stock: number;
};

const DISCOUNT_PERCENT = 15;
const DELIVERY_KOP = 38000;

export class OrderQuoteError extends Error {}

export function calculateOrderQuote(
  items: OrderInput[],
  variants: VariantSnapshot[],
  deliveryMethod: "cdek" | "yandex"
) {
  const byId = new Map(variants.map(v => [v.id, v]));
  const seen = new Set<string>();

  const lines = items.map(item => {
    if (
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > 20
    ) {
      throw new OrderQuoteError("Invalid quantity");
    }

    if (seen.has(item.variantId)) {
      throw new OrderQuoteError("Duplicate variant");
    }
    seen.add(item.variantId);

    const variant = byId.get(item.variantId);

    if (!variant || variant.productId !== item.productId) {
      throw new OrderQuoteError("Product variant not available");
    }

    if (variant.stock < item.quantity) {
      throw new OrderQuoteError("Not enough stock");
    }

    if (!Number.isSafeInteger(variant.priceRub) || variant.priceRub < 0) {
      throw new OrderQuoteError("Invalid product price");
    }

    const unitPriceKop = variant.priceRub * 100;
    const originalTotalKop = unitPriceKop * item.quantity;
    const discountKop = Math.round(
      unitPriceKop * DISCOUNT_PERCENT / 100
    ) * item.quantity;

    return {
      productId: item.productId,
      variantId: item.variantId,
      name: variant.name,
      size: variant.size,
      quantity: item.quantity,
      unitPriceKop,
      originalTotalKop,
      discountKop,
      lineTotalKop: originalTotalKop - discountKop,
    };
  });

  const subtotalKop = lines.reduce(
    (sum, line) => sum + line.originalTotalKop, 0
  );

  const discountTotalKop = lines.reduce(
    (sum, line) => sum + line.discountKop, 0
  );

  const totalKop = subtotalKop - discountTotalKop + DELIVERY_KOP;

  if (!Number.isSafeInteger(totalKop)) {
    throw new OrderQuoteError("Order total exceeds allowed range");
  }

  return {
    status: "estimate",
    currency: "RUB",
    deliveryMethod,
    discountPercent: DISCOUNT_PERCENT,
    items: lines,
    subtotalKop,
    discountTotalKop,
    deliveryPriceKop: DELIVERY_KOP,
    totalKop,
  };
}
