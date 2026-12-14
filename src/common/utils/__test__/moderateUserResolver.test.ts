import { jest } from '@jest/globals'

import {
  NODE_TYPES,
  USER_FEATURE_FLAG_TYPE,
  USER_ROLE,
  USER_STATE,
} from '#common/enums/index.js'
import { environment } from '#common/environment.js'
import { toGlobalId } from '#common/utils/index.js'
import moderateUser from '#mutations/user/moderateUser.js'

const MODERATOR_ID = '1'
const TARGET_ID = '2'

const makeContext = ({
  viewer = {},
  target = {},
  flags = {
    [MODERATOR_ID]: [USER_FEATURE_FLAG_TYPE.accountModerator],
  },
}: {
  viewer?: Record<string, unknown>
  target?: Record<string, unknown> | null
  flags?: Record<string, string[]>
} = {}) => {
  const user = target && {
    id: TARGET_ID,
    role: USER_ROLE.user,
    state: USER_STATE.active,
    ...target,
  }
  return {
    viewer: { id: MODERATOR_ID, state: USER_STATE.active, ...viewer },
    dataSources: {
      userService: {
        findFeatureFlags: jest.fn(async (id: string) =>
          (flags[id] ?? []).map((type) => ({ type }))
        ),
        freezeUser: jest.fn(async () => ({
          ...user,
          state: USER_STATE.frozen,
        })),
        banUser: jest.fn(async () => ({ ...user, state: USER_STATE.banned })),
        archivePunishRecordsByUserId: jest.fn(),
      },
      systemService: {
        recordAccountRestrictionCase: jest.fn(async () => ({})),
      },
      articleService: { findByAuthor: async () => [] },
      atomService: {
        userIdLoader: { load: async () => user },
        findMany: async () => [],
      },
      connections: {
        redis: { smembers: async () => [], del: async () => 0 },
        objectCacheRedis: { del: async () => 0 },
      },
    },
  }
}

const run = (
  context: ReturnType<typeof makeContext>,
  input: { action: 'freeze' | 'ban'; banDays?: number; id?: string }
) =>
  (moderateUser as any)(
    null,
    {
      input: {
        id: toGlobalId({ type: NODE_TYPES.User, id: TARGET_ID }),
        ...input,
      },
    },
    context,
    {}
  )

const expectUntouched = ({ dataSources }: ReturnType<typeof makeContext>) => {
  expect(dataSources.userService.freezeUser).not.toHaveBeenCalled()
  expect(dataSources.userService.banUser).not.toHaveBeenCalled()
}

describe('moderateUser resolver', () => {
  test('freezes an active user and attributes it to the moderator', async () => {
    const context = makeContext()
    const result = await run(context, { action: 'freeze' })

    expect(result.state).toBe(USER_STATE.frozen)
    expect(context.dataSources.userService.freezeUser).toHaveBeenCalledWith(
      TARGET_ID,
      { actorId: MODERATOR_ID, source: 'community_watch' }
    )
  })

  test('bans an active user and records who did it', async () => {
    const context = makeContext()
    const result = await run(context, { action: 'ban', banDays: 7 })

    expect(result.state).toBe(USER_STATE.banned)
    expect(context.dataSources.userService.banUser).toHaveBeenCalledWith(
      TARGET_ID,
      { banDays: 7 }
    )
    expect(
      context.dataSources.systemService.recordAccountRestrictionCase
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: TARGET_ID,
        source: 'community_watch',
        actorId: MODERATOR_ID,
        metadata: { state: USER_STATE.banned, banDays: 7 },
      })
    )
  })

  test('escalates a ban to a freeze and clears the punish record', async () => {
    const context = makeContext({ target: { state: USER_STATE.banned } })
    await run(context, { action: 'freeze' })

    expect(
      context.dataSources.userService.archivePunishRecordsByUserId
    ).toHaveBeenCalledWith({ userId: TARGET_ID, state: USER_STATE.banned })
    expect(context.dataSources.userService.freezeUser).toHaveBeenCalled()
  })

  test('requires banDays for banning', async () => {
    const context = makeContext()
    await expect(run(context, { action: 'ban' })).rejects.toThrow('banDays')
    expectUntouched(context)
  })

  test.each([[[]], [[USER_FEATURE_FLAG_TYPE.communityWatch]]])(
    'rejects viewers without the accountModerator flag: %j',
    async (flags) => {
      const context = makeContext({ flags: { [MODERATOR_ID]: flags } })
      await expect(run(context, { action: 'freeze' })).rejects.toThrow(
        'viewer is not an account moderator'
      )
      expectUntouched(context)
    }
  )

  test.each([USER_STATE.banned, USER_STATE.frozen, USER_STATE.archived])(
    'rejects %s moderators',
    async (state) => {
      const context = makeContext({ viewer: { state } })
      await expect(run(context, { action: 'freeze' })).rejects.toThrow(
        'has no permission'
      )
      expectUntouched(context)
    }
  )

  test('rejects visitors', async () => {
    const context = makeContext({ viewer: { id: null } })
    await expect(run(context, { action: 'freeze' })).rejects.toThrow('visitor')
    expectUntouched(context)
  })

  test('protects self, admins, fellow moderators and the official account', async () => {
    const moderatorFlags = [USER_FEATURE_FLAG_TYPE.accountModerator]
    const env = environment as { mattyId: string }
    const originalMattyId = env.mattyId
    env.mattyId = '9'

    try {
      for (const context of [
        makeContext({ target: { id: MODERATOR_ID } }),
        makeContext({ target: { role: USER_ROLE.admin } }),
        makeContext({ target: { id: '9' } }),
        makeContext({
          flags: {
            [MODERATOR_ID]: moderatorFlags,
            [TARGET_ID]: moderatorFlags,
          },
        }),
      ]) {
        await expect(run(context, { action: 'freeze' })).rejects.toThrow(
          'target user can not be moderated'
        )
        expectUntouched(context)
      }
    } finally {
      env.mattyId = originalMattyId
    }
  })

  test.each([
    [USER_STATE.frozen, 'freeze'],
    [USER_STATE.frozen, 'ban'],
    [USER_STATE.banned, 'ban'],
    [USER_STATE.archived, 'freeze'],
  ] as const)('rejects %s target for %s', async (state, action) => {
    const context = makeContext({ target: { state } })
    await expect(run(context, { action, banDays: 7 })).rejects.toThrow(
      `user has already been ${state}`
    )
    expectUntouched(context)
  })

  test('rejects missing users and non-user targets', async () => {
    const missing = makeContext({ target: null })
    await expect(run(missing, { action: 'freeze' })).rejects.toThrow(
      'user not found'
    )

    const context = makeContext()
    await expect(
      run(context, {
        action: 'freeze',
        id: toGlobalId({ type: NODE_TYPES.Article, id: TARGET_ID }),
      })
    ).rejects.toThrow('target must be a user')
    expectUntouched(context)
  })
})
