import { createFileRoute } from '@tanstack/react-router'

import { FromTemplatePage } from '@/features/methods/from-template-page'
import { loadMethodTemplatesData } from '@/features/methods/queries'
import {
  parseFromTemplateSearch,
  templateLanguageOf,
} from '@/features/methods/from-template-search'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute('/dashboard/methods/from-template')({
  validateSearch: parseFromTemplateSearch,
  loaderDeps: ({ search }) => ({ language: search.language }),
  loader: ({ context, deps }) =>
    loadMethodTemplatesData(context.queryClient, templateLanguageOf(deps)),
  head: () => routeHead('/dashboard/methods/from-template'),
  component: FromTemplateRoute,
})

function FromTemplateRoute() {
  const search = Route.useSearch()
  return <FromTemplatePage search={search} />
}
