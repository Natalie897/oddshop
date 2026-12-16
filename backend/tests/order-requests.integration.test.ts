
import { randomUUID } from 'node:crypto'
import type { Server } from 'node:http'
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
} from 'vitest'

describe.skipIf(process.env.RUN_ORDER_INTEGRATION !== '1')(
  'PostgreSQL order request lifecycle',
  () => {
    let server: Server | undefined
    let prisma: typeof import('../src/lib/db.js').prisma
    let baseUrl: string
    let variantId: string

    const productId = `test-request-${randomUUID().slice(0, 16)}`
    const requestKeys = new Set<string>()

    const createKey = () => {
      const key = randomUUID()
      requestKeys.add(key)
      return key
    }

    const post = async (body: unknown) => {
      const response = await fetch(
        `${baseUrl}/api/order-requests`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
          },
          body: JSON.stringify(body),
        },
      )

      return {
        status: response.status,
        data: await response.json() as {
          id?: string
          requestNumber?: number
          status?: string
          totalKop?: number
          error?: string
        },
      }
    }

    const stock = async () => {
      const variant = await prisma.productVariant.findUniqueOrThrow({
        where: { id: variantId },
      })

      return variant.stock
    }

    beforeAll(async () => {
      const url = new URL(process.env.DATABASE_URL ?? '')

      if (
        !(
          (url.pathname === '/oddshop_orders_test' &&
            url.port === '15432') ||
          (url.pathname === '/oddshop_mvp_test' &&
            url.port === '55433')
        ) ||
        !['127.0.0.1', 'localhost'].includes(url.hostname)
      ) {
        throw new Error(
          'Integration tests require the local test database',
        )
      }

      const db = await import('../src/lib/db.js')
      prisma = db.prisma

      const product = await prisma.product.create({
        data: {
          id: productId,
          name: 'Telegram Request Test',
          sku: productId,
          category: 'caps',
          active: true,
          variants: {
            create: {
              sku: `${productId}-one`,
              size: 'ONE SIZE',
              priceRub: 5200,
              stock: 5,
              active: true,
            },
          },
        },
        include: { variants: true },
      })

      variantId = product.variants[0]!.id

      const { app } = await import('../src/app.js')

      await new Promise<void>(resolve => {
        server = app.listen(0, '127.0.0.1', resolve)
      })

      const address = server!.address()

      if (!address || typeof address === 'string') {
        throw new Error('Test server failed to start')
      }

      baseUrl = `http://127.0.0.1:${address.port}`
    }, 20000)

    afterAll(async () => {
      if (server) {
        await new Promise<void>(resolve =>
          server!.close(() => resolve()),
        )
      }

      if (!prisma) return

      try {
        const requests = await prisma.orderRequest.findMany({
          where: {
            idempotencyKey: {
              in: [...requestKeys],
            },
          },
          select: { id: true },
        })

        const ids = requests.map(request => request.id)

        await prisma.orderRequestItem.deleteMany({
          where: {
            orderRequestId: { in: ids },
          },
        })

        await prisma.orderRequest.deleteMany({
          where: { id: { in: ids } },
        })

        await prisma.productVariant.deleteMany({
          where: { productId },
        })

        await prisma.product.deleteMany({
          where: { id: productId },
        })
      } finally {
        await prisma.$disconnect()
      }
    }, 20000)

    it('creates a request without reserving stock', async () => {
      const result = await post({
        idempotencyKey: createKey(),
        deliveryMethod: 'cdek',
        items: [
          { productId, variantId, quantity: 2 },
        ],
      })

      expect(result.status).toBe(201)
      expect(result.data.status).toBe('NEW')
      expect(result.data.totalKop).toBe(922000)
      expect(await stock()).toBe(5)

      const saved = await prisma.orderRequest.findUniqueOrThrow({
        where: { id: result.data.id! },
        include: { items: true },
      })

      expect(saved.items).toHaveLength(1)
      expect(saved.items[0]!.quantity).toBe(2)
      expect(saved.items[0]!.sizeSnapshot).toBe('ONE SIZE')
      expect(saved.notificationStatus).toBe('PENDING')
      expect(saved.notificationAttempts).toBe(0)
      expect(saved.nextNotificationAt).not.toBeNull()
      expect(saved.orderId).toBeNull()

      const orderCount = await prisma.order.count({
        where: {
          items: { some: { productId } },
        },
      })

      expect(orderCount).toBe(0)
    })

    it('handles concurrent identical requests', async () => {
      const body = {
        idempotencyKey: createKey(),
        deliveryMethod: 'cdek',
        items: [
          { productId, variantId, quantity: 1 },
        ],
      }

      const results = await Promise.all([
        post(body),
        post(body),
      ])

      expect(
        results.map(result => result.status).sort(),
      ).toEqual([200, 201])

      expect(results[0]!.data.id).toBe(
        results[1]!.data.id,
      )

      const count = await prisma.orderRequest.count({
        where: {
          idempotencyKey: body.idempotencyKey,
        },
      })

      expect(count).toBe(1)
      expect(await stock()).toBe(5)
    })

    it('rejects changed data with the same key', async () => {
      const body = {
        idempotencyKey: createKey(),
        deliveryMethod: 'cdek',
        items: [
          { productId, variantId, quantity: 1 },
        ],
      }

      const first = await post(body)

      expect(first.status).toBe(201)

      const conflict = await post({
        ...body,
        items: [
          { productId, variantId, quantity: 2 },
        ],
      })

      expect(conflict.status).toBe(409)
      expect(await stock()).toBe(5)
    })

    it('rolls back a request when stock is insufficient', async () => {
      const key = createKey()

      const result = await post({
        idempotencyKey: key,
        deliveryMethod: 'cdek',
        items: [
          { productId, variantId, quantity: 6 },
        ],
      })

      expect(result.status).toBe(422)

      const saved = await prisma.orderRequest.findUnique({
        where: { idempotencyKey: key },
      })

      expect(saved).toBeNull()
      expect(await stock()).toBe(5)
    })
  },
)
