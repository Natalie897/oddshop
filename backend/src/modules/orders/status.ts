export const ORDER_STATUSES = [
  "new",
  "awaiting_payment",
  "paid",
  "shipped",
  "completed",
  "cancelled",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

const allowedTransitions: Record<OrderStatus, OrderStatus[]> = {
  new: ["awaiting_payment", "cancelled"],
  awaiting_payment: ["cancelled"],
  paid: ["shipped"],
  shipped: ["completed"],
  completed: [],
  cancelled: [],
};

export function canChangeOrderStatus(
  current: OrderStatus,
  next: OrderStatus
): boolean {
  return allowedTransitions[current].includes(next);
}
