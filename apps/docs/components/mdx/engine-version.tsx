import { engineDossierUrl, engineVersion } from "@/lib/engine";

/** The math engine's current version (lib/engine.ts), as inline code. */
export function EngineVersion() {
  return <code>{engineVersion}</code>;
}

/** Link to the current version's validation dossier in the repository. */
export function EngineDossierLink({
  children,
}: {
  children?: React.ReactNode;
}) {
  return (
    <a href={engineDossierUrl} target="_blank" rel="noreferrer noopener">
      {/* Pages pass their own text, in their language; the bare version
          reads the same in both. */}
      {children ?? engineVersion}
    </a>
  );
}
