import { timingSafeEqual } from 'node:crypto'
import type { RequestHandler } from 'express'

export function constantTimeEqual(a: string, b: string): boolean {
  const one = Buffer.from(a, 'utf8')
  const two = Buffer.from(b, 'utf8')
  return one.length === two.length && timingSafeEqual(one, two)
}

export const requireAdmin: RequestHandler = (req, res, next) => {
  const secret = process.env.ADMIN_TOKEN
  if (!secret || secret.length < 32) {
    res.status(503).json({ error: 'Admin authentication is not configured' })
    return
  }
  const header = req.header('authorization') ?? ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  if (!token || !constantTimeEqual(token, secret)) {
    res.status(401).json({ error: 'Unauthorized' })
    return
  }
  next()
}
