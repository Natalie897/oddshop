import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/db.js";
import {
  calculateOrderQuote,
  OrderQuoteError,
} from "./pricing.js";

export const ordersQuoteRouter = Router();

const requestSchema = z.object({
  items: z.array(z.object({
    productId: z.string().min(1),
    variantId: z.string().min(1),
    quantity: z.number().int().min(1).max(20),
  }).strict()).min(1).max(20),
  deliveryMethod: z.enum(["cdek", "yandex"]),
}).strict();

ordersQuoteRouter.post("/quote", async (req, res, next) => {
  try {
    const input = requestSchema.parse(req.body);
    const ids = input.items.map(item => item.variantId);

    if (new Set(ids).size !== ids.length) {
      res.status(422).json({ error: "Duplicate variant" });
      return;
    }

    const variants = await prisma.productVariant.findMany({
      where: {
        id: { in: ids },
        active: true,
        product: { active: true },
      },
      include: { product: true },
    });

    const snapshots = variants.map(variant => ({
      id: variant.id,
      productId: variant.productId,
      name: variant.product.name,
      size: variant.size,
      priceRub: variant.priceRub,
      discountPercent: variant.product.discountPercent,
      stock: variant.stock,
    }));

    const quote = calculateOrderQuote(
      input.items,
      snapshots,
      input.deliveryMethod
    );

    res.json(quote);
  } catch (error) {
    if (error instanceof OrderQuoteError) {
      res.status(422).json({ error: error.message });
      return;
    }
    next(error);
  }
});
