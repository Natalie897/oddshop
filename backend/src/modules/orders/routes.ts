import { Router } from "express";
import { z } from "zod";
import { calculateQuote } from "./quote.js";
import { createDemoOrder, getDemoOrder } from "./store.js";

export const ordersRouter = Router();

const orderSchema = z.object({
  items: z.array(
    z.object({
      productId: z.string().min(1),
      size: z.string().min(1),
      quantity: z.number().int().min(1).max(20),
    }).strict()
  ).min(1).max(20),

  deliveryMethod: z.enum(["cdek", "yandex"]),
}).strict();

ordersRouter.post("/quote", (req, res) => {
  const parsed = orderSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      error: "Invalid order data",
    });
  }

  try {
    return res.json(
      calculateQuote(parsed.data.items, parsed.data.deliveryMethod)
    );
  } catch (error) {
    return res.status(422).json({
      error: error instanceof Error ? error.message : "Calculation failed",
    });
  }
});

// Только для локальной разработки.
// Не принимает и не сохраняет персональные данные.
ordersRouter.post("/", (req, res) => {
  const parsed = orderSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      error: "Invalid order data",
    });
  }

  try {
    const order = createDemoOrder(
      parsed.data.items,
      parsed.data.deliveryMethod
    );

    return res.status(201).json(order);
  } catch (error) {
    return res.status(422).json({
      error: error instanceof Error ? error.message : "Cannot create order",
    });
  }
});

ordersRouter.get("/:id", (req, res) => {
  const id = String(req.params.id);
  const order = getDemoOrder(id);

  if (!order) {
    return res.status(404).json({
      error: "Order not found",
    });
  }

  return res.json(order);
});
