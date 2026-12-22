import { GetParametersByPathCommand, SSMClient } from '@aws-sdk/client-ssm'
import dotenv from 'dotenv'

dotenv.config()

export const isLocal = process.env.MATTERS_ENV === 'local'
export const isTest = process.env.MATTERS_ENV === 'test'
export const isDev = process.env.MATTERS_ENV === 'development'
export const isStage = process.env.MATTERS_ENV === 'stage'
export const isProd = process.env.MATTERS_ENV === 'production'

const isLambda = process.env.AWS_LAMBDA_FUNCTION_NAME !== undefined

if (isLambda) {
  // write process.env by parameter store
  const ssm = new SSMClient({})
  let nextToken: string | undefined
  do {
    const params = await ssm.send(
      new GetParametersByPathCommand({
        Path: isProd ? '/prod/matters-server/' : '/dev/matters-server/',
        WithDecryption: true,
        Recursive: true,
        NextToken: nextToken,
      })
    )
    params.Parameters?.forEach((param) => {
      process.env[param.Name?.split('/').pop() || ''] = param.Value
    })
    nextToken = params.NextToken
  } while (nextToken !== undefined)
}

/**
 * Here are all environment variables that server needs. Please add prefix
 * `MATTERS_` before environment variables.
 */

export const environment = {
  env: process.env.MATTERS_ENV,
  loggingLevel: process.env.MATTERS_LOGGING_LEVEL || 'info',
  debug: process.env.MATTERS_DEBUG || '',
  serverDomain: process.env.MATTERS_SERVER_DOMAIN || '',
  siteDomain: (process.env.MATTERS_SITE_DOMAIN || 'matters.town') as string,
  oauthSiteDomain: process.env.MATTERS_OAUTH_SITE_DOMAIN as string,
  awsRegion: process.env.MATTERS_AWS_REGION,
  awsAccessId: process.env.MATTERS_AWS_ACCESS_ID || '',
  awsAccessKey: process.env.MATTERS_AWS_ACCESS_KEY || '',
  awsS3Endpoint: process.env.MATTERS_AWS_S3_ENDPOINT,
  awsS3Bucket: process.env.MATTERS_AWS_S3_BUCKET || '',
  awsNotificationQueueUrl: process.env.MATTERS_AWS_NOTIFICATION_QUEUE_URL || '',
  awsMailQueueUrl: process.env.MATTERS_AWS_MAIL_QUEUE_URL || '',
  awsExpressMailQueueUrl: process.env.MATTERS_AWS_EXPRESS_MAIL_QUEUE_URL || '',
  awsArchiveUserQueueUrl: process.env.MATTERS_AWS_ARCHIVE_USER_QUEUE_URL || '',
  awsReportAlertQueueUrl: process.env.MATTERS_AWS_REPORT_ALERT_QUEUE_URL || '',
  awsFederationExportQueueUrl:
    process.env.MATTERS_AWS_FEDERATION_EXPORT_QUEUE_URL || '',
  // Spam training-sample capture (axis-2 L2): de-identified moderation events
  // for the spam-model training corpus. Best-effort; off when unset.
  awsSpamSampleQueueUrl: process.env.MATTERS_AWS_SPAM_SAMPLE_QUEUE_URL || '',
  spamSampleHashSalt: process.env.MATTERS_SPAM_SAMPLE_HASH_SALT || '',
  awsLikecoinLikeUrl: process.env.MATTERS_AWS_LIKECOIN_LIKE_QUEUE_URL || '',
  awsLikecoinSendPVUrl:
    process.env.MATTERS_AWS_LIKECOIN_SEND_PV_QUEUE_URL || '',
  awsLikecoinUpdateCivicLikerCache:
    process.env.MATTERS_AWS_LIKECOIN_UPDATE_CIVIC_LIKER_CACHE_QUEUE_URL || '',
  awsIpfsPublicationQueueUrl:
    process.env.MATTERS_AWS_IPFS_PUBLICATION_QUEUE_URL || '',
  awsBlockchainPaymentQueueUrl:
    process.env.MATTERS_AWS_BLOCKCHAIN_PAYMENT_QUEUE_URL || '',
  awsSearchIndexUserQueueUrl:
    process.env.MATTERS_AWS_SEARCH_INDEX_USER_QUEUE_URL || '',
  awsSearchIndexTagQueueUrl:
    process.env.MATTERS_AWS_SEARCH_INDEX_TAG_QUEUE_URL || '',
  awsSearchIndexArticleQueueUrl:
    process.env.MATTERS_AWS_SEARCH_INDEX_ARTICLE_QUEUE_URL || '',
  tsQiServerUrl: process.env.MATTERS_TSQI_SERVER_URL || '',
  awsCloudFrontEndpoint: process.env.MATTERS_AWS_CLOUD_FRONT_ENDPOINT,
  cloudflareAccountId: process.env.MATTERS_CLOUDFLARE_ACCOUNT_ID,
  cloudflareAccountHash: process.env.MATTERS_CLOUDFLARE_ACCOUNT_HASH,
  cloudflareApiToken: process.env.MATTERS_CLOUDFLARE_API_TOKEN,
  cloudflareTurnstileSecretKey:
    process.env.MATTERS_CLOUDFLARE_TURNSTILE_SECRET_KEY,
  pgHost: process.env.MATTERS_PG_HOST,
  pgUser: process.env.MATTERS_PG_USER,
  pgPassword: process.env.MATTERS_PG_PASSWORD,
  pgDatabase: process.env.MATTERS_PG_DATABASE,
  pgPort: process.env.MATTERS_PG_PORT || 5432,
  pgReadonlyConnectionString: isLambda
    ? process.env.MATTERS_PG_LAMBDA_CONNECTION_STRING
    : process.env.MATTERS_PG_READONLY_CONNECTION_STRING,
  searchPgConnectionString:
    process.env.MATTERS_SEARCH_PG_CONNECTION_STRING ||
    // fallback to primary DB for test'ing
    // `postgresql://${process.env.MATTERS_PG_HOST}:${process.env.MATTERS_PG_PASSWORD}@${process.env.MATTERS_PG_HOST}/${process.env.MATTERS_PG_DATABASE}`,
    'postgresql://no-exist@no-exist/no-exist',
  searchPgCoefficients: JSON.parse(
    process.env.MATTERS_SEARCH_PG_COEFFICIENTS || '[1,1,1,1]'
  ),
  searchPgArticleCoefficients: JSON.parse(
    process.env.MATTERS_SEARCH_PG_ARTICLE_COEFFICIENTS || '[1,1,1,1]'
  ),
  searchPgUserCoefficients: JSON.parse(
    process.env.MATTERS_SEARCH_PG_USER_COEFFICIENTS || '[1,1,1,1]'
  ),
  searchPgTagCoefficients: JSON.parse(
    process.env.MATTERS_SEARCH_PG_TAG_COEFFICIENTS || '[1,1,1,1]'
  ),

  queueHost: process.env.MATTERS_QUEUE_HOST as string,
  queuePort: (process.env.MATTERS_QUEUE_PORT || 6379) as number,
  cacheHost: process.env.MATTERS_CACHE_HOST as string,
  cachePort: (process.env.MATTERS_CACHE_PORT || 6379) as number,
  objectCacheHost: process.env.MATTERS_OBJECT_CACHE_HOST as string,
  objectCachePort: (process.env.MATTERS_OBJECT_CACHE_PORT || 6379) as number,
  mattyId: process.env.MATTERS_MATTY_ID || '',
  mattyChoiceTagId: process.env.MATTERS_MATTY_CHOICE_TAG_ID || '',
  newFeatureTagId: process.env.MATTERS_NEW_FEATURE_TAG_ID || '',
  emailFromAsk: process.env.MATTERS_EMAIL_FROM_ASK,
  jwtSecret: process.env.MATTERS_JWT_SECRET || '_dev_jwt_secret_',
  // TODO: restore to process.env.MATTERS_SENTRY_DSN once the server env is updated
  sentryDsn: isProd
    ? 'https://af9d68fa38925b4af40ba0caf90d60e3@o4506149764595712.ingest.us.sentry.io/4512442404306944'
    : 'https://6bee37371b1b606309ca68501f01db59@o4506149764595712.ingest.us.sentry.io/4512442405355520',
  gcpProjectId: process.env.MATTERS_GCP_PROJECT_ID,
  OICDPrivateKey: process.env.MATTERS_OICD_PRIVATE_KEY || '',
  likecoinOAuthClientName: process.env.MATTERS_LIKECOIN_OAUTH_CLIENT_NAME || '',
  likecoinMigrationApiURL: process.env.MATTERS_LIKECOIN_MIGRATION_API_URL || '',
  likecoinApiURL: process.env.MATTERS_LIKECOIN_API_URL || '',
  likecoinAuthorizationURL: process.env.MATTERS_LIKECOIN_AUTH_URL || '',
  likecoinTokenURL: process.env.MATTERS_LIKECOIN_TOKEN_URL || '',
  likecoinClientId: process.env.MATTERS_LIKECOIN_CLIENT_ID || '',
  likecoinClientSecret: process.env.MATTERS_LIKECOIN_CLIENT_SECRET || '',
  likecoinCallbackURL: process.env.MATTERS_LIKECOIN_CALLBACK_URL || '',
  likecoinPayURL: process.env.MATTERS_LIKECOIN_PAY_URL || '',
  likecoinPayCallbackURL: process.env.MATTERS_LIKECOIN_PAY_CALLBACK_URL || '',
  likecoinPayLikerId: process.env.MATTERS_LIKECOIN_PAY_LIKER_ID || '',
  likecoinPayWebhookSecret:
    process.env.MATTERS_LIKECOIN_PAY_WEBHOOK_SECRET || '',
  stripeSecret: process.env.MATTERS_STRIPE_SECRET || '',
  stripeWebhookSecret: process.env.MATTERS_STRIPE_WEBHOOK_SECRET || '',
  stripeConnectWebhookSecret:
    process.env.MATTERS_STRIPE_CONNECT_WEBHOOK_SECRET || '',
  stripeConnectClientId: process.env.MATTERS_STRIPE_CONNECT_CLIENT_ID || '',
  slackToken: process.env.MATTERS_SLACK_TOKEN || '',
  slackPayoutChannel: process.env.MATTERS_SLACK_PAYOUT_CHANNEL || '',
  slackStripeAlertChannel: process.env.MATTERS_SLACK_STRIPE_ALERT_CHANNEL || '',
  slackStripeQueueChannel: process.env.MATTERS_SLACK_QUEUE_CHANNEL || '',
  slackCurationVaultChannel:
    process.env.MATTERS_SLACK_CURATION_VAULT_CHANNEL || '',
  slackExchangeAPIChannel: process.env.MATTERS_SLACK_EXCHANGE_API_CHANNEL || '',
  telegramBotToken: process.env.MATTERS_TELEGRAM_BOT_TOKEN || '',
  telegramAlertChatId: process.env.MATTERS_TELEGRAM_ALERT_CHAT_ID || '',
  telegramAlertThreadId: process.env.MATTERS_TELEGRAM_ALERT_THREAD_ID || '',
  ossSiteDomain:
    process.env.MATTERS_OSS_SITE_DOMAIN || 'https://oss.matters.town',
  openseaAPIBase:
    process.env.MATTERS_OPENSEA_API_BASE ||
    (isProd
      ? 'https://api.opensea.io/api/v1'
      : 'https://rinkeby-api.opensea.io/api/v1'),
  openseaAPIKey: process.env.MATTERS_OPENSEA_API_KEY || undefined,
  logbookClaimerPrivateKey:
    process.env.MATTERS_LOGBOOK_CLAIMER_PRIVATE_KEY || '',
  curationVaultSignerPrivateKey:
    process.env.MATTERS_CURATION_VAULT_SIGNER_PRIVATE_KEY || '',
  alchemyApiKey: process.env.MATTERS_ALCHEMY_API_KEY || '',
  exchangeRatesDataAPIKey:
    process.env.MATTERS_EXCHANGE_RATES_DATA_API_KEY || '',
  openRouterApiKey: process.env.MATTERS_OPENROUTER_API_KEY || '',

  twitterConsumerKey: process.env.MATTERS_TWITTER_CONSUMER_KEY || '',
  twitterConsumerSecret: process.env.MATTERS_TWITTER_CONSUMER_SECRET || '',
  twitterClientId: process.env.MATTERS_TWITTER_CLIENT_ID || '',
  twitterClientSecret: process.env.MATTERS_TWITTER_CLIENT_SECRET || '',
  twitterRedirectUri: process.env.MATTERS_TWITTER_REDIRECT_URI || '',
  facebookClientId: process.env.MATTERS_FACEBOOK_CLIENT_ID || '',
  facebookClientSecret: process.env.MATTERS_FACEBOOK_CLIENT_SECRET || '',
  facebookRedirectUri: process.env.MATTERS_FACEBOOK_REDIRECT_URI || '',
  googleClientId: process.env.MATTERS_GOOGLE_CLIENT_ID || '',
  googleClientSecret: process.env.MATTERS_GOOGLE_CLIENT_SECRET || '',
  googleRedirectUri: process.env.MATTERS_GOOGLE_REDIRECT_URI || '',
  // Allowlisted redirect_uri values for matters-web Google login when the site
  // is served on several domains (comma-separated), e.g.
  // "https://matters.news/callback/google,https://matters.icu/callback/google".
  // Falls back to googleRedirectUri when the client sends no redirectUri.
  webGoogleRedirectUris: (process.env.MATTERS_WEB_GOOGLE_REDIRECT_URIS || '')
    .split(',')
    .map((uri) => uri.trim())
    .filter(Boolean),
  // Allowlisted redirect_uri values for OSS Google SSO (comma-separated), e.g.
  // "https://oss.matters.icu/callback/google,https://oss.matters.town/callback/google".
  // Reuses the same Google OAuth client; the OSS callback URIs must also be
  // registered on that client in Google Cloud Console.
  ossGoogleRedirectUris: (process.env.MATTERS_OSS_GOOGLE_REDIRECT_URIS || '')
    .split(',')
    .map((uri) => uri.trim())
    .filter(Boolean),
  threadsClientId: process.env.MATTERS_THREADS_CLIENT_ID || '',
  threadsClientSecret: process.env.MATTERS_THREADS_CLIENT_SECRET || '',
  threadsRedirectUri: process.env.MATTERS_THREADS_REDIRECT_URI || '',

  passphrasesApiUrl: process.env.MATTERS_PASSPHRASES_API_URL || '',
  passphrasesSecret: process.env.MATTERS_PASSPHRASES_SECRET || '',

  spamDetectionApiUrl: process.env.MATTERS_SPAM_DETECTION_API_URL || '',
  shortContentSpamDetectionApiUrl:
    process.env.MATTERS_SHORT_CONTENT_SPAM_DETECTION_API_URL || '',
  commentSpamDetectionApiUrl:
    process.env.MATTERS_COMMENT_SPAM_DETECTION_API_URL || '',
  // Dedicated moment spam model (label-fix retrain; fixes the shared short-content
  // model's ~90% false-kill on Chinese moments). Falls back to the short-content
  // model when unset, so this is a zero-downtime opt-in via env.
  momentSpamDetectionApiUrl:
    process.env.MATTERS_MOMENT_SPAM_DETECTION_API_URL || '',
  // When true, a comment whose spam score reaches the system spam threshold is
  // auto-collapsed (folded but still expandable in-thread — "不刪除，只是不再被
  // 看見"). Default off so scoring stays observe-only until ops opts in.
  commentSpamAutoCollapse:
    process.env.MATTERS_COMMENT_SPAM_AUTO_COLLAPSE === 'true',
  // When true, a comment whose spam score reaches the system spam threshold is
  // classified (Tier A auto / B ring / C review) and surfaced to the admin
  // Telegram chat for moderation. Notify-only: this flag NEVER hides a comment
  // (auto-action stays behind commentSpamAutoCollapse). Default off.
  commentSpamAlert: process.env.MATTERS_COMMENT_SPAM_ALERT === 'true',
  // Default probation window (days) keeping brand-new accounts out of
  // discovery surfaces; effective only while the `discovery_probation`
  // feature flag is on. `feature_flag.value` overrides this default.
  discoveryProbationDays: parseInt(
    process.env.MATTERS_DISCOVERY_PROBATION_DAYS || '3',
    10
  ),
  channelClassificationApiUrl:
    process.env.MATTERS_CHANNEL_CLASSIFICATION_API_URL || '',
  languageDetectionApiUrl: process.env.MATTERS_LANGUAGE_DETECTION_API_URL || '',
  deleteNoticeCacheTTL: parseInt(
    process.env.MATTERS_DELETE_NOTICE_CACHE_TTL || '180',
    10
  ), // 3 minutes by default
  userRetentionSendmailQueueUrl:
    process.env.MATTERS_USER_RETENTION_SENDMAIL_QUEUE_URL || '',
  userRetentionIntervalInDays: parseInt(
    process.env.MATTERS_USER_RETENTION_INTERVAL_IN_DAYS || '6',
    10
  ),
  subscriptionTrialExpire: process.env.MATTERS_SUBSCRIPTION_TRIAL_EXPIRE || '',
  motorBadgeThreshold: parseInt(
    process.env.MATTERS_MOTOR_BADGE_THRESHOLD || '100',
    10
  ),
  personhoodVerifierUrl: process.env.MATTERS_PERSONHOOD_VERIFIER_URL || '',
  ga4PropertyId: process.env.MATTERS_GA4_PROPERTY_ID || '',
  ga4ProjectId: process.env.MATTERS_GA4_PROJECT_ID || '',
  ga4ClientEmail: process.env.MATTERS_GA4_CLIENT_EMAIL || '',
  ga4PrivateKey: process.env.MATTERS_GA4_PRIVATE_KEY || '',
  // IPFS related
  storachaProofS3Bucket: process.env.MATTERS_STORACHA_PROOF_S3_BUCKET,
  storachaProofS3Key: process.env.MATTERS_STORACHA_PROOF_S3_KEY,
  storachaPrivateKey: process.env.MATTERS_STORACHA_PRIVATE_KEY,
  pinataJwt: process.env.MATTERS_PINATA_JWT,
  pinataGateway: process.env.MATTERS_PINATA_GATEWAY,
  pinataGroupId: process.env.MATTERS_PINATA_GROUP_ID,
  uploadTimeoutMs: parseInt(
    process.env.MATTERS_UPLOAD_TIMEOUT_MS || '30000',
    10
  ),
  uploadImageThreshold: parseInt(
    process.env.MATTERS_UPLOAD_IMAGE_THRESHOLD || '20',
    10
  ),
  hottestArticlesDays: parseInt(
    process.env.MATTERS_HOTTEST_ARTICLES_DAYS || '5',
    10
  ),
  hottestArticlesDecayDays: parseInt(
    process.env.MATTERS_HOTTEST_ARTICLES_DECAY_DAYS || '3',
    10
  ),
  hottestArticlesHKDThreshold: parseFloat(
    process.env.MATTERS_HOTTEST_ARTICLES_HKD_THRESHOLD || '1'
  ),
  hottestArticlesUSDTThreshold: parseFloat(
    process.env.MATTERS_HOTTEST_ARTICLES_USDT_THRESHOLD || '0.1'
  ),
  hottestArticlesReadWeight: parseFloat(
    process.env.MATTERS_HOTTEST_ARTICLES_READ_WEIGHT || '0.3'
  ),
  hottestArticlesCommentWeight: parseFloat(
    process.env.MATTERS_HOTTEST_ARTICLES_COMMENT_WEIGHT || '0.4'
  ),
  hottestArticlesDonationWeight: parseFloat(
    process.env.MATTERS_HOTTEST_ARTICLES_DONATION_WEIGHT || '0.3'
  ),
  hottestArticlesReadersThreshold: parseInt(
    process.env.MATTERS_HOTTEST_ARTICLES_READERS_THRESHOLD || '5',
    10
  ),
  hottestArticlesCommentsThreshold: parseInt(
    process.env.MATTERS_HOTTEST_ARTICLES_COMMENTS_THRESHOLD || '3',
    10
  ),
  hottestMomentsDays: parseInt(
    process.env.MATTERS_HOTTEST_MOMENTS_DAYS || '21',
    10
  ),
  hottestMomentsDecayDays: parseInt(
    process.env.MATTERS_HOTTEST_MOMENTS_DECAY_DAYS || '1',
    10
  ),
  hottestMomentsLikeWeight: parseFloat(
    process.env.MATTERS_HOTTEST_MOMENTS_LIKE_WEIGHT || '4'
  ),
  hottestMomentsCommentWeight: parseFloat(
    process.env.MATTERS_HOTTEST_MOMENTS_COMMENT_WEIGHT || '6'
  ),
  hottestMomentsLikesThreshold: parseInt(
    process.env.MATTERS_HOTTEST_MOMENTS_LIKES_THRESHOLD || '0',
    10
  ),
  hottestMomentsCommentsThreshold: parseInt(
    process.env.MATTERS_HOTTEST_MOMENTS_COMMENTS_THRESHOLD || '0',
    10
  ),
  hottestMomentsMaxTake: parseInt(
    process.env.MATTERS_HOTTEST_MOMENTS_MAX_TAKE || '300',
    10
  ),
  hottestMomentsAntifloodWindow: parseInt(
    process.env.MATTERS_HOTTEST_MOMENTS_ANTIFLOOD_WINDOW || '48',
    10
  ),
  hottestMomentsAntifloodLimit: parseInt(
    process.env.MATTERS_HOTTEST_MOMENTS_ANTIFLOOD_LIMIT || '3',
    10
  ),
  momentFeedAutoApproveHours: parseInt(
    process.env.MATTERS_MOMENT_FEED_AUTO_APPROVE_HOURS || '48',
    10
  ),
  channelFloodDetectWindowInSeconds: parseInt(
    process.env.MATTERS_CHANNEL_FLOOD_DETECT_WINDOW_IN_SECONDS || '86400',
    10
  ),
  complaintAreaArticleId:
    process.env.MATTERS_COMPLAINT_AREA_ARTICLE_ID || '8079',
  federationExportTriggerMode:
    process.env.MATTERS_FEDERATION_EXPORT_TRIGGER_MODE || 'off',
  federationExportWebfDomain:
    process.env.MATTERS_FEDERATION_WEBF_DOMAIN || 'matters.town',
  federationGatewayUrl: process.env.MATTERS_FEDERATION_GATEWAY_URL || '',
  federationGatewayOperatorToken:
    process.env.MATTERS_FEDERATION_GATEWAY_OPERATOR_TOKEN || '',
}

