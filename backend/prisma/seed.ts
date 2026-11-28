import 'dotenv/config'
import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'

const connectionString = process.env.DATABASE_URL
if (!connectionString) throw new Error('DATABASE_URL is required')
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) })

const catalog = [
  { id: 'odd-cap-checkered', name: 'ODD CAP - CHECKERED', category: 'caps', price: 5200, sku: 'CAP / ODD 001', count: 3, sizes: ['ONE SIZE'] },
  { id: 'odd-cap-black', name: 'ODD CAP - BLACK', category: 'caps', price: 5200, sku: 'CAP / ODD 002', count: 3, sizes: ['ONE SIZE'] },
  { id: 'odd-cap-dark-blue', name: 'ODD CAP - DARK BLUE', category: 'caps', price: 5200, sku: 'CAP / ODD 003', count: 3, sizes: ['ONE SIZE'] },
  { id: 'odd-cap-jeans', name: 'ODD CAP - JEANS', category: 'caps', price: 5200, sku: 'CAP / ODD 004', count: 4, sizes: ['ONE SIZE'] },
  { id: 'odd-cap-beige', name: 'ODD CAP - BEIGE', category: 'caps', price: 5200, sku: 'CAP / ODD 005', count: 3, sizes: ['ONE SIZE'] },
  { id: 'odd-tote-dark-blue', name: 'BAG BLU - NEW EDITION 2026', category: 'bags', price: 2700, sku: 'TOTE / ODD 001', count: 1, sizes: [null] },
  { id: 'odd-cap-gray', name: 'ODD CAP - GRAY', category: 'caps', price: 5200, sku: 'CAP / ODD 006', count: 3, sizes: ['ONE SIZE'] },
  { id: 'odd-tee-black', name: 'T-SHIRT - 1 EDITION 2026', category: 't-shirts', price: 4900, sku: 'TEE / ODD 001', count: 3, sizes: ['S', 'M', 'L', 'XL'] },
  { id: 'odd-cap-brown', name: 'ODD CAP - BROWN', category: 'caps', price: 5200, sku: 'CAP / ODD 007', count: 3, sizes: ['ONE SIZE'] },
] as const

function imageUrls(id: string, count: number) {
  return Array.from({ length: count }, (_, index) =>
    `/images/products/gallery/${id}-${String(index + 1).padStart(2, '0')}.webp`,
  )
}

for (const item of catalog) {
  const images = imageUrls(item.id, item.count)
  // Upsert without overriding prices, photos or inventory on subsequent runs.
  await db.product.upsert({
    where: { id: item.id },
    update: {},
    create: {
      id: item.id,
      name: item.name,
      category: item.category,
      sku: item.sku,
      images: { create: images.map((url, position) => ({ url, position })) },
      variants: {
        create: item.sizes.map(size => ({
          sku: `${item.id}-${(size ?? 'default').toLowerCase().replace(/\s+/g, '-')}`,
          size,
          priceRub: item.price,
          stock: 0, // Only a manager can confirm real quantities.
        })),
      },
    },
  })
}
console.log(`Seeded ${catalog.length} ODD products without modifying existing records`)
await db.$disconnect()
