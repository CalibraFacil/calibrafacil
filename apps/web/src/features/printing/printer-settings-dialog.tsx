import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { isDesktopRuntime } from '@calibra-facil/client-runtime'
import type { PrinterProfile } from '@calibra-facil/schemas'
import { useState } from 'react'
import { toast } from '@calibra-facil/ui/toast-facade'

import { Button } from '@calibra-facil/ui/button'
import { buttonVariants } from '@calibra-facil/ui/button-variants'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import { Label } from '@calibra-facil/ui/label'
import { Spinner } from '@calibra-facil/ui/spinner'

import {
  BROWSER_PRINT_DOWNLOAD_URL,
  getPreferredBrowserPrintDeviceUid,
  setPreferredBrowserPrintDeviceUid,
  type BrowserPrintDevice,
} from './browser-print'
import {
  useBrowserPrintAvailable,
  useBrowserPrintDevices,
  useConnectWebSerial,
  useConnectWebUsb,
  useDeletePrinterProfile,
  useDiscoverPrinters,
  usePrinterProfiles,
  usePrintTestLabel,
  useSavePrinterProfile,
  useTestBrowserPrint,
  useTestWebSerial,
  useTestWebUsb,
  useWebSerialGrantedPort,
  useWebUsbGrantedDevice,
} from './use-printers'
import { isWebSerialSupported } from './web-serial'
import { isWebUsbSupported } from './web-usb'

function hex(value: number): string {
  return `0x${value.toString(16).padStart(4, '0')}`
}

const FIELD_CLASS =
  'flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring'

type Draft = {
  name: string
  host: string
  port: string
  dpi: '203' | '300'
  language: 'zpl' | 'tspl'
}

const EMPTY_DRAFT: Draft = {
  name: '',
  host: '',
  port: '9100',
  dpi: '203',
  language: 'zpl',
}

function dimensionsForDpi(dpi: 203 | 300) {
  return dpi === 300
    ? { widthDots: 591, heightDots: 354 }
    : { widthDots: 400, heightDots: 240 }
}

function profileSummary(profile: PrinterProfile): string {
  const connection =
    profile.connection.type === 'network'
      ? `${profile.connection.host}:${profile.connection.port}`
      : profile.connection.type
  const dpi = profile.dpi
  const language = profile.language.toUpperCase()
  return t`${connection} · ${dpi} dpi · ${language}`
}

// ---------------------------------------------------------------------------
// Desktop — network printer profiles persisted in the local-server SQLite store
// ---------------------------------------------------------------------------

