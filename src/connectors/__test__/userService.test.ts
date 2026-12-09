import type { Connections } from '#definitions/index.js'

import { jest } from '@jest/globals'
import axios from 'axios'
import jwt from 'jsonwebtoken'

import { environment } from '#common/environment.js'
import {
  CACHE_PREFIX,
  APPRECIATION_PURPOSE,
  ARTICLE_ACTION,
  BLOCKCHAIN_TRANSACTION_STATE,
  TRANSACTION_STATE,
  TRANSACTION_PURPOSE,
  PAYMENT_CURRENCY,
  PAYMENT_PROVIDER,
  TRANSACTION_TARGET_TYPE,
} from '#common/enums/index.js'
import { ActionFailedError } from '#common/errors.js'
import { ArticleService } from '../article/articleService.js'
import { PublicationService } from '../article/publicationService.js'
import { AtomService } from '../atomService.js'
import { Cache } from '../cache/index.js'
import { PaymentService } from '../paymentService.js'
import { UserService } from '../userService.js'

import { createDonationTx } from './utils.js'
import { genConnections, closeConnections } from './utils.js'

const TEST_RECIPIENT_ID = '9'
let connections: Connections
let atomService: AtomService
let userService: UserService
let paymentService: PaymentService
let articleService: ArticleService
let publicationService: PublicationService

beforeAll(async () => {
  connections = await genConnections()
  atomService = new AtomService(connections)
  userService = new UserService(connections)
  paymentService = new PaymentService(connections)
  articleService = new ArticleService(connections)
  publicationService = new PublicationService(connections)
}, 30000)

afterAll(async () => {
  await closeConnections(connections)
})

const createBlockchainDonationTx = async (
  {
    recipientId,
    fromAddress,
    toAddress,
    targetId,
    amount,
    txHash,
    chainId,
    currency,
    provider,
    state,
  }: {
    recipientId: string
    fromAddress: string
    toAddress?: string
    targetId?: string
    amount?: number
    txHash?: string
    chainId?: number
    currency?: keyof typeof PAYMENT_CURRENCY
    provider?: PAYMENT_PROVIDER
    state?: BLOCKCHAIN_TRANSACTION_STATE
  },
  paymentService: PaymentService
) => {
  // Create a transaction without sender_id (null sender for blockchain tx)
  const transaction = await paymentService.createTransaction({
    amount: amount ?? 100,
    fee: 0,
    purpose: TRANSACTION_PURPOSE.donation,
    currency: currency ?? PAYMENT_CURRENCY.USDT,
    state: TRANSACTION_STATE.succeeded,
    provider: provider ?? PAYMENT_PROVIDER.matters,
    providerTxId: txHash ?? `tx_${Math.random()}`,
    recipientId,
    senderId: undefined, // No user sender for blockchain transactions
    targetId: targetId ?? '1',
    targetType: TRANSACTION_TARGET_TYPE.article,
  })

  // Create the blockchain transaction record
  await connections.knex('blockchain_transaction').insert({
    transaction_id: transaction.id,
    chain_id: chainId ?? 1,
    tx_hash: txHash ?? `0x${Math.random().toString(16).slice(2)}`,
    state: state ?? BLOCKCHAIN_TRANSACTION_STATE.succeeded,
    from: fromAddress,
    to: toAddress ?? '0x0000000000000000000000000000000000000000',
    block_number: Math.floor(Math.random() * 1000000),
  })

  return transaction
}

describe('findTopDonators', () => {
  beforeEach(async () => {
    await connections
      .knex('blockchain_transaction')
      .whereIn('transaction_id', function () {
        this.select('id')
          .from('transaction')
          .where({ recipientId: TEST_RECIPIENT_ID })
      })
      .del()
    await connections
      .knex('transaction')
      .where({ recipientId: TEST_RECIPIENT_ID })
      .del()
  })
  test('not existed recipientId', async () => {
    const recipientId = '0'
    const result = await userService.findTopDonators(recipientId)
    expect(result).toEqual([])
  })
  test('only one donator', async () => {
    const recipientId = TEST_RECIPIENT_ID
    await createDonationTx({ recipientId, senderId: '2' }, paymentService)
    const result = await userService.findTopDonators(recipientId)
    expect(result).toEqual([
      {
        id: '2',
        address: null,
        donationCount: '1',
        latestDonationAt: expect.any(Date),
      },
    ])
  })
  test('call with range', async () => {
    const recipientId = TEST_RECIPIENT_ID
    const tx1 = await createDonationTx(
      { recipientId, senderId: '2' },
      paymentService
    )
    const tx2 = await createDonationTx(
      { recipientId, senderId: '2' },
      paymentService
    )
    const result = await userService
      .findTopDonators(recipientId, {
        start: tx1.createdAt,
        end: tx2.createdAt,
      })
      .orderBy('donation_count', 'desc')
      .orderBy('latest_donation_at', 'desc')
    expect(result).toEqual([
      {
        id: '2',
        address: null,
        donationCount: '1',
        latestDonationAt: expect.any(Date),
      },
    ])
  })
  test('supports blockchain donations', async () => {
    const recipientId = TEST_RECIPIENT_ID
    const walletAddress = '0x1234567890123456789012345678901234567890'

    // Create user donation
    await createDonationTx({ recipientId, senderId: '2' }, paymentService)

    // Create blockchain donation
    await createBlockchainDonationTx(
      { recipientId, fromAddress: walletAddress },
      paymentService
    )

    const result = await userService.findTopDonators(recipientId)

    expect(result).toEqual(
      expect.arrayContaining([
        {
          id: '2',
          address: null,
          donationCount: '1',
          latestDonationAt: expect.any(Date),
        },
        {
          id: null,
          address: walletAddress,
          donationCount: '1',
          latestDonationAt: expect.any(Date),
        },
      ])
    )
  })
})

