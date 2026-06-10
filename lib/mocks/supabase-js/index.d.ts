// Mock Supabase type definitions
// Compatible with @supabase/supabase-js v2 — all methods return mock data

export interface SupabaseError {
  message: string
  status?: number
  code?: string
  name: string
}

export interface PostgrestError {
  message: string
  code?: string
  details?: string
  hint?: string
  path?: string
}

export interface UserIdentity {
  id?: string
  identity_id: string
  user_id: string
  provider_id: string
  provider_name: string
  provider?: string
  email?: string
  token_identifier?: string
  identity_data?: { [key: string]: any }
  last_sign_in_at?: string
  created_at?: string
  updated_at?: string
}

export interface User {
  id: string
  email: string
  phone?: string
  aud: string
  role: string
  confirmation_sent_at?: string
  recovered_at?: string
  last_sign_in_at?: string
  confirmed_at?: string
  email_confirmed_at?: string
  phone_confirmed_at?: string
  created_at: string
  updated_at?: string
  banned_until?: string
  invited_at?: string
  jwt?: string
  user_metadata: Record<string, unknown>
  app_metadata?: Record<string, unknown>
  identities: UserIdentity[]
  is_anonymous?: boolean
}

export interface Session {
  access_token: string
  refresh_token: string
  token_type: string
  expires_in: number
  expires_at?: number
  provider_token?: string
  provider_refresh_token?: string
  user: User
}

export interface OAuthProviders {
  apple: {}
  auth0: {}
  azure: {
    tenantId: string
    domain: string
  }
  bitbucket: {}
  discord: {
    scope?: string
  }
  facebook: {
    provider?: string
    scope?: string
  }
  figma: {}
  github: {
    scope?: string
  }
  gitlab: {
    scope?: string
  }
  google: {
    prompt?: string
    scope?: string
    access_type?: string
    hosted_domain?: string
    login_hint?: string
  }
  notion: {}
  slack: {
    scope?: string
  }
  spotify: {
    scope?: string
    response_type?: string
  }
  twitch: {}
  twitter: {}
}

export type SignInWithOAuthProvider = keyof OAuthProviders

export interface AuthMfaFactorParams {
  provider: SignInWithOAuthProvider
  options?: {
    redirectTo?: string
    scopes?: string
    queryParams?: { [key: string]: string }
  }
}

export interface GoTrueMFAAuthenticator {
  id: string
  factor_type: 'totp' | 'webauthn' | 'phone'
  friendly_name?: string
  created_at: string
  updated_at: string
}

export interface AuthMfaReply {
  error: SupabaseError | null
}

export interface AuthMfaEnrollReply extends AuthMfaReply {
  data: {
    type: 'totp' | 'webauthn' | 'phone'
    id: string
    qrCode?: string
    secret?: string
    uri?: string
    domain?: string
    phoneInput?: {
      templatingFunction?: 'handlebars'
      message?: string
    }
  }
}

export interface AuthMfaUnenrollReply extends AuthMfaReply {
  data: { id: string }
}

export interface AuthMfaVerifyReply {
  data: { access_token: string; expires_in: number }
  error: SupabaseError | null
}

export interface AuthResponse {
  data: {
    user: User | null
    session: Session | null
  }
  error: SupabaseError | null
}

export interface AuthOtpResponse {
  data: {
    user: null
    session: null
  }
  error: SupabaseError | null
}

export interface AuthTokenResponse {
  data: {
    user: User | null
    session: Session | null
    provider_token?: string
  }
  error: SupabaseError | null
}

export interface AuthSessionResponse {
  data: { user: User | null }
  error: SupabaseError | null
}

export interface AuthTokenResponseWithProvider {
  data: {
    user: User | null
    session: Session | null
    provider_token: string
  }
  error: SupabaseError | null
}

export interface UpdateUserResponse {
  data: { user: User | null }
  error: SupabaseError | null
}

export interface SignOutResponse {
  data: { }
  error: SupabaseError | null
}

export interface GetIdentitiesResponse {
  data: { identities: UserIdentity[] | null }
  error: SupabaseError | null
}

export interface ListUsersAdminApiPageOptions {
  page?: number
  perPage?: number
}

export interface ListUsersAdminApiResponse {
  data: {
    users: User[]
    cursor?: string
  }
  error: SupabaseError | null
}

export interface UserAdminApiResponse {
  data: { user: User | null }
  error: SupabaseError | null
}

