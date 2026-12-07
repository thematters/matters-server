import { environment, isProd, isTest } from '#common/environment.js'
import {
  ActionFailedError,
  ServerError,
  UserInputError,
} from '#common/errors.js'
import { getLogger } from '#common/logger.js'
import { GQLAssetType } from '#definitions/index.js'
import * as Sentry from '@sentry/node'
import getStream from 'get-stream'
import mime from 'mime-types'
import path from 'path'
import { Readable } from 'stream'
import { v4 } from 'uuid'

const logger = getLogger('service-cloudflare')

const envPrefix = isProd ? 'prod' : 'non-prod'

const CLOUDFLARE_IMAGES_URL = `https://api.cloudflare.com/client/v4/accounts/${environment.cloudflareAccountId}/images/v1`
const CLOUDFLARE_IMAGES_DIRECT_UPLOAD_ENDPOINT = `https://api.cloudflare.com/client/v4/accounts/${environment.cloudflareAccountId}/images/v2/direct_upload`
const CLOUDFLARE_IMAGE_ENDPOINT = `https://imagedelivery.net/${environment.cloudflareAccountHash}/${envPrefix}`

interface CloudflareAPIResponse {
  success?: boolean
  errors?: Array<{ code?: number; message?: string }>
  result?: { id?: string; uploadURL?: string }
}

export class CloudflareService {
  public baseUploadFileByUrl = async (
    folder: GQLAssetType,
    url: string,
    uuid?: string
  ): Promise<string | never> => {
    if (url.startsWith(CLOUDFLARE_IMAGE_ENDPOINT)) {
      // handle urls like: 'https://imagedelivery.net/kDRxxxm-pYA/non-prod/cover/uuid-or-path-to-image.jpeg/public' or another variant

      // strip /public, /1280w etc.
      const lastIdx = url.lastIndexOf('/')

      return url.substring(CLOUDFLARE_IMAGE_ENDPOINT.length + 1, lastIdx)
    }

    const key = this.genKey(folder, uuid!, path.extname(url).toLowerCase())

    const formData = new FormData()
    formData.append('url', url)
    formData.append('id', envPrefix + '/' + key)

    const res = await fetch(CLOUDFLARE_IMAGES_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${environment.cloudflareApiToken}`,
      },
      body: formData,
    })

    await this.parseResponse(res, 'upload by url')

    return key
  }

  public baseUploadFile = async (
    folder: GQLAssetType,
    upload: {
      createReadStream: () => NodeJS.ReadableStream
      mimetype: string
      filename?: string
      encoding?: string
    },
    uuid: string
  ) => {
    const { createReadStream, mimetype, filename } = upload
    const stream = createReadStream()
    const extension = mime.extension(mimetype)

    if (!extension) {
      throw new UserInputError('Invalid file type.')
    }

    const key = this.genKey(folder, uuid, extension)

    const formData = new FormData()
    const buffer = await getStream.buffer(stream as Readable)
    formData.append('file', new Blob([buffer], { type: mimetype }), filename)
    formData.append('id', envPrefix + '/' + key)

    const res = await fetch(CLOUDFLARE_IMAGES_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${environment.cloudflareApiToken}`,
      },
      body: formData,
    })

    await this.parseResponse(res, 'file upload')

    return key
  }

  public directUploadImage = async (
    folder: GQLAssetType,
    uuid: string,
    extension: string
  ) => {
    const key = this.genKey(folder, uuid, extension)

    const formData = new FormData()
    formData.append('id', envPrefix + '/' + key)
    // formData.append('requireSignedURLs', true)
    // formData.append('metadata', JSON.stringify({ key: 'value' }))

    const res = await fetch(CLOUDFLARE_IMAGES_DIRECT_UPLOAD_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${environment.cloudflareApiToken}`,
      },
      body: formData,
    })

    const resData = await this.parseResponse(res, 'direct upload')
    const { id, uploadURL } = resData.result || {}

    if (!id || !uploadURL) {
      logger.error('cloudflare direct upload returned incomplete result: %j', {
        result: resData.result,
      })
      throw new ServerError('cloudflare direct upload failed')
    }

    return { key, id, uploadURL }
  }

  /**
   * Parse a Cloudflare Images API response; log and throw on failure instead
   * of letting `success: false` (expired token, quota, rate limit) pass
   * silently and corrupt assets downstream.
   */
  private parseResponse = async (
    res: { ok: boolean; status: number; json: () => Promise<unknown> },
    context: string
  ): Promise<CloudflareAPIResponse> => {
    let resData: CloudflareAPIResponse
    try {
      resData = (await res.json()) as CloudflareAPIResponse
    } catch (err) {
      logger.error('cloudflare %s returned invalid JSON: %j', context, {
        status: res.status,
      })
      Sentry.captureException(err)
      throw err
    }

    if (!res.ok || resData?.success !== true) {
      logger.error('cloudflare %s failed: %j', context, {
        status: res.status,
        errors: resData?.errors,
      })
      const error = new ServerError(`cloudflare ${context} failed`)
      Sentry.captureException(error)
      throw error
    }

    return resData
  }

  // TODO:
  // getImage = async (id: string) => {}

  /**
   * Delete file from Cloudflare Images by a given path key.
   */
  public baseDeleteFile = async (id: string) => {
    const res = await fetch(CLOUDFLARE_IMAGES_URL + `/${id}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${environment.cloudflareApiToken}`,
      },
    })

    // assert "success": true
    return res.json()
  }

  /**
   * Gen full url from keys (asset path in db).
   */
  public genUrl = (key: string): string =>
    `${CLOUDFLARE_IMAGE_ENDPOINT}/${key}/public`

  // internal helpers

  private genKey = (folder: string, uuid: string, extension: string): string =>
    `${folder}/${uuid}${extension ? '.' + extension : extension}`

  public turnstileVerify = async ({
    token,
    ip,
  }: {
    token?: string
    ip?: string
  }) => {
    // skip test
    if (isTest) {
      return true
    }

    if (!token) {
      throw new UserInputError(
        'operation is only allowed on matters.{town,news}'
      )
    }

    // Turing test with recaptcha
    // const formData = new URLSearchParams()
    // formData.append('secret', environment.cloudflareTurnstileSecretKey)
    // formData.append('response', token)
    // formData.append('remoteip', ip)
    // formData.append('idempotency_key', v4())

    const postData =
      // _.omitBy(
      {
        secret: environment.cloudflareTurnstileSecretKey,
        response: token,
        remoteip: ip,
        idempotency_key: v4(),
      } // , _.isNil)
    const res = await fetch(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          // ...formHeaders,
        },
        body: JSON.stringify(postData), // formData.toString(),
      }
    )
    logger.info('cloudflare turnstile res: %o', res.ok, res.headers)

    const resData = (await res.json()) as {
      success: boolean
      'error-codes'?: string[]
    }
    logger.info('cloudflare turnstile res data: %o', resData)
    if (!resData?.success) {
      logger.warn(
        `cloudflare turnstile no success, res: %j, input: %o`,
        resData,
        postData // formData // this contains secret, need to turn off after debugging
        // formData.getBuffer().toString()
      )
      throw new ActionFailedError(`please try again: ${resData['error-codes']}`)
    }

    return true
  }
}

export const cfsvc = new CloudflareService()