describe('countDonators', () => {
  beforeEach(async () => {
    await connections
      .knex('blockchain_transaction')
      .whereIn('transaction_id', function () {
        this.select('id')
          .from('transaction')
          .where({ recipientId: TEST_RECIPIENT_ID })
      })
      .del()
    await connections
      .knex('transaction')
      .where({ recipientId: TEST_RECIPIENT_ID })
      .del()
  })
  test('not existed recipientId', async () => {
    const recipientId = '0'
    const count = await userService.countDonators(recipientId)
    expect(count).toBe(0)
  })
  test('exsited recpientId but not donators', async () => {
    const recipientId = TEST_RECIPIENT_ID
    const count = await userService.countDonators(recipientId)
    expect(count).toBe(0)
  })
  test('count donators', async () => {
    const recipientId = TEST_RECIPIENT_ID

    await createDonationTx({ recipientId, senderId: '2' }, paymentService)

    const count1 = await userService.countDonators(recipientId)
    expect(count1).toBe(1)

    // distinct donators
    await createDonationTx({ recipientId, senderId: '2' }, paymentService)
    const count2 = await userService.countDonators(recipientId)
    expect(count2).toBe(1)
    const tx3 = await createDonationTx(
      { recipientId, senderId: '3' },
      paymentService
    )
    const count3 = await userService.countDonators(recipientId)
    expect(count3).toBe(2)

    // count with range
    const tx4 = await createDonationTx(
      { recipientId, senderId: '4' },
      paymentService
    )
    const count4 = await userService.countDonators(recipientId)
    expect(count4).toBe(3)
    const count5 = await userService.countDonators(recipientId, {
      start: tx3.createdAt,
      end: tx4.createdAt,
    })
    expect(count5).toBe(1)
  })
  test('count crypto wallet donators only', async () => {
    const recipientId = TEST_RECIPIENT_ID
    const walletAddress1 = '0x1234567890123456789012345678901234567890'
    const walletAddress2 = '0x0987654321098765432109876543210987654321'

    await createBlockchainDonationTx(
      { recipientId, fromAddress: walletAddress1 },
      paymentService
    )
    await createBlockchainDonationTx(
      { recipientId, fromAddress: walletAddress2 },
      paymentService
    )

    const count = await userService.countDonators(recipientId)
    expect(count).toBe(2)
  })
  test('count both user and crypto wallet donators', async () => {
    const recipientId = TEST_RECIPIENT_ID
    const walletAddress1 = '0x1234567890123456789012345678901234567890'
    const walletAddress2 = '0x0987654321098765432109876543210987654321'

    // Create user donations
    await createDonationTx({ recipientId, senderId: '2' }, paymentService)
    await createDonationTx({ recipientId, senderId: '3' }, paymentService)

    // Create crypto wallet donations
    await createBlockchainDonationTx(
      { recipientId, fromAddress: walletAddress1 },
      paymentService
    )
    await createBlockchainDonationTx(
      { recipientId, fromAddress: walletAddress2 },
      paymentService
    )

    const count = await userService.countDonators(recipientId)
    expect(count).toBe(4) // 2 users + 2 crypto wallets
  })
  test('do not double count same crypto wallet address', async () => {
    const recipientId = TEST_RECIPIENT_ID
    const walletAddress = '0x1234567890123456789012345678901234567890'

    // Create multiple donations from the same wallet
    await createBlockchainDonationTx(
      { recipientId, fromAddress: walletAddress },
      paymentService
    )
    await createBlockchainDonationTx(
      { recipientId, fromAddress: walletAddress },
      paymentService
    )

    const count = await userService.countDonators(recipientId)
    expect(count).toBe(1) // Only count unique wallet addresses
  })
  test('do not double count user who also donated via crypto wallet', async () => {
    const recipientId = TEST_RECIPIENT_ID
    const senderId = '2'
    const walletAddress = '0x1234567890123456789012345678901234567890'

    // Create user donation
    await createDonationTx({ recipientId, senderId }, paymentService)

    // Create crypto wallet donation from different address
    await createBlockchainDonationTx(
      { recipientId, fromAddress: walletAddress },
      paymentService
    )

    const count = await userService.countDonators(recipientId)
    expect(count).toBe(2) // User and crypto wallet are counted separately
  })
  test('count with range filters crypto wallet donations', async () => {
    const recipientId = TEST_RECIPIENT_ID
    const walletAddress1 = '0x1234567890123456789012345678901234567890'
    const walletAddress2 = '0x0987654321098765432109876543210987654321'

    const tx1 = await createBlockchainDonationTx(
      { recipientId, fromAddress: walletAddress1 },
      paymentService
    )
    const tx2 = await createBlockchainDonationTx(
      { recipientId, fromAddress: walletAddress2 },
      paymentService
    )

    // Count only donations in the range of first transaction
    const count = await userService.countDonators(recipientId, {
      start: tx1.createdAt,
      end: tx2.createdAt,
    })
    expect(count).toBe(1) // Only the first transaction
  })
  test('handle mixed donations with range filter', async () => {
    const recipientId = TEST_RECIPIENT_ID
    const walletAddress = '0x1234567890123456789012345678901234567890'

    const userTx = await createDonationTx(
      { recipientId, senderId: '2' },
      paymentService
    )
    const walletTx = await createBlockchainDonationTx(
      { recipientId, fromAddress: walletAddress },
      paymentService
    )

    // Count donations in range that includes both
    const count = await userService.countDonators(recipientId, {
      start: userTx.createdAt,
      end: walletTx.createdAt,
    })
    expect(count).toBe(1) // Only the user transaction in this range
  })
  test('handle null sender_id transactions without blockchain_transaction record', async () => {
    const recipientId = TEST_RECIPIENT_ID

    // Create a transaction with null sender_id but no blockchain_transaction record
    await paymentService.createTransaction({
      amount: 100,
      fee: 0,
      purpose: TRANSACTION_PURPOSE.donation,
      currency: PAYMENT_CURRENCY.HKD,
      state: TRANSACTION_STATE.succeeded,
      provider: PAYMENT_PROVIDER.matters,
      providerTxId: `tx_${Math.random()}`,
      recipientId,
      senderId: undefined,
      targetId: '1',
      targetType: TRANSACTION_TARGET_TYPE.article,
    })

    // Should not count null sender with no blockchain transaction
    const count = await userService.countDonators(recipientId)
    expect(count).toBe(0)
  })
  test('ignore failed blockchain transactions', async () => {
    const recipientId = TEST_RECIPIENT_ID
    const walletAddress = '0x1234567890123456789012345678901234567890'

    // Create a failed blockchain transaction
    await createBlockchainDonationTx(
      {
        recipientId,
        fromAddress: walletAddress,
        state: BLOCKCHAIN_TRANSACTION_STATE.reverted,
      },
      paymentService
    )

    // Should not count failed transactions
    const count = await userService.countDonators(recipientId)
    expect(count).toBe(0)
  })
  test('ignore non-donation transactions', async () => {
    const recipientId = TEST_RECIPIENT_ID
    const walletAddress = '0x1234567890123456789012345678901234567890'

    // Create a non-donation transaction
    const transaction = await paymentService.createTransaction({
      amount: 100,
      fee: 0,
      purpose: TRANSACTION_PURPOSE.addCredit,
      currency: PAYMENT_CURRENCY.USDT,
      state: TRANSACTION_STATE.succeeded,
      provider: PAYMENT_PROVIDER.matters,
      providerTxId: `tx_${Math.random()}`,
      recipientId,
      senderId: undefined,
      targetId: '1',
      targetType: TRANSACTION_TARGET_TYPE.article,
    })

    await connections.knex('blockchain_transaction').insert({
      transaction_id: transaction.id,
      chain_id: 1,
      tx_hash: `0x${Math.random().toString(16).slice(2)}`,
      state: TRANSACTION_STATE.succeeded,
      from: walletAddress,
      to: '0x0000000000000000000000000000000000000000',
      block_number: Math.floor(Math.random() * 1000000),
    })

    // Should not count non-donation transactions
    const count = await userService.countDonators(recipientId)
    expect(count).toBe(0)
  })
})

