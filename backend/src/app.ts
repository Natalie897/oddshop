import { adminOrderRequestsRouter } from './modules/order-requests/admin-router.js'
import { orderRequestsCreateRouter } from './modules/order-requests/create-router.js'
import { adminOrdersRouter } from './modules/orders/admin-router.js'
import { ordersCreateRouter } from './modules/orders/create-router.js'
import { ordersQuoteRouter } from './modules/orders/quote-router.js'
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import path from 'node:path'
import { publicRouter } from './routes/public.js'
import { adminRouter } from './routes/admin.js'
import { handleErrors, notFound } from './lib/errors.js'
import { prisma } from './lib/db.js'

export const app = express()
app.disable('x-powered-by')
app.use(helmet())
const allowed = (process.env.FRONTEND_ORIGINS ?? 'http://localhost:5173,http://127.0.0.1:5173')
  .split(',').map(v => v.trim()).filter(Boolean)
app.use(cors({ origin: (origin, callback) => {
  if (!origin || allowed.includes(origin)) callback(null, true)
  else callback(new Error('Origin is not permitted'))
} }))
app.use(express.json({ limit: '100kb' }))

app.get('/api/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`
    res.json({ status: 'ok' })
  } catch {
    res.status(503).json({ status: 'database-unavailable' })
  }
})
app.use('/api', publicRouter)
app.use('/api/orders', ordersQuoteRouter)
app.use('/api/orders', ordersCreateRouter)
app.use('/api/order-requests', orderRequestsCreateRouter)
app.use('/api/admin/orders', adminOrdersRouter)
app.use('/api/admin/order-requests', adminOrderRequestsRouter)
app.use('/api/admin', adminRouter)

// Lightweight internal admin UI. Token lives only in the current page memory.
const adminAssets = path.resolve(process.cwd(), 'public')
app.get('/admin', (_req, res) => res.sendFile(path.join(adminAssets, 'admin.html')))
app.use('/admin-assets', express.static(adminAssets, { dotfiles: 'deny' }))

app.use(notFound)
app.use(handleErrors)
