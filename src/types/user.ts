import {
  AUTH_MODE,
  CACHE_TTL,
  NODE_TYPES,
  SCOPE_GROUP,
} from '#common/enums/index.js'

export default /* GraphQL */ `
  extend type Query {
    viewer: User @privateCache @logCache(type: "${NODE_TYPES.User}")
    user(input: UserInput!): User @privateCache @logCache(type: "${NODE_TYPES.User}")
    oauthRequestToken: String @cacheControl(maxAge: ${CACHE_TTL.INSTANT})
  }

  extend type Mutation {
    "Send verification code for email."
    sendVerificationCode(input: SendVerificationCodeInput!): Boolean

    "Confirm verification code from email."
    confirmVerificationCode(input: ConfirmVerificationCodeInput!): ID!

    "Create a short-lived token that binds a verifier challenge to the current viewer."
    createPersonhoodHandoff(input: CreatePersonhoodHandoffInput!): PersonhoodHandoff! @auth(mode: "${AUTH_MODE.oauth}", group: "${SCOPE_GROUP.level1}")

    "Claim the carbon based badge with a verified zkID personhood proof."
    claimPersonhoodBadge(input: ClaimPersonhoodBadgeInput!): User! @purgeCache(type: "${NODE_TYPES.User}")

    "Reset user or payment password."
    resetPassword(input: ResetPasswordInput!): Boolean

    "Set user email."
    setEmail(input: SetEmailInput!): User! @auth(mode: "${AUTH_MODE.user}") @purgeCache(type: "${NODE_TYPES.User}")

    "Verify user email."
    verifyEmail(input: VerifyEmailInput!): AuthResult!

    "Set user currency preference."
    setCurrency(input: SetCurrencyInput!): User! @auth(mode: "${AUTH_MODE.oauth}", group: "${SCOPE_GROUP.level1}") @purgeCache(type: "${NODE_TYPES.User}")

    "Set current viewer's Fediverse federation preference."
    setViewerFederationSetting(input: SetViewerFederationSettingInput!): UserFederationSetting! @auth(mode: "${AUTH_MODE.oauth}", group: "${SCOPE_GROUP.level1}") @purgeCache(type: "${NODE_TYPES.User}")

    "Login user."
    emailLogin(input: EmailLoginInput!): AuthResult!

    "Get signing message."
    generateSigningMessage(input: GenerateSigningMessageInput!): SigningMessageResult!

    "Login/Signup via a wallet."
    walletLogin(input: WalletLoginInput!): AuthResult!

    "Add a wallet login to current user."
    addWalletLogin(input: WalletLoginInput!): User! @auth(mode: "${AUTH_MODE.user}") @purgeCache(type: "${NODE_TYPES.User}")

    "Remove a wallet login from current user."
    removeWalletLogin: User! @auth(mode: "${AUTH_MODE.user}") @purgeCache(type: "${NODE_TYPES.User}")

    "Login/Signup via social accounts."
    socialLogin(input: SocialLoginInput!): AuthResult!

    "Add a social login to current user."
    addSocialLogin(input: SocialLoginInput!): User! @auth(mode: "${AUTH_MODE.user}") @purgeCache(type: "${NODE_TYPES.User}")

    "Remove a social login from current user."
    removeSocialLogin(input: RemoveSocialLoginInput!): User! @auth(mode: "${AUTH_MODE.user}") @purgeCache(type: "${NODE_TYPES.User}")

    "Logout user."
    userLogout: Boolean!

    "Reset Liker ID"
    resetLikerId(input: ResetLikerIdInput!): User! @auth(mode: "${AUTH_MODE.admin}") @purgeCache(type: "${NODE_TYPES.User}")

    "Update user information."
    updateUserInfo(input: UpdateUserInfoInput!): User! @auth(mode: "${AUTH_MODE.oauth}", group: "${SCOPE_GROUP.level1}") @purgeCache(type: "${NODE_TYPES.User}")

    "Set user name."
    setUserName(input: SetUserNameInput!): User! @auth(mode: "oauth") @purgeCache(type: "${NODE_TYPES.User}")

    "Set user email login password."
    setPassword(input: SetPasswordInput!): User! @auth(mode: "${AUTH_MODE.user}")

    "Update user notification settings."
    updateNotificationSetting(input: UpdateNotificationSettingInput!): User!
      @auth(mode: "${AUTH_MODE.oauth}", group: "${SCOPE_GROUP.level1}") @purgeCache(type: "${NODE_TYPES.User}")

    "Follow or Unfollow current user."
    toggleFollowUser(input: ToggleItemInput!): User! @auth(mode: "${AUTH_MODE.oauth}", group: "${SCOPE_GROUP.level1}") @purgeCache(type: "${NODE_TYPES.User}")

    "Block or Unblock a given user."
    toggleBlockUser(input: ToggleItemInput!): User! @auth(mode: "${AUTH_MODE.oauth}", group: "${SCOPE_GROUP.level1}") @purgeCache(type: "${NODE_TYPES.User}")

    "Clear read history for user."
    clearReadHistory(input: ClearReadHistoryInput!): User! @auth(mode: "${AUTH_MODE.oauth}", group: "${SCOPE_GROUP.level3}") @purgeCache(type: "${NODE_TYPES.User}")

    "Clear search history for user."
    clearSearchHistory: Boolean @auth(mode: "${AUTH_MODE.oauth}", group: "${SCOPE_GROUP.level3}")

    "Migrate articles from other service provider."
    migration(input: MigrationInput!): Boolean @auth(mode: "${AUTH_MODE.oauth}", group: "${SCOPE_GROUP.level1}")

    "Let Traveloggers owner claims a Logbook, returns transaction hash"
    claimLogbooks(input: ClaimLogbooksInput!): ClaimLogbooksResult!

    "update tags for showing on profile page"
    putFeaturedTags(input: FeaturedTagsInput!): [Tag!] @complexity(value: 10, multipliers: ["input.ids"])

    "Freeze or ban a regular account, requires the accountModerator feature flag."
    moderateUser(input: ModerateUserInput!): User! @auth(mode: "${AUTH_MODE.oauth}", group: "${SCOPE_GROUP.level3}") @purgeCache(type: "${NODE_TYPES.User}")

    ##############
    #     OSS    #
    ##############
    "Update state of a user, used in OSS."
    updateUserState(input: UpdateUserStateInput!): [User!] @auth(mode: "${AUTH_MODE.admin}") @purgeCache(type: "${NODE_TYPES.User}")

    "Archive multiple users from OSS with per-user results."
    archiveUsers(input: ArchiveUsersInput!): ArchiveUsersResult! @auth(mode: "${AUTH_MODE.admin}") @purgeCache(type: "${NODE_TYPES.User}")

    "Freeze a spam ring: permanently (but reversibly) ban all member accounts. OSS."
    freezeSpamRing(input: FreezeSpamRingInput!): FreezeSpamRingResult! @auth(mode: "${AUTH_MODE.admin}") @purgeCache(type: "${NODE_TYPES.User}")

    "Reverse a spam ring freeze: unban only the members this ring banned. OSS."
    unfreezeSpamRing(input: UnfreezeSpamRingInput!): UnfreezeSpamRingResult! @auth(mode: "${AUTH_MODE.admin}") @purgeCache(type: "${NODE_TYPES.User}")

    "Mark a spam ring as a false positive (feeds training as ham). OSS."
    dismissSpamRing(input: DismissSpamRingInput!): SpamRing! @auth(mode: "${AUTH_MODE.admin}")

    "Upsert spam ring candidates from the detection job (admin service principal). OSS."
    upsertSpamRingCandidates(input: UpsertSpamRingCandidatesInput!): UpsertSpamRingCandidatesResult! @auth(mode: "${AUTH_MODE.admin}")

    "Update state of a user, used in OSS."
    updateUserRole(input: UpdateUserRoleInput!): User! @auth(mode: "${AUTH_MODE.admin}") @purgeCache(type: "${NODE_TYPES.User}")

    "Update referralCode of a user, used in OSS."
    updateUserExtra(input: UpdateUserExtraInput!): User! @auth(mode: "${AUTH_MODE.admin}") @purgeCache(type: "${NODE_TYPES.User}")

    toggleUsersBadge(input: ToggleUsersBadgeInput!): [User]! @auth(mode: "${AUTH_MODE.admin}") @purgeCache(type: "${NODE_TYPES.User}")

    unbindLikerId(input: UnbindLikerIdInput!): User! @auth(mode: "${AUTH_MODE.admin}") @purgeCache(type: "${NODE_TYPES.User}")
  }

  type User implements Node {
    "Global id of an user."
    id: ID!

    "Global unique user name of a user."
    userName: String

    "Display name on user profile, can be duplicated."
    displayName: String

    "LikerID of LikeCoin, being used by LikeCoin OAuth"
    likerId: String

    "Liker info of current user"
    liker: Liker!

    "URL for user avatar."
    avatar: String

    "User information."
    info: UserInfo!

    "User settings."
    settings: UserSettings! @auth(mode: "${AUTH_MODE.oauth}")

    "User-level federation opt-in setting."
    federationSetting: UserFederationSetting

    "Public-safe feature eligibility for current viewer."
    features: UserFeatures!

    "Recommendations for current user."
    recommendation: Recommendation!

    "Articles authored by current user."
    articles(input: UserArticlesInput!): ArticleConnection! @complexity(multipliers: ["input.first"], value: 1)

    "Articles and moments authored by current user."
    writings(input: WritingInput!): WritingConnection!

    "collections authored by current user."
    collections(input: ConnectionArgs!): CollectionConnection! @complexity(multipliers: ["input.first"], value: 1)

    """user latest articles or collections"""
    latestWorks: [PinnableWork!]!

    """user pinned articles or collections"""
    pinnedWorks: [PinnableWork!]!

    "Tags by usage order of current user."
    tags(input: ConnectionArgs!): TagConnection! @complexity(multipliers: ["input.first"], value: 1) @auth(mode: "${AUTH_MODE.oauth}")

    "Drafts authored by current user."
    drafts(input: ConnectionArgs!): DraftConnection! @complexity(multipliers: ["input.first"], value: 1) @auth(mode: "${AUTH_MODE.oauth}")

    "Articles current user commented on"
    commentedArticles(input: ConnectionArgs!): ArticleConnection! @complexity(multipliers: ["input.first"], value: 1) @auth(mode: "${AUTH_MODE.oauth}")

    "Artilces current user bookmarked."
    bookmarkedArticles(input: ConnectionArgs!): ArticleConnection! @complexity(multipliers: ["input.first"], value: 1) @auth(mode: "${AUTH_MODE.oauth}")

    "Tags current user bookmarked."
    bookmarkedTags(input: ConnectionArgs!): TagConnection! @complexity(multipliers: ["input.first"], value: 1) @auth(mode: "${AUTH_MODE.oauth}")

    "Record of user activity, only accessable by current user."
    activity: UserActivity! @auth(mode: "${AUTH_MODE.oauth}")

    "Followers of this user."
    followers(input: ConnectionArgs!): UserConnection! @complexity(multipliers: ["input.first"], value: 1)

    "Following contents of this user."
    following: Following!

    "Whether current user is following viewer."
    isFollower: Boolean!

    "Whether viewer is following current user."
    isFollowee: Boolean!

    "Users that blocked by current user."
    blockList(input: ConnectionArgs!): UserConnection! @complexity(multipliers: ["input.first"], value: 1) @auth(mode: "${AUTH_MODE.oauth}")

    "Whether current user is blocking viewer."
    isBlocking: Boolean!

    "Whether current user is blocked by viewer."
    isBlocked: Boolean!

    "user data analytics, only accessable by current user."
    analytics: UserAnalytics! @auth(mode: "${AUTH_MODE.oauth}")

    "active applied campaigns"
    campaigns(input: ConnectionArgs!): CampaignConnection!

    "Status of current user."
    status: UserStatus

    isMomentFeedApplied: Boolean! @auth(mode: "${AUTH_MODE.oauth}")

    ##############
    #     OSS    #
    ##############
    oss: UserOSS! @auth(mode: "${AUTH_MODE.admin}")
    remark: String @auth(mode: "${AUTH_MODE.admin}")
  }

  type Recommendation {
    "Activities based on user's following, sort by creation time."
    following(input: RecommendationFollowingInput!): FollowingActivityConnection! @complexity(multipliers: ["input.first"], value: 1)

    "Global articles sort by publish time."
    newest(input: RecommendationNewestInput!): ArticleConnection! @complexity(multipliers: ["input.first"], value: 1) @cacheControl(maxAge: ${CACHE_TTL.PUBLIC_FEED_ARTICLE})

    "Global articles sort by latest activity time."
    hottest(input: RecommendInput!): ArticleConnection! @complexity(multipliers: ["input.first"], value: 1) @cacheControl(maxAge: ${CACHE_TTL.PUBLIC_FEED_ARTICLE})

    hottestMoments(input: RecommendInput!): MomentConnection! @complexity(multipliers: ["input.first"], value: 1) @cacheControl(maxAge: ${CACHE_TTL.PUBLIC_FEED_MOMENT})

    "'In case you missed it' recommendation."
    icymi(input: ConnectionArgs!): ArticleConnection! @complexity(multipliers: ["input.first"], value: 1) @cacheControl(maxAge: ${CACHE_TTL.PUBLIC_FEED_ARTICLE})

    "'In case you missed it' topic."
    icymiTopic: IcymiTopic @cacheControl(maxAge: ${CACHE_TTL.PUBLIC_FEED_ARTICLE})

    "Global tag list, sort by activities in recent 14 days."
    tags(input: RecommendInput!): TagConnection! @complexity(multipliers: ["input.first"], value: 1) @cacheControl(maxAge: ${CACHE_TTL.PUBLIC_FEED_TAG})

    "Global user list, sort by activities in recent 6 month."
    authors(input: RecommendInput!): UserConnection! @complexity(multipliers: ["input.first"], value: 1) @cacheControl(maxAge: ${CACHE_TTL.PUBLIC_FEED_USER})
  }

  input RecommendInput {
    after: String
    first: Int @constraint(min: 0)
    oss: Boolean
    filter: RecommendFilterInput
    newAlgo: Boolean
  }

  input RecommendFilterInput {
    channel: IdentityInput
    "index of list, min: 0, max: 49"
    random: Int @constraint(min: 0, max: 49)
    "filter out followed users"
    followed: Boolean
  }

  input IdentityInput {
    id: ID
    shortHash: String
  }

  input FilterInput {
    "Used in User Articles filter, by tags or by time range, or both"
    tagIds: [ID!]
    inRangeStart: DateTime
    inRangeEnd: DateTime
  }

  type UserInfo {
    "Timestamp of registration."
    createdAt: DateTime

    "Is user name editable."
    userNameEditable: Boolean!

    "User desciption."
    description: String

    "the ipnsKey (\`ipfs.io/ipns/<ipnsKey>/...\`) for feed.json / rss.xml / index"
    ipnsKey: String

    "User email."
    email: String @constraint(format: "email") @auth(mode: "${AUTH_MODE.oauth}")

    "Weather user email is verified."
    emailVerified: Boolean! @auth(mode: "${AUTH_MODE.oauth}")

    "User connected social accounts."
    socialAccounts: [SocialAccount!]! @auth(mode: "${AUTH_MODE.oauth}")

    "User badges."
    badges: [Badge!]

    "Timestamp of user agreement."
    agreeOn: DateTime

    "Cover of profile page."
    profileCover: String

    "Type of group."
    group: UserGroup!

    "Login address"
    ethAddress: String

    isWalletAuth: Boolean!

    "Connected wallet."
    cryptoWallet: CryptoWallet

    "saved tags for showing on profile page, API allows up to 100, front-end lock'ed at lower limit"
    featuredTags: [Tag!]
  }

  type UserSettings {
    "User language setting."
    language: UserLanguage!

    "User currency preference."
    currency: QuoteCurrency!

    "Notification settings."
    notification: NotificationSetting
  }

  type UserActivity {
    "User reading history."
    history(input: ConnectionArgs!): ReadHistoryConnection! @complexity(multipliers: ["input.first"], value: 1)

    "User search history."
    recentSearches(input: ConnectionArgs!): RecentSearchConnection! @complexity(multipliers: ["input.first"], value: 1)

    "Appreciations current user gave."
    appreciationsSent(input: ConnectionArgs!): AppreciationConnection! @complexity(multipliers: ["input.first"], value: 1)

    "Total number of appreciation current user gave."
    appreciationsSentTotal: Int!

    "Appreciations current user received."
    appreciationsReceived(input: ConnectionArgs!): AppreciationConnection! @complexity(multipliers: ["input.first"], value: 1)

    "Total number of appreciation current user received."
    appreciationsReceivedTotal: Int!
  }

  type UserAnalytics {
  "Top donators of current user."
    topDonators(input: TopDonatorInput!) : TopDonatorConnection! @complexity(multipliers: ["input.first"], value: 1)
  }

  input TopDonatorInput {
    after: String
    first: Int
    filter: TopDonatorFilter
  }

  input TopDonatorFilter {
    inRangeStart: DateTime
    inRangeEnd: DateTime
  }

  type TopDonatorConnection implements Connection {
    totalCount: Int!
    pageInfo: PageInfo!
    edges: [TopDonatorEdge!]
  }

  union Donator = User | CryptoWallet

  type TopDonatorEdge {
    cursor: String!
    node: Donator!
    donationCount: Int!
  }

  type UserStatus {
    "User state."
    state: UserState!

    "User role and access level."
    role: UserRole! @auth(mode: "${AUTH_MODE.oauth}")

    "Number of articles published by user"
    articleCount: Int!

    "Number of moments posted by user"
    momentCount: Int!

    "Number of comments posted by user."
    commentCount: Int! @auth(mode: "${AUTH_MODE.oauth}")

    "Number of unread notices."
    unreadNoticeCount: Int! @auth(mode: "${AUTH_MODE.oauth}") @cacheControl(maxAge: ${CACHE_TTL.INSTANT})

    "Whether there are unread activities from following."
    unreadFollowing: Boolean! @cacheControl(maxAge: ${CACHE_TTL.INSTANT})

    "Number of total written words."
    totalWordCount: Int! @auth(mode: "${AUTH_MODE.oauth}")

    "Number of referred user registration count (in Digital Nomad Campaign)."
    totalReferredCount: Int! @auth(mode: "${AUTH_MODE.oauth}") @cacheControl(maxAge: ${CACHE_TTL.INSTANT})

    "Weather login password is set for email login."
    hasEmailLoginPassword: Boolean! @auth(mode: "${AUTH_MODE.oauth}")

    "Number of chances for the user to change email in a nature day. Reset in UTC+8 0:00"
    changeEmailTimesLeft: Int! @auth(mode: "${AUTH_MODE.oauth}")
  }

  type Liker {
    "Liker ID of LikeCoin"
    likerId: String

    "Whether liker is a civic liker"
    civicLiker: Boolean!

    "Total LIKE left in wallet."
    total: Float! @auth(mode: "${AUTH_MODE.oauth}")
  }

  type UserOSS @cacheControl(maxAge: ${CACHE_TTL.INSTANT}) {
    "Account email for staff support and appeal matching."
    email: String @constraint(format: "email")
    emailVerified: Boolean!
    boost: Float!
    score: Float!
    restrictions: [UserRestriction!]!
    featureFlags: [UserFeatureFlag!]!
    momentFeedApplication: MomentFeedApplication
    "Account-level moderation cases for staff review."
    moderationCases(input: ConnectionArgs!): ModerationCaseConnection! @complexity(multipliers: ["input.first"], value: 1)
  }

  type UserFeatures @cacheControl(maxAge: ${CACHE_TTL.INSTANT}) {
    "Whether current viewer can access Fediverse beta controls."
    fediverseBeta: Boolean!

    "Whether current viewer can use Community Watch controls."
    communityWatch: Boolean!

    "Whether current viewer can freeze or ban accounts."
    accountModerator: Boolean!
  }

  type Appreciation {
    amount: Int!
    purpose: AppreciationPurpose!
    content: String!

    "Timestamp of appreciation."
    createdAt: DateTime!

    "Recipient of appreciation."
    recipient: User! @logCache(type: "${NODE_TYPES.User}")

    "Sender of appreciation."
    sender: User @logCache(type: "${NODE_TYPES.User}")

    "Object that appreciation is meant for."
    target: Article @logCache(type: "${NODE_TYPES.Article}")
  }

  type NotificationSetting {
    email: Boolean!
    mention: Boolean!
    newComment: Boolean!
    newLike: Boolean!
    userNewFollower: Boolean!
    articleNewComment: Boolean! # deprecated
    articleNewAppreciation: Boolean! # deprecated
    articleNewSubscription: Boolean!
    articleNewCollected: Boolean!

    "for circle owners"
    circleNewSubscriber: Boolean!
    circleNewFollower: Boolean!
    circleNewUnsubscriber: Boolean!
    circleMemberNewBroadcastReply: Boolean!
    circleMemberNewDiscussion: Boolean!
    circleMemberNewDiscussionReply: Boolean!

    "for circle members & followers"
    inCircleNewArticle: Boolean!
    inCircleNewBroadcast: Boolean!
    inCircleNewBroadcastReply: Boolean!
    inCircleNewDiscussion: Boolean!
    inCircleNewDiscussionReply: Boolean!
  }

  type ReadHistory {
    article: Article! @logCache(type: "${NODE_TYPES.Article}")
    readAt: DateTime!
  }

  type Badge {
    type: BadgeType!
  }

  type AuthResult {
    auth: Boolean!
    token: String
    type: AuthResultType!
    user: User
  }

  enum AuthResultType {
    Login
    Signup
    LinkAccount
  }

  type SigningMessageResult {
    nonce: String!
    purpose: SigningMessagePurpose!
    signingMessage: String!
    createdAt: DateTime!
    expiredAt: DateTime!
  }

  type UserConnection implements Connection {
    totalCount: Int!
    pageInfo: PageInfo!
    edges: [UserEdge!]
  }

  type UserEdge {
    cursor: String!
    node: User! @logCache(type: "${NODE_TYPES.User}")
  }

  type ReadHistoryConnection implements Connection {
    totalCount: Int!
    pageInfo: PageInfo!
    edges: [ReadHistoryEdge!]
  }

  type ReadHistoryEdge {
    cursor: String!
    node: ReadHistory!
  }

  type RecentSearchConnection implements Connection {
    totalCount: Int!
    pageInfo: PageInfo!
    edges: [RecentSearchEdge!]
  }

  type RecentSearchEdge {
    cursor: String!
    node: String!
  }

  type AppreciationConnection implements Connection {
    totalCount: Int!
    pageInfo: PageInfo!
    edges: [AppreciationEdge!]
  }

  type AppreciationEdge {
    cursor: String!
    node: Appreciation!
  }

  type FollowingActivityConnection implements Connection {
    totalCount: Int!
    pageInfo: PageInfo!
    edges: [FollowingActivityEdge!]
  }

  type FollowingActivityEdge {
    cursor: String!
    node: FollowingActivity!
  }

  union FollowingActivity = UserPublishArticleActivity
  | UserAddArticleTagActivity
  | UserPostMomentActivity

  # circle activities
  | UserBroadcastCircleActivity
  | UserCreateCircleActivity

  # recommendation activities
  | UserRecommendationActivity
  | ArticleRecommendationActivity
  | CircleRecommendationActivity


  type UserPublishArticleActivity {
    actor: User! @logCache(type: "${NODE_TYPES.User}")
    createdAt: DateTime!

    "Article published by actor"
    node: Article! @logCache(type: "${NODE_TYPES.Article}")
  }

  type UserAddArticleTagActivity {
    actor: User! @logCache(type: "${NODE_TYPES.User}")
    createdAt: DateTime!

    "Article added to tag"
    node: Article! @logCache(type: "${NODE_TYPES.Article}")

    "Tag added by article"
    target: Tag! @logCache(type: "${NODE_TYPES.Tag}")
  }

  type UserPostMomentActivity {
    actor: User! @logCache(type: "${NODE_TYPES.User}")
    createdAt: DateTime!

    "Moment posted by actor"
    node: Moment! @logCache(type: "${NODE_TYPES.Moment}")

    "Another 3 moments posted by actor"
    more: [Moment!]! @logCache(type: "${NODE_TYPES.Moment}")
  }

  type UserBroadcastCircleActivity {
    actor: User! @logCache(type: "${NODE_TYPES.User}")
    createdAt: DateTime!

    "Comment broadcast by actor"
    node: Comment! @logCache(type: "${NODE_TYPES.Comment}")

    "Circle that comment belongs to"
    target: Circle! @logCache(type: "${NODE_TYPES.Circle}")
  }

  type UserCreateCircleActivity {
    actor: User! @logCache(type: "${NODE_TYPES.User}")
    createdAt: DateTime!

    "Circle created by actor"
    node: Circle! @logCache(type: "${NODE_TYPES.Circle}")
  }

  type UserRecommendationActivity {
    "The source type of recommendation"
    source: UserRecommendationActivitySource

    "Recommended users"
    nodes: [User!] @logCache(type: "${NODE_TYPES.User}")
  }

  enum UserRecommendationActivitySource {
    UserFollowing
  }

  type ArticleRecommendationActivity {
    "The source type of recommendation"
    source: ArticleRecommendationActivitySource

    "Recommended articles"
    nodes: [Article!] @logCache(type: "${NODE_TYPES.Article}")
  }

  enum ArticleRecommendationActivitySource {
    UserDonation
    ReadArticlesTags
  }

  type CircleRecommendationActivity {
    "The source type of recommendation"
    source: CircleRecommendationActivitySource

    "Recommended circles"
    nodes: [Circle!] @logCache(type: "${NODE_TYPES.Circle}")
  }

  enum CircleRecommendationActivitySource {
    UserSubscription
  }

  type Following {
    circles(input: ConnectionArgs!): CircleConnection! @complexity(multipliers: ["input.first"], value: 1)
    users(input: ConnectionArgs!): UserConnection! @complexity(multipliers: ["input.first"], value: 1)
  }

  type CryptoWallet {
    id: ID!
    address: String!
    # createdAt: DateTime!

    """ does this address own any Travelogger NFTs? this value is cached at most 1day, and refreshed at next \`nfts\` query """
    hasNFTs: Boolean!

    """NFT assets owned by this wallet address"""
    nfts: [NFTAsset!]
  }

  """ NFT Asset """
  type NFTAsset {
    id: ID!
    name: String!
    description: String
    imageUrl: String!
    imagePreviewUrl: String
    """imageOriginalUrl: String!"""
    contractAddress: String!
    collectionName: String!
    # tokenMetadata: String
  }

  input UserInput {
    userName: String
    """used for case insensitive username search """
    userNameCaseIgnore: Boolean = false
    ethAddress: String
  }

  input SendVerificationCodeInput {
    email: String! @constraint(format: "email")
    type: VerificationCodeType!
    token: String

    """
    Redirect URL embedded in the verification email,
    use code instead if not provided.
    """
    redirectUrl: String @constraint(format: "uri")

    "email content language"
    language: UserLanguage
  }

  input ConfirmVerificationCodeInput {
    email: String! @constraint(format: "email")
    type: VerificationCodeType!
    code: String!
  }

  input ResetPasswordInput {
    password: String!
    codeId: ID!
    type: ResetPasswordType
  }

  input VerifyEmailInput {
    email: String!
    code: String!
  }

  input SetCurrencyInput {
      currency: QuoteCurrency
  }

  input SetViewerFederationSettingInput {
    state: FederationAuthorSettingState!
  }

  input GenerateSigningMessageInput {
    address: String!
    purpose: SigningMessagePurpose
  }

  input WalletLoginInput {
    ethAddress: String!

    "the message being sign'ed, including nonce"
    signedMessage: String!

    "sign'ed by wallet"
    signature: String!

    "nonce from generateSigningMessage"
    nonce: String!

    "used in register"
    language: UserLanguage

    referralCode: String
  }

  input ResetLikerIdInput {
    id: ID!
  }

  input UpdateNotificationSettingInput {
    type: NotificationSettingType!
    enabled: Boolean!
  }

  input UpdateUserInfoInput {
    displayName: String
    avatar: ID
    description: String
    language: UserLanguage
    agreeOn: Boolean
    profileCover: ID
    paymentPassword: String
    paymentPointer: String
    referralCode: String	## user can change it once only, from null to a value
  }

  input UpdateUserStateInput {
    id: ID
    emails: [String!]
    state: UserState!
    banDays: Int @constraint(exclusiveMin: 0)
    password: String
  }

  enum ModerateUserAction {
    freeze
    ban
  }

  input ModerateUserInput {
    id: ID!
    action: ModerateUserAction!
    "Required when action is ban."
    banDays: Int @constraint(min: 1, max: 36500)
  }

  input ArchiveUsersInput {
    ids: [ID!]!
    password: String!
  }

  type ArchiveUsersResult {
    archived: [User!]!
    skipped: [ArchiveUserFailure!]!
  }

  type ArchiveUserFailure {
    id: ID!
    message: String!
  }

  input FreezeSpamRingInput {
    id: ID!
    remark: String
    "Restrict this freeze to these members (raw DB user ids, same semantics as SpamRingCandidateInput.memberUserIds). Members not listed are skipped, not frozen. Omit to process all members. Must be non-empty when provided."
    memberUserIds: [String!]
  }

  type FreezeSpamRingResult {
    ring: SpamRing!
    frozen: [User!]!
    "Members not banned (old account, high karma, already banned, archived…) — for manual review."
    skipped: [SpamRingSkip!]!
  }

  input UnfreezeSpamRingInput {
    id: ID!
  }

  type UnfreezeSpamRingResult {
    ring: SpamRing!
    unbanned: [User!]!
    skipped: [SpamRingSkip!]!
  }

  type SpamRingSkip {
    user: User!
    reason: String!
  }

  input DismissSpamRingInput {
    id: ID!
    note: String
  }

  input UpsertSpamRingCandidatesInput {
    candidates: [SpamRingCandidateInput!]!
  }

  input SpamRingCandidateInput {
    fingerprint: String!
    "Raw DB user ids (the detection job reads them from the replica)."
    memberUserIds: [String!]
    memberUserNames: [String!]
    signals: SpamRingSignalsInput!
    nArticles: Int!
    nAuthors: Int!
    newAccountRatio: Float
    score: Float
    severity: SpamRingSeverity
    firstSeenAt: DateTime
    lastSeenAt: DateTime
    "JSON string: map of user id -> evidence."
    memberEvidence: String
  }

  input SpamRingSignalsInput {
    nearDupRingSize: Int
    entityRingSize: Int
    botUsernameRatio: Float
    topEntity: String
    sampleCodes: [String!]
    sampleBrands: [String!]
    sampleTexts: [String!]
    contentModelMax: Float
  }

  type UpsertSpamRingCandidatesResult {
    created: Int!
    updated: Int!
    skipped: Int!
    rings: [SpamRing!]!
  }

  input UpdateUserRoleInput {
    id: ID!
    role: UserRole!
  }

  input UpdateUserExtraInput {
    id: ID!
    referralCode: String	## user can change it once only, from null to a value
    ## more features can be saved into extra jsonb column in future
  }

  input RefreshIPNSFeedInput {
    userName: String!
    "refresh how many recent articles, default to 50"
    numArticles: Int = 50
  }

  input ToggleUsersBadgeInput {
    ids: [ID!]!
    type: BadgeType!
    enabled: Boolean!
  }

  input UnbindLikerIdInput {
    id: ID!
    likerId: String!
  }

  input ClearReadHistoryInput {
    id: ID
  }

  input MigrationInput {
    type: MigrationType
    files: [Upload]!
  }

  input ClaimLogbooksInput {
    ethAddress: String!

    "the message being sign'ed, including nonce"
    signedMessage: String!

    "sign'ed by wallet"
    signature: String!

    "nonce from generateSigningMessage"
    nonce: String!
  }

  input CreatePersonhoodHandoffInput {
    challenge: String!
    challengeExpiresAt: DateTime
  }

  type PersonhoodHandoff {
    token: String!
    expiresAt: DateTime!
  }

  input ClaimPersonhoodBadgeInput {
    handoffToken: String!
    certChainProof: String!
    certChainType: String
    userSigProof: String!
  }

  input FeaturedTagsInput {
    " tagIds "
    ids: [ID!]! # tagIds
  }

  type ClaimLogbooksResult {
    # claimed token ids
    ids: [ID!]

    # transaction hash
    txHash: String!
  }

  enum BadgeType {
    seed
    golden_motor
    architect
    grand_slam
    community_watch
    carbon_based
    # can only have 1 of the 4 levels of nomad badges
    nomad1
    nomad2
    nomad3
    nomad4
  }

  enum VerificationCodeType {
    register
    email_verify
    email_otp
    payment_password_reset
  }

  enum ResetPasswordType {
    account
    payment
  }

  enum UserInfoFields {
    displayName
    avatar
    description
    email
    agreeOn
  }

  enum UserLanguage {
    en
    zh_hans
    zh_hant
  }

  enum NotificationSettingType {
    email
    mention
    newComment
    newLike
    userNewFollower
    articleNewComment # deprecated
    articleNewAppreciation # deprecated
    articleNewSubscription
    articleNewCollected

    "for circle owners"
    circleNewSubscriber
    circleNewFollower
    circleNewUnsubscriber
    circleNewDiscussion
    circleMemberBroadcast # deprecated
    circleMemberNewDiscussion
    circleMemberNewDiscussionReply
    circleMemberNewBroadcastReply

    "for circle members"
    inCircleNewArticle
    inCircleNewBroadcast
    inCircleNewBroadcastReply
    inCircleNewDiscussion
    inCircleNewDiscussionReply
  }

  enum UserState {
    active
    banned
    archived
    frozen
  }

  enum UserRole {
    user
    admin
  }

  enum UserGroup {
    a
    b
  }

  enum AppreciationPurpose {
    appreciate
    appreciateComment
    appreciateSubsidy
    invitationAccepted
    joinByInvitation
    joinByTask
    firstPost
    systemSubsidy
  }

  enum MigrationType {
    medium
  }

  enum AuthorsType {
    active
    appreciated
    default
    trendy
  }

  enum CryptoWalletSignaturePurpose {
    airdrop
    connect
    signup
    login
  }

  enum SigningMessagePurpose {
    airdrop
    connect
    signup
    login
    claimLogbook
  }

  enum QuoteCurrency {
    TWD
    HKD
    USD
  }

  type SocialAccount {
    type: SocialAccountType!
    userName: String
    email: String
  }

  enum SocialAccountType {
    Google
    Twitter
    Facebook
    Threads
  }

  input EmailLoginInput {
    email: String!
    passwordOrCode: String!
    "used in register"
    language: UserLanguage
    referralCode: String
  }

  input SocialLoginInput {
    type: SocialAccountType!
    authorizationCode: String
    "OAuth2 PKCE code_verifier for Facebook and Twitter"
    codeVerifier: String
    "OIDC nonce for Google"
    nonce: String
    "oauth token/verifier in OAuth1.0a for Twitter"
    oauth1Credential: Oauth1CredentialInput
    "used in register"
    language: UserLanguage
    referralCode: String
    "Google OIDC redirect_uri used in the authorization request. When set, must be allowlisted. With an OSS callback, login is restricted to existing admin accounts and no new account is created."
    redirectUri: String
  }

  input Oauth1CredentialInput {
    oauthToken: String!
    oauthVerifier: String!
  }

  input SetUserNameInput {
    userName: String!
  }

  input SetEmailInput {
    email: String!
  }

  input SetPasswordInput {
    password: String!
  }

  input RemoveSocialLoginInput {
    type: SocialAccountType!
  }

  input UserArticlesInput {
    after: String
    first: Int @constraint(min: 0)
    sort: UserArticlesSort = newest
    filter: UserArticlesFilter
  }

  enum UserArticlesSort {
    newest
    mostReaders
    mostAppreciations
    mostComments
    mostDonations
  }

  input UserArticlesFilter {
    state: ArticleState = active
  }

  input WritingInput {
    after: String
    first: Int
  }

  union Writing = Article | Moment | Comment

  type WritingConnection implements Connection {
    totalCount: Int!
    pageInfo: PageInfo!
    edges: [WritingEdge!]
  }

  type WritingEdge {
    cursor: String!
    node: Writing! @logCache(type: "${NODE_TYPES.Writing}")
  }

  input RecommendationFollowingInput {
    first: Int
    after: String
    filter: RecommendationFollowingFilterInput
  }

  input RecommendationNewestInput {
    after: String
    first: Int @constraint(min: 0)
    oss: Boolean
    filter: FilterInput
    excludeChannelArticles: Boolean
  }

  input RecommendationFollowingFilterInput {
    type: RecommendationFollowingFilterType
  }

  enum RecommendationFollowingFilterType {
    article
  }
`