describe('updateLastSeen', () => {
  const getLastseen = async (id: string) => {
    const { lastSeen } = await connections
      .knex('public.user')
      .select('last_seen')
      .where({ id })
      .first()
    return lastSeen
  }
  test('do not update during threshold', async () => {
    const id = '1'

    const last1 = await getLastseen(id)
    expect(last1).toBeNull()

    await userService.updateLastSeen(id, 1000)

    const last2 = await getLastseen(id)
    expect(last2).not.toBeNull()

    await userService.updateLastSeen(id, 1000)

    const last3 = await getLastseen(id)
    expect(last3).toStrictEqual(last2)
  })
  test('update beyond threshold', async () => {
    const id = '2'

    const last = await getLastseen(id)

    await userService.updateLastSeen(id, 1)

    const now = await getLastseen(id)
    expect(now).not.toStrictEqual(last)
  })
  test('caching', async () => {
    const cache = new Cache(
      CACHE_PREFIX.USER_LAST_SEEN,
      connections.objectCacheRedis
    )
    const cacheGet = async (_id: string) =>
      // @ts-ignore
      cache.redis.get(cache.genKey({ id: _id }))
    const id = '3'

    await userService.updateLastSeen(id, 1000)
    const data1 = await cacheGet(id)
    expect(data1).toBeNull()

    await userService.updateLastSeen(id, 1000)
    const data2 = await cacheGet(id)
    expect(data2).not.toBeNull()
  })
})

