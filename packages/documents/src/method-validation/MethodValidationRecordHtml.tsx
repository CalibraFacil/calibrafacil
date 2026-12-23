/** @jsxImportSource react */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { percentText, significantText, writtenText } from "./decimal-text.js";
import {
  documentFormatLocale,
  type DocumentTextLanguage,
} from "@calibra-facil/shared/document-language";
import { formatInstant, withFormatLocale } from "@calibra-facil/shared/format";

import {
  METHOD_VALIDATION_RECORD_MESSAGES,
  type MethodValidationRecordMessages,
} from "./messages/index.js";
import type {
  MethodValidationRecordData,
  RecordCoverage,
  RecordModel,
  RecordMonteCarloEndpoint,
  RecordMonteCarloRun,
  RecordFit,
  RecordQuantity,
  RecordResult,
  RecordScenario,
} from "./types.js";

const SIGNIFICANT_DIGITS = 6;

const STYLES = `
  @page { size: A4; margin: 16mm 14mm; }
  body { font-family: "Geist", "Helvetica Neue", Arial, sans-serif; font-size: 9.5pt; color: #111; line-height: 1.4; }
  h1 { font-size: 15pt; margin: 0 0 8px; }
  h2 { font-size: 11.5pt; margin: 18px 0 6px; }
  h3 { font-size: 10pt; margin: 12px 0 4px; }
  .note { border: 1px solid #b45309; background: #fffbeb; color: #78350f; padding: 6px 8px; margin: 6px 0; }
  .muted { color: #555; }
  table { width: 100%; border-collapse: collapse; margin: 4px 0 8px; }
  th, td { border: 1px solid #ccc; padding: 3px 5px; text-align: left; vertical-align: top; font-size: 8.5pt; }
  th { background: #f4f4f5; font-weight: 600; }
  td.num { font-variant-numeric: tabular-nums; white-space: nowrap; }
  code { font-family: "Geist Mono", Menlo, monospace; font-size: 8.5pt; word-break: break-all; }
  ul { margin: 4px 0 4px 18px; padding: 0; }
`;

function number(text: string | null | undefined): string {
  if (text === null || text === undefined || text === "") return "—";
  return significantText(text, SIGNIFICANT_DIGITS);
}

function percent(text: string): string {
  const formatted = percentText(text, 2);
  return formatted === null ? "—" : `${formatted} %`;
}

function withUnit(value: string, unit: string | null): string {
  return unit && value !== "—" ? `${value} ${unit}` : value;
}

function runPoint(
  run: RecordMonteCarloRun,
  m: MethodValidationRecordMessages,
): string {
  return run.row === null
    ? run.modelLabel
    : `${run.modelLabel} · ${m.point(run.row + 1)}`;
}

function endpointLine(
  end: "low" | "high",
  endpoint: RecordMonteCarloEndpoint,
  unit: string | null,
  m: MethodValidationRecordMessages,
): string {
  return m.endpointText(
    end,
    endpoint.direction,
    withUnit(number(endpoint.difference), unit),
    endpoint.state,
  );
}

function coverageText(
  coverage: RecordCoverage | null,
  m: MethodValidationRecordMessages,
): string {
  if (coverage === null) return m.noCoverage;
  if (coverage.kind === "factor") {
    return m.coverageFactor(
      number(coverage.factor),
      number(coverage.probability),
    );
  }
  return [
    m.coverageProbability(number(coverage.probability)),
    m.degreesOfFreedomRule[coverage.degreesOfFreedomRule ?? "none"],
    m.dominantContribution[coverage.dominantContributionCoverage ?? "none"],
  ].join("; ");
}

function sourceText(
  quantity: RecordQuantity,
  m: MethodValidationRecordMessages,
): string {
  const source = quantity.source;
  if (source === null) return "—";
  switch (source.kind) {
    case "column":
      return m.sources.column(source.table, source.column);
    case "input":
      return m.sources.input(source.key);
    case "formula":
      return m.sources.formula(source.key);
    case "constant":
      return m.sources.constant(number(source.value));
    case "observations":
      return m.sources.observations;
  }
}

