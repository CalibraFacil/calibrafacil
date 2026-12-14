import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";

const PrinterDpiSchema = z.union([z.literal(203), z.literal(300)]);
export type PrinterDpi = z.infer<typeof PrinterDpiSchema>;

const PrinterLanguageSchema = z.enum(["zpl", "tspl"]);
export type PrinterLanguage = z.infer<typeof PrinterLanguageSchema>;

const PrinterConnectionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("network"),
    host: z.string().trim().min(1, uiText("Endereço do host é obrigatório")),
    port: z.coerce.number().int().min(1).max(65535).default(9100),
  }),
  z.object({
    type: z.literal("usb"),
    vendorId: z.coerce.number().int().min(0).max(0xffff),
    productId: z.coerce.number().int().min(0).max(0xffff),
    serialNumber: z.string().trim().optional(),
  }),
  z.object({
    type: z.literal("serial"),
    path: z.string().trim().min(1, uiText("Porta serial é obrigatória")),
    baudRate: z.coerce.number().int().positive().default(9600),
  }),
]);

const PrinterOffsetsSchema = z
  .object({
    xDots: z.coerce.number().int().default(0),
    yDots: z.coerce.number().int().default(0),
  })
  .default({ xDots: 0, yDots: 0 });

export const PrinterProfileSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(1, uiText("Nome da impressora é obrigatório")),
  connection: PrinterConnectionSchema,
  language: PrinterLanguageSchema.default("zpl"),
  dpi: PrinterDpiSchema,
  darkness: z.coerce.number().int().min(0).max(30).default(15),
  speed: z.coerce.number().int().min(1).max(14).default(4),
  widthDots: z.coerce.number().int().positive().default(400),
  heightDots: z.coerce.number().int().positive().default(240),
  offsets: PrinterOffsetsSchema,
  isDefault: z.boolean().default(false),
});
export type PrinterProfile = z.infer<typeof PrinterProfileSchema>;

export const SavePrinterProfileSchema = PrinterProfileSchema.omit({
  id: true,
  isDefault: true,
}).extend({
  id: z.string().trim().min(1).optional(),
  isDefault: z.boolean().optional(),
});
export type SavePrinterProfileInput = z.input<typeof SavePrinterProfileSchema>;

export const PrintLabelRequestSchema = z
  .object({
    jobId: z.union([z.string(), z.coerce.number()]).optional(),
    commands: z.string().optional(),
    profileId: z.string().trim().optional(),
    profile: PrinterProfileSchema.optional(),
  })
  .refine(
    (value) => value.jobId !== undefined || value.commands !== undefined,
    { message: uiText("Informe jobId ou commands") },
  );

export const PrintTestRequestSchema = z.object({
  profileId: z.string().trim().optional(),
  profile: PrinterProfileSchema.optional(),
});

export const PrintResultSchema = z.object({
  success: z.boolean(),
  bytesSent: z.number().int().nonnegative().optional(),
  error: z.string().optional(),
});
export type PrintResult = z.infer<typeof PrintResultSchema>;

const DiscoveredUsbPrinterSchema = z.object({
  vendorId: z.number().int(),
  productId: z.number().int(),
  manufacturer: z.string().optional(),
  product: z.string().optional(),
  serialNumber: z.string().optional(),
});

const DiscoveredSerialPortSchema = z.object({
  path: z.string(),
  manufacturer: z.string().optional(),
});

export const PrinterDiscoverResultSchema = z.object({
  usb: z.array(DiscoveredUsbPrinterSchema),
  serial: z.array(DiscoveredSerialPortSchema),
});
export type PrinterDiscoverResult = z.infer<typeof PrinterDiscoverResultSchema>;
