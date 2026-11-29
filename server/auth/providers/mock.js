export function createMockProvider(config) {
  return {
    name: 'mock',
    async createAuthorizationUrl({ state, redirectUri }) {
      return {
        url: `${redirectUri}?mock_login=1&state=${encodeURIComponent(state)}`,
        codeVerifier: `mock-verifier-${state}`,
      }
    },
    async authenticate({ code, codeVerifier }) {
      const match = /^mock:([A-Za-z0-9_-]+):([^:]+)$/.exec(code || '')
      if (!match || !String(codeVerifier).startsWith('mock-verifier-')) {
        throw new Error('Mock authorization code rejected')
      }
      const userId = match[1]
      const email = match[2]
      return {
        provider: 'mock',
        externalSubject: `mock:${userId}`,
        email,
        displayName: email,
        workosSessionId: `mock-session-${userId}`,
      }
    },
    async getLogoutUrl(sessionId) {
      return sessionId ? `${config.allowedOrigin}/signed-out` : null
    },
  }
}
