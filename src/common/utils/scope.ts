import { SCOPE_PREFIX } from '#common/enums/index.js'

/**
 * Check if a scope string is well-formed (starts with a known prefix
 * as an exact colon-delimited segment, not a regex/prefix substring).
 */
export const isValidScope = (scope: string) => {
  if (typeof scope !== 'string' || scope.length === 0) {
    return false
  }

  // Reject characters that previously widened access via RegExp metacharacters
  // or that cannot appear in a legitimate colon-delimited scope path.
  if (/[^a-zA-Z0-9:_-]/.test(scope)) {
    return false
  }

  const validPrefixes = [SCOPE_PREFIX.query, SCOPE_PREFIX.mutation]

  return validPrefixes.some(
    (prefix) => scope === prefix || scope.startsWith(`${prefix}:`)
  )
}

/**
 * True when `granted` covers `required` by exact match or colon-delimited
 * segment prefix (e.g. `mutation:level1` covers `mutation:level1:putComment`).
 * Does not use RegExp, so metacharacters in granted scopes cannot widen access.
 */
export const isScopeCovering = (
  granted: string,
  required: string,
  strict = false
) => {
  if (strict) {
    return granted === required
  }

  return granted === required || required.startsWith(`${granted}:`)
}

/**
 * Check if require/request scope is allowed.
 *
 * @see {@url https://github.com/thematters/developer-resource/wiki/Scopes#scope-permission}
 */
export const isScopeAllowed = (
  scopes: string[],
  requireScope: string,
  strict = false
) =>
  scopes.some((scope) => {
    if (!isValidScope(scope)) {
      return false
    }

    return isScopeCovering(scope, requireScope, strict)
  })
