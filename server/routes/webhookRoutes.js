import { Router } from 'express'
import { WorkOS } from '@workos-inc/node'
import { isAuthenticatedMode } from '../auth/config.js'
import { processWorkosEvent } from '../db/webhookQueries.js'

const router = Router()
const workos = new WorkOS(process.env.WORKOS_API_KEY || 'sk_placeholder')

router.post('/', async (req, res) => {
  res.set('Cache-Control', 'no-store')
  if (!isAuthenticatedMode()) return res.status(404).json({ code: 'NOT_FOUND' })
  const secret = process.env.WORKOS_WEBHOOK_SECRET
  const sigHeader = req.headers['workos-signature']
  if (!secret || !sigHeader || !Buffer.isBuffer(req.body)) {
    return res.status(400).json({ error: { code: 'WEBHOOK_INVALID', message: 'Webhook request is invalid.' } })
  }
  try {
    const event = await workos.webhooks.constructEvent({
      payload: req.body.toString('utf8'),
      sigHeader,
      secret,
    })
    const result = processWorkosEvent(event)
    return res.status(200).json({ received: true, ...result })
  } catch {
    return res.status(400).json({ error: { code: 'WEBHOOK_INVALID', message: 'Webhook signature is invalid.' } })
  }
})

export default router
