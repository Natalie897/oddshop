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
