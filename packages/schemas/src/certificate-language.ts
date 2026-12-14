import { CERTIFICATE_LANGUAGES } from "@calibra-facil/shared/certificate-language";
import { z } from "zod";

export const CertificateLanguageSchema = z.enum(CERTIFICATE_LANGUAGES);
