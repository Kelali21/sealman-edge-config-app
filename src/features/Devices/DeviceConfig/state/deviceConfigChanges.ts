import type { DeviceConfigChange, LanInterfaceName } from "@/api/edgeConfig/deviceConfigState";

/** Server marked (saved but not yet applied) change. Same tokens for every tab. */
export const CHANGED_FIELD_CLASS =
  "border-yellow-400 bg-yellow-50 ring-1 ring-yellow-300/70 focus-visible:ring-yellow-500";
export const CHANGED_ROW_CLASS = "border-l-2 border-l-yellow-400 bg-yellow-50/60";
export const CHANGED_CARD_CLASS = "border-yellow-400 bg-yellow-50/40";

/** Local, not yet saved edit. Deliberately different from the yellow "saved, not applied" marks. */
export const DIRTY_FIELD_CLASS = "border-dashed border-blue-400";

function pathSegments(change: DeviceConfigChange) {
  return change.path.split(".");
}

/** The input a change belongs to. Falls back to the last path segment of a deep path ("rules.0.srcPort"). */
export function getChangedField(change: DeviceConfigChange): string | null {
  if (change.field) return change.field;
  const segments = pathSegments(change);
  return segments.length >= 3 ? segments[segments.length - 1] : null;
}

export interface RowChanges {
  /** A whole new row (change "added" without a field). */
  isNewRow: boolean;
  fields: Map<string, DeviceConfigChange>;
}

/**
 * Changes that belong to one displayed row of a rule list. Rows are matched by their rule name (row_key) so the
 * marks stay correct while the user has the list in a different order/length than the saved one; the saved
 * row_index is only used when the server gave no key.
 */
export function getRowChanges(changes: DeviceConfigChange[], rowIndex: number, rowKey: string | undefined): RowChanges {
  const result: RowChanges = { isNewRow: false, fields: new Map() };
  for (const change of changes) {
    if (change.change === "removed") continue;
    const matches = change.row_key != null ? change.row_key === rowKey : change.row_index === rowIndex;
    if (!matches) continue;
    const field = getChangedField(change);
    if (field === null) {
      if (change.change === "added") result.isNewRow = true;
    } else {
      result.fields.set(field, change);
    }
  }
  return result;
}

export interface RemovedRows {
  count: number;
  names: string[];
}

/** Rules that exist on the device but were removed in the saved config. They have no row in the form. */
export function getRemovedRows(changes: DeviceConfigChange[]): RemovedRows {
  const names = changes
    .filter((c) => c.change === "removed" && c.row_key !== null)
    .map((c) => c.row_key as string);
  return { count: names.length, names };
}

export interface InterfaceChanges {
  /** DHCP/static switched, or the whole interface was added: highlight the whole card. */
  card: boolean;
  /** The whole interface was removed from the saved config. */
  removed: boolean;
  fields: Map<string, DeviceConfigChange>;
}

export type { LanInterfaceName };

export function getLanChanges(changes: DeviceConfigChange[]): Record<LanInterfaceName, InterfaceChanges> {
  const result: Record<LanInterfaceName, InterfaceChanges> = {
    lan1: { card: false, removed: false, fields: new Map() },
    lan2: { card: false, removed: false, fields: new Map() },
    lan3: { card: false, removed: false, fields: new Map() },
  };
  for (const change of changes) {
    const segments = pathSegments(change);
    const iface = segments[0] as LanInterfaceName;
    if (!(iface in result)) continue;
    const target = result[iface];
    const field = change.field ?? segments[1] ?? null;
    if (field === null) {
      if (change.change === "removed") target.removed = true;
      else target.card = true;
      continue;
    }
    if (change.change === "removed" && field !== "dhcp") {
      // A field that is gone (e.g. gateway cleared) has no input to mark, the card is enough.
      target.card = true;
      continue;
    }
    target.fields.set(field, change);
    if (field === "dhcp") target.card = true;
  }
  return result;
}

/** Changes of a section without lists (e.g. NTP), by the name of the changed input. */
export function getFieldChanges(changes: DeviceConfigChange[]): Map<string, DeviceConfigChange> {
  const result = new Map<string, DeviceConfigChange>();
  for (const change of changes) {
    const field = getChangedField(change) ?? pathSegments(change)[0];
    result.set(field, change);
  }
  return result;
}

export function formatOldValue(change: DeviceConfigChange | undefined): string | undefined {
  if (!change || change.change === "added" || change.old === null || change.old === undefined) return undefined;
  return typeof change.old === "object" ? JSON.stringify(change.old) : String(change.old);
}

/** The saved row an edited row corresponds to: same name, otherwise same position. Undefined for rows the user added. */
export function findDesiredRow<T extends { name: string }>(desiredRows: T[], index: number, name: string): T | undefined {
  return desiredRows.find((r) => r.name === name) ?? desiredRows[index];
}

/** Unsaved local edit of one input of a rule row (a new row counts as edited in every input). */
export function isRowFieldDirty<T extends object>(row: T, desiredRow: T | undefined, key: keyof T): boolean {
  if (!desiredRow) return true;
  return String(row[key] ?? "") !== String(desiredRow[key] ?? "");
}
