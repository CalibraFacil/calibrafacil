import { z } from "zod";
import {
  appInfoSchema,
  desktopAuthFetchRequestSchema,
  desktopAuthFetchResponseSchema,
  desktopNotificationsPublishSchema,
  desktopSecretNameSchema,
  desktopSecretStatusSchema,
  desktopSettingsPatchSchema,
  desktopSettingsSchema,
  desktopUpdateStateSchema,
  localEnvironmentBootstrapSchema,
  localPartitionActivationRequestSchema,
  localPartitionActivationResultSchema,
  syncActionResultSchema,
  syncStateSchema,
  syncStatusSnapshotSchema,
  syncTriggerSchema,
} from "./desktop";
import { nullableString } from "./common";

type ArgsSchema = z.ZodType<readonly unknown[]>;

interface InvokeRow<Args extends ArgsSchema, Response extends z.ZodType> {
  readonly kind: "invoke";
  readonly channel: string;
  readonly args: Args;
  readonly response: Response;
}

interface OptionalInvokeRow<
  Args extends ArgsSchema,
  Response extends z.ZodType,
> extends InvokeRow<Args, Response> {
  readonly optional: true;
}

interface EventRow<Payload extends z.ZodType> {
  readonly kind: "event";
  readonly channel: string;
  readonly payload: Payload;
}

interface InvokeOptions<Args extends ArgsSchema, Response extends z.ZodType> {
  channel: string;
  args: Args;
  response: Response;
}

function invoke<Args extends ArgsSchema, Response extends z.ZodType>(
  row: InvokeOptions<Args, Response>,
): InvokeRow<Args, Response> {
  return { kind: "invoke", ...row };
}

function optionalInvoke<Args extends ArgsSchema, Response extends z.ZodType>(
  row: InvokeOptions<Args, Response>,
): OptionalInvokeRow<Args, Response> {
  return { kind: "invoke", ...row, optional: true };
}

function event<Payload extends z.ZodType>(row: {
  channel: string;
  payload: Payload;
}): EventRow<Payload> {
  return { kind: "event", ...row };
}

const noArgs = z.tuple([]);

export const desktopBridge = {
  authFetch: invoke({
    channel: "calibra:auth:fetch",
    args: z.tuple([desktopAuthFetchRequestSchema]),
    response: desktopAuthFetchResponseSchema,
  }),
  getAppInfo: invoke({
    channel: "calibra:app-info",
    args: noArgs,
    response: appInfoSchema,
  }),
  getLocalEnvironmentBootstrap: invoke({
    channel: "calibra:local-environment-bootstrap",
    args: noArgs,
    response: localEnvironmentBootstrapSchema.nullable(),
  }),
  getSettings: invoke({
    channel: "calibra:settings:get",
    args: noArgs,
    response: desktopSettingsSchema,
  }),
  setSettings: invoke({
    channel: "calibra:settings:set",
    args: z.tuple([desktopSettingsPatchSchema]),
    response: desktopSettingsSchema,
  }),
  getSecretStatuses: invoke({
    channel: "calibra:secrets:status",
    args: noArgs,
    response: z.array(desktopSecretStatusSchema),
  }),
  deleteSecret: invoke({
    channel: "calibra:secrets:delete",
    args: z.tuple([desktopSecretNameSchema]),
    response: desktopSecretStatusSchema,
  }),
  getSyncState: invoke({
    channel: "calibra:sync:state",
    args: noArgs,
    response: syncStateSchema,
  }),
  getSyncStatus: invoke({
    channel: "calibra:sync:status",
    args: noArgs,
    response: syncStatusSnapshotSchema,
  }),
  onSyncStatus: event({
    channel: "calibra:sync:status-changed",
    payload: syncStatusSnapshotSchema,
  }),
  startSync: invoke({
    channel: "calibra:sync:start",
    args: noArgs,
    response: syncActionResultSchema,
  }),
  pauseSync: invoke({
    channel: "calibra:sync:pause",
    args: noArgs,
    response: syncActionResultSchema,
  }),
  resumeSync: invoke({
    channel: "calibra:sync:resume",
    args: noArgs,
    response: syncActionResultSchema,
  }),
  retrySync: invoke({
    channel: "calibra:sync:retry",
    args: noArgs,
    response: syncActionResultSchema,
  }),
  wakeSync: invoke({
    channel: "calibra:sync:wake",
    args: z.tuple([syncTriggerSchema]),
    response: syncActionResultSchema,
  }),
  onDeepLink: event({
    channel: "calibra:deep-link:requested",
    payload: z
      .string()
      .refine(
        (path) => path.startsWith("/"),
        "Deep-link events carry an in-app route path.",
      ),
  }),
  notifyDeepLinkReady: invoke({
    channel: "calibra:deep-link:ready",
    args: noArgs,
    response: z.boolean(),
  }),
  publishNotifications: invoke({
    channel: "calibra:notifications:publish",
    args: z.tuple([desktopNotificationsPublishSchema]),
    response: z.boolean(),
  }),
  onHistoryCommand: event({
    channel: "calibra:history:command",
    payload: z.string().min(1),
  }),
  activateLocalPartition: invoke({
    channel: "calibra:local-partition:activate",
    args: z.tuple([localPartitionActivationRequestSchema]),
    response: localPartitionActivationResultSchema,
  }),
  forgetOfflineAccess: optionalInvoke({
    channel: "calibra:local-partition:forget",
    args: noArgs,
    response: z.boolean(),
  }),
  pickFile: invoke({
    channel: "calibra:dialog:pick-file",
    args: noArgs,
    response: nullableString,
  }),
  pickFolder: invoke({
    channel: "calibra:dialog:pick-folder",
    args: noArgs,
    response: nullableString,
  }),
  saveFile: invoke({
    channel: "calibra:dialog:save-file",
    args: noArgs,
    response: nullableString,
  }),
  openExternal: invoke({
    channel: "calibra:shell:open-external",
    args: z.tuple([z.string().min(1)]),
    response: z.boolean(),
  }),
  exportSupportBundle: invoke({
    channel: "calibra:support:export-bundle",
    args: noArgs,
    response: nullableString,
  }),
  getUpdateState: invoke({
    channel: "calibra:update:state",
    args: noArgs,
    response: desktopUpdateStateSchema,
  }),
  onUpdateState: event({
    channel: "calibra:update:state-changed",
    payload: desktopUpdateStateSchema,
  }),
  checkForUpdate: invoke({
    channel: "calibra:update:check",
    args: noArgs,
    response: desktopUpdateStateSchema,
  }),
  downloadUpdate: invoke({
    channel: "calibra:update:download",
    args: noArgs,
    response: desktopUpdateStateSchema,
  }),
  installUpdate: invoke({
    channel: "calibra:update:install",
    args: noArgs,
    response: desktopUpdateStateSchema,
  }),
};