function DesktopPrinterSettings() {
  const profilesQuery = usePrinterProfiles(true)
  const saveMutation = useSavePrinterProfile()
  const deleteMutation = useDeletePrinterProfile()
  const testMutation = usePrintTestLabel()
  const discoverMutation = useDiscoverPrinters()
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT)

  const profiles = profilesQuery.data ?? []

  const saveDiscovered = (
    name: string,
    connection:
      | {
          type: 'usb'
          vendorId: number
          productId: number
          serialNumber?: string
        }
      | { type: 'serial'; path: string },
  ) => {
    saveMutation.mutate(
      {
        name,
        connection,
        language: 'zpl',
        dpi: 203,
        ...dimensionsForDpi(203),
        isDefault: profiles.length === 0,
      },
      {
        onSuccess: () => toast.success(t`"${name}" adicionada.`),
        onError: (error) =>
          toast.error(
            error instanceof Error ? error.message : t`Falha ao adicionar`,
          ),
      },
    )
  }

  const handleAdd = () => {
    if (!draft.name.trim() || !draft.host.trim()) {
      toast.error(t`Informe o nome e o endereço (IP) da impressora.`)
      return
    }
    const dpi = draft.dpi === '300' ? 300 : 203
    saveMutation.mutate(
      {
        name: draft.name.trim(),
        connection: {
          type: 'network',
          host: draft.host.trim(),
          port: Number(draft.port) || 9100,
        },
        language: draft.language,
        dpi,
        ...dimensionsForDpi(dpi),
        isDefault: profiles.length === 0,
      },
      {
        onSuccess: () => {
          toast.success(t`Impressora salva.`)
          setDraft(EMPTY_DRAFT)
        },
        onError: (error) =>
          toast.error(
            error instanceof Error
              ? error.message
              : t`Falha ao salvar impressora`,
          ),
      },
    )
  }

  const handleSetDefault = (profile: PrinterProfile) => {
    saveMutation.mutate(
      { ...profile, isDefault: true },
      {
        onSuccess: () => {
          const name = profile.name
          toast.success(t`"${name}" definida como padrão.`)
        },
        onError: (error) =>
          toast.error(
            error instanceof Error ? error.message : t`Falha ao salvar`,
          ),
      },
    )
  }

  const handleTest = (profileId: string) => {
    testMutation.mutate(profileId, {
      onSuccess: (result) =>
        result.success
          ? toast.success(t`Etiqueta de teste enviada.`)
          : toast.error(result.error ?? t`Falha no teste de impressão`),
      onError: (error) =>
        toast.error(error instanceof Error ? error.message : t`Falha no teste`),
    })
  }

  const handleDelete = (profile: PrinterProfile) => {
    deleteMutation.mutate(profile.id, {
      onSuccess: () => {
        const name = profile.name
        toast.success(t`"${name}" removida.`)
      },
      onError: (error) =>
        toast.error(
          error instanceof Error ? error.message : t`Falha ao remover`,
        ),
    })
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        {profilesQuery.isLoading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Spinner className="h-4 w-4" /> {t`Carregando impressoras...`}
          </div>
        ) : profiles.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t`Nenhuma impressora configurada.`}
          </p>
        ) : (
          profiles.map((profile) => (
            <div
              key={profile.id}
              className="flex items-center justify-between gap-2 rounded-md border p-2"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {profile.name}
                  {profile.isDefault ? t` · padrão` : ''}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {profileSummary(profile)}
                </p>
              </div>
              <div className="flex shrink-0 gap-1">
                {!profile.isDefault && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleSetDefault(profile)}
                    disabled={saveMutation.isPending}
                  >
                    {t({
                      message: 'Padrão',
                      context: 'set as the default printer',
                    })}
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleTest(profile.id)}
                  disabled={testMutation.isPending}
                >
                  {t`Teste`}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleDelete(profile)}
                  disabled={deleteMutation.isPending}
                >
                  {t`Remover`}
                </Button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="space-y-2 border-t pt-4">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium">{t`Impressoras USB / serial`}</p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => discoverMutation.mutate()}
            disabled={discoverMutation.isPending}
          >
            {discoverMutation.isPending ? (
              <Spinner className="mr-2 h-4 w-4" />
            ) : null}
            {t`Detectar`}
          </Button>
        </div>
        {discoverMutation.data ? (
          discoverMutation.data.usb.length === 0 &&
          discoverMutation.data.serial.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {t`Nenhuma impressora USB/serial encontrada.`}
            </p>
          ) : (
            <>
              {discoverMutation.data.usb.map((device) => (
                <div
                  key={`usb-${device.vendorId}-${device.productId}`}
                  className="flex items-center justify-between gap-2 rounded-md border p-2"
                >
                  <p className="truncate text-sm">
                    USB {hex(device.vendorId)}:{hex(device.productId)}
                  </p>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={saveMutation.isPending}
                    onClick={() =>
                      saveDiscovered(
                        `Zebra USB ${hex(device.vendorId)}:${hex(device.productId)}`,
                        {
                          type: 'usb',
                          vendorId: device.vendorId,
                          productId: device.productId,
                          serialNumber: device.serialNumber,
                        },
                      )
                    }
                  >
                    {t`Adicionar`}
                  </Button>
                </div>
              ))}
              {discoverMutation.data.serial.map((port) => (
                <div
                  key={`serial-${port.path}`}
                  className="flex items-center justify-between gap-2 rounded-md border p-2"
                >
                  <p className="truncate text-sm">
                    {port.path}
                    {port.manufacturer ? ` · ${port.manufacturer}` : ''}
                  </p>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={saveMutation.isPending}
                    onClick={() =>
                      saveDiscovered(`Serial ${port.path}`, {
                        type: 'serial',
                        path: port.path,
                      })
                    }
                  >
                    {t`Adicionar`}
                  </Button>
                </div>
              ))}
            </>
          )
        ) : null}
      </div>

      <div className="space-y-3 border-t pt-4">
        <p className="text-sm font-medium">{t`Adicionar impressora de rede`}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="printer-name">{t`Nome`}</Label>
            <input
              id="printer-name"
              className={FIELD_CLASS}
              value={draft.name}
              placeholder={t`Zebra da bancada`}
              onChange={(event) =>
                setDraft({ ...draft, name: event.target.value })
              }
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="printer-host">{t`Endereço (IP)`}</Label>
            <input
              id="printer-host"
              className={FIELD_CLASS}
              value={draft.host}
              placeholder="192.168.0.50"
              onChange={(event) =>
                setDraft({ ...draft, host: event.target.value })
              }
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="printer-port">{t`Porta`}</Label>
            <input
              id="printer-port"
              className={FIELD_CLASS}
              inputMode="numeric"
              value={draft.port}
              onChange={(event) =>
                setDraft({ ...draft, port: event.target.value })
              }
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="printer-dpi">{t`Resolução`}</Label>
            <select
              id="printer-dpi"
              className={FIELD_CLASS}
              value={draft.dpi}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  dpi: event.target.value === '300' ? '300' : '203',
                })
              }
            >
              <option value="203">{t`203 dpi`}</option>
              <option value="300">{t`300 dpi`}</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="printer-language">{t`Linguagem`}</Label>
            <select
              id="printer-language"
              className={FIELD_CLASS}
              value={draft.language}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  language: event.target.value === 'tspl' ? 'tspl' : 'zpl',
                })
              }
            >
              <option value="zpl">{t`ZPL (Zebra)`}</option>
              <option value="tspl">{t`TSPL (TSC)`}</option>
            </select>
          </div>
        </div>
        <Button onClick={handleAdd} disabled={saveMutation.isPending}>
          {saveMutation.isPending ? <Spinner className="mr-2 h-4 w-4" /> : null}
          {t`Salvar impressora`}
        </Button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Cloud — Zebra Browser Print devices exposed by the local agent
