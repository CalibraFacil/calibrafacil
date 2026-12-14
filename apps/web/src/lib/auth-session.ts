import { labAuthClient } from '@calibra-facil/auth/client'

let inflightSession: ReturnType<typeof labAuthClient.getSession> | null = null

export function getClientSession() {
  inflightSession ??= labAuthClient.getSession().finally(() => {
    inflightSession = null
  })
  return inflightSession
}
