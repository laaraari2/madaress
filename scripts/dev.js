import process from 'node:process'
import { createServer as createViteServer } from 'vite'
import { createSettingsServer } from '../server/server.js'

const api = createSettingsServer()
let vite
let shuttingDown = false

async function shutdown() {
  if (shuttingDown) return
  shuttingDown = true
  const closers = []
  if (vite) closers.push(vite.close())
  closers.push(api.close())
  await Promise.allSettled(closers)
}

try {
  const apiAddress = await api.listen()
  vite = await createViteServer()
  await vite.listen()
  const viteAddress = vite.httpServer.address()
  console.log(`Settings API: http://${apiAddress.address}:${apiAddress.port}`)
  console.log(`Web app:      http://${viteAddress.address}:${viteAddress.port}`)
  process.once('SIGINT', shutdown)
  process.once('SIGTERM', shutdown)
} catch (error) {
  console.error('Failed to start the application:', error)
  await shutdown()
  process.exitCode = 1
}
