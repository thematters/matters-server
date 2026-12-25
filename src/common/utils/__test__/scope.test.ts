import { SCOPE_PREFIX } from '#common/enums/index.js'

import { isScopeAllowed, isScopeCovering, isValidScope } from '../scope.js'

describe('isValidScope', () => {
  test('accepts well-formed query and mutation scopes', () => {
    expect(isValidScope(`${SCOPE_PREFIX.query}:likerId`)).toBe(true)
    expect(isValidScope(`${SCOPE_PREFIX.query}:info:email`)).toBe(true)
    expect(isValidScope(`${SCOPE_PREFIX.mutation}:level1`)).toBe(true)
    expect(isValidScope(`${SCOPE_PREFIX.mutation}:level2:putComment`)).toBe(
      true
    )
    expect(isValidScope(SCOPE_PREFIX.query)).toBe(true)
    expect(isValidScope(SCOPE_PREFIX.mutation)).toBe(true)
  })

  test('rejects empty, unknown-prefix, and malformed scopes', () => {
    expect(isValidScope('')).toBe(false)
    expect(isValidScope('admin:everything')).toBe(false)
    expect(isValidScope('query')).toBe(false) // must be query:viewer
    expect(isValidScope('mutationSomething')).toBe(false)
    expect(isValidScope('query:viewerSomething')).toBe(false)
  })

  test('rejects scopes with regex metacharacters that previously widened access', () => {
    expect(
      isValidScope(
        `${SCOPE_PREFIX.mutation}:level1|${SCOPE_PREFIX.mutation}:level3`
      )
    ).toBe(false)
    expect(isValidScope(`${SCOPE_PREFIX.query}:.*`)).toBe(false)
    expect(isValidScope(`${SCOPE_PREFIX.mutation}:level1.*`)).toBe(false)
    expect(isValidScope(`${SCOPE_PREFIX.query}:(info|settings)`)).toBe(false)
    expect(isValidScope(`${SCOPE_PREFIX.mutation}:level1+`)).toBe(false)
  })
})

describe('isScopeCovering', () => {
  test('exact match', () => {
    expect(
      isScopeCovering(
        `${SCOPE_PREFIX.mutation}:level2:putComment`,
        `${SCOPE_PREFIX.mutation}:level2:putComment`
      )
    ).toBe(true)
  })

  test('colon-delimited prefix match', () => {
    expect(
      isScopeCovering(
        `${SCOPE_PREFIX.mutation}:level1`,
        `${SCOPE_PREFIX.mutation}:level1:updateUserInfo`
      )
    ).toBe(true)
    expect(
      isScopeCovering(
        `${SCOPE_PREFIX.query}`,
        `${SCOPE_PREFIX.query}:info:email`
      )
    ).toBe(true)
  })

  test('does not match partial segment prefixes', () => {
    // "level1" must not cover "level10" or "level1x"
    expect(
      isScopeCovering(
        `${SCOPE_PREFIX.mutation}:level1`,
        `${SCOPE_PREFIX.mutation}:level10:clearSearchHistory`
      )
    ).toBe(false)
    expect(
      isScopeCovering(
        `${SCOPE_PREFIX.query}:info`,
        `${SCOPE_PREFIX.query}:information`
      )
    ).toBe(false)
  })

  test('strict mode requires exact equality', () => {
    expect(
      isScopeCovering(
        `${SCOPE_PREFIX.mutation}:level3`,
        `${SCOPE_PREFIX.mutation}:level3:clearSearchHistory`,
        true
      )
    ).toBe(false)
    expect(
      isScopeCovering(
        `${SCOPE_PREFIX.mutation}:level3:clearSearchHistory`,
        `${SCOPE_PREFIX.mutation}:level3:clearSearchHistory`,
        true
      )
    ).toBe(true)
  })
})

describe('isScopeAllowed', () => {
  test('allows when any granted scope covers the required scope', () => {
    expect(
      isScopeAllowed(
        [`${SCOPE_PREFIX.query}:likerId`, `${SCOPE_PREFIX.mutation}:level1`],
        `${SCOPE_PREFIX.mutation}:level1:updateUserInfo`
      )
    ).toBe(true)
  })

  test('denies when no granted scope covers the required scope', () => {
    expect(
      isScopeAllowed(
        [`${SCOPE_PREFIX.mutation}:level2:putComment`],
        `${SCOPE_PREFIX.mutation}:level2:updateCommentsState`
      )
    ).toBe(false)
  })

  test('metacharacter scopes cannot widen access (invalidated)', () => {
    // Previously `new RegExp('^' + scope)` treated `|` / `.*` as regex syntax.
    expect(
      isScopeAllowed(
        [
          `${SCOPE_PREFIX.mutation}:level1|${SCOPE_PREFIX.mutation}:level3:clearSearchHistory`,
        ],
        `${SCOPE_PREFIX.mutation}:level3:clearSearchHistory`
      )
    ).toBe(false)
    expect(
      isScopeAllowed(
        [`${SCOPE_PREFIX.mutation}:.*`],
        `${SCOPE_PREFIX.mutation}:level3:clearSearchHistory`
      )
    ).toBe(false)
    expect(
      isScopeAllowed(
        [`${SCOPE_PREFIX.query}:info:email|${SCOPE_PREFIX.query}:settings`],
        `${SCOPE_PREFIX.query}:settings:notification`
      )
    ).toBe(false)
  })

  test('valid oauth scopes still pass', () => {
    expect(
      isScopeAllowed(
        [`${SCOPE_PREFIX.query}:info:email`],
        `${SCOPE_PREFIX.query}:info:email`
      )
    ).toBe(true)
    expect(
      isScopeAllowed(
        [`${SCOPE_PREFIX.mutation}:level2:putComment`],
        `${SCOPE_PREFIX.mutation}:level2:putComment`,
        false
      )
    ).toBe(true)
    expect(
      isScopeAllowed(
        [`${SCOPE_PREFIX.mutation}:level3:clearSearchHistory`],
        `${SCOPE_PREFIX.mutation}:level3:clearSearchHistory`,
        true
      )
    ).toBe(true)
  })
})