describe('restrictions CRUD', () => {
  const userId = '1'
  const restriction1 = 'articleHottest'
  const restriction2 = 'articleNewest'

  test('get empty result', async () => {
    expect(await userService.findRestrictions(userId)).toEqual([])
  })

  test('update', async () => {
    // add a restriction
    await userService.updateRestrictions(userId, [restriction1])
    expect(
      (await userService.findRestrictions(userId)).map(({ type }) => type)
    ).toEqual([restriction1])

    // change restriction
    await userService.updateRestrictions(userId, [restriction2])
    expect(
      (await userService.findRestrictions(userId)).map(({ type }) => type)
    ).toEqual([restriction2])

    // add more restrictions
    await userService.updateRestrictions(userId, [restriction1, restriction2])
    expect(
      (await userService.findRestrictions(userId))
        .map(({ type }) => type)
        .sort()
    ).toEqual([restriction1, restriction2].sort())

    // remove all restrictions
    await userService.updateRestrictions(userId, [])
    expect(await userService.findRestrictions(userId)).toEqual([])
  })
  test('findRestrictedUsers', async () => {
    // no restricted users
    const [noUsers, zero] = await userService.findRestrictedUsersAndCount()
    expect(noUsers).toEqual([])
    expect(zero).toBe(0)

    // one restricted user
    await userService.updateRestrictions(userId, [restriction1])
    const [oneUser, one] = await userService.findRestrictedUsersAndCount()
    expect(oneUser.map(({ id }: { id: string }) => id)).toEqual([userId])
    expect(one).toBe(1)

    // multi restricted users, order by updated at desc
    const newRestrictedUserId = '2'
    await userService.updateRestrictions(newRestrictedUserId, [restriction1])
    const [users, count] = await userService.findRestrictedUsersAndCount()
    expect(users.map(({ id }: { id: string }) => id)).toEqual([
      newRestrictedUserId,
      userId,
    ])
    expect(count).toBe(2)

    // take
    const [takeUsers, takeCount] =
      await userService.findRestrictedUsersAndCount({ take: 1 })
    expect(takeUsers.map(({ id }: { id: string }) => id)).toEqual([
      newRestrictedUserId,
    ])
    expect(takeCount).toBe(2)

    // skip
    const [skipUser, skipCount] = await userService.findRestrictedUsersAndCount(
      { skip: 1 }
    )
    expect(skipUser.map(({ id }: { id: string }) => id)).toEqual([userId])
    expect(skipCount).toBe(2)
  })
})

describe('createUserSocialAccount', () => {
  const userId1 = '1'
  const userId2 = '2'
  const twitterUserInfo1 = {
    id: 'createUserSocialAccountTwitter1',
    username: 'testtwitterusername',
  }
  const twitterUserInfo2 = {
    id: 'createUserSocialAccountTwitter2',
    username: 'testtwitterusername',
  }
  const facebookUserInfo1 = {
    id: 'createUserSocialAccountFacebook1',
    username: 'testtfacebookusername',
  }
  const threadsUserInfo1 = {
    id: 'createUserSocialAccountThreads1',
    userName: 'testthreadsusername',
  }
  test('user can only have 1 social account per type', async () => {
    await userService.createSocialAccount({
      userId: userId1,
      providerAccountId: twitterUserInfo1.id,
      type: 'Twitter',
    })
    await expect(
      userService.createSocialAccount({
        userId: userId1,
        providerAccountId: twitterUserInfo2.id,
        type: 'Twitter',
      })
    ).rejects.toThrow(ActionFailedError)
    await userService.createSocialAccount({
      userId: userId1,
      providerAccountId: facebookUserInfo1.id,
      type: 'Facebook',
    })
    const socialAccounts = await userService.findSocialAccountsByUserId(userId1)
    expect(socialAccounts.length).toBe(2)
    await userService.createSocialAccount({
      userId: userId1,
      providerAccountId: threadsUserInfo1.id,
      type: 'Threads',
      userName: threadsUserInfo1.userName,
    })
    const socialAccountsWithThreads =
      await userService.findSocialAccountsByUserId(userId1)
    expect(socialAccountsWithThreads.length).toBe(3)
  })
  test('user can not bind binded social accounts', async () => {
    await expect(
      userService.createSocialAccount({
        userId: userId2,
        providerAccountId: twitterUserInfo1.id,
        type: 'Twitter',
      })
    ).rejects.toThrow(ActionFailedError)
    await userService.createSocialAccount({
      userId: userId2,
      providerAccountId: twitterUserInfo2.id,
      type: 'Twitter',
    })
    const socialAccounts = await userService.findSocialAccountsByUserId(userId2)
    expect(socialAccounts.length).toBe(1)
    await expect(
      userService.createSocialAccount({
        userId: userId2,
        providerAccountId: threadsUserInfo1.id,
        type: 'Threads',
      })
    ).rejects.toThrow(ActionFailedError)
  })
})

