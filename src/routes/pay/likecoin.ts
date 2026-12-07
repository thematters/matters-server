import type { EmailableUser } from '#definitions/index.js'

import {
  NODE_TYPES,
  PAYMENT_CURRENCY,
  PAYMENT_PROVIDER,
  TRANSACTION_PURPOSE,
  TRANSACTION_STATE,
} from '#common/enums/index.js'
import { environment } from '#common/environment.js'
import { LikeCoinWebhookError } from '#common/errors.js'
import { getLogger } from '#common/logger.js'
import { AtomService, PaymentService, UserService } from '#connectors/index.js'
import { invalidateFQC } from '@matters/apollo-response-cache'
import * as Sentry from '@sentry/node'
import bodyParser from 'body-parser'
import { RequestHandler, Router } from 'express'
import { Redis } from 'ioredis'
import _capitalize from 'lodash/capitalize.js'
import NP from 'number-precision'

import { connections } from '../../connections.js'

const logger = getLogger('route-likecoin')

const likecoinRouter = Router()

const invalidateCache = async ({
  id,
  typeId,
  userService,
}: {
  id: string
  typeId: string
  userService: InstanceType<typeof UserService>
}) => {
  if (typeId) {
    const result = await userService.baseFindEntityTypeTable(typeId)
    const type =
      NODE_TYPES[(_capitalize(result?.table) as keyof typeof NODE_TYPES) || '']
    if (type) {
      await invalidateFQC({
        node: { type, id },
        redis: connections.redis as Redis,
      })
    }
  }
}

likecoinRouter.use(bodyParser.json() as RequestHandler)

/**
 * Redirect users back to the site after Like Pay.
 *
 * This endpoint is unauthenticated and its query is user-controlled, so it must
 * never update transactions. Settlement is done by the webhook (POST) below.
 */
likecoinRouter.get('/', (req, res) => {
  const { tx_hash, state, success } = req.query
  logger.info(
    `likecoin GET callback: tx:${tx_hash}, state: ${state}, success: ${success}`
  )

  const isSuccess = !!tx_hash && !!state && success === 'true'
  const result = isSuccess ? 'success' : 'failure'

  return res.redirect(
    `https://${environment.siteDomain}/pay/likecoin/${result}`
  )
})

/**
 * Basic Auth for Like Pay Webhook Events
 */
likecoinRouter.use(async (req, res, next) => {
  const b64auth = (req.headers.authorization || '').split(' ')[1] || ''
  const secret = Buffer.from(b64auth, 'base64').toString()

  // deny all calls if the secret is not configured
  const webhookSecret = environment.likecoinPayWebhookSecret

  if (webhookSecret && secret === webhookSecret) {
    next()
  } else {
    // deny webhook call
    res.set('WWW-Authenticate', 'Basic realm="incorrect webhook credential"')
    res.status(401).send('401 Unauthorized')
  }
})

/**
 * Handling Incoming Like Pay Webhook Events
 *
 * @see {@url https://docs.like.co/developer/like-pay/web-widget/webhook}
 */
likecoinRouter.post('/', async (req, res, next) => {
  const atomService = new AtomService(connections)
  const userService = new UserService(connections)
  const paymentService = new PaymentService(connections)
  let txHash = ''

  try {
    const { tx, metadata } = req.body
    logger.info(`likecoin POST webhook request: ${JSON.stringify(req.body)}`)
    if (!tx || !tx.txHash) {
      throw new LikeCoinWebhookError('callback has no "tx"')
    }
    txHash = tx.txHash

    if (!metadata) {
      throw new LikeCoinWebhookError('callback has no "metadata"')
    }

    const txState = metadata.likePay?.state || metadata.state || ''
    logger.info(`callback tx:${txHash}, state: ${txState}`)

    let trans = (
      await paymentService.findTransactions({
        providerTxId: tx.txHash,
        currency: PAYMENT_CURRENCY.LIKE,
      })
    )[0]

    if (!trans) {
      trans = (
        await paymentService.findTransactions({
          providerTxId: txState,
          currency: PAYMENT_CURRENCY.LIKE,
        })
      )[0]
    }

    // check like chain tx state
    // 1 like is 10^9 nanolike
    const rate = Math.pow(10, 9)
    const amount = tx.amount?.amount || 0
    const cosmosAmount = NP.divide(amount, rate)
    const cosmosState =
      tx.status === 'success'
        ? TRANSACTION_STATE.succeeded
        : tx.status === 'failed'
        ? TRANSACTION_STATE.failed
        : tx.status === 'timeout'
        ? TRANSACTION_STATE.failed
        : TRANSACTION_STATE.pending

    // if both state and txHash cannot be found in transaction table
    // try to add as a new transaction record
    let resultTx
    if (!trans) {
      const fromLikerId = tx.fromId
      const toLikerId = tx.toId //
      const fromUser = await userService.findByLikerId(fromLikerId)
      const toUser = await userService.findByLikerId(toLikerId)

      if (!fromUser) {
        throw new LikeCoinWebhookError(
          `cannot find sender for liker: ${fromLikerId}`
        )
      }
      if (!toUser) {
        throw new LikeCoinWebhookError(
          `cannot find recipient for liker: ${fromLikerId}`
        )
      }

      // insert transaction
      const createdTx = await paymentService.createTransaction({
        amount: cosmosAmount,
        fee: 0,
        state: cosmosState,
        purpose: TRANSACTION_PURPOSE.donation,
        currency: PAYMENT_CURRENCY.LIKE,
        provider: PAYMENT_PROVIDER.likecoin,
        providerTxId: tx.txHash,
        recipientId: toUser.id,
        senderId: fromUser.id,
        remark: `created via webhook: ${txState}`,
      })
      resultTx = createdTx
      logger.info(`likecoin tx created via webhook: ${createdTx.id}`)
    } else {
      const updateParams: Record<string, any> = {
        id: trans.id,
        provider_tx_id: tx.txHash,
        state: cosmosState,
        updatedAt: new Date(),
      }

      // check if webhook posted correct amount
      if (Math.round(trans.amount) !== cosmosAmount) {
        throw new LikeCoinWebhookError(
          `incorrect amount: ${trans.amount} != ${cosmosAmount}`
        )
      }

      // update transaction
      const updatedTx = await paymentService.baseUpdate(trans.id, updateParams)

      if (cosmosState === TRANSACTION_STATE.failed) {
        invalidateCache({
          id: updatedTx.targetId,
          typeId: updatedTx.targetType,
          userService,
        })
        throw new LikeCoinWebhookError(`like pay failure`)
      }
      resultTx = updatedTx
    }

    // notification
    const sender = resultTx.senderId
      ? await userService.baseFindById(resultTx.senderId)
      : null
    const recipient = await userService.baseFindById(resultTx.recipientId)
    const article = await atomService.findFirst({
      table: 'article',
      where: { id: resultTx.targetId },
    })

    if (sender && recipient && cosmosState === TRANSACTION_STATE.succeeded) {
      await paymentService.notifyDonation({
        tx: resultTx,
        sender: sender as EmailableUser,
        recipient: recipient as EmailableUser,
        article,
      })
    }

    // manually invalidate cache
    invalidateCache({
      id: resultTx.targetId,
      typeId: resultTx.targetType,
      userService,
    })

    res.json({ received: true })
  } catch (error) {
    const errMsg = `webhook err: ${error}, tx hash: ${txHash}, request: ${JSON.stringify(
      req.body
    )}`
    Sentry.captureException(error)
    logger.error(errMsg)
    next(errMsg)
  }
})

export default likecoinRouter
