import type {
  SystemAssetTypeFieldKey,
  SystemAssetTypeSlug,
} from "@calibra-facil/shared/asset-type-catalog";

export type AssetTypeDocumentText = {
  readonly [S in SystemAssetTypeSlug]: {
    readonly name: string;
    readonly fields: { readonly [K in SystemAssetTypeFieldKey<S>]: string };
    readonly options?: Readonly<
      Record<string, Readonly<Record<string, string>>>
    >;
  };
};
