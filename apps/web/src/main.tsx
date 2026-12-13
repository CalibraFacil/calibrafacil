import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from '@tanstack/react-router'
import { activateLocale, initialLocale } from '@calibra-facil/i18n/activate'
import { catalogLoaders } from './app/i18n'
import { getRouter } from './router'
import { registerPwa } from './runtime/register-pwa'
import './styles.css'

registerPwa()

// The locale is resolved once, before the first render; a language change
// reloads the page (docs/architecture/i18n.md).
await activateLocale(initialLocale(), catalogLoaders)

const router = getRouter()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
