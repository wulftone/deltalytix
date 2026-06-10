/**
 * Mock Supabase client for deltalytix
 * Implements the same API surface as @supabase/supabase-js but returns mock data
 */

const mockUser = {
  id: "61ba9076-67a3-4d8a-92b7-8c4e9f9ad88e",
  email: "trevor.bortins@gmail.com",
  aud: "authenticated",
  role: "authenticated",
  created_at: "2024-01-01T00:00:00.000Z",
  updated_at: "2024-01-01T00:00:00.000Z",
  confirmed_at: "2024-01-01T00:00:00.000Z",
  user_metadata: { locale: "en", email_confirm_sent: true },
  app_metadata: { provider_types: ["email"] },
  identities: [{
    id: "mock-identity-001",
    identity_id: "mock-identity-001",
    user_id: "61ba9076-67a3-4d8a-92b7-8c4e9f9ad88e",
    provider_id: "trevor.bortins@gmail.com",
    provider_name: "email",
    provider: "email",
    email: "trevor.bortins@gmail.com",
    identity_data: { email: "trevor.bortins@gmail.com" },
    created_at: "2024-01-01T00:00:00.000Z",
    last_sign_in_at: "2024-01-01T00:00:00.000Z"
  }]
};

const mockSession = {
  access_token: "mock-access-token",
  refresh_token: "mock-refresh-token",
  token_type: "bearer",
  expires_in: 3600,
  user: mockUser
};

function createMockAuth() {
  return {
    getUser: async (options) => ({ data: { user: mockUser, session: mockSession }, error: null }),
    signInAnonymously: async (options) => ({ data: { user: mockUser, session: mockSession }, error: null }),
    signInWithIdToken: async (options) => ({ data: { user: mockUser, session: mockSession }, error: null }),
    signInWithOAuth: async ({ provider = "email", options = {} } = {}) => ({
      data: {
        provider,
        url: (options && options.redirectTo) || `http://localhost:3000/api/auth/callback?provider=${provider}`
      },
      error: null
    }),
    signInWithPassword: async () => ({ data: { user: mockUser, session: mockSession }, error: null }),
    signUp: async () => ({ data: { user: mockUser, session: mockSession }, error: null }),
    signInWithPhone: async () => ({ data: { user: null, session: null }, error: null }),
    signInWithOtp: async () => ({ data: { user: null, session: null }, error: null }),
    signOut: async (options) => ({ data: {}, error: null }),
    signOutAcquiredTokens: async (options) => ({ data: {}, error: null }),
    verifyOtp: async () => ({ data: { user: mockUser, session: mockSession }, error: null }),
    refreshSession: async (options) => ({ data: { user: mockUser, session: mockSession }, error: null }),
    signOutAcquiredTokens: async (options) => ({ data: {}, error: null }),
    updateUser: async () => ({ data: { user: mockUser }, error: null }),
    deleteUser: async (options) => ({ data: { user: mockUser }, error: null }),
    resetPasswordForEmail: async () => ({ data: null, error: null }),
    revokeAccessToken: async (token) => ({ data: { js_migration: false }, error: null }),
    setAuth: async (options) => ({ data: { user: mockUser, session: mockSession }, error: null }),
    exchangeCodeForSession: async (codeOrOptions) => {
      // Handle both string code and { code: string, captchaToken?: string } object
      return {
        data: { user: mockUser, session: mockSession, provider_token: "mock-token" },
        error: null
      };
    },
    linkIdentity: async ({ provider = "email", options = {} } = {}) => ({
      data: {
        provider,
        url: (options && options.redirectTo) || `http://localhost:3000/api/auth/callback?action=link&provider=${provider}`
      },
      error: null
    }),
    unlinkIdentity: async () => ({ data: {}, error: null }),
    getUserIdentities: async () => ({ data: { identities: mockUser.identities }, error: null }),
    mfa: {
      challenge: {
        create: async (options) => ({ data: { id: "mock-challenge-id" }, error: null }),
        unverify: async (options) => ({ data: { id: "mock-challenge-id" }, error: null })
      },
      verify: {
        verify: async (options) => ({
          data: { access_token: "mock-access-token", expires_in: 3600, session: mockSession },
          error: null
        })
      },
      enroll: {
        enroll: async (options) => ({
          data: {
            type: "totp",
            id: "mock-factor-id",
            qrCode: "mock-qr-code",
            secret: "mock-secret",
            uri: "mock-uri"
          },
          error: null
        })
      },
      unenroll: {
        unenroll: async (options) => ({ data: { id: "mock-factor-id" }, error: null })
      },
      listFactors: async () => ({ data: { all: [] }, error: null })
    },
    admin: {
      listUsers: async (options) => ({ data: { users: [mockUser] }, error: null }),
      getUserById: async () => ({ data: { user: mockUser }, error: null }),
      updateUserById: async () => ({ data: { user: mockUser }, error: null }),
      deleteUser: async () => ({ data: { returnedIds: ["mock-user-id"] }, error: null }),
      deleteUserById: async () => ({ data: { id: "61ba9076-67a3-4d8a-92b7-8c4e9f9ad88e", email: "trevor.bortins@gmail.com" }, error: null }),
      banUser: async () => ({ data: { user: mockUser }, error: null }),
      unbanUser: async () => ({ data: { user: mockUser }, error: null }),
      generateLink: async () => ({
        data: {
          properties: {
            site_url: "http://localhost:3000",
            recovery_url: "http://localhost:3000/recovery",
            email: "dev@deltalytix.app",
            token: "mock-token",
            hashed_token: "mock-hashed-token"
          },
          user: mockUser
        },
        error: null
      }),
      createUser: async () => ({ data: { user: mockUser }, error: null }),
      mfa: {
        listFactors: async (options) => ({ data: { factors: [] }, error: null })
      }
    }
  };
}

