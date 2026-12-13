import { plural, t } from "@lingui/core/macro";
import { Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "@calibra-facil/ui/toast-facade";
import { Building2Icon, TruckIcon, XIcon, type LucideIcon } from "lucide-react";
import {
  MeasuringInstrumentIcon,
  OnSiteVisitIcon,
} from "@calibra-facil/ui/metrology-icons";
import { Button } from "@calibra-facil/ui/button";
import { Checkbox } from "@calibra-facil/ui/checkbox";
import { Input } from "@calibra-facil/ui/input";
import { Skeleton } from "@calibra-facil/ui/skeleton";
import { Textarea } from "@calibra-facil/ui/textarea";
import { EmptyState } from "@calibra-facil/ui/empty";
import { FormActions } from "@calibra-facil/ui/form-actions";
import { Panel } from "@calibra-facil/ui/instrument-panel";
import { ListFooter, ListPagination } from "@calibra-facil/ui/list-frame";
import { PageHeader } from "@calibra-facil/ui/page-header";
import { PortalPage } from "@/components/portal-page";
import { ListSearchBox } from "@/components/list-search-box";
import {
  QueryErrorAlert,
  RefetchErrorAlert,
} from "@/components/query-error-alert";
import { StatusPill } from "@/components/status-pill";
import { getCalibrationStatus } from "@/lib/calibration-status";
import type { PortalFleetAsset } from "@calibra-facil/contracts/portal-client";
import { fetchExternalJson } from "@/lib/api-fetch";
import { cn } from "@calibra-facil/ui/utils";
import {
  preselectKeyOf,
  usePreselectedAssets,
  useCreateRequests,
  useRequestableAssets,
  useOverdueAssets,
} from "./queries";
import { splitOverdue } from "./overdue";
import {
  EMPTY_ADDRESS_FORM,
  type AddressForm,
} from "@calibra-facil/shared/address";
import {
  getCepDigits,
  mapViaCepResponse,
  mergeViaCepAddress,
  ViaCepResponseSchema,
  viaCepUrl,
} from "@calibra-facil/shared/viacep";

type PortalAsset = PortalFleetAsset;

type DeliveryMethod = "dropoff" | "carrier" | "onsite";

function DeliveryOption({
  active,
  icon: Icon,
  title,
  description,
  onClick,
}: {
  active: boolean;
  icon: LucideIcon;
  title: string;
  description: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "flex flex-col gap-1 rounded-xl border p-3 text-left outline-none transition-[background-color,border-color,box-shadow] focus-visible:ring-2 focus-visible:ring-ring",
        active
          ? "border-primary bg-primary/4 shadow-[inset_0_0_0_1px_var(--color-primary)]"
          : "bg-card hover:bg-accent/48",
      )}
    >
      <Icon
        className={cn(
          "size-5",
          active ? "text-primary" : "text-muted-foreground",
        )}
      />
      <span className="text-sm font-medium">{title}</span>
      <span className="text-muted-foreground text-xs">{description}</span>
    </button>
  );
}

function Field({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={htmlFor} className="text-sm font-medium">
          {label}
        </label>
        {hint ? (
          <span className="text-xs text-muted-foreground">{hint}</span>
        ) : null}
      </div>
      {children}
    </div>
  );
}

/** A numbered step heading of the form ("1 · Instrumentos"). */
function StepTitle({
  step,
  title,
  description,
  action,
}: {
  step: number;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-3">
        <span
          aria-hidden
          className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary tabular-nums"
        >
          {step}
        </span>
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">
            <span className="sr-only">{t`Etapa ${step}:`} </span>
            {title}
          </h2>
          {description ? (
            <p className="text-sm text-muted-foreground text-pretty">
              {description}
            </p>
          ) : null}
        </div>
      </div>
      {action}
    </div>
  );
}

