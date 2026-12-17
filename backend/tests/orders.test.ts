import { describe, expect, it } from "vitest";
import {
  calculateOrderQuote,
  type VariantSnapshot,
} from "../src/modules/orders/pricing.js";

const variants: VariantSnapshot[] = [{
  id: "variant-1",
  productId: "odd-cap-black",
  name: "ODD CAP",
  size: null,
  priceRub: 4000,
  discountPercent: 15,
  stock: 5,
}];

const items = [{
  productId: "odd-cap-black",
  variantId: "variant-1",
  quantity: 1,
}];

describe("order pricing", () => {
  it("calculates 15% discount and 380 RUB delivery", () => {
    const quote = calculateOrderQuote(items, variants, "cdek");

    expect(quote.subtotalKop).toBe(400000);
    expect(quote.discountTotalKop).toBe(60000);
    expect(quote.deliveryPriceKop).toBe(38000);
    expect(quote.totalKop).toBe(378000);
  });

  it("rejects insufficient stock", () => {
    expect(() => calculateOrderQuote(
      [{ ...items[0]!, quantity: 6 }],
      variants,
      "yandex"
    )).toThrow("Not enough stock");
  });

  it("rejects unknown variants", () => {
    expect(() => calculateOrderQuote(
      [{ ...items[0]!, variantId: "unknown" }],
      variants,
      "cdek"
    )).toThrow("Product variant not available");
  });

  it("rejects duplicate variants", () => {
    expect(() => calculateOrderQuote(
      [items[0]!, items[0]!],
      variants,
      "cdek"
    )).toThrow("Duplicate variant");
  });
});


describe("individual product discounts", () => {
  it.each([
    [0, 0, 438000],
    [15, 60000, 378000],
    [50, 200000, 238000],
    [100, 400000, 38000],
  ])("calculates %i percent discount", (percent, discount, total) => {
    const quote = calculateOrderQuote(
      items,
      [{ ...variants[0]!, discountPercent: percent }],
      "cdek"
    );

    expect(quote.discountPercent).toBe(percent);
    expect(quote.items[0]!.discountPercent).toBe(percent);
    expect(quote.discountTotalKop).toBe(discount);
    expect(quote.totalKop).toBe(total);
  });

  it("calculates mixed discounts independently", () => {
    const mixedVariants: VariantSnapshot[] = [
      {
        ...variants[0]!,
        priceRub: 5200,
        discountPercent: 15,
      },
      {
        ...variants[0]!,
        id: "variant-2",
        productId: "odd-tote-dark-blue",
        priceRub: 2700,
        discountPercent: 0,
      },
      {
        ...variants[0]!,
        id: "variant-3",
        productId: "odd-tee-black",
        priceRub: 4900,
        discountPercent: 50,
      },
    ];

    const quote = calculateOrderQuote(
      mixedVariants.map(v => ({
        productId: v.productId,
        variantId: v.id,
        quantity: 1,
      })),
      mixedVariants,
      "cdek"
    );

    expect(quote.discountPercent).toBeNull();
    expect(quote.subtotalKop).toBe(1280000);
    expect(quote.discountTotalKop).toBe(323000);
    expect(quote.deliveryPriceKop).toBe(38000);
    expect(quote.totalKop).toBe(995000);

    expect(quote.items.map(i => i.lineTotalKop))
      .toEqual([442000, 270000, 245000]);
  });

  it("returns a common percentage for equal discounts", () => {
    const second = {
      ...variants[0]!,
      id: "variant-2",
      productId: "product-2",
    };

    const quote = calculateOrderQuote(
      [
        items[0]!,
        {
          productId: second.productId,
          variantId: second.id,
          quantity: 1,
        },
      ],
      [...variants, second],
      "yandex"
    );

    expect(quote.discountPercent).toBe(15);
    expect(quote.discountTotalKop).toBe(120000);
    expect(quote.totalKop).toBe(718000);
  });

  it("calculates discounts for multiple units in kopecks", () => {
    const quote = calculateOrderQuote(
      [{ ...items[0]!, quantity: 3 }],
      [{
        ...variants[0]!,
        priceRub: 999,
        discountPercent: 17,
      }],
      "yandex"
    );

    expect(quote.subtotalKop).toBe(299700);
    expect(quote.discountTotalKop).toBe(50949);
    expect(quote.items[0]!.lineTotalKop).toBe(248751);
    expect(quote.totalKop).toBe(286751);
  });

  it.each([-1, 101, 12.5, NaN, Infinity])(
    "rejects invalid discount %s",
    (percent) => {
      expect(() => calculateOrderQuote(
        items,
        [{ ...variants[0]!, discountPercent: percent }],
        "cdek"
      )).toThrow("Invalid discount percentage");
    }
  );
});
