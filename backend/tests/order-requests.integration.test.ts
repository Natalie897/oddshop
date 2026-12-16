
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

        const orders = await prisma.order.findMany({
          where: {
            items: { some: { productId } },
          },
          select: { id: true },
        })

        const orderIds = orders.map(order => order.id)

        await prisma.orderItem.deleteMany({
          where: { orderId: { in: orderIds } },
        })

        await prisma.order.deleteMany({
          where: { id: { in: orderIds } },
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

    const adminPost = async (
      id: string,
      action = 'confirm',
      authorized = true,
    ) => {
      const response = await fetch(
        `${baseUrl}/api/admin/order-requests/${id}/${action}`,
        {
          method: 'POST',
          headers: authorized
            ? {
                authorization: `Bearer ${process.env.ADMIN_TOKEN}`,
              }
            : {},
        },
      )

      return {
        status: response.status,
        data: await response.json() as {
          request?: {
            id: string
            status: string
            orderId: string | null
            totalKop: number
          }
          error?: string
          code?: string
        },
      }
    }

    let variantSequence = 0

    const makeVariant = async (quantity = 5) => {
      const suffix = `T${++variantSequence}`

      return prisma.productVariant.create({
        data: {
          productId,
          sku: `${productId}-${suffix}`,
          size: suffix,
          priceRub: 5200,
          stock: quantity,
          active: true,
        },
      })
    }

    const getStock = async (id: string) => {
      const variant = await prisma.productVariant.findUniqueOrThrow({
        where: { id },
      })

      return variant.stock
    }

    const makeRequest = async (
      items: Array<{ variantId: string; quantity: number }>,
    ) => {
      const result = await post({
        idempotencyKey: createKey(),
        deliveryMethod: 'cdek',
        customerName: 'Confirm Test Buyer',
        deliveryCity: 'Moscow',
        items: items.map(item => ({
          productId,
          ...item,
        })),
      })

      expect(result.status).toBe(201)
      expect(result.data.id).toBeTruthy()

      return {
        id: result.data.id!,
        totalKop: result.data.totalKop,
      }
    }

    it('confirms a request and reserves stock', async () => {
      const variant = await makeVariant()

      const request = await makeRequest([
        { variantId: variant.id, quantity: 2 },
      ])

      const result = await adminPost(request.id)

      expect(result.status).toBe(200)
      expect(result.data.request?.status).toBe('CONFIRMED')
      expect(result.data.request?.orderId).toBeTruthy()
      expect(result.data.request?.totalKop).toBe(request.totalKop)
      expect(await getStock(variant.id)).toBe(3)

      const order = await prisma.order.findUniqueOrThrow({
        where: { id: result.data.request!.orderId! },
        include: { items: true },
      })

      expect(order.total).toBe(request.totalKop)
      expect(order.customerName).toBe('Confirm Test Buyer')
      expect(order.deliveryCity).toBe('Moscow')
      expect(order.items).toHaveLength(1)
      expect(order.items[0]!.quantity).toBe(2)
      expect(order.items[0]!.reservationStatus).toBe('ACTIVE')
    })

    it('returns the same order on repeated confirmation', async () => {
      const variant = await makeVariant()

      const request = await makeRequest([
        { variantId: variant.id, quantity: 2 },
      ])

      const first = await adminPost(request.id)
      const second = await adminPost(request.id)

      expect(first.status).toBe(200)
      expect(second.status).toBe(200)
      expect(first.data.request?.orderId).toBeTruthy()
      expect(second.data.request?.orderId)
        .toBe(first.data.request?.orderId)

      expect(await getStock(variant.id)).toBe(3)

      expect(await prisma.order.count({
        where: {
          items: { some: { variantId: variant.id } },
        },
      })).toBe(1)
    })

    it('handles concurrent confirmation', async () => {
      const variant = await makeVariant()

      const request = await makeRequest([
        { variantId: variant.id, quantity: 2 },
      ])

      const results = await Promise.all([
        adminPost(request.id),
        adminPost(request.id),
      ])

      expect(results.map(result => result.status))
        .toEqual([200, 200])

      expect(results[0]!.data.request?.orderId).toBeTruthy()

      expect(results[0]!.data.request?.orderId)
        .toBe(results[1]!.data.request?.orderId)

      expect(await getStock(variant.id)).toBe(3)

      expect(await prisma.order.count({
        where: {
          items: { some: { variantId: variant.id } },
        },
      })).toBe(1)
    })

    it('prevents competing requests from overselling', async () => {
      const variant = await makeVariant(1)

      const first = await makeRequest([
        { variantId: variant.id, quantity: 1 },
      ])

      const second = await makeRequest([
        { variantId: variant.id, quantity: 1 },
      ])

      const results = await Promise.all([
        adminPost(first.id),
        adminPost(second.id),
      ])

      expect(results.map(result => result.status).sort())
        .toEqual([200, 409])

      const rejected = results.find(result => result.status === 409)

      expect(rejected?.data.code).toBe('INSUFFICIENT_STOCK')
      expect(await getStock(variant.id)).toBe(0)

      const saved = await prisma.orderRequest.findMany({
        where: { id: { in: [first.id, second.id] } },
      })

      expect(saved.map(request => request.status).sort())
        .toEqual(['CONFIRMED', 'NEW'])

      expect(await prisma.order.count({
        where: {
          items: { some: { variantId: variant.id } },
        },
      })).toBe(1)
    })

    it('rejects confirmation when stock has changed', async () => {
      const variant = await makeVariant(2)

      const request = await makeRequest([
        { variantId: variant.id, quantity: 2 },
      ])

      await prisma.productVariant.update({
        where: { id: variant.id },
        data: { stock: 1 },
      })

      const result = await adminPost(request.id)

      expect(result.status).toBe(409)
      expect(result.data.code).toBe('INSUFFICIENT_STOCK')
      expect(await getStock(variant.id)).toBe(1)

      const saved = await prisma.orderRequest.findUniqueOrThrow({
        where: { id: request.id },
      })

      expect(saved.status).toBe('NEW')
      expect(saved.orderId).toBeNull()
      expect(saved.confirmedAt).toBeNull()
    })

    it('rolls back all reservations when a later item fails', async () => {
      const variants = [
        await makeVariant(),
        await makeVariant(),
      ].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

      const first = variants[0]!
      const second = variants[1]!

      const request = await makeRequest([
        { variantId: first.id, quantity: 2 },
        { variantId: second.id, quantity: 2 },
      ])

      await prisma.productVariant.update({
        where: { id: second.id },
        data: { stock: 0 },
      })

      const result = await adminPost(request.id)

      expect(result.status).toBe(409)
      expect(result.data.code).toBe('INSUFFICIENT_STOCK')

      expect(await getStock(first.id)).toBe(5)
      expect(await getStock(second.id)).toBe(0)

      const saved = await prisma.orderRequest.findUniqueOrThrow({
        where: { id: request.id },
      })

      expect(saved.status).toBe('NEW')
      expect(saved.orderId).toBeNull()
      expect(saved.confirmedAt).toBeNull()

      expect(await prisma.order.count({
        where: {
          items: {
            some: {
              variantId: { in: [first.id, second.id] },
            },
          },
        },
      })).toBe(0)
    })

    it('rejects confirmation of a cancelled request', async () => {
      const variant = await makeVariant()

      const request = await makeRequest([
        { variantId: variant.id, quantity: 1 },
      ])

      const cancelled = await adminPost(request.id, 'cancel')

      expect(cancelled.status).toBe(200)
      expect(cancelled.data.request?.status).toBe('CANCELLED')

      const result = await adminPost(request.id)

      expect(result.status).toBe(409)
      expect(result.data.code).toBe('INVALID_STATUS')
      expect(await getStock(variant.id)).toBe(5)
    })

    it('returns 404 for a missing request', async () => {
      const result = await adminPost(randomUUID())

      expect(result.status).toBe(404)
      expect(result.data.code).toBe('REQUEST_NOT_FOUND')
    })

    it('rejects confirmation without authorization', async () => {
      const variant = await makeVariant()

      const request = await makeRequest([
        { variantId: variant.id, quantity: 1 },
      ])

      const result = await adminPost(
        request.id,
        'confirm',
        false,
      )

      expect(result.status).toBe(401)
      expect(await getStock(variant.id)).toBe(5)

      const saved = await prisma.orderRequest.findUniqueOrThrow({
        where: { id: request.id },
      })

      expect(saved.status).toBe('NEW')
      expect(saved.orderId).toBeNull()
    })


    it('synchronizes request on order cancellation', async () => {
      const variant = await makeVariant()

      const request = await makeRequest([
        { variantId: variant.id, quantity: 2 },
      ])

      const confirmed = await adminPost(request.id)

      expect(confirmed.status).toBe(200)
      expect(await getStock(variant.id)).toBe(3)

      const orderId = confirmed.data.request!.orderId!

      const cancel = () => fetch(
        `${baseUrl}/api/admin/orders/${orderId}/cancel`,
        {
          method: 'POST',
          headers: {
            authorization: `Bearer ${process.env.ADMIN_TOKEN}`,
          },
        },
      )

      expect((await cancel()).status).toBe(200)
      expect(await getStock(variant.id)).toBe(5)

      const saved = await prisma.orderRequest.findUniqueOrThrow({
        where: { id: request.id },
      })

      expect(saved.status).toBe('CANCELLED')
      expect(saved.orderId).toBe(orderId)

      const order = await prisma.order.findUniqueOrThrow({
        where: { id: orderId },
        include: { items: true },
      })

      expect(order.status).toBe('CANCELLED')
      expect(order.items[0]!.reservationStatus).toBe('RELEASED')

      expect((await cancel()).status).toBe(409)
      expect(await getStock(variant.id)).toBe(5)

      const retry = await adminPost(request.id)

      expect(retry.status).toBe(409)
      expect(retry.data.code).toBe('INVALID_STATUS')
    })

    it('synchronizes request when reservation expires', async () => {
      const variant = await makeVariant()

      const request = await makeRequest([
        { variantId: variant.id, quantity: 2 },
      ])

      const confirmed = await adminPost(request.id)

      expect(confirmed.status).toBe(200)

      const orderId = confirmed.data.request!.orderId!

      await prisma.order.update({
        where: { id: orderId },
        data: {
          expiresAt: new Date(Date.now() - 60000),
        },
      })

      const { releaseOrderReservation } = await import(
        '../src/modules/orders/release-service.js'
      )

      await releaseOrderReservation(orderId, true)

      const saved = await prisma.orderRequest.findUniqueOrThrow({
        where: { id: request.id },
      })

      expect(saved.status).toBe('CANCELLED')
      expect(saved.orderId).toBe(orderId)
      expect(await getStock(variant.id)).toBe(5)

      const order = await prisma.order.findUniqueOrThrow({
        where: { id: orderId },
        include: { items: true },
      })

      expect(order.status).toBe('CANCELLED')
      expect(order.items[0]!.reservationStatus).toBe('RELEASED')

      await expect(
        releaseOrderReservation(orderId, true),
      ).rejects.toMatchObject({ statusCode: 409 })

      expect(await getStock(variant.id)).toBe(5)
    })

    it('does not release an unexpired Telegram reservation', async () => {
      const variant = await makeVariant()

      const request = await makeRequest([
        { variantId: variant.id, quantity: 2 },
      ])

      const confirmed = await adminPost(request.id)

      expect(confirmed.status).toBe(200)

      const orderId = confirmed.data.request!.orderId!

      const { releaseOrderReservation } = await import(
        '../src/modules/orders/release-service.js'
      )

      await expect(
        releaseOrderReservation(orderId, true),
      ).rejects.toMatchObject({ statusCode: 409 })

      const saved = await prisma.orderRequest.findUniqueOrThrow({
        where: { id: request.id },
      })

      expect(saved.status).toBe('CONFIRMED')
      expect(await getStock(variant.id)).toBe(3)
    })


    const orderAction = async (
      id: string,
      action = 'pay',
      authorized = true,
    ) => {
      const response = await fetch(
        `${baseUrl}/api/admin/orders/${id}/${action}`,
        {
          method: 'POST',
          headers: authorized
            ? {
                authorization: `Bearer ${process.env.ADMIN_TOKEN}`,
              }
            : {},
        },
      )

      return {
        status: response.status,
        data: await response.json() as {
          id?: string
          status?: string
          paymentStatus?: string
          error?: string
          code?: string
        },
      }
    }

    const makeConfirmedOrder = async () => {
      const variant = await makeVariant()

      const request = await makeRequest([
        { variantId: variant.id, quantity: 2 },
      ])

      const confirmed = await adminPost(request.id)

      expect(confirmed.status).toBe(200)
      expect(confirmed.data.request?.orderId).toBeTruthy()
      expect(await getStock(variant.id)).toBe(3)

      return {
        variantId: variant.id,
        requestId: request.id,
        orderId: confirmed.data.request!.orderId!,
      }
    }

    const readPaymentOrder = (id: string) =>
      prisma.order.findUniqueOrThrow({
        where: { id },
        include: { items: true },
      })

    it('marks a Telegram order paid', async () => {
      const fixture = await makeConfirmedOrder()

      const result = await orderAction(fixture.orderId)

      expect(result.status).toBe(200)
      expect(result.data.id).toBe(fixture.orderId)
      expect(result.data.status).toBe('PAID')
      expect(result.data.paymentStatus).toBe('SUCCEEDED')

      const order = await readPaymentOrder(fixture.orderId)

      expect(order.status).toBe('PAID')
      expect(order.paymentStatus).toBe('SUCCEEDED')
      expect(order.items).toHaveLength(1)
      expect(order.items[0]!.reservationStatus).toBe('CONSUMED')
      expect(await getStock(fixture.variantId)).toBe(3)

      const request = await prisma.orderRequest.findUniqueOrThrow({
        where: { id: fixture.requestId },
      })

      expect(request.status).toBe('CONFIRMED')
    })

    it('handles repeated manual payment', async () => {
      const fixture = await makeConfirmedOrder()

      const first = await orderAction(fixture.orderId)
      const second = await orderAction(fixture.orderId)

      expect(first.status).toBe(200)
      expect(second.status).toBe(200)
      expect(second.data).toEqual(first.data)
      expect(await getStock(fixture.variantId)).toBe(3)

      const order = await readPaymentOrder(fixture.orderId)

      expect(order.items[0]!.reservationStatus).toBe('CONSUMED')
    })

    it('handles concurrent manual payment', async () => {
      const fixture = await makeConfirmedOrder()

      const results = await Promise.all([
        orderAction(fixture.orderId),
        orderAction(fixture.orderId),
      ])

      expect(results.map(result => result.status))
        .toEqual([200, 200])

      expect(results[0]!.data).toEqual(results[1]!.data)
      expect(await getStock(fixture.variantId)).toBe(3)

      const order = await readPaymentOrder(fixture.orderId)

      expect(order.status).toBe('PAID')
      expect(order.paymentStatus).toBe('SUCCEEDED')
      expect(order.items[0]!.reservationStatus).toBe('CONSUMED')
    })

    it('rejects payment of a cancelled order', async () => {
      const fixture = await makeConfirmedOrder()

      const cancelled = await orderAction(
        fixture.orderId,
        'cancel',
      )

      expect(cancelled.status).toBe(200)

      const result = await orderAction(fixture.orderId)

      expect(result.status).toBe(409)
      expect(result.data.code).toBe('INVALID_STATUS')
      expect(await getStock(fixture.variantId)).toBe(5)

      const order = await readPaymentOrder(fixture.orderId)

      expect(order.status).toBe('CANCELLED')
      expect(order.paymentStatus).toBe('NOT_STARTED')
      expect(order.items[0]!.reservationStatus).toBe('RELEASED')
    })

    it('rejects payment after reservation expiration', async () => {
      const fixture = await makeConfirmedOrder()

      await prisma.order.update({
        where: { id: fixture.orderId },
        data: {
          expiresAt: new Date(Date.now() - 60000),
        },
      })

      const result = await orderAction(fixture.orderId)

      expect(result.status).toBe(409)
      expect(result.data.code).toBe('INVALID_STATUS')

      const order = await readPaymentOrder(fixture.orderId)

      expect(order.status).toBe('NEW')
      expect(order.paymentStatus).toBe('NOT_STARTED')
      expect(order.items[0]!.reservationStatus).toBe('ACTIVE')
      expect(await getStock(fixture.variantId)).toBe(3)
    })

    it('serializes competing payment and cancellation', async () => {
      const fixture = await makeConfirmedOrder()

      const [paid, cancelled] = await Promise.all([
        orderAction(fixture.orderId),
        orderAction(fixture.orderId, 'cancel'),
      ])

      expect([paid.status, cancelled.status].sort())
        .toEqual([200, 409])

      const order = await readPaymentOrder(fixture.orderId)

      const request = await prisma.orderRequest.findUniqueOrThrow({
        where: { id: fixture.requestId },
      })

      if (paid.status === 200) {
        expect(order.status).toBe('PAID')
        expect(order.paymentStatus).toBe('SUCCEEDED')
        expect(order.items[0]!.reservationStatus).toBe('CONSUMED')
        expect(request.status).toBe('CONFIRMED')
        expect(await getStock(fixture.variantId)).toBe(3)
      } else {
        expect(order.status).toBe('CANCELLED')
        expect(order.paymentStatus).toBe('NOT_STARTED')
        expect(order.items[0]!.reservationStatus).toBe('RELEASED')
        expect(request.status).toBe('CANCELLED')
        expect(await getStock(fixture.variantId)).toBe(5)
      }
    })

    it('never releases a paid reservation', async () => {
      const fixture = await makeConfirmedOrder()

      expect((await orderAction(fixture.orderId)).status)
        .toBe(200)

      await prisma.order.update({
        where: { id: fixture.orderId },
        data: {
          expiresAt: new Date(Date.now() - 60000),
        },
      })

      const { releaseOrderReservation } = await import(
        '../src/modules/orders/release-service.js'
      )

      await expect(
        releaseOrderReservation(fixture.orderId, true),
      ).rejects.toMatchObject({ statusCode: 409 })

      expect(
        (await orderAction(fixture.orderId, 'cancel')).status,
      ).toBe(409)

      const order = await readPaymentOrder(fixture.orderId)

      expect(order.status).toBe('PAID')
      expect(order.items[0]!.reservationStatus).toBe('CONSUMED')
      expect(await getStock(fixture.variantId)).toBe(3)
    })

    it('rejects manual payment without authorization', async () => {
      const fixture = await makeConfirmedOrder()

      const result = await orderAction(
        fixture.orderId,
        'pay',
        false,
      )

      expect(result.status).toBe(401)

      const order = await readPaymentOrder(fixture.orderId)

      expect(order.status).toBe('NEW')
      expect(order.paymentStatus).toBe('NOT_STARTED')
      expect(order.items[0]!.reservationStatus).toBe('ACTIVE')
      expect(await getStock(fixture.variantId)).toBe(3)
    })

    it('rejects manual payment of a legacy checkout order', async () => {
      const fixture = await makeConfirmedOrder()

      // Simulate an order without a linked Telegram request.
      await prisma.orderRequest.update({
        where: { id: fixture.requestId },
        data: { orderId: null },
      })

      const result = await orderAction(fixture.orderId)

      expect(result.status).toBe(409)
      expect(result.data.code).toBe('INVALID_STATUS')

      const order = await readPaymentOrder(fixture.orderId)

      expect(order.status).toBe('NEW')
      expect(order.paymentStatus).toBe('NOT_STARTED')
      expect(order.items[0]!.reservationStatus).toBe('ACTIVE')
      expect(await getStock(fixture.variantId)).toBe(3)
    })


    const readAdminRequest = async (id: string) => {
      const response = await fetch(
        `${baseUrl}/api/admin/order-requests/${id}`,
        {
          headers: {
            authorization: `Bearer ${process.env.ADMIN_TOKEN}`,
          },
        },
      )

      expect(response.status).toBe(200)

      const data = await response.json() as {
        request: {
          id: string
          status: string
          orderId: string | null
          orderStatus: string | null
          paymentStatus: string | null
          expiresAt: string | null
        }
      }

      return data.request
    }

    it('exposes null order fields before confirmation', async () => {
      const variant = await makeVariant()

      const request = await makeRequest([
        { variantId: variant.id, quantity: 2 },
      ])

      const saved = await readAdminRequest(request.id)

      expect(saved).toMatchObject({
        status: 'NEW',
        orderId: null,
        orderStatus: null,
        paymentStatus: null,
        expiresAt: null,
      })
    })

    it('exposes reservation and payment state in admin responses', async () => {
      const fixture = await makeConfirmedOrder()

      const confirmed = await readAdminRequest(fixture.requestId)

      expect(confirmed).toMatchObject({
        status: 'CONFIRMED',
        orderId: fixture.orderId,
        orderStatus: 'NEW',
        paymentStatus: 'NOT_STARTED',
      })

      expect(confirmed.expiresAt).not.toBeNull()
      expect(Date.parse(confirmed.expiresAt!))
        .toBeGreaterThan(Date.now())

      expect((await orderAction(fixture.orderId)).status)
        .toBe(200)

      const paid = await readAdminRequest(fixture.requestId)

      expect(paid).toMatchObject({
        status: 'CONFIRMED',
        orderStatus: 'PAID',
        paymentStatus: 'SUCCEEDED',
        expiresAt: confirmed.expiresAt,
      })

      const response = await fetch(
        `${baseUrl}/api/admin/order-requests?status=CONFIRMED&limit=100`,
        {
          headers: {
            authorization: `Bearer ${process.env.ADMIN_TOKEN}`,
          },
        },
      )

      expect(response.status).toBe(200)

      const data = await response.json() as {
        items: Array<{ id: string }>
      }

      expect(
        data.items.find(item => item.id === fixture.requestId),
      ).toMatchObject({
        orderId: fixture.orderId,
        orderStatus: 'PAID',
        paymentStatus: 'SUCCEEDED',
        expiresAt: confirmed.expiresAt,
      })
    })

    it('exposes cancelled order state in admin detail', async () => {
      const fixture = await makeConfirmedOrder()

      expect(
        (await orderAction(fixture.orderId, 'cancel')).status,
      ).toBe(200)

      const saved = await readAdminRequest(fixture.requestId)

      expect(saved).toMatchObject({
        status: 'CANCELLED',
        orderId: fixture.orderId,
        orderStatus: 'CANCELLED',
        paymentStatus: 'NOT_STARTED',
      })

      expect(await getStock(fixture.variantId)).toBe(5)
    })

  },
)
