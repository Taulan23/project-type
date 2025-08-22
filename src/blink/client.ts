import { createClient } from '@blinkdotnew/sdk'

const blink = createClient({
  projectId: 'wasteland-notes-1f7ae4n6',
  authRequired: false // Notes can be created anonymously
})

export default blink