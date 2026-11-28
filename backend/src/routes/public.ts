import { Router } from 'express'
import { Prisma } from '@prisma/client'
import { prisma } from '../lib/db.js'
import { listProductsSchema } from '../lib/validation.js'
import { relations, toPublicProduct } from '../services/products.js'

export const publicRouter = Router()

publicRouter.get('/products', async (req, res) => {
  const query = listProductsSchema.parse(req.query)
  const where: Prisma.ProductWhereInput = {
    active: true,
    ...(query.category ? { category: query.category } : {}),
    ...(query.search ? { name: { contains: query.search, mode: 'insensitive' } } : {}),
    ...(query.cursor ? { id: { gt: query.cursor } } : {}),
  }
  const found = await prisma.product.findMany({
    where,
    include: relations,
    orderBy: { id: 'asc' },
    take: query.limit + 1,
  })
  const hasMore = found.length > query.limit
  const items = found.slice(0, query.limit)
  res.json({
    items: items.map(toPublicProduct),
    nextCursor: hasMore ? items.at(-1)?.id ?? null : null,
  })
})

publicRouter.get('/products/:id', async (req, res) => {
  const product = await prisma.product.findFirst({
    where: { id: req.params.id, active: true },
    include: relations,
  })
  if (!product) {
    res.status(404).json({ error: 'Product not found' })
    return
  }
  res.json(toPublicProduct(product))
})
