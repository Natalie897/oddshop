import 'dotenv/config'
import { app } from './app.js'
import { prisma } from './lib/db.js'

const port = Number(process.env.PORT ?? 3001)
const token = process.env.ADMIN_TOKEN ?? ''
if (token.length < 32 || token.startsWith('replace-this')) {
  throw new Error('Set ADMIN_TOKEN to a new random secret of 32+ characters in backend/.env')
}
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT')

const server = app.listen(port, () => console.log(`ODD backend listening at http://localhost:${port}`))

const shutdown = async () => {
  server.close(async () => {
    await prisma.$disconnect()
    process.exit(0)
  })
}
process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)
