import { pathToFileURL } from 'url'

const migrationUrl = pathToFileURL(
  `${process.cwd()}/db/migrations/20261214000000_add_account_moderator_feature_flag.js`
).href

const createKnex = () => {
  const calls: string[] = []
  const knex = (table: string) => ({
    where: ({ type }: { type: string }) => ({
      del: async () => calls.push(`del:${table}:${type}`),
    }),
  })
  knex.raw = async (sql: string) => calls.push(sql)
  return { knex, calls }
}

describe('account moderator feature flag migration', () => {
  test('adds accountModerator and keeps the existing flags', async () => {
    const { up } = await import(migrationUrl)
    const { knex, calls } = createKnex()
    await up(knex)

    for (const flag of [
      'communityWatch',
      'fediverseBeta',
      'accountModerator',
    ]) {
      expect(calls[0]).toContain(flag)
    }
  })

  test('removes accountModerator rows before restoring the constraint', async () => {
    const { down } = await import(migrationUrl)
    const { knex, calls } = createKnex()
    await down(knex)

    expect(calls[0]).toBe('del:user_feature_flag:accountModerator')
    expect(calls[1]).not.toContain('accountModerator')
    expect(calls[1]).toContain('fediverseBeta')
  })
})
