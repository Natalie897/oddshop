import { prisma } from '../../lib/db.js'
import type { OrderRequestStatus } from '@prisma/client'

type ListOrderRequestsInput = {
  status?: OrderRequestStatus
  limit: number
  cursor?: number
}

export async function listOrderRequests(input: ListOrderRequestsInput) {
  const requests = await prisma.orderRequest.findMany({
    where: {
      status: input.status,
      ...(input.cursor !== undefined
        ? { requestNumber: { lt: input.cursor } }
        : {}),
    },
    orderBy: { requestNumber: 'desc' },
    take: input.limit + 1,
    select: {
      id: true,
      requestNumber: true,
      status: true,
      customerName: true,
      total: true,
      deliveryMethod: true,
      createdAt: true,
      orderId: true,
      order: {
        select: {
          status: true,
          paymentStatus: true,
          expiresAt: true,
        },
      },
      items: {
        select: { quantity: true },
      },
    },
  })

  const hasMore = requests.length > input.limit
  const items = requests.slice(0, input.limit)

  return {
    items,
    nextCursor: hasMore
      ? String(items[items.length - 1]!.requestNumber)
      : null,
  }
}

export async function getOrderRequest(id: string) {
  return prisma.orderRequest.findUnique({
    where: { id },
    include: {
      order: {
        select: {
          status: true,
          paymentStatus: true,
          expiresAt: true,
        },
      },
      items: {
        orderBy: { variantId: 'asc' },
      },
    },
  })
}
