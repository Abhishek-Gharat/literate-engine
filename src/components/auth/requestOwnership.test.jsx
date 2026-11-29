import { describe, expect, it } from 'vitest'
import { ownsRequest } from '../../utils/requestOwnership.js'

describe('ownsRequest', () => {
  it('allows local-mode responses regardless of user identifiers', () => {
    expect(ownsRequest('userB', 'userA', false)).toBe(true)
  })

  it('accepts a response for the current authenticated identity', () => {
    expect(ownsRequest('userA', 'userA', true)).toBe(true)
  })

  it('rejects a delayed response after switching identity', () => {
    expect(ownsRequest('userB', 'userA', true)).toBe(false)
  })

  it('rejects unowned responses in authenticated mode', () => {
    expect(ownsRequest(null, 'userA', true)).toBe(false)
    expect(ownsRequest('userA', null, true)).toBe(false)
  })
})
