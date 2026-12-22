import {
  engineContractVersion,
  engineDossierUrl,
  engineOracleRequests,
  engineVersion,
} from "@/lib/engine";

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

export function EngineContract() {
  return <code>{engineContractVersion}</code>;
}

export function EngineOracleRequests({
  grouping = ",",
}: {
  grouping?: string;
}) {
  return (
    <>
      {String(engineOracleRequests).replace(/\B(?=(\d{3})+(?!\d))/g, grouping)}
    </>
  );
}
