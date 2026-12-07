import type { Connections } from '#definitions/index.js'
import type { AddressInfo } from 'node:net'

import {
  PAYMENT_CURRENCY,
  PAYMENT_PROVIDER,
  TRANSACTION_PURPOSE,
  TRANSACTION_STATE,
} from '#common/enums/index.js'
import { environment } from '#common/environment.js'
import { PaymentService } from '#connectors/index.js'
import { jest } from '@jest/globals'
import axios from 'axios'
import express from 'express'
import { Server } from 'node:http'

import {
  closeConnections,
  genConnections,
} from '../../connectors/__test__/utils.js'

let connections: Connections
let paymentService: PaymentService
let server: Server
let url: string

const originalSecret = environment.likecoinPayWebhookSecret

beforeAll(async () => {
  connections = await genConnections()
  paymentService = new PaymentService(connections)

  // make the route use the test database
  jest.unstable_mockModule('../../connections.js', () => ({ connections }))
  const { default: likecoinRouter } = await import('../pay/likecoin.js')

  const app = express()
  app.use('/pay/likecoin', likecoinRouter)
  server = app.listen(0)
  const { port } = server.address() as AddressInfo
  url = `http://127.0.0.1:${port}/pay/likecoin`
}, 30000)

afterEach(() => {
  environment.likecoinPayWebhookSecret = originalSecret
})

afterAll(async () => {
  server.close()
  await closeConnections(connections)
})

const request = (config: object) =>
  axios({ url, maxRedirects: 0, validateStatus: () => true, ...config })

const createTopUp = (providerTxId: string) =>
  paymentService.createTransaction({
    amount: 10,
    state: TRANSACTION_STATE.pending,
    purpose: TRANSACTION_PURPOSE.addCredit,
    currency: PAYMENT_CURRENCY.HKD,
    provider: PAYMENT_PROVIDER.stripe,
    providerTxId,
    recipientId: '1',
  })

describe('GET /pay/likecoin', () => {
  test.each([
    ['true', 'success'],
    ['false', 'failure'],
  ])('only redirects when success=%s', async (success, result) => {
    const providerTxId = `pi_get_${success}`
    const tx = await createTopUp(providerTxId)

    const res = await request({
      method: 'GET',
      params: { tx_hash: 'hash', state: providerTxId, success },
    })
    expect(res.status).toBe(302)
    expect(res.headers.location).toBe(
      `https://${environment.siteDomain}/pay/likecoin/${result}`
    )

    const after = await paymentService.baseFindById(tx.id)
    expect(after.state).toBe(TRANSACTION_STATE.pending)
    expect(after.amount).toBe(tx.amount)
    expect(after.providerTxId).toBe(providerTxId)
  })
})

describe('POST /pay/likecoin', () => {
  test('denies calls if the webhook secret is not configured', async () => {
    environment.likecoinPayWebhookSecret = ''
    const res = await request({ method: 'POST', data: {} })
    expect(res.status).toBe(401)
  })

  test('cannot settle a transaction of other currencies', async () => {
    environment.likecoinPayWebhookSecret = 'user:secret'
    const providerTxId = 'pi_post'
    const tx = await createTopUp(providerTxId)

    await request({
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from('user:secret').toString('base64')}`,
      },
      data: {
        tx: {
          txHash: 'post-hash',
          status: 'success',
          amount: { amount: 10 * 10 ** 9 },
        },
        metadata: { state: providerTxId },
      },
    })

    const after = await paymentService.baseFindById(tx.id)
    expect(after.state).toBe(TRANSACTION_STATE.pending)
    expect(after.providerTxId).toBe(providerTxId)
  })
})
