import { PrinterIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useState } from 'react'
import { toast } from '@calibra-facil/ui/toast-facade'

import { isDesktopRuntime } from '@calibra-facil/client-runtime'

import { Button } from '@calibra-facil/ui/button'
import { Spinner } from '@calibra-facil/ui/spinner'

import { NoCloudPrinterError } from './print-label'
import { PrinterSettingsDialog } from './printer-settings-dialog'
import {
  usePrinterProfiles,
  usePrintJobLabel,
  usePrintJobLabelCloud,
} from './use-printers'

const reportSuccess = () => toast.success('Etiqueta enviada para impressão.')
const reportError = (error: unknown) =>
  toast.error(
    error instanceof Error ? error.message : 'Falha ao imprimir etiqueta',
  )

/**
 * "Imprimir Etiqueta (térmica)" action — native ZPL straight to a Zebra printer.
 * Desktop runtime prints via the local-server (configured network printer);
 * cloud runtime prints via the best available transport (Zebra Browser Print,
 * then a granted WebUSB device, then a granted Web Serial port). When nothing is
 * configured it opens the settings dialog (which guides setup). The existing PDF
 * "Baixar Etiqueta QR" remains the universal fallback.
 */
export function PrintLabelButton({
  jobId,
  className,
  disabled,
}: {
  jobId: string | number
  className?: string
  disabled?: boolean
}) {
  const isDesktop = isDesktopRuntime()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [isCloudWorking, setIsCloudWorking] = useState(false)

  const profilesQuery = usePrinterProfiles(isDesktop)
  const printDesktop = usePrintJobLabel()
  const printCloud = usePrintJobLabelCloud()

  const isWorking = isDesktop ? printDesktop.isPending : isCloudWorking

  const printDesktopLabel = () => {
    const profiles = profilesQuery.data ?? []
    if (profiles.length === 0) {
      toast.info('Configure uma impressora térmica para imprimir etiquetas.')
      setSettingsOpen(true)
      return
    }
    // Request the dialect of the printer the local-server will send to.
    const target = profiles.find((profile) => profile.isDefault) ?? profiles[0]
    printDesktop.mutate(
      { jobId, language: target?.language, profileId: target?.id },
      { onSuccess: reportSuccess, onError: reportError },
    )
  }

  const printCloudLabel = async () => {
    setIsCloudWorking(true)
    try {
      await printCloud.mutateAsync({ jobId })
      reportSuccess()
    } catch (error) {
      if (error instanceof NoCloudPrinterError) {
        toast.info(
          'Configure uma impressora térmica (Browser Print, USB ou serial).',
        )
        setSettingsOpen(true)
      } else {
        reportError(error)
      }
    } finally {
      setIsCloudWorking(false)
    }
  }

  const handlePrint = () => {
    if (isDesktop) {
      printDesktopLabel()
    } else {
      void printCloudLabel()
    }
  }

  return (
    <>
      <Button
        variant="outline"
        className={className}
        onClick={handlePrint}
        disabled={disabled || isWorking}
      >
        {isWorking ? (
          <Spinner className="mr-2 h-4 w-4" />
        ) : (
          <HugeiconsIcon icon={PrinterIcon} className="mr-2 h-4 w-4" />
        )}
        Imprimir etiqueta térmica
      </Button>
      <Button
        variant="ghost"
        className="h-auto justify-start px-2 text-xs text-muted-foreground"
        onClick={() => setSettingsOpen(true)}
      >
        Configurar impressora
      </Button>
      <PrinterSettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
      />
    </>
  )
}
