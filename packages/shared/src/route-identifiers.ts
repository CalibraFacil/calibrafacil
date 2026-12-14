import { slugify } from "./text";

export function slugifyRouteIdentifier(value: string): string {
  return slugify(value) || "item";
}

export function methodRouteId(method: {
  name: string;
  version: number;
}): string {
  return `${slugifyRouteIdentifier(method.name)}-v${method.version}`;
}

export function standardRouteId(standard: {
  id: string | number;
  name: string;
}): string {
  return `${slugifyRouteIdentifier(standard.name)}-${standard.id}`;
}

export function assetRouteId(asset: { tag: string }): string {
  return slugifyRouteIdentifier(asset.tag);
}

export function clientRouteId(client: {
  name: string;
  taxId?: string | null;
}): string {
  return slugifyRouteIdentifier(client.taxId || client.name);
}

export function serviceRouteId(service: { name: string }): string {
  return slugifyRouteIdentifier(service.name);
}

export function parseNumericRouteIdentifier(identifier: string): number | null {
  if (!/^\d+$/.test(identifier)) return null;
  const value = Number(identifier);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

const RECORD_PUBLIC_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isRecordPublicId(identifier: string): boolean {
  return RECORD_PUBLIC_ID_PATTERN.test(identifier);
}
