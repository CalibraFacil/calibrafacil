type Translator = (text: string, context?: string) => string;

const identity: Translator = (text) => text;

let translator: Translator = identity;

/* @__NO_SIDE_EFFECTS__ */
export function uiText(text: string, context?: string): string {
  void context;
  return text;
}

export function translateUiText(text: string, context?: string): string {
  return translator(text, context);
}

export function installUiTextTranslator(next: Translator | null): void {
  translator = next ?? identity;
}

export function uiTextRecord<T extends Readonly<Record<string, string>>>(
  record: T,
): { readonly [K in keyof T]: string } {
  const translated: { readonly [K in keyof T]: string } = { ...record };
  for (const [key, text] of Object.entries(record)) {
    Object.defineProperty(translated, key, {
      enumerable: true,
      get: () => translateUiText(text),
    });
  }
  return translated;
}

export function uiTextOptions<T extends { readonly label: string }>(
  options: readonly T[],
): ReadonlyArray<Omit<T, "label"> & { readonly label: string }> {
  return options.map((option) => {
    const text = option.label;
    const translated: Omit<T, "label"> & { readonly label: string } = {
      ...option,
    };
    Object.defineProperty(translated, "label", {
      enumerable: true,
      get: () => translateUiText(text),
    });
    return translated;
  });
}
