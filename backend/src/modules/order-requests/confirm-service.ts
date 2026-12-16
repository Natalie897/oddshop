import { getTelegramReservationMinutes } from '../orders/reservation-config.js'
import { prisma } from '../../lib/db.js'
import { AdminRequestError } from './status-service.js'

export async function confirmOrderRequest(id: string) {
  return prisma.$transaction(async tx => {
    const claimed = await tx.orderRequest.updateMany({
      where: {
        id,
        status: { in: ['NEW', 'CONTACTED'] },
        orderId: null,
      },
      data: {
        status: 'CONFIRMED',
        confirmedAt: new Date(),
      },
    })

    const request = await tx.orderRequest.findUnique({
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

    if (!request) {
      throw new AdminRequestError(
        404,
        'REQUEST_NOT_FOUND',
        'Order request not found',
      )
    }

    if (claimed.count === 0) {
      if (
        request.status === 'CONFIRMED' &&
        request.orderId !== null
      ) {
        return request
      }

      throw new AdminRequestError(
        409,
        'INVALID_STATUS',
        'Order request cannot be confirmed',
      )
    }

    if (request.items.length === 0) {
      throw new AdminRequestError(
        409,
        'INVALID_REQUEST',
        'Order request has no items',
      )
    }

    for (const item of request.items) {
      const reserved = await tx.productVariant.updateMany({
        where: {
          id: item.variantId,
          productId: item.productId,
          active: true,
          stock: { gte: item.quantity },
          product: { active: true },
        },
        data: {
          stock: { decrement: item.quantity },
        },
      })

      if (reserved.count !== 1) {
        throw new AdminRequestError(
          409,
          'INSUFFICIENT_STOCK',
          'Not enough available stock',
        )
      }
    }

    const order = await tx.order.create({
      data: {
        status: 'NEW',
        paymentStatus: 'NOT_STARTED',

        customerName: request.customerName,
        customerPhone: request.customerPhone,
        customerEmail: request.customerEmail,

        deliveryMethod: request.deliveryMethod,
        deliveryCity: request.deliveryCity,
        deliveryType: request.deliveryType,
        deliveryAddress: request.deliveryAddress,
        pickupPointId: request.pickupPointId,

        subtotal: request.subtotal,
        discountTotal: request.discountTotal,
        deliveryPrice: request.deliveryPrice,
        total: request.total,

        expiresAt: new Date(
          Date.now() + getTelegramReservationMinutes() * 60 * 1000,
        ),

        items: {
          create: request.items.map(item => ({
            productId: item.productId,
            variantId: item.variantId,
            quantity: item.quantity,
            nameSnapshot: item.nameSnapshot,
            unitPrice: item.unitPriceKop,
            discountAmount: item.discountKop,
            lineTotal: item.lineTotalKop,
            reservationStatus: 'ACTIVE',
          })),
        },
      },
    })

    return tx.orderRequest.update({
      where: { id },
      data: { orderId: order.id },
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
  }, {
    maxWait: 5000,
    timeout: 10000,
  })
}
