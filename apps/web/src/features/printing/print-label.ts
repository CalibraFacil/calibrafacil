import { t } from '@lingui/core/macro'
import {
  defaultRenderOptions,
  renderTestLabel,
  type PrinterLanguage,
} from '@calibra-facil/label-rendering'

import { calibraApi } from '@/utils/api'

import {
  isBrowserPrintAvailable,
  resolveBrowserPrintDevice,
  sendViaBrowserPrint,
  type BrowserPrintDevice,
} from './browser-print'
import { printToLocalPrinter } from './local-printer-client'
import { getGrantedWebSerialPort, sendViaWebSerial } from './web-serial'
import { getGrantedWebUsbPrinter, sendViaWebUsb } from './web-usb'

export class NoCloudPrinterError extends Error {
  constructor() {
    super(t`Nenhuma impressora térmica disponível`)
    this.name = 'NoCloudPrinterError'
  }
}

export async function printJobLabel(
  jobId: string | number,
  options?: { language?: PrinterLanguage; profileId?: string; dpi?: 203 | 300 },
): Promise<void> {
  const commands = await calibraApi.jobs.getLabelCommands(jobId, {
    language: options?.language,
    dpi: options?.dpi,
  })
  const result = await printToLocalPrinter({
    commands,
    profileId: options?.profileId,
  })
  if (!result.success) {
    throw new Error(result.error ?? t`Falha ao imprimir etiqueta`)
  }
}

type CommandSender = (commands: string) => Promise<void>

async function resolveCloudSender(): Promise<CommandSender | null> {
  if (await isBrowserPrintAvailable()) {
    const device = await resolveBrowserPrintDevice()
    if (device) {
      return (commands) => sendViaBrowserPrint(device, commands)
    }
  }
  const usbDevice = await getGrantedWebUsbPrinter()
  if (usbDevice) {
    return (commands) => sendViaWebUsb(usbDevice, commands)
  }
  const serialPort = await getGrantedWebSerialPort()
  if (serialPort) {
    return (commands) => sendViaWebSerial(serialPort, commands)
  }
  return null
}

export async function printJobLabelCloud(
  jobId: string | number,
  options?: { dpi?: 203 | 300 },
): Promise<void> {
  const sender = await resolveCloudSender()
  if (!sender) {
    throw new NoCloudPrinterError()
  }
  const commands = await calibraApi.jobs.getLabelCommands(jobId, {
    language: 'zpl',
    dpi: options?.dpi,
  })
  await sender(commands)
}

const testCommands = () => renderTestLabel(defaultRenderOptions('zpl', 203))

export async function printTestViaBrowserPrint(
  device: BrowserPrintDevice,
): Promise<void> {
  await sendViaBrowserPrint(device, testCommands())
}

export async function printTestViaWebUsb(device: USBDevice): Promise<void> {
  await sendViaWebUsb(device, testCommands())
}

export async function printTestViaWebSerial(port: SerialPort): Promise<void> {
  await sendViaWebSerial(port, testCommands())
}