export const contract = {
  Ethereum: isProd
    ? {
        traveloggersAddress: '0x8515ba8ef2cf2f2ba44b26ff20337d7a2bc5e6d8',
      }
    : {
        traveloggersAddress: '0xae89d81ab5c668661200fa9c6ed45fe1707f7097',
      },
  Polygon: isProd
    ? {
        logbookAddress: '0xcdf8D568EC808de5fCBb35849B5bAFB5d444D4c0',
        curationAddress:
          '0x5edebbdae7B5C79a69AaCF7873796bb1Ec664DB8'.toLowerCase(),
        curationBlockNum: '34564355',
        tokenAddress:
          '0xc2132D05D31c914a87C6611C10748AEb04B58e8F'.toLowerCase(),
        tokenDecimals: 6,
      }
    : {
        logbookAddress: '0x203197e074b7a2f4ff6890815e4657a9c47c68b1',
        curationAddress:
          '0xa219C6722008aa22828B31A13ab9Ba93bB91222c'.toLowerCase(),
        curationBlockNum: '28675517',
        tokenAddress:
          '0xfe4F5145f6e09952a5ba9e956ED0C25e3Fa4c7F1'.toLowerCase(),
        tokenDecimals: 6,
      },
  Optimism: isProd
    ? {
        curationAddress:
          '0x5edebbdae7B5C79a69AaCF7873796bb1Ec664DB8'.toLowerCase(),
        curationBlockNum: '117058632',
        tokenAddress:
          '0x94b008aA00579c1307B0EF2c499aD98a8ce58e58'.toLowerCase(),
        tokenDecimals: 6,
        curationVaultAddress:
          '0x79691206F498CdfAEDD059A48f61835408d81a2F'.toLowerCase(),
        curationVaultBlockNum: '129071092',
      }
    : {
        curationAddress:
          '0x92a117aeA74963Cd0CEdF9C50f99435451a291F7'.toLowerCase(),
        curationBlockNum: '8438904',
        tokenAddress:
          '0x5fd84259d66Cd46123540766Be93DFE6D43130D7'.toLowerCase(),
        tokenDecimals: 6,
        curationVaultAddress:
          '0xd41be66Bf309Ce5c3949BDe5C8091edc4870c27F'.toLowerCase(),
        curationVaultBlockNum: '20969176',
      },
}
