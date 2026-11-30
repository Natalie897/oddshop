import { describe, expect, it } from 'vitest'
import { canReleaseReservation } from '../src/modules/orders/release-policy.js'

const now = new Date('2026-11-30T12:00:00Z')

describe('order reservation release policy', () => {
  it('allows manual cancellation of an unpaid order', () => {
    expect(canReleaseReservation({
      status: 'NEW',
      paymentStatus: 'NOT_STARTED',
      expiresAt: new Date('2026-11-30T13:00:00Z'),
    }, false, now)).toBe(true)
  })

  it('allows expired reservation release', () => {
    expect(canReleaseReservation({
      status: 'NEW',
      paymentStatus: 'NOT_STARTED',
      expiresAt: new Date('2026-11-30T11:00:00Z'),
    }, true, now)).toBe(true)
  })

  it('does not release a reservation before expiration', () => {
    expect(canReleaseReservation({
      status: 'NEW',
      paymentStatus: 'NOT_STARTED',
      expiresAt: new Date('2026-11-30T13:00:00Z'),
    }, true, now)).toBe(false)
  })

  it('does not release a paid order', () => {
    expect(canReleaseReservation({
      status: 'PAID',
      paymentStatus: 'SUCCEEDED',
      expiresAt: new Date('2026-11-30T11:00:00Z'),
    }, true, now)).toBe(false)
  })

  it('does not release an order with pending payment', () => {
    expect(canReleaseReservation({
      status: 'NEW',
      paymentStatus: 'PENDING',
      expiresAt: new Date('2026-11-30T11:00:00Z'),
    }, true, now)).toBe(false)
  })

  it('does not release a cancelled order again', () => {
    expect(canReleaseReservation({
      status: 'CANCELLED',
      paymentStatus: 'NOT_STARTED',
      expiresAt: new Date('2026-11-30T11:00:00Z'),
    }, true, now)).toBe(false)
  })
})
