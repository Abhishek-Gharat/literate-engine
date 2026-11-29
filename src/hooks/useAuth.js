import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchCurrentUser, getLoginUrl, logoutUser } from '../services/authApi.js'
import { getRuntimeConfig, isAuthMode, loadRuntimeConfig } from '../services/runtimeConfig.js'
import { clearCsrfToken } from '../services/csrfHeaders.js'

export function useAuth() {
  const [state, setState] = useState({ status: 'loading', user: null, provider: null, error: null })
  const mounted = useRef(true)

  const refresh = useCallback(async () => {
    const config = await loadRuntimeConfig()
    if (!mounted.current) return config
    if (!isAuthMode()) {
      setState({ status: 'local', user: null, provider: null, error: null })
      return config
    }
    if (!config.authReady || !config.tenantReady || config.backendUnavailable) {
      setState({
        status: 'error',
        user: null,
        provider: config.provider,
        error: { code: 'AUTH_BACKEND_UNAVAILABLE', message: 'Authentication service is unavailable.' },
      })
      return config
    }
    try {
      const me = await fetchCurrentUser()
      setState({ status: 'authenticated', user: me.user, provider: me.provider, error: null })
    } catch (error) {
      const expired = ['SESSION_EXPIRED', 'SESSION_INVALID', 'SESSION_REVOKED', 'SESSION_MISSING', 'ACCOUNT_SUSPENDED'].includes(error.code)
      setState({
        status: expired ? 'expired' : 'error',
        user: null,
        provider: config.provider,
        error: { code: error.code, message: error.message },
      })
    }
    return config
  }, [])

  useEffect(() => {
    mounted.current = true
    queueMicrotask(() => {
      refresh()
    })
    return () => {
      mounted.current = false
    }
  }, [refresh])

  const login = useCallback((returnTo = '/') => {
    window.location.assign(getLoginUrl(returnTo))
  }, [])

  const logout = useCallback(async () => {
    try {
      const result = await logoutUser()
      clearCsrfToken()
      setState({ status: 'unauthenticated', user: null, provider: getRuntimeConfig().provider, error: null })
      if (result.logoutUrl) window.location.assign(result.logoutUrl)
    } catch (error) {
      setState({ status: 'expired', user: null, provider: null, error: { code: error.code, message: error.message } })
    }
  }, [])

  return { ...state, refresh, login, logout }
}