// ---------------------------------------------------------------------------

function BrowserPrintSection() {
  const availableQuery = useBrowserPrintAvailable(true)
  const isAvailable = availableQuery.data === true
  const devicesQuery = useBrowserPrintDevices(isAvailable)
  const testMutation = useTestBrowserPrint()
  const [selectedUid, setSelectedUid] = useState<string | null>(() =>
    getPreferredBrowserPrintDeviceUid(),
  )

  if (availableQuery.isLoading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner className="h-4 w-4" /> {t`Procurando o Zebra Browser Print...`}
      </div>
    )
  }

  if (!isAvailable) {
    return (
      <div className="space-y-3 text-sm">
        <p className="text-muted-foreground">
          {t`O Zebra Browser Print não foi detectado neste computador. Instale o aplicativo gratuito da Zebra e mantenha-o em execução para imprimir etiquetas térmicas diretamente do navegador.`}
        </p>
        <p className="text-xs text-muted-foreground">
          <Trans>
            Em conexões HTTPS, abra{' '}
            <span className="font-mono">https://localhost:9101</span> uma vez e
            aceite o certificado do Browser Print.
          </Trans>
        </p>
        <div className="flex gap-2">
          <a
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
            href={BROWSER_PRINT_DOWNLOAD_URL}
            target="_blank"
            rel="noreferrer"
          >
            {t`Baixar Browser Print`}
          </a>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void availableQuery.refetch()}
          >
            {t`Detectar novamente`}
          </Button>
        </div>
      </div>
    )
  }

  const devices = devicesQuery.data ?? []

  const handleSelect = (device: BrowserPrintDevice) => {
    setPreferredBrowserPrintDeviceUid(device.uid)
    setSelectedUid(device.uid)
    const name = device.name
    toast.success(t`"${name}" será usada para impressão.`)
  }

  const handleTest = (device: BrowserPrintDevice) => {
    testMutation.mutate(device, {
      onSuccess: () => toast.success(t`Etiqueta de teste enviada.`),
      onError: (error) =>
        toast.error(error instanceof Error ? error.message : t`Falha no teste`),
    })
  }

  return (
    <div className="space-y-2">
      {devicesQuery.isLoading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner className="h-4 w-4" /> {t`Carregando impressoras...`}
        </div>
      ) : devices.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t`Nenhuma impressora encontrada no Browser Print.`}
        </p>
      ) : (
        devices.map((device) => {
          const isSelected = selectedUid === device.uid
          return (
            <div
              key={device.uid}
              className="flex items-center justify-between gap-2 rounded-md border p-2"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {device.name}
                  {isSelected ? t` · selecionada` : ''}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {device.connection || device.deviceType}
                </p>
              </div>
              <div className="flex shrink-0 gap-1">
                {!isSelected && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleSelect(device)}
                  >
                    {t`Usar`}
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleTest(device)}
                  disabled={testMutation.isPending}
                >
                  {t`Teste`}
                </Button>
              </div>
            </div>
          )
        })
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Cloud — no-install WebUSB / Web Serial (Chromium, HTTPS, per-device prompt)
// ---------------------------------------------------------------------------

