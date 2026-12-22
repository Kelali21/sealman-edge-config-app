export type OutletTarget = "global" | "device" | "endpoint" | "module";
export type OutletPlacement = "section" | "field-row" | "tab" | "page" | "replace:config" | "replace:page";

export type OutletInfo = {
  target: OutletTarget;
  placement: OutletPlacement;
  /** Friendly name shown in the extension editor. */
  label: string;
  /** One line on where the panel appears. */
  description: string;
  /** Context fields the host passes to a panel here, offered as `when` suggestions. */
  contextFields: readonly string[];
  /** What the exposed component must expect, shown when moving a panel between locations. */
  componentKind: "module" | "device" | "endpoint" | "field-row" | "global";
};

/** The outlets this app version renders. Contributions for any other pair are ignored. */
export const SUPPORTED_OUTLETS: ReadonlyArray<OutletInfo> = [
  {
    target: "global",
    placement: "section",
    label: "Platform types and settings card",
    description: "A card on the platform types/settings page.",
    contextFields: [],
    componentKind: "global",
  },
  {
    target: "global",
    placement: "page",
    label: "Global page",
    description: "A routed page with its own navigation entry.",
    contextFields: [],
    componentKind: "global",
  },
  {
    target: "device",
    placement: "tab",
    label: "Device tab",
    description: "An additional tab on every device's page.",
    contextFields: ["deviceId", "deviceTypeId"],
    componentKind: "device",
  },
  {
    target: "device",
    placement: "section",
    label: "Device info section",
    description: "A card on the device info page.",
    contextFields: ["deviceId", "deviceTypeId"],
    componentKind: "device",
  },
  {
    target: "endpoint",
    placement: "section",
    label: "Endpoint details section",
    description: "A section on the endpoint details page.",
    contextFields: ["deviceId", "deviceTypeId", "endpointId", "endpointTypeId"],
    componentKind: "endpoint",
  },
  // end of every row of every list field on the endpoint details page
  {
    target: "endpoint",
    placement: "field-row",
    label: "Endpoint list-field row action",
    description: "An action at the end of each row of an endpoint's list fields.",
    contextFields: ["deviceId", "deviceTypeId", "endpointId", "endpointTypeId"],
    componentKind: "field-row",
  },
  // appends a tab to the module page's tab bar
  {
    target: "module",
    placement: "tab",
    label: "Module tab",
    description: "An additional tab on a module's page.",
    contextFields: ["moduleId", "moduleType", "moduleVersion", "deviceId", "deviceTypeId"],
    componentKind: "module",
  },
  // replaces the Configuration tab of the module page
  {
    target: "module",
    placement: "replace:config",
    label: "Replace module configuration",
    description: "Replaces the built-in Configuration tab of a module.",
    contextFields: ["moduleId", "moduleType", "moduleVersion", "deviceId", "deviceTypeId"],
    componentKind: "module",
  },
  // replaces everything of the module page below its header: the tab bar and all tabs
  {
    target: "module",
    placement: "replace:page",
    label: "Replace module page body",
    description: "Replaces everything below a module page's header, tab bar included.",
    contextFields: ["moduleId", "moduleType", "moduleVersion", "deviceId", "deviceTypeId"],
    componentKind: "module",
  },
];

export function isSupportedOutlet(target: string, placement: string): boolean {
  return SUPPORTED_OUTLETS.some((o) => o.target === target && o.placement === placement);
}
