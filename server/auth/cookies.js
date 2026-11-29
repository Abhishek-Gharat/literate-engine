export function parseCookies(req) {
  const header = req.headers.cookie
  if (!header) return {}
  const result = {}
  for (const part of header.split(';')) {
    const index = part.indexOf('=')
    if (index === -1) continue
    const key = part.slice(0, index).trim()
    const value = part.slice(index + 1).trim()
    if (key) result[key] = decodeURIComponent(value)
  }
  return result
}

export function readSessionToken(req, cookieName) {
  return parseCookies(req)[cookieName] || null
}

export function readCsrfToken(req, cookieName) {
  return parseCookies(req)[cookieName] || null
}

export function readOauthBinding(req, cookieName) {
  return parseCookies(req)[cookieName] || null
}
