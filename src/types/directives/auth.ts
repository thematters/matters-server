import { AUTH_MODE, SCOPE_GROUP } from '#common/enums/index.js'
import { ForbiddenError } from '#common/errors.js'
import { isScopeAllowed } from '#common/utils/scope.js'
import { mapSchema, getDirective, MapperKind } from '@graphql-tools/utils'
import {
  defaultFieldResolver,
  GraphQLSchema,
  type GraphQLFieldResolver,
  type GraphQLResolveInfo,
} from 'graphql'

const SCHEMA_PATH_STORE = Symbol.for('matters.auth.schemaFieldPathStore')

type ResponsePath = GraphQLResolveInfo['path']
type SchemaPathStore = WeakMap<object, Array<string | number>>

/**
 * Resolve the schema field-name path for a GraphQL response Path node.
 * List indices are preserved; string keys fall back to the path key only when
 * no schema name was recorded (should be rare once all fields are wrapped).
 */
const schemaPathFor = (
  path: ResponsePath | undefined,
  store: SchemaPathStore
): Array<string | number> => {
  if (!path) {
    return []
  }

  const cached = store.get(path)
  if (cached) {
    return cached
  }

  const parent = schemaPathFor(path.prev, store)
  const result = [...parent, path.key]
  store.set(path, result)
  return result
}

/**
 * Record and return the schema field path for the current resolve call.
 * Uses the mapper's schema `fieldName`, never the client-supplied alias.
 */
const recordSchemaFieldPath = (
  context: Record<string | symbol, unknown>,
  path: ResponsePath,
  fieldName: string
): Array<string | number> => {
  let store = context[SCHEMA_PATH_STORE] as SchemaPathStore | undefined
  if (!store) {
    store = new WeakMap()
    context[SCHEMA_PATH_STORE] = store
  }

  const schemaNodes = [...schemaPathFor(path.prev, store), fieldName]
  store.set(path, schemaNodes)
  return schemaNodes
}

export const authDirective = (directiveName = 'auth') => ({
  typeDef: `directive @${directiveName}(mode: String!, group: String) on FIELD_DEFINITION`,

  transformer: (schema: GraphQLSchema) => {
    return mapSchema(schema, {
      [MapperKind.OBJECT_FIELD]: (fieldConfig, fieldName) => {
        const directive = getDirective(schema, fieldConfig, directiveName)?.[0]
        const { resolve = defaultFieldResolver } = fieldConfig

        // Wrap every object field so OAuth scope checks can see schema field
        // names for intermediate path segments (aliases never enter the path).
        const resolveWithSchemaPath: GraphQLFieldResolver<
          unknown,
          Record<string | symbol, unknown>
        > = async (root, args, context, info) => {
          const schemaNodes = recordSchemaFieldPath(
            context,
            info.path,
            fieldName
          )

          if (!directive) {
            return resolve(root, args, context, info)
          }

          return enforceAuth({
            root,
            args,
            context,
            info,
            resolve,
            fieldName,
            schemaNodes,
            requireMode: directive.mode as string,
            requireGroup: directive.group as string | undefined,
          })
        }

        fieldConfig.resolve = resolveWithSchemaPath
        return fieldConfig
      },
    })
  },
})

const enforceAuth = async ({
  root,
  args,
  context,
  info,
  resolve,
  fieldName,
  schemaNodes,
  requireMode,
  requireGroup,
}: {
  root: unknown
  args: unknown
  context: { viewer?: any }
  info: GraphQLResolveInfo
  resolve: GraphQLFieldResolver<any, any>
  fieldName: string
  schemaNodes: Array<string | number>
  requireMode: string
  requireGroup?: string
}) => {
  const { viewer } = context
  const { path, operation } = info

  const isQuery = operation.operation === 'query'
  // Intentionally loose: anonymous viewer (`id` undefined) on a root with no
  // `id` counts as "self" so visitor-mode public fields stay reachable.
  const isSelf = (root as { id?: string } | null | undefined)?.id === viewer?.id
  const errorMessage = `"${viewer.authMode}" isn't authorized for "${fieldName}"`

  /**
   * Query
   */
  if (isQuery) {
    // "visitor" can only access anonymous' fields.
    // Gate on the field's own required mode, NOT on a substring of the
    // response path: aliases must never skip admin checks.
    if (!viewer.id && isSelf && requireMode !== AUTH_MODE.admin) {
      return await resolve(root, args, context, info)
    }

    // check require mode
    if (!viewer.hasAuthMode(requireMode)) {
      throw new ForbiddenError(errorMessage)
    }

    switch (viewer.authMode) {
      // "oauth" can only access granted fields
      case AUTH_MODE.oauth: {
        if (!isSelf) {
          break
        }

        // Use schema field name of the root, not a client alias.
        if (schemaNodes[0] !== 'viewer') {
          throw new ForbiddenError(
            `"oauth" can only query start from "viewer" root`
          )
        }

        const requireQueryScope = ['query', ...schemaNodes].join(':')
        if (isScopeAllowed(viewer.scope, requireQueryScope)) {
          return await resolve(root, args, context, info)
        }
        break
      }

      // "user" can only access own fields
      case AUTH_MODE.user:
        if (isSelf) {
          return await resolve(root, args, context, info)
        }
        break

      // "admin" can access all user's fields
      case AUTH_MODE.admin:
        return await resolve(root, args, context, info)
    }

    throw new ForbiddenError(errorMessage)
  }

  /**
   * Mutation
   */
  if (!viewer.hasAuthMode(requireMode)) {
    throw new ForbiddenError(errorMessage)
  }

  // Fields nested in a mutation payload are reads: like queries, only
  // the owner or an admin can access them. `path.prev` is only
  // undefined for root fields, and is not affected by aliases.
  const isNested = path.prev !== undefined
  if (isNested && !isSelf && viewer.authMode !== AUTH_MODE.admin) {
    throw new ForbiddenError(errorMessage)
  }

  switch (viewer.authMode) {
    case AUTH_MODE.oauth: {
      const requireMutationScope = [
        'mutation',
        requireGroup,
        ...schemaNodes,
      ].join(':')
      const isStrict = requireGroup === SCOPE_GROUP.level3
      if (isScopeAllowed(viewer.scope, requireMutationScope, isStrict)) {
        return await resolve(root, args, context, info)
      }
      break
    }
    case AUTH_MODE.user:
    case AUTH_MODE.admin:
      return await resolve(root, args, context, info)
  }

  throw new ForbiddenError(errorMessage)
}