function createMockStorage() {
  const from = (bucketName) => ({
    upload: async (path, file, options) => ({ data: { key: path, path: path }, error: null }),
    uploadToProtectedBucket: async (path, file, options) => ({ data: { key: path }, error: null }),
    update: async (path, file, options) => ({ data: { key: path }, error: null }),
    move: async (destination, options) => ({ data: { key: destination, path: destination }, error: null }),
    copy: async (destination) => ({ data: { key: destination }, error: null }),
    createSignedUrl: async (path, expiresIn, options) => ({
      data: { signedUrl: `http://localhost:3000/storage/v1/object/sign/${bucketName}/${path}`, error: null },
      error: null
    }),
    createSignedUrlMultiple: async (paths, expiresIn, options) => ({
      data: paths.map(p => ({ path: p, signedUrl: `http://localhost:3000/storage/v1/object/sign/${bucketName}/${p}` })),
      error: null
    }),
    createApiSignedUrl: async (path, expiresIn, options) => ({
      data: { signedUrl: `http://localhost:3000/storage/v1/object/sign/${bucketName}/${path}`, key: path },
      error: null
    }),
    createApiSignedUrlMultiple: async (paths, expiresIn, options) => ({
      data: paths.map(p => ({ path: p, signedUrl: `http://localhost:3000/storage/v1/object/sign/${bucketName}/${p}`, key: p })),
      error: null
    }),
    getPublicUrl: (path, options) => ({ data: { publicUrl: `http://localhost:3000/storage/v1/object/public/${bucketName}/${path}` } }),
    download: async (path, options) => ({ data: { publicUrl: `http://localhost:3000/storage/v1/object/public/${bucketName}/${path}` }, error: null }),
    remove: async (paths) => ({ data: (paths || []).map(p => ({ id: p, path: p })), error: null }),
    search: async (search) => ({ data: [], error: null })
  });
  return {
    getBucket: async (id) => ({ data: { id, name: id, owner: "mock", public: false, createdAt: "2024-01-01T00:00:00.000Z", updatedAt: "2024-01-01T00:00:00.000Z" }, error: null }),
    getBuckets: async () => ({ data: [{ id: "mock", name: "mock", owner: "mock", public: false, createdAt: "2024-01-01T00:00:00.000Z", updatedAt: "2024-01-01T00:00:00.000Z" }], error: null }),
    createBucket: async (id, options) => ({ data: { id, name: id, owner: "mock", public: false, createdAt: "2024-01-01T00:00:00.000Z", updatedAt: "2024-01-01T00:00:00.000Z" }, error: null }),
    updateBucket: async (id, options) => ({ data: { id, name: id, owner: "mock", public: false, createdAt: "2024-01-01T00:00:00.000Z", updatedAt: "2024-01-01T00:00:00.000Z" }, error: null }),
    deleteBucket: async (id) => ({ data: null, error: null }),
    emptyBucket: async (id) => ({ data: null, error: null }),
    from
  };
}

