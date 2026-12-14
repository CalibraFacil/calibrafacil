import { engineDossierUrl, engineVersion } from "@/lib/engine";

export function EngineVersion() {
  return <code>{engineVersion}</code>;
}

export function EngineDossierLink({
  children,
}: {
  children?: React.ReactNode;
}) {
  return (
    <a href={engineDossierUrl} target="_blank" rel="noreferrer noopener">
      {children ?? engineVersion}
    </a>
  );
}
