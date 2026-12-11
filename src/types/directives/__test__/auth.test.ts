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

describe('auth directive — OAuth scope uses schema field names (not aliases)', () => {
  const modes: string[] = [
    AUTH_MODE.visitor,
    AUTH_MODE.oauth,
    AUTH_MODE.user,
    AUTH_MODE.admin,
  ]
  const me = { id: '1', email: 'viewer@matters.town', likerId: 'liker-1' }

  const schema = transformer(
    makeExecutableSchema({
      typeDefs: [
        typeDef,
        `type Info {
           email: String @auth(mode: "${AUTH_MODE.oauth}")
         }
         type User {
           id: ID
           likerId: String @auth(mode: "${AUTH_MODE.oauth}")
           info: Info
           settings: String @auth(mode: "${AUTH_MODE.oauth}")
         }
         type Query {
           viewer: User
           user: User
         }
         type Mutation {
           putComment: String @auth(mode: "${AUTH_MODE.oauth}", group: "level2")
           updateCommentsState: String @auth(mode: "${AUTH_MODE.oauth}", group: "level2")
           clearSearchHistory: Boolean @auth(mode: "${AUTH_MODE.oauth}", group: "level3")
         }`,
      ],
      resolvers: {
        Query: {
          viewer: () => me,
          user: () => me,
        },
        Mutation: {
          putComment: () => 'comment-ok',
          updateCommentsState: () => 'state-ok',
          clearSearchHistory: () => true,
        },
        User: {
          info: (root) => root,
          settings: () => 'secret-settings',
        },
      },
    })
  )

  const runOAuth = (source: string, scope: string[]) =>
    graphql({
      schema,
      source,
      contextValue: {
        viewer: {
          id: '1',
          authMode: AUTH_MODE.oauth,
          scope,
          hasAuthMode: (mode: string) =>
            modes.indexOf(AUTH_MODE.oauth) >= modes.indexOf(mode),
        },
      },
    })

  test('query: aliasing a privileged field as a granted scope name is denied', async () => {
    // Scope only for likerId; aliasing settings as likerId must not grant access.
    const res = await runOAuth('{ viewer { likerId: settings } }', [
      'query:viewer:likerId',
    ])
    expect(JSON.stringify(res.data)).not.toContain('secret-settings')
    expect(res.errors?.[0]?.message).toMatch(/isn't authorized/)
  })

  test('query: intermediate alias cannot widen nested scope via prefix match', async () => {
    // Scope query:viewer:likerId must not cover info.email via alias likerId: info.
    const res = await runOAuth('{ viewer { likerId: info { email } } }', [
      'query:viewer:likerId',
    ])
    expect(JSON.stringify(res.data)).not.toContain(me.email)
    expect(res.errors?.[0]?.message).toMatch(/isn't authorized/)
  })

  test('query: granted scoped field still works without alias', async () => {
    const res = await runOAuth('{ viewer { likerId } }', [
      'query:viewer:likerId',
    ])
    expect(res.errors).toBeUndefined()
    expect((res.data as { viewer: { likerId: string } }).viewer.likerId).toBe(
      'liker-1'
    )
  })

  test('query: granted scoped field still works with a harmless alias', async () => {
    const res = await runOAuth('{ viewer { x: likerId } }', [
      'query:viewer:likerId',
    ])
    expect(res.errors).toBeUndefined()
    expect((res.data as { viewer: { x: string } }).viewer.x).toBe('liker-1')
  })

  test('query: aliasing user as viewer does not satisfy viewer-root check', async () => {
    const res = await runOAuth('{ viewer: user { info { email } } }', [
      'query:viewer:info:email',
    ])
    expect(JSON.stringify(res.data)).not.toContain(me.email)
    expect(res.errors?.[0]?.message).toMatch(/viewer/)
  })

  test('mutation: aliasing a denied mutation as a granted name is blocked', async () => {
    // Token may putComment only; aliasing updateCommentsState as putComment must fail.
    const res = await runOAuth('mutation { putComment: updateCommentsState }', [
      'mutation:level2:putComment',
    ])
    expect(JSON.stringify(res.data)).not.toContain('state-ok')
    expect(res.errors?.[0]?.message).toMatch(/isn't authorized/)
  })

  test('mutation: valid scoped mutation still passes', async () => {
    const res = await runOAuth('mutation { putComment }', [
      'mutation:level2:putComment',
    ])
    expect(res.errors).toBeUndefined()
    expect((res.data as { putComment: string }).putComment).toBe('comment-ok')
  })

  test('mutation: aliased mutation still authorized when schema name is in scope', async () => {
    const res = await runOAuth('mutation { x: putComment }', [
      'mutation:level2:putComment',
    ])
    expect(res.errors).toBeUndefined()
    expect((res.data as { x: string }).x).toBe('comment-ok')
  })

  test('mutation: level1 prefix still covers level1 mutations', async () => {
    const level1Schema = transformer(
      makeExecutableSchema({
        typeDefs: [
          typeDef,
          `type Query { _empty: String }
           type Mutation {
             updateUserInfo: String @auth(mode: "${AUTH_MODE.oauth}", group: "level1")
           }`,
        ],
        resolvers: {
          Mutation: { updateUserInfo: () => 'updated' },
        },
      })
    )
    const res = await graphql({
      schema: level1Schema,
      source: 'mutation { updateUserInfo }',
      contextValue: {
        viewer: {
          id: '1',
          authMode: AUTH_MODE.oauth,
          scope: ['mutation:level1'],
          hasAuthMode: (mode: string) =>
            modes.indexOf(AUTH_MODE.oauth) >= modes.indexOf(mode),
        },
      },
    })
    expect(res.errors).toBeUndefined()
    expect((res.data as { updateUserInfo: string }).updateUserInfo).toBe(
      'updated'
    )
  })
})

describe('auth directive — credential mutations require first-party user mode', () => {
  const modes: string[] = [
    AUTH_MODE.visitor,
    AUTH_MODE.oauth,
    AUTH_MODE.user,
    AUTH_MODE.admin,
  ]
  const schema = transformer(
    makeExecutableSchema({
      typeDefs: [
        typeDef,
        `type User { id: ID }
         type Query { _empty: String }
         type Mutation {
           setEmail: User @auth(mode: "${AUTH_MODE.user}")
           setPassword: User @auth(mode: "${AUTH_MODE.user}")
           addWalletLogin: User @auth(mode: "${AUTH_MODE.user}")
           removeWalletLogin: User @auth(mode: "${AUTH_MODE.user}")
           addSocialLogin: User @auth(mode: "${AUTH_MODE.user}")
           removeSocialLogin: User @auth(mode: "${AUTH_MODE.user}")
         }`,
      ],
      resolvers: {
        Mutation: {
          setEmail: () => ({ id: '1' }),
          setPassword: () => ({ id: '1' }),
          addWalletLogin: () => ({ id: '1' }),
          removeWalletLogin: () => ({ id: '1' }),
          addSocialLogin: () => ({ id: '1' }),
          removeSocialLogin: () => ({ id: '1' }),
        },
      },
    })
  )

  const run = (authMode: string, source: string, scope: string[] = []) =>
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
    'setEmail',
    'setPassword',
    'addWalletLogin',
    'removeWalletLogin',
    'addSocialLogin',
    'removeSocialLogin',
  ])('oauth token is rejected for %s', async (field) => {
    const res = await run(AUTH_MODE.oauth, `mutation { ${field} { id } }`, [
      'mutation',
      'mutation:level1',
      'mutation:level3',
    ])
    expect(res.errors?.[0]?.message).toMatch(/isn't authorized/)
    expect(
      (res.data as Record<string, unknown> | null | undefined)?.[field] ?? null
    ).toBeNull()
  })

  test.each([
    'setEmail',
    'setPassword',
    'addWalletLogin',
    'removeWalletLogin',
    'addSocialLogin',
    'removeSocialLogin',
  ])('first-party user session can call %s', async (field) => {
    const res = await run(AUTH_MODE.user, `mutation { ${field} { id } }`)
    expect(res.errors).toBeUndefined()
    expect((res.data as Record<string, { id: string }>)[field].id).toBe('1')
  })
})
