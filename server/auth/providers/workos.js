import { WorkOS } from '@workos-inc/node'

export function createWorkOSProvider(config) {
  const workos = new WorkOS(config.apiKey, { clientId: config.clientId })

  return {
    name: 'workos',
    async createAuthorizationUrl({ state, redirectUri }) {
      const { url, codeVerifier } = await workos.userManagement.getAuthorizationUrlWithPKCE({
        provider: 'authkit',
        redirectUri,
        clientId: config.clientId,
        state,
      })
      return { url, codeVerifier }
    },
    async authenticate({ code, codeVerifier }) {
      const result = await workos.userManagement.authenticateWithCode({
        code,
        codeVerifier,
        clientId: config.clientId,
      })
      const user = result.user
      let workosSessionId = null
      if (result.accessToken) {
        const claims = await workos.userManagement.verifyAccessToken(result.accessToken)
        if (claims && typeof claims.sid === 'string') workosSessionId = claims.sid
      }
      return {
        provider: 'workos',
        externalSubject: `workos:${user.id}`,
        email: user.email || null,
        displayName: [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email || null,
        workosSessionId,
      }
    },
    async getLogoutUrl(sessionId) {
      if (!sessionId) return null
      return workos.userManagement.getLogoutUrl({ sessionId, returnTo: config.logoutReturnTo })
    },
  }
}
