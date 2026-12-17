import type { ExtensionRegistration, ExtensionUi } from "./types";
import { contributionPath } from "./outlets/useNavContributions";
import { isSupportedOutlet, SUPPORTED_OUTLETS } from "./outlets/outlets";

type Ui = NonNullable<ExtensionRegistration["ui"]>;
type UiContribution = Ui["contributions"][number];

function newId(): string {
  return crypto.randomUUID();
}

export interface UiConditionDraft {
  id: string;
  key: string;
  values: string[];
}

/** One panel an extension places in the app. */
export interface UiContributionDraft {
  id: string;
  target: string;
  placement: string;
  module: string;
  label: string;
  /** Optional URL slug of routed tabs and pages. */
  path: string;
  requiredAction: string;
  conditions: UiConditionDraft[];
}

/** A problem tied to one control: `id` is that control's DOM id so it can be focused. */
export interface UiFieldError {
  id: string;
  message: string;
}

const REMOTE_NAME_RE = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
const OUTLET_NAME_RE = /^[a-z][a-z0-9.:-]*$/;
const MODULE_RE = /^\.\/[A-Za-z0-9_./-]+$/;
const SLUG_RE = /^[a-z0-9-]+$/;
const EXTENSION_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,62}$/;
const ENTRY_SEGMENT_RE = /^[A-Za-z0-9_~@+-][A-Za-z0-9._~@+-]*$/;
const MAX_LABEL = 60;

export const UI_ASSET_PREFIX = "/ext-ui/";

export function suggestedEntry(extensionName: string): string {
  return `${UI_ASSET_PREFIX}${extensionName.trim() || "<name>"}/remoteEntry.js`;
}

export function suggestedRemoteName(extensionName: string): string {
  const identifier = extensionName.trim().replace(/[^A-Za-z0-9_$]+/g, "_").replace(/^(\d)/, "_$1");
  return identifier || "";
}

export function emptyUiCondition(): UiConditionDraft {
  return { id: newId(), key: "", values: [] };
}

export function emptyUiContribution(): UiContributionDraft {
  return {
    id: newId(),
    target: "",
    placement: "",
    module: "",
    label: "",
    path: "",
    requiredAction: "",
    conditions: [],
  };
}

function contributionToDraft(c: UiContribution): UiContributionDraft {
  return {
    id: newId(),
    target: c.target,
    placement: c.placement,
    module: c.module,
    label: c.label,
    path: c.path ?? "",
    requiredAction: c.requiredAction ?? "",
    conditions: Object.entries(c.when ?? {}).map(([key, values]) => ({
      id: newId(),
      key,
      values: [...values],
    })),
  };
}

/** Imported or stored values are authored: nothing here is regenerated afterwards. */
export function panelsToDrafts(ui: Pick<ExtensionUi, "contributions"> | undefined | null): UiContributionDraft[] {
  return (ui?.contributions ?? []).map(contributionToDraft);
}

export interface UiValidationContext {
  extensionName: string;
  hasUiUpstream: boolean;
}

export const uiFieldId = {
  upstream: (id: string, field: string) => `upstream-${id}-${field}`,
  contribution: (id: string, field: string) => `ui-c-${id}-${field}`,
  condition: (id: string, conditionId: string, field: string) => `ui-c-${id}-when-${conditionId}-${field}`,
};