describe('getOrCreateUserBySocialAccount', () => {
  const twitterUserInfo = {
    id: 'twitter1',
    username: 'testtwitterusername',
  }
  const googleUserInfo = {
    id: 'google1',
    email: 'test1@gmail.com',
  }
  const googleUserInfo2 = {
    id: 'google2',
    email: 'test2@gmail.com',
  }
  const googleUserInfo3 = {
    id: 'google3',
    email: 'test3@gmail.com',
  }
  const googleUserInfo4 = {
    id: 'google4',
    email: 'test4@gmail.com',
  }
  test('create and get user by social account', async () => {
    const createdUser = await userService.getOrCreateUserBySocialAccount({
      providerAccountId: twitterUserInfo.id,
      userName: twitterUserInfo.username,
      type: 'Twitter',
      language: 'en',
    })
    expect(createdUser.id).toBeDefined()
    expect(createdUser.userName).toBeNull()
    expect(createdUser.language).toBe('en')

    const user = await userService.getOrCreateUserBySocialAccount({
      providerAccountId: twitterUserInfo.id,
      userName: twitterUserInfo.username,
      type: 'Twitter',
      language: 'en',
    })
    expect(user.id).toBe(createdUser.id)

    const createdThreadsUser = await userService.getOrCreateUserBySocialAccount(
      {
        providerAccountId: 'threads-getorcreate-1',
        userName: 'testthreadsuser',
        type: 'Threads',
        language: 'en',
      }
    )
    expect(createdThreadsUser.id).toBeDefined()
    expect(createdThreadsUser.userName).toBeNull()

    const threadsUser = await userService.getOrCreateUserBySocialAccount({
      providerAccountId: 'threads-getorcreate-1',
      userName: 'testthreadsuser',
      type: 'Threads',
      language: 'en',
    })
    expect(threadsUser.id).toBe(createdThreadsUser.id)
  })
  test('create new user w/o email when social account email have been used by other user but not verified', async () => {
    const user = await userService.create({
      email: googleUserInfo.email,
      emailVerified: false,
    })
    const createdUser = await userService.getOrCreateUserBySocialAccount({
      providerAccountId: googleUserInfo.id,
      email: googleUserInfo.email,
      type: 'Google',
      emailVerified: true,
      language: 'en',
    })
    expect(createdUser.id).not.toBe(user.id)
    expect(createdUser.email).toBe(null)
  })
  test('create new user w/o email when social account email not verified', async () => {
    const user = await userService.create({
      email: googleUserInfo2.email,
      emailVerified: true,
    })
    const createdUser = await userService.getOrCreateUserBySocialAccount({
      providerAccountId: googleUserInfo2.id,
      email: googleUserInfo2.email,
      type: 'Google',
      language: 'en',
    })
    expect(createdUser.id).not.toBe(user.id)
    expect(createdUser.email).toBe(null)
  })
  test('create new user when email user already have same type social account', async () => {
    const emailUser = await userService.create({
      email: googleUserInfo3.email,
      emailVerified: true,
    })
    await userService.createSocialAccount({
      userId: emailUser.id,
      providerAccountId: 'someGoogleId',
      type: 'Google',
    })

    const createdUser = await userService.getOrCreateUserBySocialAccount({
      providerAccountId: googleUserInfo3.id,
      email: googleUserInfo3.email,
      type: 'Google',
      emailVerified: true,
      language: 'en',
    })
    expect(createdUser.id).not.toBe(emailUser.id)
    expect(createdUser.email).toBe(null)
  })
  test('bind email user when email user do not have same type social account', async () => {
    const emailUser = await userService.create({
      email: googleUserInfo4.email,
      emailVerified: true,
    })
    await userService.createSocialAccount({
      userId: emailUser.id,
      providerAccountId: 'someFacebookid',
      type: 'Facebook',
    })

    const createdUser = await userService.getOrCreateUserBySocialAccount({
      providerAccountId: googleUserInfo4.id,
      email: googleUserInfo4.email,
      type: 'Google',
      emailVerified: true,
      language: 'en',
    })
    expect(createdUser.id).toBe(emailUser.id)
  })
})

describe('test setPassword', () => {
  const user = {
    id: '1',
    email: 'test@matters.town',
    emailVerified: true,
  }
  const goodPassword = 'A12345678A'
  test('invalid password will throw errors', async () => {
    const invalidPassword = '123'
    await expect(
      userService.setPassword(user, invalidPassword)
    ).rejects.toThrow()
  })
  test('user w/o verified email will throw errors', async () => {
    const invalidUser1 = { ...user, emailVerified: false }
    await expect(
      userService.setPassword(invalidUser1, goodPassword)
    ).rejects.toThrow()

    const invalidUser2 = { ...user, email: null }
    await expect(
      userService.setPassword(invalidUser2, goodPassword)
    ).rejects.toThrow()
  })
  test('setPassword succeed', async () => {
    const updated = await userService.setPassword(user, goodPassword)
    expect(updated?.passwordHash).toBeDefined()
  })
})

