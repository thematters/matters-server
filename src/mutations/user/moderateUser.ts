import type { GQLMutationResolvers, User } from '#definitions/index.js'

import {
  NODE_TYPES,
  USER_FEATURE_FLAG_TYPE,
  USER_ROLE,
  USER_STATE,
} from '#common/enums/index.js'
import { environment } from '#common/environment.js'
import {
  ActionFailedError,
  AuthenticationError,
  ForbiddenByStateError,
  ForbiddenError,
  UserInputError,
  UserNotFoundError,
} from '#common/errors.js'
import { getLogger } from '#common/logger.js'
import { fromGlobalId } from '#common/utils/index.js'

import {
  invalidateRecommendationCaches,
  invalidateUserContentCaches,
} from './utils.js'

const logger = getLogger('mutation-moderate-user')

const CASE_SOURCE = 'community_watch'

const resolver: GQLMutationResolvers['moderateUser'] = async (
  _,
  { input: { id: globalId, action, banDays } },
  {
    viewer,
    dataSources: {
      userService,
      systemService,
      articleService,
      atomService,
      connections: { redis, objectCacheRedis },
    },
  }
) => {
  if (!viewer.id) {
    throw new AuthenticationError('visitor has no permission')
  }
  if (viewer.state !== USER_STATE.active) {
    throw new ForbiddenByStateError(`${viewer.state} user has no permission`)
  }

  const isAccountModerator = async (userId: string) => {
    const flags = await userService.findFeatureFlags(userId)
    return flags.some(
      (flag) => flag.type === USER_FEATURE_FLAG_TYPE.accountModerator
    )
  }

  if (!(await isAccountModerator(viewer.id))) {
    throw new ForbiddenError('viewer is not an account moderator')
  }

  const { type, id } = fromGlobalId(globalId)
  if (type !== NODE_TYPES.User) {
    throw new UserInputError('target must be a user')
  }
  // a missing duration must not silently become a permanent ban
  if (action === 'ban' && !banDays) {
    throw new UserInputError('`banDays` is required for banning user')
  }

  const user = (await atomService.userIdLoader.load(id)) as User | undefined
  if (!user) {
    throw new UserNotFoundError('user not found')
  }

  // staff, the official account and fellow moderators are admin-only targets
  if (
    user.id === viewer.id ||
    user.role === USER_ROLE.admin ||
    user.id === environment.mattyId ||
    (await isAccountModerator(user.id))
  ) {
    throw new ForbiddenError('target user can not be moderated')
  }

  // a ban can be escalated to a freeze, but not the other way around:
  // bans expire, so that would lift the freeze
  const isModeratable =
    user.state === USER_STATE.active ||
    (user.state === USER_STATE.banned && action === 'freeze')
  if (!isModeratable) {
    throw new ActionFailedError(`user has already been ${user.state}`)
  }

  let updatedUser: User
  if (action === 'freeze') {
    // otherwise the daily unban job flips the frozen user back to active
    if (user.state === USER_STATE.banned) {
      await userService.archivePunishRecordsByUserId({
        userId: user.id,
        state: USER_STATE.banned,
      })
    }
    updatedUser = (await userService.freezeUser(user.id, {
      actorId: viewer.id,
      source: CASE_SOURCE,
    })) as User
  } else {
    updatedUser = await userService.banUser(user.id, { banDays })
    // unlike freezeUser, banUser leaves no trace of who did it
    try {
      await systemService.recordAccountRestrictionCase({
        userId: user.id,
        reason: 'tos_violation',
        source: CASE_SOURCE,
        actorId: viewer.id,
        noticeSent: true,
        metadata: { state: USER_STATE.banned, banDays },
      })
    } catch (error) {
      logger.error(error)
    }
  }

  await invalidateUserContentCaches(user.id, { articleService, redis })
  await invalidateRecommendationCaches({ atomService, objectCacheRedis })

  return updatedUser
}

export default resolver
