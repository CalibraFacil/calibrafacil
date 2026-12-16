import { createEInvoiceDeliveryClient } from '@calibra-facil/client-runtime/einvoice-delivery'
import { isDesktopRuntime } from '@calibra-facil/client-runtime/desktop-runtime'

import { getStoredDashboardActiveUnitId } from '@/lib/dashboard-scope-storage'

import {
  RESPONSE_VALIDATION,
  desktopCloudFetch,
  getCloudApiBaseUrl,
} from './api'

export const einvoiceDeliveryApi = createEInvoiceDeliveryClient({
  baseUrl: getCloudApiBaseUrl(),
  activeUnitProvider: getStoredDashboardActiveUnitId,
  responseValidation: RESPONSE_VALIDATION,
  ...(isDesktopRuntime() ? { fetch: desktopCloudFetch } : {}),
})
