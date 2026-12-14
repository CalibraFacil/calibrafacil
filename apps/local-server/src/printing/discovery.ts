import type { PrinterDiscoverResult } from "@calibra-facil/schemas";

const ZEBRA_VENDOR_ID = 0x0a5f;

async function discoverUsb(): Promise<PrinterDiscoverResult["usb"]> {
  try {
    const usbModule = await import("usb");
    return usbModule
      .getDeviceList()
      .filter((device) => device.deviceDescriptor.idVendor === ZEBRA_VENDOR_ID)
      .map((device) => ({
        vendorId: device.deviceDescriptor.idVendor,
        productId: device.deviceDescriptor.idProduct,
      }));
  } catch {
    return [];
  }
}

async function discoverSerial(): Promise<PrinterDiscoverResult["serial"]> {
  try {
    const { SerialPort } = await import("serialport");
    const ports = await SerialPort.list();
    return ports.map((port) => ({
      path: port.path,
      manufacturer: port.manufacturer ?? undefined,
    }));
  } catch {
    return [];
  }
}

export async function discoverPrinters(): Promise<PrinterDiscoverResult> {
  const [usb, serial] = await Promise.all([discoverUsb(), discoverSerial()]);
  return { usb, serial };
}
