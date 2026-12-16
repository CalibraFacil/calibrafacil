import { t } from '@lingui/core/macro'
import { createFileRoute } from '@tanstack/react-router'
import { AcceptInvitationPage } from '@/features/public/accept-invitation-page'
import { pageTitle } from '@/app/router/page-title'

export const Route = createFileRoute('/accept-invitation/$id')({
  head: () => ({
    meta: [
      { title: pageTitle(t`Aceitar convite`) },
      {
        name: 'description',
        content: t`Aceitar convite para participar de uma organização`,
      },
    ],
  }),
  component: AcceptInvitationRoute,
})

function AcceptInvitationRoute() {
  const { id } = Route.useParams()

  return <AcceptInvitationPage id={id} />
}
