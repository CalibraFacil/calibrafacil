import { t } from '@lingui/core/macro'
import { useCallback, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { isValidCnpj, normalizeCnpj } from '@calibra-facil/shared/cnpj'
import type { CnpjLookupResult } from '@calibra-facil/client-runtime'

import { calibraApi } from '@/utils/api'
import { useMountEffect } from '@calibra-facil/ui/use-mount-effect'
import { lookupKeys } from '@/lib/query-keys'

export type { CnpjLookupResult }

export type CnpjLookupStatus =
  | 'idle'
  | 'loading'
  | 'success'
  | 'not-found'
  | 'error'

export function keepOrFill(current: string, incoming: string | null): string {
  return current.trim() ? current : (incoming ?? '')
}

export function useCnpjLookup({
  cnpj,
  disabled = false,
  debounceMs = 500,
  onResolved,
}: {
  cnpj: string
  disabled?: boolean
  debounceMs?: number
  onResolved: (result: CnpjLookupResult) => void
}) {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<CnpjLookupStatus>('idle')
  const timeoutRef = useRef<number | null>(null)
  const latestRef = useRef<string>('')

  const clearPendingLookup = useCallback(() => {
    if (timeoutRef.current) {
      window.clearTimeout(timeoutRef.current)
      timeoutRef.current = null
    }
  }, [])

  const lookupCnpj = useCallback(
    (nextCnpj = cnpj) => {
      clearPendingLookup()

      const normalized = normalizeCnpj(nextCnpj)

      if (disabled || !isValidCnpj(normalized)) {
        latestRef.current = ''
        setStatus('idle')
        return
      }

      latestRef.current = normalized
      timeoutRef.current = window.setTimeout(async () => {
        timeoutRef.current = null
        setStatus('loading')

        try {
          const result = await queryClient.fetchQuery({
            queryKey: lookupKeys.cnpj(normalized),
            queryFn: () =>
              calibraApi.customers.lookupCnpj({ params: { cnpj: normalized } }),
            staleTime: 24 * 60 * 60 * 1000,
          })

          if (latestRef.current !== normalized) {
            return
          }

          if (!result) {
            setStatus('not-found')
            return
          }

          onResolved(result)
          setStatus('success')
        } catch {
          if (latestRef.current !== normalized) {
            return
          }

          setStatus('error')
        }
      }, debounceMs)
    },
    [cnpj, clearPendingLookup, debounceMs, disabled, onResolved, queryClient],
  )

  const reset = useCallback(() => {
    clearPendingLookup()
    latestRef.current = ''
    setStatus('idle')
  }, [clearPendingLookup])

  useMountEffect(() => clearPendingLookup)

  return {
    status,
    isLoading: status === 'loading',
    message: getCnpjStatusMessage(status),
    lookupCnpj,
    reset,
  }
}

function getCnpjStatusMessage(status: CnpjLookupStatus): string | null {
  switch (status) {
    case 'loading':
      return t`Consultando CNPJ na Receita Federal...`
    case 'success':
      return t`Dados preenchidos pela Receita Federal. Revise antes de salvar.`
    case 'not-found':
      return t`CNPJ não encontrado na Receita Federal. Preencha manualmente.`
    case 'error':
      return t`Não foi possível consultar o CNPJ. Preencha manualmente.`
    default:
      return null
  }
}
