import { DateTimeResolver } from 'graphql-scalars'
import GraphQLUpload from 'graphql-upload/GraphQLUpload.mjs'

export default {
  DateTime: DateTimeResolver,
  Upload: GraphQLUpload,
}