function createMockChannel() {
  return {
    on: () => createMockChannel(),
    subscribe: (handler) => ({
      subscription: { status: 'subscribed' },
      unsubscribe: () => {}
    }),
    unsubscribe: () => createMockChannel(),
    presence: {
      sync: () => {},
      state: () => ({}),
      onSync: () => {}
    },
    track: async () => ({ status: 'ok' }),
    untrack: async () => ({ status: 'ok' }),
    send: () => createMockChannel(),
    push: (event, payload, timeout) => ({
      receive: () => {},
      send: () => {},
      then: (onSuccess) => Promise.resolve().then(onSuccess)
    })
  };
}

function createMockClient() {
  return {
    auth: createMockAuth(),
    storage: createMockStorage(),
    from: (table) => ({
      select: () => ({
        eq: () => ({ data: [], error: null }),
        neq: () => ({ data: [], error: null }),
        gte: () => ({ data: [], error: null }),
        lte: () => ({ data: [], error: null }),
        gt: () => ({ data: [], error: null }),
        lt: () => ({ data: [], error: null }),
        is: () => ({ data: [], error: null }),
        in: () => ({ data: [], error: null }),
        like: () => ({ data: [], error: null }),
        ilike: () => ({ data: [], error: null }),
        cs: () => ({ data: [], error: null }),
        cd: () => ({ data: [], error: null }),
        ov: () => ({ data: [], error: null }),
        match: () => ({ data: [], error: null }),
      }),
      insert: () => ({ data: [], error: null }),
      update: () => ({ eq: () => ({ data: [], error: null }) }),
      delete: () => ({ eq: () => ({ data: [], error: null }) }),
      upsert: () => ({ data: [], error: null }),
      rpc: async () => ({ data: null, error: null }),
      eq: () => ({ data: [], error: null }),
      neq: () => ({ data: [], error: null }),
      gte: () => ({ data: [], error: null }),
      lte: () => ({ data: [], error: null }),
      gt: () => ({ data: [], error: null }),
      lt: () => ({ data: [], error: null }),
      is: () => ({ data: [], error: null }),
      in: () => ({ data: [], error: null }),
      like: () => ({ data: [], error: null }),
      ilike: () => ({ data: [], error: null }),
      cs: () => ({ data: [], error: null }),
      cd: () => ({ data: [], error: null }),
      ov: () => ({ data: [], error: null }),
      match: () => ({ data: [], error: null }),
      order: () => ({ data: [], error: null }),
      range: () => ({ data: [], error: null }),
      limit: () => ({ data: [], error: null }),
      maybeSingle: () => ({ data: null, error: null }),
      single: () => ({ data: {}, error: null }),
      explain: () => ({ data: [], error: null }),
      hooks: (hooks) => ({ data: [], error: null }),
      then: (onSuccess) => Promise.resolve({ data: [], error: null }).then(onSuccess)
    }),
    rpc: async () => ({ data: null, error: null }),
    channel: (name) => createMockChannel(),
    removeChannel: () => {},
    removeAllChannels: () => {}
  };
}

/**
 * Create a Supabase client (mock)
 * @param {string} _url
 * @param {string} _key
 * @param {object} [_options]
 */
export function createClient(_url, _key, _options) {
  return createMockClient();
}