function usbConnectedMessage(productName: string | null | undefined): string {
  if (productName) return t`"${productName}" conectada.`
  return t`"Impressora USB" conectada.`
}

function usbStatusLine(productName: string | null | undefined): string {
  if (productName) return t`USB: ${productName}`
  return t`USB: conectada`
}

function CloudNoInstallSection() {
  const usbSupported = isWebUsbSupported()
  const serialSupported = isWebSerialSupported()
  const usbGranted = useWebUsbGrantedDevice(usbSupported)
  const connectUsb = useConnectWebUsb()
  const testUsb = useTestWebUsb()
  const serialGranted = useWebSerialGrantedPort(serialSupported)
  const connectSerial = useConnectWebSerial()
  const testSerial = useTestWebSerial()

  if (!usbSupported && !serialSupported) {
    return null
  }

  const handleConnectUsb = () => {
    connectUsb.mutate(undefined, {
      onSuccess: (device) =>
        device
          ? toast.success(usbConnectedMessage(device.productName))
          : toast.info(t`Nenhuma impressora selecionada.`),
      onError: (error) =>
        toast.error(
          error instanceof Error ? error.message : t`Falha ao conectar`,
        ),
    })
  }

  const handleTestUsb = () => {
    const device = usbGranted.data
    if (!device) return
    testUsb.mutate(device, {
      onSuccess: () => toast.success(t`Etiqueta de teste enviada.`),
      onError: (error) =>
        toast.error(error instanceof Error ? error.message : t`Falha no teste`),
    })
  }

  const handleConnectSerial = () => {
    connectSerial.mutate(undefined, {
      onSuccess: (port) =>
        port
          ? toast.success(t`Porta serial conectada.`)
          : toast.info(t`Nenhuma porta selecionada.`),
      onError: (error) =>
        toast.error(
          error instanceof Error ? error.message : t`Falha ao conectar`,
        ),
    })
  }

  const handleTestSerial = () => {
    const port = serialGranted.data
    if (!port) return
    testSerial.mutate(port, {
      onSuccess: () => toast.success(t`Etiqueta de teste enviada.`),
      onError: (error) =>
        toast.error(error instanceof Error ? error.message : t`Falha no teste`),
    })
  }

  return (
    <div className="space-y-2 border-t pt-4">
      <p className="text-sm font-medium">
        {t`Sem instalação (WebUSB / Web Serial)`}
      </p>
      <p className="text-xs text-muted-foreground">
        {t`Conecte uma impressora direto pelo navegador (Chrome/Edge, requer HTTPS). Será solicitada permissão para o dispositivo uma vez.`}
      </p>
      {usbSupported && (
        <div className="flex items-center justify-between gap-2 rounded-md border p-2">
          <p className="truncate text-sm">
            {usbGranted.data
              ? usbStatusLine(usbGranted.data.productName)
              : t`USB: não conectada`}
          </p>
          <div className="flex shrink-0 gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleConnectUsb}
              disabled={connectUsb.isPending}
            >
              {usbGranted.data ? t`Reconectar` : t`Conectar`}
            </Button>
            {usbGranted.data && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleTestUsb}
                disabled={testUsb.isPending}
              >
                {t`Teste`}
              </Button>
            )}
          </div>
        </div>
      )}
      {serialSupported && (
        <div className="flex items-center justify-between gap-2 rounded-md border p-2">
          <p className="truncate text-sm">
            {serialGranted.data
              ? t`Serial: conectada`
              : t`Serial: não conectada`}
          </p>
          <div className="flex shrink-0 gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleConnectSerial}
              disabled={connectSerial.isPending}
            >
              {serialGranted.data ? t`Reconectar` : t`Conectar`}
            </Button>
            {serialGranted.data && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleTestSerial}
                disabled={testSerial.isPending}
              >
                {t`Teste`}
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function CloudPrinterSettings() {
  return (
    <div className="space-y-4">
      <BrowserPrintSection />
      <CloudNoInstallSection />
    </div>
  )
}

export function PrinterSettingsDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const isDesktop = isDesktopRuntime()

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t`Impressoras térmicas`}</DialogTitle>
          <DialogDescription>
            {isDesktop
              ? t`Impressoras Zebra (ZPL) na rede local. A impressão usa a impressora padrão.`
              : t`Impressoras Zebra via Zebra Browser Print. A impressão usa a impressora selecionada.`}
          </DialogDescription>
        </DialogHeader>

        {isDesktop ? <DesktopPrinterSettings /> : <CloudPrinterSettings />}
      </DialogContent>
    </Dialog>
  )
}
