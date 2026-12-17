import { Router } from 'express'
import { prisma } from '../lib/db.js'
import { requireAdmin } from '../lib/security.js'
import {
  createProductSchema,
  createVariantSchema,
  replaceImagesSchema,
  stockChangeSchema,
  updateProductSchema,
  updateVariantSchema,
} from '../lib/validation.js'
import { relations, toAdminProduct } from '../services/products.js'

export const adminRouter = Router()
adminRouter.use(requireAdmin)

adminRouter.get('/products', async (_req, res) => {
  const products = await prisma.product.findMany({ orderBy: { id: 'asc' }, take: 500, include: relations })
  res.json({ items: products.map(toAdminProduct) })
})

adminRouter.post('/products', async (req, res) => {
  const data = createProductSchema.parse(req.body)
  const product = await prisma.product.create({
    data: {
      id: data.id,
      name: data.name,
      description: data.description,
      category: data.category,
      sku: data.sku,
      active: data.active,
      discountPercent: data.discountPercent,
      images: { create: data.images.map((url, position) => ({ url, position })) },
      variants: { create: data.variants },
    },
    include: relations,
  })
  res.status(201).json(toAdminProduct(product))
})

adminRouter.patch('/products/:id', async (req, res) => {
  const data = updateProductSchema.parse(req.body)
  const product = await prisma.product.update({
    where: { id: req.params.id },
    data,
    include: relations,
  })
  res.json(toAdminProduct(product))
})

// Replace images atomically; archive names/paths are preserved.
adminRouter.put('/products/:id/images', async (req, res) => {
  const { images } = replaceImagesSchema.parse(req.body)
  const id = req.params.id
  const product = await prisma.$transaction(async tx => {
    await tx.product.findUniqueOrThrow({ where: { id } })
    await tx.productImage.deleteMany({ where: { productId: id } })
    if (images.length) {
      await tx.productImage.createMany({ data: images.map((url, position) => ({ productId: id, url, position })) })
    }
    return tx.product.findUniqueOrThrow({ where: { id }, include: relations })
  })
  res.json(toAdminProduct(product))
})

adminRouter.post('/products/:id/variants', async (req, res) => {
  const data = createVariantSchema.parse(req.body)
  const variant = await prisma.productVariant.create({ data: { ...data, productId: req.params.id } })
  res.status(201).json(variant)
})

adminRouter.patch('/variants/:id', async (req, res) => {
  const data = updateVariantSchema.parse(req.body)
  const variant = await prisma.productVariant.update({ where: { id: req.params.id }, data })
  res.json(variant)
})

// Atomically adjust stock. Two simultaneous requests cannot spend the same units.
// Order backend can use the same technique inside its order-creation transaction.
adminRouter.patch('/variants/:id/stock', async (req, res) => {
  const { delta } = stockChangeSchema.parse(req.body)
  const id = req.params.id
  const result = await prisma.productVariant.updateMany({
    where: { id, ...(delta < 0 ? { stock: { gte: -delta } } : {}) },
    data: { stock: { increment: delta } },
  })
  if (!result.count) {
    const variant = await prisma.productVariant.findUnique({ where: { id } })
    res.status(variant ? 409 : 404).json({ error: variant ? 'Not enough stock' : 'Variant not found' })
    return
  }
  const variant = await prisma.productVariant.findUniqueOrThrow({ where: { id } })
  res.json(variant)
})
