import type { ErrorRequestHandler, RequestHandler } from 'express'
import { Prisma } from '@prisma/client'
import { ZodError } from 'zod'

export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ error: 'Route not found' })
}

export const handleErrors: ErrorRequestHandler = (err: unknown, _req, res, _next) => {
  if (err instanceof ZodError) {
    res.status(400).json({ error: 'Invalid request', issues: err.issues.map(i => ({ field: i.path.join('.'), message: i.message })) })
    return
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      res.status(409).json({ error: 'Duplicate ID, SKU, size or image position' })
      return
    }
    if (err.code === 'P2025') {
      res.status(404).json({ error: 'Record not found' })
      return
    }
    if (err.code === 'P2003') {
      res.status(409).json({ error: 'Related record constraint failed' })
      return
    }
  }
  console.error('Request failed', err)
  res.status(500).json({ error: 'Internal server error' })
}
