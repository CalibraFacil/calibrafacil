import { t } from '@lingui/core/macro'
import { ChevronDownIcon, PrinterIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from '@calibra-facil/ui/toast-facade'

import { isDesktopRuntime } from '@calibra-facil/client-runtime'

import { Button } from '@calibra-facil/ui/button'
import { Menu, MenuItem, MenuPopup, MenuTrigger } from '@calibra-facil/ui/menu'
import { Spinner } from '@calibra-facil/ui/spinner'

import { NoCloudPrinterError } from './print-label'
import { PrinterSettingsDialog } from './printer-settings-dialog'
import {
  usePrinterProfiles,
  usePrintJobLabel,
  usePrintJobLabelCloud,
} from './use-printers'

const reportSuccess = () => toast.success(t`Etiqueta enviada para impressão.`)
const reportError = (error: unknown) =>
  toast.error(
    error instanceof Error ? error.message : t`Falha ao imprimir etiqueta`,
  )

/**
 * The ONE label command of an issued calibration: "Etiqueta" opens a choice
 * between the two ways to get the label, so the record never lists two label
 * commands.
 *
 * - "Imprimir na térmica": native ZPL straight to a Zebra printer. Desktop
 *   runtime prints via the local-server (configured network printer); cloud
 *   runtime prints via the best available transport (Zebra Browser Print, then
 *   a granted WebUSB device, then a granted Web Serial port). When nothing is
 *   configured it opens the settings dialog (which guides setup).
 * - the PDF with the QR code (`pdf`): the universal fallback; generated on
 *   first use, downloaded afterwards.
 */
export function LabelMenuButton({
  jobId,
  className,
  disabled,
  pdf,
}: {
  jobId: string | number
  className?: string
  disabled?: boolean
  /** The PDF label: its menu text, what it does, and why it cannot run now. */
  pdf: { label: string; onSelect: () => void; disabledReason?: string }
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
      toast.info(t`Configure uma impressora térmica para imprimir etiquetas.`)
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
          t`Configure uma impressora térmica (Browser Print, USB ou serial).`,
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
      <Menu>
        <MenuTrigger
          render={
            <Button
              variant="outline"
              className={className}
              disabled={disabled || isWorking}
            />
          }
        >
          {isWorking ? (
            <Spinner className="mr-2 h-4 w-4" />
          ) : (
            <PrinterIcon className="mr-2 h-4 w-4" />
          )}
          {t`Etiqueta`}
          <ChevronDownIcon className="ml-1 size-4" />
        </MenuTrigger>
        <MenuPopup align="end">
          <MenuItem onClick={handlePrint}>{t`Imprimir na térmica`}</MenuItem>
          <MenuItem
            onClick={pdf.onSelect}
            disabled={Boolean(pdf.disabledReason)}
            title={pdf.disabledReason}
          >
            {pdf.label}
          </MenuItem>
        </MenuPopup>
      </Menu>
      <PrinterSettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
      />
    </>
  )
}
