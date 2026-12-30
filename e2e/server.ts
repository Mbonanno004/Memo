import { createServer } from 'node:http'
import { createTestDb } from '../tests/db/pg.ts'
import { pgBackend } from '../tests/db/pgBackend.ts'

/** Stands in for Supabase in browser tests. Any new email becomes an account; "wrong" is the wrong password. */
const db = await createTestDb()
const accounts = new Map<string, Promise<string>>()

const handlers: Record<string, (body: any) => Promise<unknown>> = {
  '/sign-in': async ({ email }) => {
    if (!accounts.has(email)) accounts.set(email, db.addUser())
    return { userId: await accounts.get(email) }
  },
  '/push': ({ userId, device, ops }) => pgBackend(db, userId).push(device, ops),
  '/pull': ({ userId, rev }) => pgBackend(db, userId).pull(rev),
}

createServer(async (request, response) => {
  response.setHeader('access-control-allow-origin', '*')
  response.setHeader('access-control-allow-headers', 'content-type')
  if (request.method === 'OPTIONS' || request.url === '/') return response.end('ok')
  try {
    let text = ''
    for await (const chunk of request) text += chunk
    const body = JSON.parse(text)
    if (body.password === 'wrong') response.statusCode = 401
    response.end(JSON.stringify(await handlers[request.url!](body)))
  } catch (error) {
    response.statusCode = 500
    response.end(String(error))
  }
}).listen(4174, () => console.log('ready'))
