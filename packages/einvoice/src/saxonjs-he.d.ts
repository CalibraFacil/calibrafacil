declare module "saxonjs-he" {
  type SaxonTransformOptions = {
    stylesheetFileName?: string;
    sourceText?: string;
    destination?: "serialized";
    stylesheetParams?: Record<string, string>;
  };
  type SaxonTransformResult = { principalResult: string };
  const SaxonJS: {
    transform(
      options: SaxonTransformOptions,
      mode: "async",
    ): Promise<SaxonTransformResult>;
  };
  export default SaxonJS;
}
