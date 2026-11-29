export function ownsRequest(currentOwnerId, requestOwnerId, authMode) {
  if (!authMode) return true
  return Boolean(currentOwnerId) && currentOwnerId === requestOwnerId
}