describe('test remove login methods', () => {
  test('cannot remove login methods when no such login methods', async () => {
    // remove wallet
    const user = await userService.create({})
    expect(userService.removeWallet(user.id)).rejects.toThrow(ActionFailedError)
    expect(userService.removeSocialAccount(user.id, 'Google')).rejects.toThrow(
      ActionFailedError
    )
  })
  test('cannot remove login methods when no others login methods exist', async () => {
    // remove wallet
    const user1 = await userService.create({})
    await userService.addWallet(user1.id, '0x123')
    expect(userService.removeWallet(user1.id)).rejects.toThrow(
      ActionFailedError
    )

    // remove social accounts
    const user2 = await userService.create({})
    await userService.createSocialAccount({
      userId: user2.id,
      providerAccountId: '123',
      type: 'Google',
    })
    expect(userService.removeSocialAccount(user2.id, 'Google')).rejects.toThrow(
      ActionFailedError
    )

    const user3 = await userService.create({})
    await userService.createSocialAccount({
      userId: user3.id,
      providerAccountId: 'threads-remove-only',
      type: 'Threads',
    })
    expect(
      userService.removeSocialAccount(user3.id, 'Threads')
    ).rejects.toThrow(ActionFailedError)
  })
  test('remove login methods succeed', async () => {
    const user = await userService.create({
      email: 'testremovelogin@matters.town',
    })
    await userService.addWallet(user.id, '0x124')
    const removed = await userService.removeWallet(user.id)
    expect(removed.ethAddress).toBeNull()

    await userService.createSocialAccount({
      userId: user.id,
      providerAccountId: '124',
      type: 'Google',
    })
    await userService.removeSocialAccount(user.id, 'Google')
    expect(await userService.findSocialAccountsByUserId(user.id)).toEqual([])

    await userService.createSocialAccount({
      userId: user.id,
      providerAccountId: 'threads-remove-ok',
      type: 'Threads',
      userName: 'threadsuser',
    })
    await userService.removeSocialAccount(user.id, 'Threads')
    expect(
      await userService.findSocialAccountsByUserId(user.id, 'Threads')
    ).toEqual([])
  })
})

describe('test update email', () => {
  test('user can only change email limit times per day', async () => {
    const user = await userService.create({})
    expect(await userService.changeEmailTimes(user.id)).toBe(0)

    // set email first time will not increase counter
    await userService.setEmail(user.id, 'testchangeemail0@matters.town')
    expect(await userService.changeEmailTimes(user.id)).toBe(0)

    await new UserService(connections).setEmail(
      user.id,
      'testchangeemail1@matters.town'
    )
    expect(await userService.changeEmailTimes(user.id)).toBe(1)

    await new UserService(connections).setEmail(
      user.id,
      'testchangeemail2@matters.town'
    )
    await new UserService(connections).setEmail(
      user.id,
      'testchangeemail3@matters.town'
    )

    expect(await userService.changeEmailTimes(user.id)).toBe(3)

    expect(
      new UserService(connections).setEmail(
        user.id,
        'testchangeemail4@matters.town'
      )
    ).rejects.toThrow()
  })
})

describe('admin update email', () => {
  test('admin can change email without daily limit', async () => {
    const user = await userService.create({})
    await userService.setEmail(user.id, 'adminchangeemail0@matters.town')
    for (let i = 1; i <= 5; i++) {
      await new UserService(connections).adminSetEmail({
        userId: user.id,
        email: `adminchangeemail${i}@matters.town`,
        actorId: '1',
      })
    }
    const updated = await new UserService(connections).findByEmail(
      'adminchangeemail5@matters.town'
    )
    expect(updated?.id).toBe(user.id)
    expect(updated?.emailVerified).toBe(false)
    expect(updated?.passwordHash).toBeNull()
    expect(await userService.changeEmailTimes(user.id)).toBe(0)
  })
  test('admin cannot set email used by another user', async () => {
    await userService.create({
      email: 'adminchangeemailtaken@matters.town',
    })
    const user = await userService.create({})
    await expect(
      new UserService(connections).adminSetEmail({
        userId: user.id,
        email: 'adminchangeemailtaken@matters.town',
        actorId: '1',
      })
    ).rejects.toThrow('email already exists')
  })
})

