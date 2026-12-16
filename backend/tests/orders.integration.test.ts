import { randomUUID } from 'node:crypto'
import type { Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

describe.skipIf(process.env.RUN_ORDER_INTEGRATION !== '1')(
  'PostgreSQL order lifecycle',
  () => {
    let server: Server | undefined
    let prisma: typeof import('../src/lib/db.js').prisma
    let baseUrl: string
    let variantId: string

    const productId = `test-order-${randomUUID().slice(0, 16)}`
    const adminToken = randomUUID() + randomUUID()

    const post = async (path: string, body: unknown, admin = false) => {
      const response = await fetch(`${baseUrl}${path}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(admin ? { authorization: `Bearer ${adminToken}` } : {}),
        },
        body: JSON.stringify(body),
      })

      return {
        status: response.status,
        data: await response.json() as { id?: string; error?: string },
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
        throw new Error('Integration tests require the local test database')
      }

      process.env.ADMIN_TOKEN = adminToken

      const db = await import('../src/lib/db.js')
      prisma = db.prisma

      const product = await prisma.product.create({
        data: {
          id: productId,
          name: 'Order Integration Test',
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
        await new Promise<void>(resolve => server!.close(() => resolve()))
      }

      if (!prisma) return

      const orders = await prisma.order.findMany({
        where: { items: { some: { productId } } },
        select: { id: true },
      })
      const ids = orders.map(order => order.id)

      await prisma.orderItem.deleteMany({
        where: { orderId: { in: ids } },
      })
      await prisma.order.deleteMany({
        where: { id: { in: ids } },
      })
      await prisma.productVariant.deleteMany({
        where: { productId },
      })
      await prisma.product.deleteMany({
        where: { id: productId },
      })

      await prisma.$disconnect()
    }, 20000)

    it('handles retries, cancellation and competing buyers', async () => {
      const body = {
        idempotencyKey: randomUUID(),
        deliveryMethod: 'cdek',
        items: [{ productId, variantId, quantity: 1 }],
      }

      const repeated = await Promise.all([
        post('/api/orders', body),
        post('/api/orders', body),
      ])

      expect(repeated.map(r => r.status).sort()).toEqual([200, 201])
      expect(repeated[0]!.data.id).toBe(repeated[1]!.data.id)
      expect(await stock()).toBe(4)

      const conflict = await post('/api/orders', {
        ...body,
        items: [{ productId, variantId, quantity: 2 }],
      })

      expect(conflict.status).toBe(409)
      expect(await stock()).toBe(4)

      const orderId = repeated[0]!.data.id

      const cancelled = await post(
        `/api/admin/orders/${orderId}/cancel`, {}, true,
      )
      expect(cancelled.status).toBe(200)
      expect(await stock()).toBe(5)

      const cancelledAgain = await post(
        `/api/admin/orders/${orderId}/cancel`, {}, true,
      )
      expect(cancelledAgain.status).toBe(409)
      expect(await stock()).toBe(5)

      const buyers = await Promise.all([
        post('/api/orders', {
          ...body,
          idempotencyKey: randomUUID(),
          items: [{ productId, variantId, quantity: 5 }],
        }),
        post('/api/orders', {
          ...body,
          idempotencyKey: randomUUID(),
          items: [{ productId, variantId, quantity: 5 }],
        }),
      ])

      expect(buyers.filter(r => r.status === 201)).toHaveLength(1)
      expect(buyers.filter(r => [409, 422].includes(r.status)))
        .toHaveLength(1)
      expect(await stock()).toBe(0)

      const winner = buyers.find(r => r.status === 201)!
      const released = await post(
        `/api/admin/orders/${winner.data.id}/cancel`, {}, true,
      )

      expect(released.status).toBe(200)
      expect(await stock()).toBe(5)
    }, 30000)
  },
)
