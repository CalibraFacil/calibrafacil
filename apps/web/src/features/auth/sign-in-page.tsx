import { t } from '@lingui/core/macro'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { motion } from 'motion/react'
import { cn } from '@calibra-facil/ui/utils'
import { BrandLockup } from '@/components/brand'
import { SignInForm } from '@/components/sign-in-form'
import { SsoSignInForm } from '@/components/sso-sign-in-form'
import { AuthShaderPanel } from '@/features/auth/components/auth-shader-panel'
import { SignInLanguageSwitch } from '@/features/auth/components/sign-in-language-switch'
import { authKeys } from '@/features/auth/keys'
import { ssoErrorStatus } from '@/features/auth/sso-errors'
import { calibraApi } from '@/utils/api'

type SignInScene = 'credentials' | 'sso'

// One spring for the panel slide and the form reveals so the whole scene
// change reads as a single gesture. Springs retarget mid-flight, keeping
// rapid toggling interruptible.
const sceneSpring = { type: 'spring', duration: 0.7, bounce: 0 } as const

interface SignInPageProps {
  redirect?: string
  /** Better Auth's error code when an SSO sign-in came back failed. */
  ssoError?: string
}

export function SignInPage({ redirect, ssoError }: SignInPageProps) {
  const [scene, setScene] = useState<SignInScene>('credentials')
  const isSso = scene === 'sso'
  // An instance that serves one laboratory offers its identity provider as one
  // button; elsewhere the SSO form asks for the laboratory. Neither shows until
  // the answer is in, so the wrong one never flashes; a failed request falls
  // back to the form.
  const instanceSsoQuery = useQuery({
    queryKey: authKeys.instanceSsoProvider(),
    queryFn: () => calibraApi.sso.instanceProvider(),
    retry: false,
    staleTime: Infinity,
  })
  const instanceSsoProviderName = instanceSsoQuery.data?.provider?.name
  const offersSsoForm = !instanceSsoQuery.isPending && !instanceSsoProviderName

  return (
    <div className="relative grid min-h-svh overflow-hidden lg:grid-cols-2">
      <SceneCell
        isActive={!isSso}
        // Revealed by the panel sliding right → content follows from the left.
        revealFromX={16}
      >
        <div className="flex justify-center gap-2 md:justify-start">
          <Link
            to="/"
            className="flex items-center gap-2 rounded-lg font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <BrandLockup markClassName="size-7" textClassName="text-base" />
          </Link>
        </div>
        <div className="flex flex-1 items-center justify-center">
          <div className="w-full max-w-sm">
            <SignInForm
              redirect={redirect}
              instanceSsoProviderName={instanceSsoProviderName}
              initialStatus={ssoError ? ssoErrorStatus(ssoError) : undefined}
              onSwitchToSso={offersSsoForm ? () => setScene('sso') : undefined}
            />
          </div>
        </div>
        <div className="flex flex-col items-center gap-3 md:flex-row md:justify-between">
          <p className="text-center text-xs text-muted-foreground text-pretty md:text-left">
            {t`Primeiro acesso? O administrador do seu laboratório envia o convite.`}
          </p>
          <SignInLanguageSwitch />
        </div>
      </SceneCell>

      <SceneCell
        isActive={isSso}
        // Revealed by the panel sliding left → content follows from the right.
        revealFromX={-16}
      >
        <div className="flex flex-1 items-center justify-center">
          <div className="w-full max-w-sm">
            <SsoSignInForm
              redirect={redirect}
              onBack={() => setScene('credentials')}
            />
          </div>
        </div>
      </SceneCell>

      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 hidden w-1/2 p-3 lg:block"
        initial={false}
        animate={{ x: isSso ? '0%' : '100%' }}
        transition={sceneSpring}
      >
        <AuthShaderPanel />
      </motion.div>
    </div>
  )
}

function SceneCell({
  isActive,
  revealFromX,
  children,
}: {
  isActive: boolean
  revealFromX: number
  children: React.ReactNode
}) {
  return (
    <div
      inert={!isActive}
      className={cn(
        'flex-col gap-4 p-6 md:p-10',
        isActive ? 'flex' : 'hidden lg:flex',
      )}
    >
      <motion.div
        className="flex flex-1 flex-col gap-4"
        initial={false}
        animate={
          isActive
            ? { opacity: 1, x: 0, filter: 'blur(0px)' }
            : { opacity: 0, x: revealFromX, filter: 'blur(4px)' }
        }
        transition={sceneSpring}
      >
        {children}
      </motion.div>
    </div>
  )
}
