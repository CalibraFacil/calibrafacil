import { translateUiText, uiText } from "@calibra-facil/shared/ui-text";
import type { AttachmentsApi } from "../types";

export function createCloudAttachmentsApi(): AttachmentsApi {
  return {
    async list() {
      return { data: [] };
    },
    async upload() {
      throw new Error(
        translateUiText(
          uiText("Anexos locais estão disponíveis apenas no desktop"),
        ),
      );
    },
  };
}