type Bridge = typeof desktopBridge;

export type DesktopBridgeMethod = keyof Bridge;

export type DesktopBridgeInvokeMethod = {
  [K in DesktopBridgeMethod]: Bridge[K] extends { kind: "invoke" } ? K : never;
}[DesktopBridgeMethod];

export type DesktopBridgeEventMethod = Exclude<
  DesktopBridgeMethod,
  DesktopBridgeInvokeMethod
>;

type OptionalMethod = {
  [K in DesktopBridgeMethod]: Bridge[K] extends { optional: true } ? K : never;
}[DesktopBridgeMethod];

type BridgeMember<Row> =
  Row extends InvokeRow<infer Args, infer Response>
    ? (...args: z.output<Args>) => Promise<z.output<Response>>
    : Row extends EventRow<infer Payload>
      ? (listener: (payload: z.output<Payload>) => void) => () => void
      : never;

export type CalibraBridge = {
  [K in Exclude<DesktopBridgeMethod, OptionalMethod>]: BridgeMember<Bridge[K]>;
} & {
  [K in OptionalMethod]?: BridgeMember<Bridge[K]>;
};

export type DesktopInvokeHandlers = {
  [K in DesktopBridgeInvokeMethod]: Bridge[K] extends InvokeRow<
    infer Args,
    infer Response
  >
    ? (
        ...args: z.output<Args>
      ) => z.output<Response> | Promise<z.output<Response>>
    : never;
};

export type DesktopBridgeEventPayloads = {
  [K in DesktopBridgeEventMethod]: Bridge[K] extends EventRow<infer Payload>
    ? z.output<Payload>
    : never;
};

export function isDesktopBridgeMethod(key: string): key is DesktopBridgeMethod {
  return Object.hasOwn(desktopBridge, key);
}

export const desktopBridgeMethods: readonly DesktopBridgeMethod[] = Object.keys(
  desktopBridge,
).filter(isDesktopBridgeMethod);

export const desktopBridgeInvokeMethods: readonly DesktopBridgeInvokeMethod[] =
  desktopBridgeMethods.filter(
    (method): method is DesktopBridgeInvokeMethod =>
      desktopBridge[method].kind === "invoke",
  );

export const desktopBridgeEventMethods: readonly DesktopBridgeEventMethod[] =
  desktopBridgeMethods.filter(
    (method): method is DesktopBridgeEventMethod =>
      desktopBridge[method].kind === "event",
  );
