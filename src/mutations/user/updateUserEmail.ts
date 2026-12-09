import type { GQLMutationResolvers } from '#definitions/index.js'

import { EmailInvalidError, UserNotFoundError } from '#common/errors.js'
import { fromGlobalId, isValidEmail } from '#common/utils/index.js'

const resolver: GQLMutationResolvers['updateUserEmail'] = async (
  _,
  { input: { id, email: rawEmail } },
  { dataSources: { atomService, userService }, viewer }
) => {
  const email = rawEmail.trim().toLowerCase()
  // same rule as email login, so existing `+` addresses stay usable
  if (!isValidEmail(email, { allowPlusSign: true })) {
    throw new EmailInvalidError('invalid email address format')
  }

  const { id: userId } = fromGlobalId(id)
  const user = await atomService.userIdLoader.load(userId)
  if (!user) {
    throw new UserNotFoundError('user not found')
  }

  return userService.adminSetEmail({ userId, email, actorId: viewer.id })
}

export default resolver
