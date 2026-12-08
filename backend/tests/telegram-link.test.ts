
import { describe, expect, it } from 'vitest'

import {
  buildSellerTelegramUrl,
} from '../src/modules/telegram/seller-link.js'

describe('Seller Telegram link', () => {
  it('creates a link with the request number', () => {
    const result = buildSellerTelegramUrl(
      125,
      'oddshop_example',
    )

    const url = new URL(result!)

    expect(url.hostname).toBe('t.me')
    expect(url.pathname).toBe('/oddshop_example')

    expect(url.searchParams.get('text')).toBe(
      'Здравствуйте! Хочу оформить заявку ODD SHOP №125.',
    )
  })

  it('removes the leading @ from username', () => {
    expect(
      buildSellerTelegramUrl(125, '@oddshop_example'),
    ).toBe(
      buildSellerTelegramUrl(125, 'oddshop_example'),
    )
  })

  it('returns null when username is missing', () => {
    expect(
      buildSellerTelegramUrl(125, undefined),
    ).toBeNull()
  })

  it('rejects invalid usernames', () => {
    expect(
      buildSellerTelegramUrl(125, 'https://example.com'),
    ).toBeNull()
  })
})