export interface CreateUserWithPasswordApiOptions {
  email?: string
  email_template?: string
  data?: object
  password?: string
  bake_context?: string
}

export interface GenerateLinkWithPasswordApiOptions {
  email: string
  password?: string
  data?: object
  type: 'signup' | 'magiclink' | 'recovery' | 'email_change_current' | 'email_change_new'
  redirectTo?: string
  shouldCreateUser?: boolean
}

export interface GenerateLinkWithPasswordAdminApiResponse {
  data: {
    properties: {
      site_url?: string
      recovery_url?: string
      email?: string
      token?: string
      hashed_token?: string
    }
    user: User | null
  }
  error: SupabaseError | null
}

export interface AuthMfaChallengeReply {
  data: { id: string }
  error: SupabaseError | null
}

export interface AuthMfaVerifyChallengeReply {
  data: { access_token: string; expires_in: number; session: Session }
  error: SupabaseError | null
}

export interface AuthMfaListFactorsReply {
  data: {
    all: GoTrueMFAAuthenticator[]
  }
  error: SupabaseError | null
}

export interface UpdateUserByIdAdminApiOptions {
  password?: string
  email?: string
  phone?: string
  banned_until?: number
  role?: string
  aud?: string
  confirmation_sent_at?: string
  recovered_at?: string
  email_change?: string
  email_change_confirm_status?: number
  email_confirmed_at?: string
  phone_confirmed_at?: string
}

export interface AdminApi {
  getUserById(userId: string): Promise<UserAdminApiResponse>
  listUsers(page: ListUsersAdminApiPageOptions): Promise<ListUsersAdminApiResponse>
  updateUserById(userId: string, attributes: UpdateUserByIdAdminApiOptions): Promise<UserAdminApiResponse>
  deleteUser(userId: string): Promise<{ data: { returnedIds: string[] }; error: SupabaseError | null }>
  deleteUserById(userId: string): Promise<{ data: { id: string; email?: string }; error: SupabaseError | null }>
  banUser(userId: string, duration: string): Promise<UserAdminApiResponse>
  unbanUser(userId: string): Promise<UserAdminApiResponse>
  generateLink(options: GenerateLinkWithPasswordApiOptions): Promise<GenerateLinkWithPasswordAdminApiResponse>
  createUser(options: CreateUserWithPasswordApiOptions): Promise<UserAdminApiResponse>
}

export interface GoTrueAdminMFAFactors {
  id: string
  friend_name?: string
  factor_type: 'totp' | 'webauthn' | 'phone'
  created_at: string
  updated_at: string
}

export interface AdminUserAttributes {
  banned_until?: number
  factors?: { id: string; user_id?: string }[]
  email?: string
  email_confirm?: boolean
  phone?: string
  phone_confirm?: boolean
  password?: string
  data?: { [key: string]: any }
  role?: string
  aud?: string
  confirmation_sent_at?: string
  recovery_sent_at?: string
  email_change?: string
  email_change_confirm_status?: number
  email_confirmed_at?: string
  phone_confirmed_at?: string
  invite?: boolean
}

export interface AdminApiMfa {
  listFactors(options: { email?: string; page?: number }): Promise<{ data: { factors: GoTrueAdminMFAFactors[] }; error: SupabaseError | null }>
}

export interface MfaApi {
  challenge: {
    create(options: { factorId: string }): Promise<AuthMfaChallengeReply>
    unverify(options: { factorId: string }): Promise<AuthMfaChallengeReply>
  }
  verify: {
    verify(options: { factorId: string; code: string }): Promise<AuthMfaVerifyChallengeReply>
  }
  enroll: {
    enroll(options: { factorType: 'totp' | 'webauthn' | 'phone' }): Promise<AuthMfaEnrollReply>
  }
  unenroll: {
    unenroll(options: { factorId: string }): Promise<AuthMfaUnenrollReply>
  }
  listFactors(): Promise<AuthMfaListFactorsReply>
}

