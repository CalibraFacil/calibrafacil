import type { PrinterProfile } from "@calibra-facil/schemas";

import { sendCommandsOverNetwork } from "./network-transport";
import { sendCommandsOverSerial } from "./serial-transport";
import { sendCommandsOverUsb } from "./usb-transport";

export async function sendToPrinter(
  profile: PrinterProfile,
  commands: string,
): Promise<number> {
  const { connection } = profile;
  switch (connection.type) {
    case "network":
      return sendCommandsOverNetwork(
        connection.host,
        connection.port,
        commands,
      );
    case "usb":
      return sendCommandsOverUsb(connection, commands);
    case "serial":
      return sendCommandsOverSerial(connection, commands);
  }
}
