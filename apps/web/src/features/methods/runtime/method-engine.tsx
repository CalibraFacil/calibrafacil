import { t } from '@lingui/core/macro'
import { useQuery } from '@tanstack/react-query'
import { TriangleAlertIcon } from 'lucide-react'

import type { LoadFailureReason } from '@calibra-facil/math-engine/client'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'

import type { MethodEvaluator } from './method-evaluator'

export type { MethodEvaluator }

const METHOD_EVALUATOR_QUERY_KEY = ['method-evaluator'] as const

export function useMethodEvaluator() {
  return useQuery({
    queryKey: METHOD_EVALUATOR_QUERY_KEY,
    queryFn: () =>
      import('./method-evaluator').then((module) =>
        module.loadMethodEvaluator(),
      ),
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: Number.POSITIVE_INFINITY,
    retry: false,
    structuralSharing: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
}

type EngineLoadFailureKind = 'policy' | 'unavailable'

const POLICY_REFUSAL: LoadFailureReason = 'policy'

export function isRefusedByContentSecurityPolicy(error: unknown): boolean {
  return (
    error instanceof Error &&
    error.name === 'MathEngineLoadError' &&
    'reason' in error &&
    error.reason === POLICY_REFUSAL
  )
}

function engineLoadFailureKind(error: unknown): EngineLoadFailureKind {
  return isRefusedByContentSecurityPolicy(error) ? 'policy' : 'unavailable'
}

export function MethodEngineLoadFailure({
  error,
  retrying,
  onRetry,
}: {
  error: unknown
  retrying: boolean
  onRetry: () => void
}) {
  const kind = engineLoadFailureKind(error)
  return (
    <Alert variant="error" role="alert">
      <TriangleAlertIcon />
      <AlertTitle>{t`Não foi possível carregar o motor de cálculo`}</AlertTitle>
      <AlertDescription>
        {kind === 'policy'
          ? t`A política de segurança deste servidor impede o navegador de executar o motor de cálculo. Peça ao administrador para permitir WebAssembly ('wasm-unsafe-eval') na política de conteúdo.`
          : t`Os resultados não podem ser calculados nesta tela até o motor carregar. Verifique a conexão e tente de novo.`}
        <Button
          variant="outline"
          size="sm"
          className="w-fit"
          loading={retrying}
          onClick={onRetry}
        >
          {t`Tentar novamente`}
        </Button>
      </AlertDescription>
    </Alert>
  )
}