export interface AuthApi {
  getUser(options?: { headers?: { [key: string]: string } }): Promise<AuthSessionResponse>
  signInAnonymously(options?: { data?: { [key: string]: any }; headers?: { [key: string]: string } }): Promise<AuthResponse>
  signInWithIdToken(options: { provider: 'google' | 'apple'; options: { idToken: string; provider?: 'google' | 'apple'; headers?: { [key: string]: string } } }): Promise<AuthTokenResponse>
  signInWithOAuth(options: { provider: SignInWithOAuthProvider; options?: { redirectTo?: string; scopes?: string; redirectToExternal?: string; login_hint?: string; headers?: { [key: string]: string }; queryParams?: { [key: string]: string } } }): Promise<{ data: { provider: SignInWithOAuthProvider; url: string }; error: SupabaseError | null }>
  signInWithPassword(options: { email?: string; password: string; options?: { captchaToken?: string; headers?: { [key: string]: string }; phone?: string } }): Promise<AuthResponse>
  signUp(options: { email: string; password: string; options?: { data?: { [key: string]: any }; emailRedirectTo?: string; shouldCreateUser?: boolean; redirectTo?: string; captchaToken?: string; headers?: { [key: string]: string } } }): Promise<AuthResponse>
  signInWithPhone(options: { phone: string; options?: { captchaToken?: string; headers?: { [key: string]: string } } }): Promise<AuthOtpResponse>
  signInWithOtp(options: { email: string; options?: { emailRedirectTo?: string; captchaToken?: string; shouldCreateUser?: boolean; data?: { [key: string]: any }; headers?: { [key: string]: string } } }): Promise<AuthOtpResponse>
  signOut(options?: { scope?: 'local' | 'global' | 'others'; headers?: { [key: string]: string } }): Promise<SignOutResponse>
  verifyOtp(options: { phone?: string; email?: string; token: string; type: 'sms' | 'phone' | 'otp' | 'email' | 'magiclink' | 'recovery' | 'email_change' | 'signup'; redirectTo?: string; captchaToken?: string; shouldCreateUser?: boolean; data?: { [key: string]: any }; headers?: { [key: string]: string } }): Promise<AuthTokenResponse>
  signOutAcquiredTokens(options: { acquiredTokens: { access_token: string } }): Promise<SignOutResponse>
  refreshSession(options?: { refreshToken: string; headers?: { [key: string]: string }; captchaToken?: string }): Promise<AuthResponse>
  resetPasswordForEmail(email: string, options?: { redirectTo?: string; redirectToExternal?: string; captchaToken?: string; headers?: { [key: string]: string } }): Promise<{ data: null; error: SupabaseError | null }>
  updateUser(attributes: { email?: string; password?: string; phone?: string; data?: { [key: string]: any }; headers?: { [key: string]: string } }): Promise<UpdateUserResponse>
  deleteUser(options: { shouldHardDelete?: boolean; headers?: { [key: string]: string } }): Promise<UpdateUserResponse>
  revokeAccessToken(token: string): Promise<{ data: { js_migration?: boolean }; error: SupabaseError | null }>
  setAuth(options: { jwt: string; redirectTo?: string }): Promise<AuthSessionResponse>
  mfa: MfaApi
  admin: AdminApi
  exchangeCodeForSession(code: string): Promise<AuthTokenResponseWithProvider>
  exchangeCodeForSession(options: { code: string; captchaToken?: string }): Promise<AuthTokenResponseWithProvider>
  linkIdentity(options: { provider: SignInWithOAuthProvider; options?: { redirectTo?: string; scopes?: string; redirectToExternal?: string; login_hint?: string; headers?: { [key: string]: string }; queryParams?: { [key: string]: string } } }): Promise<{ data: { provider: SignInWithOAuthProvider; url: string }; error: SupabaseError | null }>
  unlinkIdentity(provider: UserIdentity): Promise<SignOutResponse>
  getUserIdentities(): Promise<GetIdentitiesResponse>
}