describe('recommendAuthors', () => {
  test('return totalCount', async () => {
    const authors = await userService.recommendAuthors({
      count: true,
      oss: true,
    })
    expect(authors[0].totalCount).toBeDefined()
  })
  test('do not return user w/o user_name', async () => {
    const authors = await userService.recommendAuthors({ oss: true })
    for (const author of authors) {
      expect(author.userName).not.toBe(null)
    }
  })
  test('exclude restircted users', async () => {
    const authors = await userService.recommendAuthors({ oss: true })
    await atomService.create({
      table: 'user_restriction',
      data: { userId: authors[0].id, type: 'articleHottest' },
    })
    const excluded = await userService.recommendAuthors({ oss: true })
    expect(excluded).not.toContain(authors[0])
  })
  test('exclude archived articles when calculating authorScore', async () => {
    const authorId = '1'
    const [article] = await publicationService.createArticle({
      authorId,
      title: 'test',
      content: 'test',
    })
    await createDonationTx(
      { recipientId: authorId, senderId: '2', targetId: article.id },
      paymentService
    )
    await connections.knex('article_read_count').insert({
      articleId: article.id,
      count: 1,
      timedCount: 1,
      readTime: 100,
      userId: '2',
    })

    const authors = await userService.recommendAuthors({ oss: true })
    for (const author of authors) {
      if (author.id === authorId) {
        expect(author.authorScore).toBeGreaterThan(0)
      }
    }
    await articleService.archive(article.id)

    const authors2 = await userService.recommendAuthors({ oss: true })
    for (const author of authors) {
      if (author.id === authorId) {
        expect(authors2[0].authorScore).toBe(0)
      }
    }
  })
})

describe('findScore', () => {
  test('returns 0 (not throw) when the user has no user_reader_view row', async () => {
    // Brand-new/inactive accounts are absent from user_reader_view; findScore
    // must not crash spam-ring freeze, whose members are mostly throwaway accounts.
    const score = await userService.findScore('999999')
    expect(score).toBe(0)
  })
})

describe('updateUserExtra', () => {
  const userId = '1'

  test('set extra jsonb column', async () => {
    let user = await atomService.findUnique({
      table: 'user',
      where: { id: userId },
    })
    expect(user.extra).toBeNull()

    const referralCode = 'code1'
    user = await atomService.updateJsonColumn({
      table: 'user',
      where: { id: userId },
      jsonColumn: 'extra',
      jsonData: { referralCode, feature2: 'something' },
    })
    expect(user.extra).toBeDefined()
    expect(user.extra.referralCode).toBe(referralCode)
    expect(user.extra.feature2).toBeDefined()

    const referralCode2 = 'code2'
    user = await atomService.updateJsonColumn({
      table: 'user',
      where: { id: userId },
      jsonColumn: 'extra',
      removeKeys: ['feature2', 'feature3'],
      jsonData: { referralCode: referralCode2 },
      columns: ['extra'],
    })

    expect(user.extra).toBeDefined()
    expect(user.extra.referralCode).toBe(referralCode2)
    expect(user.extra.feature2).toBeUndefined()

    user = await atomService.updateJsonColumn({
      table: 'user',
      where: { id: userId },
      jsonColumn: 'extra',
      jsonData: null,
      // resetNull: true,
    })
    expect(user.extra).toBeNull()
  })
})

describe('findByUserName', () => {
  test('exact match by default', async () => {
    const user1 = await userService.findByUserName('test1')
    expect(user1).toBeDefined()

    const user2 = await userService.findByUserName('Test1')
    expect(user2).not.toBeDefined()
  })

  test('case ignore match', async () => {
    const user = await userService.findByUserName('Test1', true)
    expect(user).toBeDefined()
  })
})

describe('isEmailinWhitelist', () => {
  test('return true if email domain contains ".edu"', async () => {
    expect(await userService.isEmailinWhitelist('user@good.edu')).toBeTruthy()
    expect(
      await userService.isEmailinWhitelist('user@good.edu.hk')
    ).toBeTruthy()
    expect(await userService.isEmailinWhitelist('user@good.edurec')).toBeFalsy()
  })
  test('return true if email domain contains in db whitelist', async () => {
    // no sql errors
    expect(await userService.isEmailinWhitelist('user@evil.town')).toBeFalsy()
  })
})

describe('follow', () => {
  test('can not follow yourself', async () => {
    await expect(userService.follow('1', '1')).rejects.toThrow()
  })
  test('can not follow blocker', async () => {
    const blockerId = '2'
    const blockeeId = '1'
    await userService.block(blockerId, blockeeId)
    await expect(userService.follow(blockeeId, blockerId)).rejects.toThrow()
  })
  test('succeed', async () => {
    await userService.follow('1', '3')
    // follow again will not throw error
    await userService.follow('1', '3')
  })
  test('blockees not show in follower list', async () => {
    const blockerId = '3'
    const blockeeId = '1'
    await userService.follow('1', '3')

    // before block
    const users1 = await userService.findFollowers(blockerId)
    expect(users1.map(({ id }) => id)).toContain(blockeeId)

    // after block
    await userService.block(blockerId, blockeeId)
    const users2 = await userService.findFollowers(blockerId)
    expect(users2.map(({ id }) => id)).not.toContain(blockeeId)
  })
})

