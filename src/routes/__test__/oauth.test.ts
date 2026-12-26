import type { AddressInfo } from 'node:net'

import { environment } from '#common/environment.js'
import { jest } from '@jest/globals'
import axios from 'axios'
import express from 'express'
import { Server } from 'node:http'

let server: Server
let url: string

const getViewerFromReq = jest.fn(
  async ({ req }: { req: express.Request }): Promise<{ id?: string }> =>
    req.headers['x-test-viewer'] === 'user' ? { id: '1' } : {}
)

beforeAll(async () => {
  jest.unstable_mockModule('../../connections.js', () => ({ connections: {} }))
  jest.unstable_mockModule('../../common/utils/getViewer.js', () => ({
    getViewerFromReq,
    getViewerFromUser: jest.fn(),
    getUserGroup: jest.fn(),
    roleAccess: [],
    authModes: [],
  }))
  const { oauth } = await import('../oauth/index.js')

  const app = express()
  app.use('/oauth', oauth)
  server = app.listen(0)
  const { port } = server.address() as AddressInfo
  url = `http://127.0.0.1:${port}/oauth`
}, 30000)

afterAll(() => {
  server.close()
})

const get = (path: string, viewer: 'user' | 'visitor' = 'user') =>
  axios.get(`${url}${path}`, {
    headers: { 'x-test-viewer': viewer },
    maxRedirects: 0,
    validateStatus: () => true,
  })

describe('oauth routes', () => {
  test('LikeCoin binding routes are removed', async () => {
    expect((await get('/likecoin')).status).toBe(404)
    expect((await get('/likecoin/callback?code=any')).status).toBe(404)
  })

  test('authorize redirects by login state', async () => {
    const site = `https://${environment.oauthSiteDomain}`

    const visitor = await get('/authorize?client_id=a', 'visitor')
    expect(visitor.headers.location).toMatch(`${site}/login?`)

    const user = await get('/authorize?client_id=a')
    expect(user.headers.location).toBe(`${site}/oauth/authorize?client_id=a`)
  })
})
