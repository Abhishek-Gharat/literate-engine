export const PERMISSIONS = {
  READ: 'read_only',
  PRESENTATION: 'reversible_presentation',
  DRAFT: 'draft_generating',
  PERSIST: 'persistent_mutation',
  EXTERNAL: 'external_side_effect',
}

const ALLOWED_AUTOMATIC = new Set([PERMISSIONS.READ, PERMISSIONS.PRESENTATION, PERMISSIONS.DRAFT])

export function assertToolAllowed(permission, { approved = false, writeEnabled = false, externalEnabled = false } = {}) {
  if (ALLOWED_AUTOMATIC.has(permission)) return true
  if (permission === PERMISSIONS.PERSIST && approved && writeEnabled) return true
  if (permission === PERMISSIONS.EXTERNAL && approved && externalEnabled) return true
  return false
}

export function classifySideEffect(permission) {
  if (permission === PERMISSIONS.PERSIST) return 'persistent'
  if (permission === PERMISSIONS.EXTERNAL) return 'external'
  if (permission === PERMISSIONS.DRAFT) return 'draft'
  if (permission === PERMISSIONS.PRESENTATION) return 'reversible'
  return 'none'
}
