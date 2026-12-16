import { prisma } from '../../lib/db.js'

type RequestAction = 'contact' | 'cancel'

export class AdminRequestError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'AdminRequestError'
  }
}

export async function changeRequestStatus(
  id: string,
  action: RequestAction,
) {
  const targetStatus =
    action === 'contact' ? 'CONTACTED' : 'CANCELLED'

  return prisma.$transaction(async tx => {
    await tx.orderRequest.updateMany({
      where: {
        id,
        status: {
          in: action === 'contact'
            ? ['NEW']
            : ['NEW', 'CONTACTED'],
        },
        orderId: null,
      },
      data: {
        status: targetStatus,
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

    if (
      request.status !== targetStatus ||
      request.orderId !== null
    ) {
      throw new AdminRequestError(
        409,
        'INVALID_STATUS',
        'Invalid order request status transition',
      )
    }

    return request
  })
}
