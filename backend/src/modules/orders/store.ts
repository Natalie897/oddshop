import { randomUUID } from "node:crypto";
import { canChangeOrderStatus } from "./status.js";
import type { OrderStatus } from "./status.js";
import type { DeliveryMethod } from "./quote.js";
import { calculateQuote } from "./quote.js";

export type { OrderStatus } from "./status.js";

type OrderItem = {
  productId: string;
  size: string;
  quantity: number;
};

export type Order = {
  id: string;
  status: OrderStatus;
  paymentStatus: "not_started";
  createdAt: string;
  quote: ReturnType<typeof calculateQuote>;
};

const orders = new Map<string, Order>();

export function createDemoOrder(
  items: OrderItem[],
  deliveryMethod: DeliveryMethod
): Order {
  const quote = calculateQuote(items, deliveryMethod);

  const order: Order = {
    id: randomUUID(),
    status: "new",
    paymentStatus: "not_started",
    createdAt: new Date().toISOString(),
    quote,
  };

  orders.set(order.id, order);

  return order;
}

export function getDemoOrder(id: string): Order | undefined {
  return orders.get(id);
}

export function changeDemoOrderStatus(
  id: string,
  nextStatus: OrderStatus
): Order | undefined {
  const order = orders.get(id);

  if (!order) return undefined;

  if (!canChangeOrderStatus(order.status, nextStatus)) {
    throw new Error(
      `Invalid status transition: ${order.status} -> ${nextStatus}`
    );
  }

  const updatedOrder: Order = {
    ...order,
    status: nextStatus,
  };

  orders.set(id, updatedOrder);

  return updatedOrder;
}
