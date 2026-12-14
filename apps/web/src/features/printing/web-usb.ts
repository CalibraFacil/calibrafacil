import { t } from '@lingui/core/macro'

const ZEBRA_VENDOR_ID = 0x0a5f

export function isWebUsbSupported(): boolean {
  return typeof navigator !== 'undefined' && 'usb' in navigator
}

export async function requestWebUsbPrinter(): Promise<USBDevice | null> {
  if (!isWebUsbSupported()) {
    return null
  }
  try {
    return await navigator.usb.requestDevice({
      filters: [{ vendorId: ZEBRA_VENDOR_ID }],
    })
  } catch {
    return null
  }
}

export async function getGrantedWebUsbPrinter(): Promise<USBDevice | null> {
  if (!isWebUsbSupported()) {
    return null
  }
  try {
    const devices = await navigator.usb.getDevices()
    return (
      devices.find((device) => device.vendorId === ZEBRA_VENDOR_ID) ??
      devices[0] ??
      null
    )
  } catch {
    return null
  }
}

function findOutEndpoint(
  device: USBDevice,
): { interfaceNumber: number; endpointNumber: number } | null {
  const configuration = device.configuration
  if (!configuration) {
    return null
  }
  for (const usbInterface of configuration.interfaces) {
    for (const endpoint of usbInterface.alternate.endpoints) {
      if (endpoint.direction === 'out' && endpoint.type === 'bulk') {
        return {
          interfaceNumber: usbInterface.interfaceNumber,
          endpointNumber: endpoint.endpointNumber,
        }
      }
    }
  }
  return null
}

export async function sendViaWebUsb(
  device: USBDevice,
  commands: string,
): Promise<void> {
  await device.open()
  try {
    if (device.configuration === null) {
      await device.selectConfiguration(1)
    }
    const target = findOutEndpoint(device)
    if (!target) {
      throw new Error(t`A impressora USB não expôs um endpoint de saída.`)
    }
    await device.claimInterface(target.interfaceNumber)
    try {
      await device.transferOut(
        target.endpointNumber,
        new TextEncoder().encode(commands),
      )
    } finally {
      await device.releaseInterface(target.interfaceNumber).catch(() => {})
    }
  } finally {
    await device.close().catch(() => {})
  }
}
