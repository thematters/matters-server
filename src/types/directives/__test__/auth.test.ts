import { makeExecutableSchema } from '@graphql-tools/schema'
import { graphql } from 'graphql'

import { AUTH_MODE } from '#common/enums/index.js'

import { authDirective } from '../auth.js'

const { typeDef, transformer } = authDirective('auth')

const makeSchema = () =>
  transformer(
    makeExecutableSchema({
      typeDefs: [
        typeDef,
        `type OSS { secret: String }
         type Query {
           oss: OSS @auth(mode: "${AUTH_MODE.admin}")
           publicField: String @auth(mode: "${AUTH_MODE.visitor}")
         }`,
      ],
      resolvers: {
        Query: { oss: () => ({}), publicField: () => 'public' },
        OSS: { secret: () => 'TOP-SECRET' },
      },
    })
  )

// anonymous visitor: no `id`, only the visitor auth mode
const anonymousViewer = {
  authMode: AUTH_MODE.visitor,
  hasAuthMode: (req: string) => req === AUTH_MODE.visitor,
}

const run = (source: string) =>
  graphql({
    schema: makeSchema(),
    source,
    contextValue: { viewer: anonymousViewer },
  })

describe('auth directive — anonymous access to admin-gated fields', () => {
  test('rejects an anonymous query of an admin field (oss)', async () => {
    const res = await run('{ oss { secret } }')
    expect(res.data?.oss ?? null).toBeNull()
    expect(res.errors?.[0]?.message).toMatch(/isn't authorized/)
  })

  // Regression for the field-alias bypass: aliasing `oss` must NOT skip the admin gate.
  test('rejects an anonymous query of an ALIASED admin field', async () => {
    const res = await run('{ x: oss { secret } }')
    expect(
      (res.data as { x?: unknown } | null | undefined)?.x ?? null
    ).toBeNull()
    expect(res.errors?.[0]?.message).toMatch(/isn't authorized/)
  })

  test('still allows an anonymous query of a visitor field', async () => {
    const res = await run('{ publicField }')
    expect(res.errors).toBeUndefined()
    expect(res.data?.publicField).toBe('public')
  })
})

describe('auth directive — private fields in mutation payloads', () => {
  const modes: string[] = [
    AUTH_MODE.visitor,
    AUTH_MODE.oauth,
    AUTH_MODE.user,
    AUTH_MODE.admin,
  ]
  const users = {
    '1': { id: '1', email: 'viewer@matters.town' },
    '2': { id: '2', email: 'other@matters.town' },
  }
  const schema = transformer(
    makeExecutableSchema({
      typeDefs: [
        typeDef,
        `type Info { email: String @auth(mode: "${AUTH_MODE.oauth}") }
         type User { id: ID info: Info }
         type Query { user(id: ID!): User }
         type Mutation {
           follow(id: ID!): User @auth(mode: "${AUTH_MODE.oauth}", group: "level1")
         }`,
      ],
      resolvers: {
        Query: { user: (_, { id }: { id: '1' | '2' }) => users[id] },
        Mutation: { follow: (_, { id }: { id: '1' | '2' }) => users[id] },
        User: { info: (root) => root },
      },
    })
  )
  const follow = (authMode: string, source: string, scope: string[] = []) =>
    graphql({
      schema,
      source,
      contextValue: {
        viewer: {
          id: '1',
          authMode,
          scope,
          hasAuthMode: (mode: string) =>
            modes.indexOf(authMode) >= modes.indexOf(mode),
        },
      },
    })

  test.each([
    'mutation { follow(id: "2") { id info { email } } }',
    'mutation { x: follow(id: "2") { id info { email } } }',
  ])("user cannot read others' private fields: %s", async (source) => {
    const res = await follow(AUTH_MODE.user, source)
    expect(JSON.stringify(res.data)).toContain('"id":"2"')
    expect(JSON.stringify(res.data)).not.toContain(users['2'].email)
    expect(res.errors?.[0]?.message).toMatch(/isn't authorized/)
  })

  test("oauth cannot read others' private fields", async () => {
    const res = await follow(
      AUTH_MODE.oauth,
      'mutation { follow(id: "2") { info { email } } }',
      ['mutation']
    )
    expect(JSON.stringify(res.data)).not.toContain(users['2'].email)
    expect(res.errors?.[0]?.message).toMatch(/isn't authorized/)
  })

  test('user can read own private fields', async () => {
    const res = await follow(
      AUTH_MODE.user,
      'mutation { follow(id: "1") { info { email } } }'
    )
    expect(res.errors).toBeUndefined()
    expect(JSON.stringify(res.data)).toContain(users['1'].email)
  })

  test("admin can read others' private fields", async () => {
    const res = await follow(
      AUTH_MODE.admin,
      'mutation { follow(id: "2") { info { email } } }'
    )
    expect(res.errors).toBeUndefined()
    expect(JSON.stringify(res.data)).toContain(users['2'].email)
  })
})