export interface StorageFileApi {
  upload(path: string, file: any, options?: { cacheControl?: string; upsert?: boolean; contentType?: string }): Promise<{ data: { key: string; path: string }; error: SupabaseError | null }>
  uploadToProtectedBucket(path: string, file: any, options?: { cacheControl?: string; upsert?: boolean; contentType?: string }): Promise<{ data: { key: string }; error: SupabaseError | null }>
  update(path: string, file: any, options?: { cacheControl?: string; upsert?: boolean; contentType?: string }): Promise<{ data: { key: string }; error: SupabaseError | null }>
  move(destination: string, options?: { includeReturn?: boolean }): Promise<{ data: { key: string; path: string }; error: SupabaseError | null }>
  copy(destination: string): Promise<{ data: { key: string }; error: SupabaseError | null }>
  createSignedUrl(path: string, expiresIn: number, options?: { downloadedAs?: string; transform?: { [key: string]: any } }): Promise<{ data: { signedUrl: string; error: SupabaseError | null } }>
  createSignedUrlMultiple(paths: string[], expiresIn: number, options?: { transform?: { [key: string]: any } }): Promise<{ data: { path: string; signedUrl: string }[]; error: SupabaseError | null }>
  createApiSignedUrl(path: string, expiresIn: number, options?: { transform?: { [key: string]: any } }): Promise<{ data: { signedUrl: string; key: string }; error: SupabaseError | null }>
  createApiSignedUrlMultiple(paths: string[], expiresIn: number, options?: { transform?: { [key: string]: any } }): Promise<{ data: { path: string; signedUrl: string; key: string }[]; error: SupabaseError | null }>
  getPublicUrl(path: string, options?: { download?: boolean; fileName?: string; transform?: { [key: string]: any } }): { data: { publicUrl: string } }
  download(path: string, options?: { downloadedAs?: string; format?: string; transform?: { [key: string]: any } }): Promise<{ data: { publicUrl: string }; error: SupabaseError | null }>
  remove(paths: string[]): Promise<{ data: { id: string; path: string }[]; error: SupabaseError | null }>
  search(search?: string): Promise<{ data: { id: string; name: string; bucketId: string; pathname: string; updatedAt: string; createdAt: string }[]; error: SupabaseError | null }>
}

export interface StorageBucketApi {
  getBucket(id: string): Promise<{ data: { id: string; name: string; owner: string; public: boolean; createdAt: string; updatedAt: string } | null; error: SupabaseError | null }>
  getBuckets(): Promise<{ data: { id: string; name: string; owner: string; public: boolean; createdAt: string; updatedAt: string }[]; error: SupabaseError | null }>
  createBucket(id: string, options?: { public?: boolean; fileSizeLimit?: number; allowedMimeTypes?: string[] }): Promise<{ data: { id: string; name: string; owner: string; public: boolean; createdAt: string; updatedAt: string }; error: SupabaseError | null }>
  updateBucket(id: string, options?: { public?: boolean; file_size_limit?: number; fileSizeLimit?: number; allowedMimeTypes?: string[] }): Promise<{ data: { id: string; name: string; owner: string; public: boolean; createdAt: string; updatedAt: string }; error: SupabaseError | null }>
  deleteBucket(id: string): Promise<{ data: null; error: SupabaseError | null }>
  emptyBucket(id: string): Promise<{ data: null; error: SupabaseError | null }>
  from(bucketId: string): StorageFileApi
}

export interface StorageClient extends StorageBucketApi {
  from(bucketId: string): StorageFileApi
}

export interface RealtimeChannel {
  on(subscription: any): RealtimeChannel
  subscribe(handler: (status: string, err?: { msg: string }) => void): {
    subscription: { status: string }
    unsubscribe: () => void
  }
  unsubscribe(opts?: { close?: boolean }): RealtimeChannel
  presence: {
    sync(interval?: number): void
    state(presenceKey?: string): any
    onSync(handler: () => void): void
  }
  track(payload: any): Promise<{ status: 'ok' }>
  untrack(): Promise<{ status: 'ok' }>
  send(payload: any): RealtimeChannel
  push(event: string, payload?: any, timeout?: number): {
    receive(event: string, callback: (payload: any) => void): void
    send(): void
    then(onSuccess: (response: any) => void, onFailure?: (response: any) => void): Promise<any>
  }
}

export interface SupabaseClient {
  auth: AuthApi
  storage: StorageClient
  from<RelationName extends string = any>(tableName: RelationName): any
  rpc<FnName extends string = any, R = unknown>(
    rpcFn: FnName,
    vars?: Record<string, unknown>,
    options?: { head?: boolean; count?: 'exact' | 'planned' | 'estimated'; useCache?: boolean }
  ): Promise<{ data: R | null; error: PostgrestError | null }>
  channel(channelName: string): RealtimeChannel
  removeChannel(channelName: string): this
  removeAllChannels(): this
}

export function createClient(
  supabaseUrl: string,
  supabaseKey: string,
  options?: {
    headers?: { [key: string]: string }
    db?: { schema?: string }
    auth?: {
      autoRefreshToken?: boolean
      persistSession?: boolean
      detectSessionInUrl?: boolean
      flowType?: 'implicit' | 'pkce'
    }
    global?: {
      fetch?: Function
    }
    realtime?: {
      headers?: { [key: string]: string }
      timeout?: number
    }
    scope?: string
  }
): SupabaseClient

export type SupabaseClientType = SupabaseClient
