import type { Connections } from '#definitions/index.js'

import { createReadStream } from 'fs'
import type { FileUpload } from 'graphql-upload/processRequest.mjs'
import Upload from 'graphql-upload/Upload.mjs'
import { jest } from '@jest/globals'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  AUDIO_ASSET_TYPE,
  IMAGE_ASSET_TYPE,
  NODE_TYPES,
} from '#common/enums/index.js'
import { toGlobalId } from '#common/utils/index.js'
import { SystemService } from '#connectors/index.js'

import { genConnections, closeConnections, testClient } from '../utils.js'

const dirname = path.dirname(fileURLToPath(import.meta.url))

let connections: Connections
beforeAll(async () => {
  connections = await genConnections()
}, 50000)

afterAll(async () => {
  await closeConnections(connections)
})

const SINGLE_FILE_UPLOAD = /* GraphQL */ `
  fragment Asset on Asset {
    __typename
    id
    path
    type
  }
  mutation SingleFileUpload($input: SingleFileUploadInput!) {
    singleFileUpload(input: $input) {
      __typename
      ...Asset
    }
  }
`
const createUpload = (mimetype: string) => {
  const file = createReadStream(dirname)
  const fileUpload: FileUpload = {
    createReadStream: () => file as any,
    filename: 'some-filename',
    mimetype,
    encoding: 'some-encoding',
  }
  const upload = new Upload() as any
  upload.resolve(fileUpload)
  return upload
}

describe('singleFileUpload', () => {
  test('upload files with wrong type', async () => {
    const server = await testClient({ isAuth: true, connections })
    const { errors } = await server.executeOperation({
      query: SINGLE_FILE_UPLOAD,
      variables: {
        input: {
          type: IMAGE_ASSET_TYPE.avatar,
          file: createUpload('audio/mpeg'),
          entityType: 'user',
        },
      },
    })
    expect(errors && errors[0].message).toBe('Invalid image format.')
  })
  test('upload GIF as cover will fail', async () => {
    const server = await testClient({ isAuth: true, connections })
    const { errors } = await server.executeOperation({
      query: SINGLE_FILE_UPLOAD,
      variables: {
        input: {
          type: IMAGE_ASSET_TYPE.cover,
          file: createUpload('image/gif'),
          entityType: 'article',
          entityId: toGlobalId({ type: NODE_TYPES.Article, id: 1 }),
        },
      },
    })
    expect(errors && errors[0].message).toBe('Invalid image format.')
  })
  test('upload images to cloudflare succeeded', async () => {
    const uploadCfsvc = jest.fn((type, _, uuid) => `${type}/${uuid}`)
    const uploadS3 = jest.fn((type, _, uuid) => `${type}/${uuid}`)
    const systemService = new SystemService(connections)
    // @ts-ignore
    systemService.cfsvc.baseUploadFile = uploadCfsvc as any
    // @ts-ignore
    systemService.aws.baseUploadFile = uploadS3 as any

    const server = await testClient({
      isAuth: true,
      dataSources: { systemService },
      connections,
    })
    const { errors } = await server.executeOperation({
      query: SINGLE_FILE_UPLOAD,
      variables: {
        input: {
          type: IMAGE_ASSET_TYPE.avatar,
          file: createUpload('image/jpeg'),
          entityType: 'user',
        },
      },
    })
    expect(uploadCfsvc).toHaveBeenCalled()
    expect(uploadS3).not.toHaveBeenCalled()
    expect(errors).toBeUndefined()
  })
  test('upload not-image files to s3 succeeded', async () => {
    const uploadCfsvc = jest.fn((type, _, uuid) => `${type}/${uuid}`)
    const uploadS3 = jest.fn((type, _, uuid) => `${type}/${uuid}`)
    const systemService = new SystemService(connections)
    // @ts-ignore
    systemService.cfsvc.baseUploadFile = uploadCfsvc as any
    // @ts-ignore
    systemService.aws.baseUploadFile = uploadS3 as any

    const server = await testClient({
      isAuth: true,
      dataSources: { systemService },
      connections,
    })
    const { errors } = await server.executeOperation({
      query: SINGLE_FILE_UPLOAD,
      variables: {
        input: {
          type: AUDIO_ASSET_TYPE.embedaudio,
          file: createUpload('audio/mpeg'),
          entityType: 'user',
        },
      },
    })
    expect(uploadCfsvc).not.toHaveBeenCalled()
    expect(uploadS3).toHaveBeenCalled()
    expect(errors).toBeUndefined()
  })
})