function Rows({ rows }: { rows: readonly [string, ReactNode][] }) {
  return (
    <table>
      <tbody>
        {rows.map(([label, value]) => (
          <tr key={label}>
            <th style={{ width: "32%" }}>{label}</th>
            <td>{value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ModelSection({
  model,
  m,
}: {
  model: RecordModel;
  m: MethodValidationRecordMessages;
}) {
  return (
    <section>
      <h3>{model.label}</h3>
      <Rows
        rows={[
          [m.measurand, model.measurand],
          [m.measurementFunction, <code key="f">{model.expression}</code>],
          [m.unit, model.unit ?? "—"],
          [m.table, model.table ?? "—"],
          [m.phase, model.phase ? m.phases[model.phase] : "—"],
          [m.coverage, coverageText(model.coverage, m)],
        ]}
      />
      <table>
        <thead>
          <tr>
            <th>{m.symbol}</th>
            <th>{m.quantity}</th>
            <th>{m.unit}</th>
            <th>{m.source}</th>
            <th>{m.evaluation}</th>
            <th>{m.degreesOfFreedom}</th>
          </tr>
        </thead>
        <tbody>
          {model.quantities.map((quantity) => (
            <tr key={quantity.symbol}>
              <td>
                <code>{quantity.symbol}</code>
              </td>
              <td>{quantity.label ?? "—"}</td>
              <td>{quantity.unit ?? "—"}</td>
              <td>{sourceText(quantity, m)}</td>
              <td>
                {m.evaluations[quantity.evaluation]}
                {quantity.parameters.length > 0
                  ? `: ${quantity.parameters
                      .map(
                        (parameter) =>
                          `${m.parameters[parameter.name]} = ${number(parameter.value)}`,
                      )
                      .join(", ")}`
                  : ""}
                {quantity.pooled
                  ? ` (${quantity.pooled.label}: ${quantity.pooled.basis})`
                  : ""}
                {quantity.linkedModel ? `: ${quantity.linkedModel}` : ""}
              </td>
              <td className="num">{number(quantity.degreesOfFreedom)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function ResultSection({
  result,
  m,
}: {
  result: RecordResult;
  m: MethodValidationRecordMessages;
}) {
  const heading =
    result.row === null
      ? result.modelLabel
      : `${result.modelLabel} · ${m.point(result.row + 1)}`;
  const k =
    result.coverageDegreesOfFreedom === null
      ? number(result.coverageFactor)
      : `${number(result.coverageFactor)} (${number(result.coverageDegreesOfFreedom)})`;
  return (
    <section>
      <h3>{heading}</h3>
      <table>
        <thead>
          <tr>
            <th>{m.result}</th>
            <th>{m.combinedUncertainty}</th>
            <th>{m.effectiveDegreesOfFreedom}</th>
            <th>{m.coverageFactorTaken}</th>
            <th>{m.expandedUncertainty}</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="num">
              {withUnit(number(result.value), result.unit)}
            </td>
            <td className="num">
              {withUnit(
                number(result.combinedStandardUncertainty),
                result.unit,
              )}
            </td>
            <td className="num">{number(result.effectiveDegreesOfFreedom)}</td>
            <td className="num">{k}</td>
            <td className="num">
              {withUnit(number(result.expandedUncertainty), result.unit)}
            </td>
          </tr>
        </tbody>
      </table>
      {result.dominant ? (
        <p>
          {[
            m.dominantTaken(
              result.dominant.quantity,
              m.evaluations[result.dominant.distribution],
              number(result.coverageFactor),
            ),
            ...(result.dominant.enlargedQuantities.length > 0
              ? [
                  m.enlargedQuantities(
                    result.dominant.enlargedQuantities.join(", "),
                  ),
                ]
              : []),
          ].join(" ")}
        </p>
      ) : null}
      <p className="muted">{m.budget}</p>
      <table>
        <thead>
          <tr>
            <th>{m.quantity}</th>
            <th>{m.evaluation}</th>
            <th>{m.estimate}</th>
            <th>{m.standardUncertainty}</th>
            <th>{m.sensitivity}</th>
            <th>{m.share}</th>
            <th>{m.degreesOfFreedom}</th>
          </tr>
        </thead>
        <tbody>
          {result.budget.map((line) => (
            <tr key={line.symbol}>
              <td>
                <code>{line.symbol}</code>
                {line.label ? ` ${line.label}` : ""}
              </td>
              <td>{line.evaluation ? m.evaluations[line.evaluation] : "—"}</td>
              <td className="num">{number(line.estimate)}</td>
              <td className="num">{number(line.standardUncertainty)}</td>
              <td className="num">{number(line.sensitivity)}</td>
              <td className="num">{percent(line.share)}</td>
              <td className="num">{number(line.degreesOfFreedom)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted">{m.diagnostics}</p>
      {result.diagnostics.length === 0 ? (
        <p>{m.noDiagnostics}</p>
      ) : (
        <ul>
          {result.diagnostics.map((diagnostic) => (
            <li key={diagnostic.code}>
              {m.diagnosticNames[diagnostic.code]}:{" "}
              {m.diagnosticActions[diagnostic.action]}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ScenarioSection({
  scenario,
  m,
}: {
  scenario: RecordScenario;
  m: MethodValidationRecordMessages;
}) {
  return (
    <section>
      <h3>{scenario.label}</h3>
      <p className="muted">{m.inputs}</p>
      <table>
        <thead>
          <tr>
            <th>{m.name}</th>
            <th>{m.value}</th>
          </tr>
        </thead>
        <tbody>
          {scenario.inputs.map((input) => (
            <tr key={input.name}>
              <td>{input.name}</td>
              <td className="num">{writtenText(input.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {scenario.formulaResults.length > 0 ? (
        <>
          <p className="muted">{m.formulaResults}</p>
          <table>
            <tbody>
              {scenario.formulaResults.map((formula) => (
                <tr key={formula.key}>
                  <th>{formula.label ?? formula.key}</th>
                  <td className="num">
                    {formula.values.map((value) => number(value)).join("; ")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}
      {scenario.results.map((result) => (
        <ResultSection
          key={`${result.modelKey}:${result.row ?? ""}`}
          result={result}
          m={m}
        />
      ))}
      {scenario.fits.length > 0 ? (
        <>
          <p className="muted">{m.fitsHeading}</p>
          {scenario.fits.map((fit) => (
            <FitSection key={fit.title} fit={fit} m={m} />
          ))}
        </>
      ) : null}
    </section>
  );
}

function FitSection({
  fit,
  m,
}: {
  fit: RecordFit;
  m: MethodValidationRecordMessages;
}) {
  return (
    <>
      <h3>
        {fit.title}: <code>{fit.equation}</code>
      </h3>
      <p>
        {m.fitPoints(
          String(fit.points),
          withUnit(number(fit.low), fit.xUnit),
          withUnit(number(fit.high), fit.xUnit),
        )}{" "}
        {fit.uncertainty === "residuals"
          ? m.fitResiduals(
              withUnit(number(fit.residualStandardDeviation), fit.unit),
              fit.degreesOfFreedom ?? "—",
            )
          : fit.refit === null
            ? m.fitStatedTest(
                number(fit.chiSquared),
                fit.degreesOfFreedom ?? "—",
              )
            : m.fitRefitted(
                number(fit.refit.firstChiSquared),
                fit.degreesOfFreedom ?? "—",
                withUnit(number(fit.refit.standardDeviation), fit.unit),
                number(fit.chiSquared),
              )}
        {fit.largestSharedShare === null
          ? null
          : ` ${m.fitShared(fit.largestSharedShare)}`}
      </p>
      <table>
        <thead>
          <tr>
            <th>{m.fitParameter}</th>
            <th>{m.estimate}</th>
            <th>{m.fitStandardUncertainty}</th>
          </tr>
        </thead>
        <tbody>
          {fit.parameters.map((parameter) => (
            <tr key={parameter.symbol}>
              <td>{parameter.symbol}</td>
              <td className="num">{number(parameter.value)}</td>
              <td className="num">{number(parameter.standardUncertainty)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {fit.resultFingerprint ? (
        <p className="muted">
          <code>{fit.resultFingerprint}</code>
        </p>
      ) : null}
    </>
  );
}

function RecordDocument({
  data,
  language,
  m,
  at,
}: {
  data: MethodValidationRecordData;
  language: DocumentTextLanguage;
  m: MethodValidationRecordMessages;
  at: (iso: string) => string;
}) {
  const method = data.method;
  const identity = data.identity;
  const changes = data.changes;
  const lab = data.laboratoryValidation;
  const typeARuns = (data.monteCarlo?.runs ?? []).filter(
    (run) => run.typeA !== null,
  );
  return (
    <html lang={language}>
      <head>
        <meta charSet="utf-8" />
        <title>{`${m.title} · ${method.name} · v${method.version}`}</title>
        <style>{STYLES}</style>
      </head>
      <body>
        <h1>{m.title}</h1>
        <Rows
          rows={[
            [m.laboratory, data.lab.name],
            [m.method, method.name],
            [m.version, String(method.version)],
            [m.status, m.statuses[method.status] ?? method.status],
            [
              m.template,
              method.templateName === null
                ? m.noTemplate
                : `${method.templateName} · v${method.templateVersion ?? "—"}`,
            ],
            [
              m.accredited,
              m.scopeStatement[method.scope.reason](
                at(method.scope.at),
                String(method.scope.lines),
              ),
            ],
            [
              m.basis,
              `${m.bases[data.evidence.kind]} · ${at(data.evidence.compiledAt)}`,
            ],
          ]}
        />
        {method.templateAwaitsValidation ? (
          <p className="note">{m.templateAwaits}</p>
        ) : null}

        <h2>{m.identityTitle}</h2>
        <Rows
          rows={[
            [
              m.applicationRelease,
              identity.applicationRelease ?? m.notRecorded,
            ],
            [
              m.engine,
              `${identity.engineVersion} · ${identity.contractVersion}`,
            ],
            [m.moduleSha256, <code key="sha">{identity.moduleSha256}</code>],
            [
              m.methodFingerprint,
              <code key="fp">{identity.methodFingerprint}</code>,
            ],
            [
              m.publicationFingerprint,
              identity.publicationFingerprint === null ? (
                m.notRecorded
              ) : (
                <code key="pf">{identity.publicationFingerprint}</code>
              ),
            ],
          ]}
        />
        <p>{m.verify}</p>

        <h2>{m.procedureTitle}</h2>
        {m.procedure.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}

        <h2>{m.measuresTitle}</h2>
        {data.models.map((model) => (
          <ModelSection key={model.key} model={model} m={m} />
        ))}
        {data.formulas.length > 0 ? (
          <section>
            <h3>{m.formulasTitle}</h3>
            <table>
              <thead>
                <tr>
                  <th>{m.name}</th>
                  <th>{m.expression}</th>
                  <th>{m.unit}</th>
                </tr>
              </thead>
              <tbody>
                {data.formulas.map((formula) => (
                  <tr key={formula.key}>
                    <td>{formula.label ?? formula.key}</td>
                    <td>
                      <code>{formula.expression}</code>
                    </td>
                    <td>{formula.unit ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data.coverage !== null || data.models.length === 0 ? (
              <p>
                {m.coverage}: {coverageText(data.coverage, m)}
              </p>
            ) : null}
          </section>
        ) : null}
        <h3>{m.decisionRuleTitle}</h3>
        {data.decisionRule === null ? (
          <p>{m.noDecisionRule}</p>
        ) : (
          <Rows
            rows={[
              [
                m.decisionRuleTitle,
                [
                  m.decisionRules[data.decisionRule.kind] ??
                    data.decisionRule.kind,
                  data.decisionRule.guardBandMultiplier === null
                    ? null
                    : m.guardBand(
                        number(data.decisionRule.guardBandMultiplier),
                      ),
                  data.decisionRule.conformanceProbabilityOnCertificate
                    ? m.conformanceOnCertificate
                    : null,
                ]
                  .filter((part) => part !== null)
                  .join("; "),
              ],
              [m.specification, data.decisionRule.specification],
            ]}
          />
        )}

        <h2>{m.scenariosTitle}</h2>
        <p className="muted">{m.digitsNote}</p>
        {data.scenarios.map((scenario) => (
          <ScenarioSection key={scenario.key} scenario={scenario} m={m} />
        ))}

        <h2>{m.monteCarloTitle}</h2>
        {data.linkedModels.length > 0 ? (
          <p>{m.linkedMonteCarlo(data.linkedModels.join(", "))}</p>
        ) : null}
        {data.monteCarlo === null ? (
          <p>{m.noMonteCarlo}</p>
        ) : (
          <>
            <p>
              {m.monteCarloRanBy(
                m.verdicts[data.monteCarlo.verdict] ?? data.monteCarlo.verdict,
                data.monteCarlo.ranBy,
                at(data.monteCarlo.ranAt),
              )}
            </p>
            <table>
              <thead>
                <tr>
                  <th>{m.scenario}</th>
                  <th>{m.model}</th>
                  <th>{m.outcome}</th>
                  <th>{m.gumInterval}</th>
                  <th>{m.monteCarloInterval}</th>
                  <th>{m.endpointsHeading}</th>
                  <th>{m.toleranceHeading}</th>
                  <th>{m.trials}</th>
                </tr>
              </thead>
              <tbody>
                {data.monteCarlo.runs.map((run) => (
                  <tr
                    key={`${run.scenarioLabel}:${run.modelLabel}:${run.row ?? ""}`}
                  >
                    <td>{run.scenarioLabel}</td>
                    <td>{runPoint(run, m)}</td>
                    <td>{m.verdicts[run.outcome] ?? run.outcome}</td>
                    <td className="num">
                      {run.gumLow === null
                        ? "—"
                        : withUnit(
                            `[${number(run.gumLow)}; ${number(run.gumHigh)}]`,
                            run.unit,
                          )}
                    </td>
                    <td className="num">
                      {run.monteCarloLow === null
                        ? "—"
                        : withUnit(
                            `[${number(run.monteCarloLow)}; ${number(run.monteCarloHigh)}]`,
                            run.unit,
                          )}
                    </td>
                    <td>
                      {run.low === null || run.high === null ? (
                        "—"
                      ) : (
                        <>
                          {endpointLine("low", run.low, run.unit, m)}
                          <br />
                          {endpointLine("high", run.high, run.unit, m)}
                        </>
                      )}
                    </td>
                    <td className="num">
                      {run.delta === null
                        ? "—"
                        : withUnit(number(run.delta), run.unit)}
                      {run.deltaBasis === null ? null : (
                        <>
                          <br />
                          <span className="muted">
                            {m.deltaBasis[run.deltaBasis]}
                          </span>
                        </>
                      )}
                    </td>
                    <td className="num">
                      {number(run.trials)}
                      {run.trialCap === null ? null : (
                        <>
                          <br />
                          <span className="muted">
                            {m.trialCap(number(run.trialCap))}
                          </span>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {typeARuns.map((run) => (
              <p
                key={`type-a:${run.scenarioLabel}:${run.modelLabel}:${run.row ?? ""}`}
              >
                {m.typeAExplained(
                  `${run.scenarioLabel}, ${runPoint(run, m)}`,
                  (run.typeA?.quantities ?? [])
                    .map((quantity) =>
                      m.typeAQuantity(
                        quantity.symbol,
                        quantity.readings,
                        quantity.degreesOfFreedom,
                        quantity.series,
                      ),
                    )
                    .join(", "),
                  m.verdicts[run.typeA?.asNormal ?? ""] ??
                    run.typeA?.asNormal ??
                    "",
                )}
              </p>
            ))}
            {typeARuns.length > 0 ? (
              <>
                <p>{m.typeAReading}</p>
                <p>
                  {data.monteCarlo.confirmation?.finding === "optimisticTypeA"
                    ? m.typeAConfirmed(
                        data.monteCarlo.confirmation.by,
                        at(data.monteCarlo.confirmation.at),
                      )
                    : m.typeAUnconfirmed}
                </p>
              </>
            ) : null}
            {data.monteCarlo.verdict === "optimistic" &&
            data.monteCarlo.confirmation?.finding !== "optimisticTypeA" ? (
              <p>
                {data.monteCarlo.confirmation?.finding === "optimistic"
                  ? m.optimisticConfirmed(
                      data.monteCarlo.confirmation.by,
                      at(data.monteCarlo.confirmation.at),
                    )
                  : m.optimisticUnconfirmed}
              </p>
            ) : null}
          </>
        )}

        <h2>{m.changesTitle}</h2>
        {changes.kind === "first" ? <p>{m.firstVersion}</p> : null}
        {changes.kind === "parent_unavailable" ? (
          <p>{m.parentUnavailable(String(changes.previousVersion ?? "—"))}</p>
        ) : null}
        {changes.kind === "compared" ? (
          <>
            <p>{m.comparedWith(String(changes.previousVersion))}</p>
            {changes.sameDefinition ? <p>{m.sameDefinition}</p> : null}
            {changes.changes.length === 0 ? (
              <p>{m.noChange}</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>{m.scenario}</th>
                    <th>{m.model}</th>
                    <th>{m.quantity}</th>
                    <th>{m.before}</th>
                    <th>{m.after}</th>
                  </tr>
                </thead>
                <tbody>
                  {changes.changes.map((change) => (
                    <tr
                      key={`${change.scenarioLabel}:${change.modelLabel}:${change.row ?? ""}:${change.quantity}`}
                    >
                      <td>{change.scenarioLabel}</td>
                      <td>
                        {change.row === null
                          ? change.modelLabel
                          : `${change.modelLabel} · ${m.point(change.row + 1)}`}
                      </td>
                      <td>{m.changedQuantities[change.quantity]}</td>
                      <td className="num">{number(change.before)}</td>
                      <td className="num">{number(change.after)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {changes.unevaluated.map((entry) => (
              <p key={entry.scenarioLabel}>
                {m.unevaluated(entry.scenarioLabel, entry.reason)}
              </p>
            ))}
          </>
        ) : null}

        <h2>{m.transitionsTitle}</h2>
        <table>
          <thead>
            <tr>
              <th>{m.action}</th>
              <th>{m.person}</th>
              <th>{m.date}</th>
            </tr>
          </thead>
          <tbody>
            {data.transitions.map((transition) => (
              <tr key={`${transition.action}:${transition.at}`}>
                <td>{m.actions[transition.action] ?? transition.action}</td>
                <td>{transition.by}</td>
                <td>{at(transition.at)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <h2>{m.laboratoryTitle}</h2>
        {lab === null ? (
          <p className="note">{m.laboratoryMissing}</p>
        ) : (
          <>
            <Rows
              rows={[
                [m.intendedUse, lab.intendedUse],
                [m.requirements, lab.requirements],
                [m.reference, lab.reference],
              ]}
            />
            <p className="muted">{m.comparisons}</p>
            <table>
              <thead>
                <tr>
                  <th>{m.scenario}</th>
                  <th>{m.result}</th>
                  <th>{m.value}</th>
                  <th>{m.referenceValue}</th>
                  <th>{m.difference}</th>
                  <th>{m.normalizedError}</th>
                  <th>{m.agrees}</th>
                </tr>
              </thead>
              <tbody>
                {lab.comparisons.map((comparison) => (
                  <tr
                    key={`${comparison.scenarioLabel}:${comparison.resultLabel}:${comparison.row ?? ""}`}
                  >
                    <td>{comparison.scenarioLabel}</td>
                    <td>
                      {comparison.row === null
                        ? comparison.resultLabel
                        : `${comparison.resultLabel} · ${m.point(comparison.row + 1)}`}
                    </td>
                    <td className="num">
                      {withUnit(
                        comparison.expandedUncertainty === null
                          ? number(comparison.value)
                          : `${number(comparison.value)} ± ${number(comparison.expandedUncertainty)}`,
                        comparison.unit,
                      )}
                    </td>
                    <td className="num">
                      {withUnit(
                        comparison.referenceExpandedUncertainty === null
                          ? number(comparison.referenceValue)
                          : `${number(comparison.referenceValue)} ± ${number(comparison.referenceExpandedUncertainty)}`,
                        comparison.unit,
                      )}
                    </td>
                    <td className="num">
                      {withUnit(number(comparison.difference), comparison.unit)}
                    </td>
                    <td className="num">
                      {number(comparison.normalizedError)}
                    </td>
                    <td>
                      {comparison.agrees === null
                        ? "—"
                        : comparison.agrees
                          ? m.yes
                          : m.no}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Rows rows={[[m.statement, lab.statement]]} />
            <p>{m.recordedBy(lab.recordedBy, at(lab.recordedAt))}</p>
          </>
        )}
        <p className="muted">{m.footer(String(method.version))}</p>
      </body>
    </html>
  );
}

export function renderMethodValidationRecordHtml(
  data: MethodValidationRecordData,
  options: { language: DocumentTextLanguage; labCountry?: string | null },
): string {
  const m = METHOD_VALIDATION_RECORD_MESSAGES[options.language];
  return withFormatLocale(
    documentFormatLocale(options.language, options.labCountry),
    () =>
      `<!doctype html>${renderToStaticMarkup(
        <RecordDocument
          data={data}
          language={options.language}
          m={m}
          at={(iso) =>
            formatInstant(iso, "date-time", { timeZone: data.timeZone })
          }
        />,
      )}`,
  );
}