export function NewRequestPage({
  assetIds,
  preselectOverdue = false,
}: {
  assetIds?: Array<number>;
  /** "Solicitar os N vencidos" (Início): start with every overdue instrument selected. */
  preselectOverdue?: boolean;
}) {
  const navigate = useNavigate();

  const [selectedAssets, setSelectedAssets] = useState<Array<PortalAsset>>([]);

  // One-click recall: resolve the deep-linked instruments and seed the
  // selection once per assetIds value. Seeding happens during render (the
  // sanctioned setState-during-render adjustment — no useEffect), so the user
  // can still unselect them afterwards.
  const preselectKey = preselectKeyOf(assetIds);
  const preselectQuery = usePreselectedAssets(assetIds);
  const [seededKey, setSeededKey] = useState<string | null>(null);
  if (preselectKey && seededKey !== preselectKey && preselectQuery.data) {
    setSeededKey(preselectKey);
    const fetched = preselectQuery.data.data;
    setSelectedAssets((current) => {
      const have = new Set(current.map((item) => item.id));
      return [...current, ...fetched.filter((item) => !have.has(item.id))];
    });
  }
  // The same seeding for "Solicitar os N vencidos": every overdue instrument
  // not already at the laboratory (what "Marcar vencidos" adds and the number
  // Início stated), selected once, still removable.
  const overdueQuery = useOverdueAssets();
  const overdueToRequest = overdueQuery.data
    ? splitOverdue(overdueQuery.data.data).toRequest
    : null;
  const [seededOverdue, setSeededOverdue] = useState(false);
  if (preselectOverdue && !seededOverdue && overdueToRequest) {
    setSeededOverdue(true);
    const fetched = overdueToRequest;
    setSelectedAssets((current) => {
      const have = new Set(current.map((item) => item.id));
      return [...current, ...fetched.filter((item) => !have.has(item.id))];
    });
  }
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [observations, setObservations] = useState("");
  const [requestedDueDate, setRequestedDueDate] = useState("");
  const [deliveryMethod, setDeliveryMethod] =
    useState<DeliveryMethod>("dropoff");
  const [nfNumber, setNfNumber] = useState("");
  const [nfKey, setNfKey] = useState("");
  const [carrier, setCarrier] = useState("");
  const [nfIssuedAt, setNfIssuedAt] = useState("");
  const [preferredVisitDate, setPreferredVisitDate] = useState("");
  const [onsiteAddress, setOnsiteAddress] =
    useState<AddressForm>(EMPTY_ADDRESS_FORM);
  const limit = 20;

  function setAddressField(field: keyof AddressForm, value: string) {
    setOnsiteAddress((current) => ({ ...current, [field]: value }));
  }

  // ViaCEP autofill — best-effort; manual entry still works if it's offline.
  async function lookupCep(rawCep: string) {
    const cep = getCepDigits(rawCep);
    if (cep.length !== 8) return;
    const data = await fetchExternalJson(viaCepUrl(cep), ViaCepResponseSchema);
    // Best-effort: a failed lookup (or an unknown CEP) leaves the address to be
    // filled by hand.
    const resolved = data ? mapViaCepResponse(data) : null;
    if (!resolved) return;
    setOnsiteAddress((current) => mergeViaCepAddress(current, resolved));
  }

  const { data, isLoading, isPlaceholderData, error, refetch, isFetching } =
    useRequestableAssets(page, limit, search);
  // How many "Marcar vencidos" adds: the overdue instruments still with the
  // customer (the ones at the laboratory are never added), across every page.
  const overdueTotal = overdueToRequest?.length ?? 0;

  const selectedIds = useMemo(
    () => new Set(selectedAssets.map((asset) => asset.id)),
    [selectedAssets],
  );
  const nfKeyDigits = nfKey.replace(/\D/g, "");
  const isCarrier = deliveryMethod === "carrier";
  const isOnsite = deliveryMethod === "onsite";
  const nfKeyInvalid =
    isCarrier && nfKeyDigits.length > 0 && nfKeyDigits.length !== 44;
  // Trimmed, non-empty address fields only; blank → server uses the customer's
  // registered address.
  const onsiteAddressPayload = Object.fromEntries(
    Object.entries(onsiteAddress)
      .map(([key, value]) => [key, value.trim()] as const)
      .filter(([, value]) => value.length > 0),
  );
  const hasOnsiteAddress = Object.keys(onsiteAddressPayload).length > 0;

  const createMutation = useCreateRequests({
    onSuccess: (ids) => {
      // A cross-unit selection becomes one request per unit. Land on the detail
      // page for a single request; otherwise go to the list.
      if (ids.length === 1) {
        toast.success(t`Solicitação enviada com sucesso`);
        navigate({
          to: "/requests/$id",
          params: { id: String(ids[0]) },
        });
      } else {
        toast.success(t`${{ count: ids.length }} solicitações enviadas`);
        navigate({ to: "/requests" });
      }
    },
    onError: (mutationError) => {
      toast.error(mutationError.message);
    },
  });

  function submitRequest() {
    createMutation.mutate({
      assetIds: selectedAssets.map((asset) => asset.id),
      observations: observations || undefined,
      requestedDueDate: requestedDueDate
        ? new Date(`${requestedDueDate}T12:00:00`).toISOString()
        : undefined,
      deliveryMethod,
      invoiceRemittanceNumber: isCarrier ? nfNumber || undefined : undefined,
      invoiceRemittanceKey: isCarrier ? nfKeyDigits || undefined : undefined,
      carrierName: isCarrier ? carrier || undefined : undefined,
      invoiceRemittanceIssuedAt:
        isCarrier && nfIssuedAt
          ? new Date(`${nfIssuedAt}T12:00:00`).toISOString()
          : undefined,
      onsiteAddress:
        isOnsite && hasOnsiteAddress ? onsiteAddressPayload : undefined,
      preferredVisitDate:
        isOnsite && preferredVisitDate
          ? new Date(`${preferredVisitDate}T12:00:00`).toISOString()
          : undefined,
    });
  }

  function toggleAsset(asset: PortalAsset) {
    setSelectedAssets((current) =>
      current.some((item) => item.id === asset.id)
        ? current.filter((item) => item.id !== asset.id)
        : [...current, asset],
    );
  }

  function removeAsset(id: number) {
    setSelectedAssets((current) => current.filter((item) => item.id !== id));
  }

  const pageAssets = data?.data ?? [];
  const overdueLeft = (overdueToRequest ?? []).filter(
    (asset) => !selectedIds.has(asset.id),
  ).length;

  // Every overdue instrument still with the customer, not just the ones on
  // this page: the same list Início counted (the API filters by due status).
  function selectAllOverdue() {
    const overdue = overdueQuery.data;
    if (!overdue || !overdueToRequest) return;
    setSelectedAssets((current) => {
      const have = new Set(current.map((item) => item.id));
      return [...current, ...overdueToRequest.filter((a) => !have.has(a.id))];
    });
    if (overdue.pagination.total > overdue.data.length) {
      toast.info(
        t`Marcados os vencidos entre os ${{ count: overdue.data.length }} mais antigos de ${{ total: overdue.pagination.total }}.`,
      );
    }
  }

  const canSubmit =
    selectedAssets.length > 0 && !nfKeyInvalid && !createMutation.isPending;

  return (
    <PortalPage>
      <PageHeader
        back={{ label: t`Solicitações`, render: <Link to="/requests" /> }}
        title={t`Nova solicitação`}
        description={t`Escolha os instrumentos, diga como vai enviá-los e o laboratório recebe o pedido.`}
      />

      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (canSubmit) submitRequest();
        }}
        className="flex flex-col"
      >
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(340px,0.8fr)] lg:items-start">
          {/* Step 1 — pick equipment */}
          <Panel className="flex flex-col gap-4 p-5">
            <StepTitle
              step={1}
              title={t`Instrumentos`}
              description={t`Marque os que vão para calibração. A seleção continua ao buscar ou trocar de página.`}
              action={
                overdueLeft > 0 ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={selectAllOverdue}
                  >
                    {overdueTotal === 1
                      ? t`Marcar o vencido`
                      : t`Marcar os ${overdueTotal} vencidos`}
                  </Button>
                ) : null
              }
            />

            {/* The typed text lives in the box: a keystroke re-renders only it,
                not the whole form. */}
            <ListSearchBox
              committed={search}
              onCommit={(value) => {
                setSearch(value);
                setPage(1);
              }}
              placeholder={t`Buscar por nome, tag ou nº de série…`}
              className="sm:w-full"
            />

            {error && data ? (
              <RefetchErrorAlert
                onRetry={() => void refetch()}
                retrying={isFetching}
              />
            ) : null}

            {isLoading ? (
              <div
                role="status"
                aria-label={t`Carregando instrumentos`}
                className="flex flex-col gap-2"
              >
                {[0, 1, 2, 3].map((key) => (
                  <Skeleton key={key} className="h-16 w-full rounded-xl" />
                ))}
              </div>
            ) : error && !data ? (
              <QueryErrorAlert
                title={t`Não foi possível carregar os instrumentos`}
                onRetry={() => void refetch()}
                retrying={isFetching}
              />
            ) : pageAssets.length === 0 ? (
              <div className="rounded-xl border bg-card">
                <EmptyState
                  size="sm"
                  icon={MeasuringInstrumentIcon}
                  title={search ? t`Nenhum resultado` : t`Nenhum instrumento`}
                  description={
                    search
                      ? t`Nenhum instrumento combina com a busca.`
                      : t`O laboratório ainda não cadastrou instrumentos para a sua empresa.`
                  }
                />
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <ul
                  aria-label={t`Instrumentos`}
                  aria-busy={isPlaceholderData || undefined}
                  className={cn(
                    "flex flex-col gap-2 transition-opacity",
                    isPlaceholderData && "opacity-60",
                  )}
                >
                  {pageAssets.map((asset) => {
                    const selected = selectedIds.has(asset.id);
                    const status = getCalibrationStatus(
                      asset.nextCalibrationDate,
                    );
                    return (
                      <li key={asset.id}>
                        <button
                          type="button"
                          aria-pressed={selected}
                          onClick={() => toggleAsset(asset)}
                          className={cn(
                            "flex w-full items-start gap-3 rounded-xl border p-3 text-left outline-none transition-[background-color,border-color,box-shadow] focus-visible:ring-2 focus-visible:ring-ring",
                            selected
                              ? "border-primary bg-primary/4 shadow-[inset_0_0_0_1px_var(--color-primary)]"
                              : "bg-card hover:bg-accent/48",
                          )}
                        >
                          <Checkbox
                            checked={selected}
                            tabIndex={-1}
                            aria-hidden
                            className="pointer-events-none mt-0.5"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="line-clamp-2 text-sm font-medium">
                              {asset.name}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              <span className="font-mono">{asset.tag}</span>
                              {" · "}
                              {asset.assetTypeName}
                              {asset.manufacturer
                                ? ` · ${asset.manufacturer}`
                                : ""}
                            </p>
                            {asset.inLab ? (
                              // An open calibration or order: asking again
                              // would duplicate it ("Marcar vencidos" skips it).
                              <p className="text-xs text-muted-foreground">{t`Já está no laboratório`}</p>
                            ) : null}
                          </div>
                          <StatusPill tone={status.tone} className="mt-0.5">
                            {status.label}
                          </StatusPill>
                        </button>
                      </li>
                    );
                  })}
                </ul>

                {data && data.pagination.totalPages > 1 ? (
                  <ListFooter className="px-0.5">
                    <ListPagination
                      page={page}
                      pageSize={limit}
                      total={data.pagination.total}
                      onPageChange={setPage}
                      itemLabel={t`instrumentos`}
                      label={t`Paginação de instrumentos`}
                    />
                  </ListFooter>
                ) : null}
              </div>
            )}
          </Panel>

          {/* Steps 2 and 3 — shipping and details, next to the selection */}
          <div className="flex flex-col gap-6 lg:sticky lg:top-20">
            <Panel aria-labelledby="selected-title" className="overflow-hidden">
              <div className="flex items-center justify-between gap-2 px-5 pt-4 pb-3">
                <h2
                  id="selected-title"
                  className="text-sm font-semibold"
                >{t`Selecionados`}</h2>
                <span
                  className={cn(
                    "rounded-md px-1.5 text-xs leading-5 font-medium tabular-nums",
                    selectedAssets.length > 0
                      ? "bg-primary/10 text-primary"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  {selectedAssets.length}
                </span>
              </div>

              {selectedAssets.length > 0 ? (
                <ul className="max-h-48 divide-y overflow-y-auto border-t">
                  {selectedAssets.map((asset) => (
                    <li
                      key={asset.id}
                      className="flex items-center gap-2 py-1.5 pr-2 pl-5 text-sm"
                    >
                      <span className="min-w-0 flex-1 truncate">
                        {asset.name}{" "}
                        <span className="font-mono text-xs text-muted-foreground">
                          {asset.tag}
                        </span>
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label={t`Remover ${{ name: asset.name }}`}
                        onClick={() => removeAsset(asset.id)}
                      >
                        <XIcon />
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="border-t px-5 py-3 text-sm text-muted-foreground text-pretty">{t`Nenhum instrumento marcado ainda.`}</p>
              )}
            </Panel>

            <Panel className="flex flex-col gap-4 p-5">
              <StepTitle step={2} title={t`Como vai enviar?`} />

              <div
                role="group"
                aria-label={t`Forma de envio`}
                className="grid grid-cols-1 gap-2 sm:grid-cols-3"
              >
                <DeliveryOption
                  active={deliveryMethod === "dropoff"}
                  icon={Building2Icon}
                  title={t`Levar ao laboratório`}
                  description={t`Entrega no balcão`}
                  onClick={() => setDeliveryMethod("dropoff")}
                />
                <DeliveryOption
                  active={isCarrier}
                  icon={TruckIcon}
                  title={t`Transportadora`}
                  description={t`Envio com nota fiscal`}
                  onClick={() => setDeliveryMethod("carrier")}
                />
                <DeliveryOption
                  active={isOnsite}
                  icon={OnSiteVisitIcon}
                  title={t`No local`}
                  description={t`O técnico vai até você`}
                  onClick={() => setDeliveryMethod("onsite")}
                />
              </div>

              {isCarrier ? (
                <fieldset className="flex flex-col gap-3 rounded-xl border bg-muted/40 p-3">
                  <legend className="sr-only">{t`Nota fiscal de remessa para conserto`}</legend>
                  <p className="text-xs font-medium text-muted-foreground">{t`Nota fiscal de remessa para conserto`}</p>

                  <Field label={t`Número da nota`} htmlFor="nf-number">
                    <Input
                      id="nf-number"
                      inputMode="numeric"
                      placeholder={t`Ex.: 12345`}
                      value={nfNumber}
                      onChange={(event) => setNfNumber(event.target.value)}
                      className="font-mono"
                    />
                  </Field>

                  <Field
                    label={t`Chave de acesso`}
                    htmlFor="nf-key"
                    hint={
                      nfKeyDigits.length > 0 ? (
                        <span
                          className={cn(
                            "tabular-nums",
                            nfKeyInvalid && "text-destructive-foreground",
                          )}
                        >
                          {nfKeyDigits.length}/44
                        </span>
                      ) : (
                        t`44 dígitos`
                      )
                    }
                  >
                    <Input
                      id="nf-key"
                      inputMode="numeric"
                      placeholder={t`Chave de acesso da NF-e`}
                      value={nfKey}
                      onChange={(event) => setNfKey(event.target.value)}
                      aria-invalid={nfKeyInvalid}
                      aria-describedby={
                        nfKeyInvalid ? "nf-key-error" : undefined
                      }
                      className="font-mono"
                    />
                    {nfKeyInvalid ? (
                      <p
                        id="nf-key-error"
                        className="text-xs text-destructive-foreground"
                      >{t`A chave de acesso deve ter 44 dígitos.`}</p>
                    ) : null}
                  </Field>

                  <div className="grid grid-cols-2 gap-3">
                    <Field
                      label={t`Transportadora`}
                      htmlFor="nf-carrier"
                      hint={t`opcional`}
                    >
                      <Input
                        id="nf-carrier"
                        value={carrier}
                        onChange={(event) => setCarrier(event.target.value)}
                      />
                    </Field>
                    <Field label={t`Data de emissão`} htmlFor="nf-issued">
                      <Input
                        id="nf-issued"
                        type="date"
                        value={nfIssuedAt}
                        onChange={(event) => setNfIssuedAt(event.target.value)}
                      />
                    </Field>
                  </div>
                </fieldset>
              ) : null}

              {isOnsite ? (
                <fieldset className="flex flex-col gap-3 rounded-xl border bg-muted/40 p-3">
                  <legend className="sr-only">{t`Visita técnica no local`}</legend>
                  <p className="text-xs font-medium text-muted-foreground">{t`Visita técnica no local`}</p>

                  <Field
                    label={t`Data preferida`}
                    htmlFor="visit-date"
                    hint={t`opcional: o laboratório confirma`}
                  >
                    <Input
                      id="visit-date"
                      type="date"
                      value={preferredVisitDate}
                      onChange={(event) =>
                        setPreferredVisitDate(event.target.value)
                      }
                    />
                  </Field>

                  <Field
                    label={t`Endereço da visita`}
                    hint={t`em branco: o endereço cadastrado`}
                  >
                    <div className="flex flex-col gap-3">
                      <div className="grid grid-cols-2 gap-3">
                        <Input
                          aria-label="CEP"
                          inputMode="numeric"
                          placeholder="CEP"
                          value={onsiteAddress.cep}
                          onChange={(event) =>
                            setAddressField("cep", event.target.value)
                          }
                          onBlur={(event) => void lookupCep(event.target.value)}
                          className="font-mono"
                        />
                        <Input
                          aria-label={t`Número`}
                          placeholder={t`Número`}
                          value={onsiteAddress.number}
                          onChange={(event) =>
                            setAddressField("number", event.target.value)
                          }
                        />
                      </div>
                      <Input
                        aria-label={t`Logradouro`}
                        placeholder={t`Logradouro (rua, avenida…)`}
                        value={onsiteAddress.street}
                        onChange={(event) =>
                          setAddressField("street", event.target.value)
                        }
                      />
                      <Input
                        aria-label={t`Complemento`}
                        placeholder={t`Complemento (opcional)`}
                        value={onsiteAddress.complement}
                        onChange={(event) =>
                          setAddressField("complement", event.target.value)
                        }
                      />
                      <div className="grid grid-cols-[1fr_1fr_auto] gap-3">
                        <Input
                          aria-label={t`Bairro`}
                          placeholder={t`Bairro`}
                          value={onsiteAddress.neighbourhood}
                          onChange={(event) =>
                            setAddressField("neighbourhood", event.target.value)
                          }
                        />
                        <Input
                          aria-label={t`Cidade`}
                          placeholder={t`Cidade`}
                          value={onsiteAddress.city}
                          onChange={(event) =>
                            setAddressField("city", event.target.value)
                          }
                        />
                        <Input
                          aria-label="UF"
                          placeholder="UF"
                          maxLength={2}
                          value={onsiteAddress.state}
                          onChange={(event) =>
                            setAddressField(
                              "state",
                              event.target.value.toUpperCase(),
                            )
                          }
                          className="w-16 uppercase"
                        />
                      </div>
                    </div>
                  </Field>
                </fieldset>
              ) : null}
            </Panel>

            <Panel className="flex flex-col gap-4 p-5">
              <StepTitle step={3} title={t`Detalhes`} />
              <Field
                label={t`Prazo desejado`}
                htmlFor="due-date"
                hint={t`opcional`}
              >
                <Input
                  id="due-date"
                  type="date"
                  value={requestedDueDate}
                  onChange={(event) => setRequestedDueDate(event.target.value)}
                />
              </Field>
              <Field
                label={t`Observações`}
                htmlFor="observations"
                hint={t`opcional`}
              >
                <Textarea
                  id="observations"
                  value={observations}
                  onChange={(event) => setObservations(event.target.value)}
                  placeholder={t`Requisitos, condições do instrumento ou o que o laboratório precisa saber.`}
                />
              </Field>
            </Panel>
          </div>
        </div>

        <FormActions
          onCancel={() => void navigate({ to: "/requests" })}
          submitLabel={
            selectedAssets.length > 0
              ? t`Enviar solicitação (${{ count: selectedAssets.length }})`
              : t`Enviar solicitação`
          }
          pending={createMutation.isPending}
          submitDisabled={!canSubmit && !createMutation.isPending}
          status={
            selectedAssets.length > 0
              ? plural(
                  { count: selectedAssets.length },
                  {
                    0: "0 instrumentos selecionados",
                    one: "# instrumento selecionado",
                    other: "# instrumentos selecionados",
                  },
                )
              : t`Marque ao menos um instrumento`
          }
          className="mt-6"
        />
      </form>
    </PortalPage>
  );
}
