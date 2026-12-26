import {
  OAUTH_ACCESS_TOKEN_EXPIRES_IN_MS,
  OAUTH_AUTHORIZATION_TOKEN_EXPIRES_IN_MS,
  OAUTH_REFRESH_TOKEN_EXPIRES_IN_MS,
} from '#common/enums/index.js'
import { environment } from '#common/environment.js'
import { getLogger } from '#common/logger.js'
import { getViewerFromReq } from '#common/utils/getViewer.js'
import { OAuthService } from '#connectors/index.js'
import bodyParser from 'body-parser'
import { Request, RequestHandler, Response, Router } from 'express'
import querystring from 'querystring'

import { connections } from '../../connections.js'

import OAuthServer from './express-oauth-server.js'

const logger = getLogger('route-oauth')

const oAuthRouter = Router()
const oAuthService = new OAuthService(connections)
const oAuthServer = new OAuthServer({
  model: {
    generateAccessToken: oAuthService.generateAccessToken,
    generateRefreshToken: oAuthService.generateRefreshToken,
    getAuthorizationCode: oAuthService.getAuthorizationCode,
    getClient: oAuthService.getClient,
    saveToken: oAuthService.saveToken,
    saveAuthorizationCode: oAuthService.saveAuthorizationCode,
    revokeAuthorizationCode: oAuthService.revokeAuthorizationCode,
    validateScope: oAuthService.validateScope,
    getAccessToken: oAuthService.getAccessToken,
    getRefreshToken: oAuthService.getRefreshToken,
    revokeToken: oAuthService.revokeToken,
    verifyScope: oAuthService.verifyScope,
  },
  allowEmptyState: true,
  allowExtendedTokenAttributes: true,
  authenticateHandler: {
    handle: async (req: Request, res: Response) => {
      const viewer = await getViewerFromReq({ req, res }, connections)

      if (!viewer.id) {
        return false
      }

      return viewer
    },
  },
  authorizationCodeLifetime: OAUTH_AUTHORIZATION_TOKEN_EXPIRES_IN_MS / 1000,
  accessTokenLifetime: OAUTH_ACCESS_TOKEN_EXPIRES_IN_MS / 1000,
  refreshTokenLifetime: OAUTH_REFRESH_TOKEN_EXPIRES_IN_MS / 1000,
})

/**
 * Routes
 */
oAuthRouter.use(bodyParser.json() as RequestHandler)
oAuthRouter.use(bodyParser.urlencoded({ extended: false }) as RequestHandler)
oAuthRouter.use(async (req, res, next) => {
  try {
    const viewer = await getViewerFromReq({ req, res }, connections)
    res.locals.viewer = viewer
  } catch (error) {
    // FIXME: current code is to avoid request hanging up
    res.locals.viewer = {}
    logger.error(error)
  }
  next()
})

/**
 * Routes:Provider
 */
oAuthRouter.use('/authorize', async (req, res, next) => {
  const qs = querystring.stringify(req.query as any)
  const grantUrl = `https://${environment.oauthSiteDomain}/oauth/authorize?${qs}`
  const loginUrl = `https://${
    environment.oauthSiteDomain
  }/login?${querystring.stringify({
    target: grantUrl,
  })}`
  let redirectUrl = ''

  if (res.locals.viewer.id) {
    if (req.method === 'POST') {
      return next()
    } else {
      redirectUrl = grantUrl
    }
  } else {
    redirectUrl = loginUrl
  }

  res.redirect(redirectUrl)
})
oAuthRouter.post('/authorize', oAuthServer.authorize())
oAuthRouter.use('/access_token', oAuthServer.token())

export const oauth = oAuthRouter