describe('addAppreciationAmountColumn', () => {
  test('adds appreciation amount column to articles query', async () => {
    // Create test articles
    const [article1, article2, article3] = await atomService.findMany({
      table: 'article',
      where: { authorId: '1' },
      take: 3,
    })

    await atomService.deleteMany({
      table: 'appreciation',
    })
    // Create appreciations for articles
    await Promise.all([
      atomService.create({
        table: 'appreciation',
        data: {
          senderId: '2',
          recipientId: '1',
          referenceId: article1.id,
          amount: 100,
          purpose: APPRECIATION_PURPOSE.appreciate,
        },
      }),
      atomService.create({
        table: 'appreciation',
        data: {
          senderId: '3',
          recipientId: '2',
          referenceId: article1.id,
          amount: 200,
          purpose: APPRECIATION_PURPOSE.appreciateSubsidy,
        },
      }),
      atomService.create({
        table: 'appreciation',
        data: {
          senderId: '2',
          recipientId: '1',
          referenceId: article2.id,
          amount: 50,
          purpose: APPRECIATION_PURPOSE.appreciate,
        },
      }),
      atomService.create({
        table: 'appreciation',
        data: {
          senderId: '3',
          recipientId: '1',
          referenceId: article2.id,
          amount: 1000,
          purpose: APPRECIATION_PURPOSE.superlike,
        },
      }),
    ])

    // Create base articles query
    const articlesQuery = connections
      .knex('article')
      .select('id')
      .whereIn('id', [article1.id, article2.id, article3.id])
      .orderBy('id', 'asc')

    // Add appreciation amount column
    const { query } = userService.addAppreciationAmountColumn(articlesQuery)

    // Execute query
    const results = await query

    // Verify results
    expect(results).toHaveLength(3)

    // Article 1 should have 300 (100 + 200) appreciation amount
    const article1Result = results[0]
    expect(article1Result.appreciationAmount).toBe('300')

    // Article 2 should have 50 appreciation amount
    const article2Result = results[1]
    expect(article2Result.appreciationAmount).toBe('50')

    // Article 3 should have 0 appreciation amount
    const article3Result = results[2]
    expect(article3Result.appreciationAmount).toBe('0')
  })
})

describe('addBookmarkCountColumn', () => {
  test('adds bookmark count column to articles query', async () => {
    // Create test articles
    const [article1, article2, article3] = await atomService.findMany({
      table: 'article',
      where: { authorId: '1' },
      take: 3,
    })

    // Clean up any existing bookmarks
    await atomService.deleteMany({
      table: 'action_article',
      where: { action: ARTICLE_ACTION.subscribe },
    })

    // Create bookmarks for articles
    await Promise.all([
      atomService.create({
        table: 'action_article',
        data: {
          userId: '2',
          targetId: article1.id,
          action: ARTICLE_ACTION.subscribe,
        },
      }),
      atomService.create({
        table: 'action_article',
        data: {
          userId: '3',
          targetId: article1.id,
          action: ARTICLE_ACTION.subscribe,
        },
      }),
      atomService.create({
        table: 'action_article',
        data: {
          userId: '2',
          targetId: article2.id,
          action: ARTICLE_ACTION.subscribe,
        },
      }),
    ])

    // Create base articles query
    const articlesQuery = connections
      .knex('article')
      .select('id')
      .whereIn('id', [article1.id, article2.id, article3.id])
      .orderBy('id', 'asc')

    // Add bookmark count column
    const { query } = userService.addBookmarkCountColumn(articlesQuery)

    // Execute query
    const results = await query

    // Verify results
    expect(results).toHaveLength(3)

    // Article 1 should have 2 bookmarks
    const article1Result = results[0]
    expect(article1Result.bookmarkCount).toBe('2')

    // Article 2 should have 1 bookmark
    const article2Result = results[1]
    expect(article2Result.bookmarkCount).toBe('1')

    // Article 3 should have 0 bookmarks
    const article3Result = results[2]
    expect(article3Result.bookmarkCount).toBe('0')
  })
})

describe('fetchGoogleUserInfo', () => {
  test('exchanges the code with the given redirectUri (OSS SSO)', async () => {
    const nonce = 'test-nonce'
    const redirectUri = 'https://oss.matters.icu/callback/google'
    const idToken = jwt.sign(
      {
        aud: environment.googleClientId,
        nonce,
        sub: 'google-sub-1',
        email: 'oss-sso@gmail.com',
        email_verified: true,
      },
      'test-secret'
    )
    const spy = jest
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .spyOn(axios as any, 'post')
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .mockResolvedValueOnce({ data: { id_token: idToken } } as any)

    const info = await userService.fetchGoogleUserInfo(
      'auth-code',
      nonce,
      redirectUri
    )

    expect(info.email).toBe('oss-sso@gmail.com')
    expect(info.emailVerified).toBe(true)
    expect(spy).toHaveBeenCalledWith(
      'https://oauth2.googleapis.com/token',
      expect.objectContaining({ redirect_uri: redirectUri }),
      expect.anything()
    )
    spy.mockRestore()
  })
})
