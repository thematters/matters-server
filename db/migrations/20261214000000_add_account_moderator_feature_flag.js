import { alterEnumString } from '../utils.js'

const table = 'user_feature_flag'

const previousFeatureFlags = [
  'bypassSpamDetection',
  'unlimitedArticleFetch',
  'readSpamStatus',
  'communityWatch',
  'fediverseBeta',
]

const featureFlags = [...previousFeatureFlags, 'accountModerator']

export const up = async (knex) => {
  await knex.raw(alterEnumString(table, 'type', featureFlags))
}

export const down = async (knex) => {
  await knex(table).where({ type: 'accountModerator' }).del()
  await knex.raw(alterEnumString(table, 'type', previousFeatureFlags))
}