export function entryError(entry: string, extensionName: string): string | undefined {
  const value = entry.trim();
  if (!value) return "Entry path is required.";
  if (/[\\\s?#]/.test(value) || value.startsWith("//") || !value.startsWith("/")) {
    return "Entry must be an app-relative path without spaces, query or fragment.";
  }
  if (!value.endsWith(".js")) return "Entry must end in .js.";
  const prefix = `${UI_ASSET_PREFIX}${extensionName.trim()}/`;
  if (!value.startsWith(prefix)) return `Entry must start with ${prefix}`;
  const rest = value.slice(prefix.length).split("/");
  if (!rest.every((part) => part !== "." && part !== ".." && ENTRY_SEGMENT_RE.test(part))) {
    return "Entry contains an unsupported path segment.";
  }
  return undefined;
}

export function remoteNameError(value: string): string | undefined {
  return REMOTE_NAME_RE.test(value.trim())
    ? undefined
    : "Remote name must be a JavaScript identifier (letters, digits, _ and $; not starting with a digit).";
}

export function extensionNameError(name: string): string | undefined {
  return EXTENSION_NAME_RE.test(name.trim())
    ? undefined
    : "An extension with a UI needs a name of letters, digits, '-' and '_' (it becomes part of the asset URL).";
}

export function validatePanels(panels: UiContributionDraft[], ctx: UiValidationContext): UiFieldError[] {
  const errors: UiFieldError[] = [];
  const add = (id: string, message: string) => errors.push({ id, message });

  if (panels.length > 0 && !ctx.hasUiUpstream) {
    add("ui-add-panel", "Panels need an upstream of type ui that serves the bundle. Add one under Upstreams.");
  }

  const seenSlugs = new Set<string>();
  panels.forEach((c, index) => {
    const field = (name: string) => uiFieldId.contribution(c.id, name);
    const name = c.label.trim() || `Panel ${index + 1}`;
    if (!c.target || !c.placement) {
      add(field("outlet"), `${name}: choose where the panel appears.`);
    } else if (!OUTLET_NAME_RE.test(c.target) || !OUTLET_NAME_RE.test(c.placement)) {
      add(field("outlet"), `${name}: location names may only use lowercase letters, digits, '.', ':' and '-'.`);
    }
    if (!MODULE_RE.test(c.module.trim())) {
      add(field("module"), `${name}: exposed component must look like ./Panel.`);
    }
    if (!c.label.trim()) add(field("label"), `${name}: a label is required.`);
    else if (c.label.length > MAX_LABEL) add(field("label"), `${name}: label can have at most ${MAX_LABEL} characters.`);
    const slug = c.path.trim();
    if (slug) {
      if (!SLUG_RE.test(slug)) add(field("path"), `${name}: path may only use lowercase letters, digits and '-'.`);
      const key = `${c.target}\u0000${slug}`;
      if (seenSlugs.has(key)) add(field("path"), `${name}: another panel at this location already uses the path "${slug}".`);
      seenSlugs.add(key);
    }
    const seenKeys = new Set<string>();
    for (const condition of c.conditions) {
      const key = condition.key.trim();
      if (!key) add(uiFieldId.condition(c.id, condition.id, "key"), `${name}: every condition needs a context field.`);
      else if (seenKeys.has(key)) add(uiFieldId.condition(c.id, condition.id, "key"), `${name}: condition "${key}" is listed twice.`);
      seenKeys.add(key);
      if (condition.values.length === 0) {
        add(uiFieldId.condition(c.id, condition.id, "values"), `${name}: condition "${key || "…"}" needs at least one value.`);
      }
    }
  });
  return errors;
}

/** Wire shape from drafts already validated by `validatePanels`. */
export function draftToUi(panels: UiContributionDraft[]): Ui {
  return {
    contractVersion: 1,
    contributions: panels.map((c) => ({
      target: c.target,
      placement: c.placement,
      module: c.module.trim(),
      label: c.label.trim(),
      ...(c.path.trim() ? { path: c.path.trim() } : {}),
      ...(c.requiredAction.trim() ? { requiredAction: c.requiredAction.trim() } : {}),
      ...(c.conditions.length
        ? { when: Object.fromEntries(c.conditions.map((condition) => [condition.key.trim(), condition.values])) }
        : {}),
    })),
  };
}

export function outletInfo(target: string, placement: string) {
  return SUPPORTED_OUTLETS.find((o) => o.target === target && o.placement === placement);
}

export function isSupported(target: string, placement: string): boolean {
  return isSupportedOutlet(target, placement);
}

/** The slug a routed contribution gets when none is set, for display next to the field. */
export function defaultSlug(label: string): string {
  return contributionPath({ label } as Parameters<typeof contributionPath>[0]);
}

export function describeContribution(c: UiContributionDraft): string {
  const info = outletInfo(c.target, c.placement);
  const where = info ? info.label : c.target && c.placement ? `${c.target} / ${c.placement}` : "no location yet";
  const filter = c.conditions
    .filter((x) => x.key.trim())
    .map((x) => x.values.join(" / "))
    .join(", ");
  return [c.label.trim() || "Untitled panel", where, filter].filter(Boolean).join(" - ");
}
