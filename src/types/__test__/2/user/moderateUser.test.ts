import type { Connections } from '#definitions/index.js'

import { NODE_TYPES } from '#common/enums/index.js'
import { toGlobalId } from '#common/utils/index.js'

import {
  closeConnections,
  genConnections,
  testClient,
  updateUserState,
} from '../../utils.js'

const PUT_FLAGS = /* GraphQL */ `
  mutation ($input: PutUserFeatureFlagsInput!) {
    putUserFeatureFlags(input: $input) {
      id
      oss {
        featureFlags {
          type
        }
      }
    }
  }
`

const MODERATE_USER = /* GraphQL */ `
  mutation ($input: ModerateUserInput!) {
    moderateUser(input: $input) {
      id
      status {
        state
      }
    }
  }
`

const VIEWER_FEATURES = /* GraphQL */ `
  query {
    viewer {
      id
      features {
        accountModerator
      }
    }
  }
`

const MODERATOR_ID = '2'
const TARGET_ID = '3'
const globalId = (id: string) => toGlobalId({ type: NODE_TYPES.User, id })

let connections: Connections

beforeAll(async () => {
  connections = await genConnections()
}, 50000)

afterAll(async () => {
  await closeConnections(connections)
})

const setFlags = async (flags: string[]) => {
  const server = await testClient({ isAuth: true, isAdmin: true, connections })
  return server.executeOperation({
    query: PUT_FLAGS,
    variables: { input: { ids: [globalId(MODERATOR_ID)], flags } },
  })
}

const moderate = async (input: Record<string, unknown>) => {
  const server = await testClient({
    userId: MODERATOR_ID,
    isAuth: true,
    connections,
  })
  return server.executeOperation({
    query: MODERATE_USER,
    variables: { input: { id: globalId(TARGET_ID), ...input } },
  })
}

const getEvents = () =>
  connections
    .knex('moderation_event')
    .join('moderation_case', 'moderation_case.id', 'moderation_event.case_id')
    .where({ targetType: 'user', targetId: TARGET_ID })
    .orderBy('moderation_event.id')
    .select('eventType', 'actorType', 'actorId', 'source')

test('requires the accountModerator flag, community watch is not enough', async () => {
  await setFlags(['communityWatch'])
  const { errors } = await moderate({ action: 'freeze' })
  expect(errors![0].extensions!.code).toBe('FORBIDDEN')
})

test('moderator bans, then freezes, and admin restores', async () => {
  const { data: flagData } = await setFlags([
    'communityWatch',
    'accountModerator',
  ])
  expect(
    flagData!.putUserFeatureFlags[0].oss.featureFlags.map(
      ({ type }: { type: string }) => type
    )
  ).toEqual(expect.arrayContaining(['communityWatch', 'accountModerator']))

  const server = await testClient({
    userId: MODERATOR_ID,
    isAuth: true,
    connections,
  })
  const { data: viewerData } = await server.executeOperation({
    query: VIEWER_FEATURES,
  })
  expect(viewerData!.viewer.features.accountModerator).toBe(true)

  const { errors: zeroDays } = await moderate({ action: 'ban', banDays: 0 })
  expect(zeroDays).toBeDefined()

  const { data: banned, errors } = await moderate({ action: 'ban', banDays: 7 })
  expect(errors).toBeUndefined()
  expect(banned!.moderateUser.status.state).toBe('banned')

  const { data: frozen } = await moderate({ action: 'freeze' })
  expect(frozen!.moderateUser.status.state).toBe('frozen')

  // the pending unban must be gone, or the daily job would lift the freeze
  const punishRecords = await connections
    .knex('punish_record')
    .where({ userId: TARGET_ID, archived: false })
  expect(punishRecords).toEqual([])

  expect(await getEvents()).toEqual(
    ['created', 'actioned', 'actioned'].map((eventType) => ({
      eventType,
      actorType: 'community_watcher',
      actorId: MODERATOR_ID,
      source: 'community_watch',
    }))
  )

  // moderators can not restore accounts, admins can
  const { data: restored } = await updateUserState(
    { id: globalId(TARGET_ID), state: 'active' },
    connections
  )
  expect(restored!.updateUserState[0].status.state).toBe('active')
  expect((await getEvents()).pop()).toMatchObject({
    eventType: 'restored',
    actorType: 'admin',
  })
})

test('can not moderate admins', async () => {
  const admin = await connections.knex('user').where({ role: 'admin' }).first()
  const { errors } = await moderate({
    id: globalId(admin.id),
    action: 'freeze',
  })
  expect(errors![0].extensions!.code).toBe('FORBIDDEN')
})
