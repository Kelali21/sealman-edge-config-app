import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { GrantableCorePermission } from "./types";

interface CorePermissionsEditorProps {
  /** Undefined: the manifest does not set the field. */
  value: string[] | undefined;
  onChange: (value: string[]) => void;
  /** The core permissions this installation permits for extensions (`GET /extensions/core-permissions`).
   * Undefined: not loaded. */
  grantable: GrantableCorePermission[] | undefined;
}

/** What the extension itself may do in core when it calls the internal app with its internal
 * key. This is not the same as "RBAC actions", which users need to call the extension. */
export function CorePermissionsEditor({ value, onChange, grantable }: CorePermissionsEditorProps) {
  const selected = value ?? [];
  const permitted = grantable ?? [];
  const permittedNames = permitted.map((p) => p.name);
  // A stored or pasted name that the installation does not permit: show it, so it can be removed.
  const options = [
    ...permitted,
    ...selected
      .filter((name) => !permittedNames.includes(name))
      .map((name) => ({ name, description: grantable ? "This installation does not permit it for an extension" : "" })),
  ];

  function toggle(name: string, on: boolean) {
    const next = on ? [...selected, name] : selected.filter((n) => n !== name);
    // Keep the order of the options, so the same selection always gives the same manifest.
    onChange(options.map((o) => o.name).filter((n) => next.includes(n)));
  }

  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        The extension holds these permissions when it calls core with its internal key. They have no device scope.
      </p>
      {grantable && permitted.length === 0 && (
        <p className="text-sm text-muted-foreground">
          This installation permits no core permission for extensions. The operator sets the limit with{" "}
          <span className="font-mono text-xs">EXTENSIONS_GRANTABLE_PERMISSIONS</span>.
        </p>
      )}
      {options.map((option) => {
        const id = `core-permission-${option.name}`;
        return (
          <div key={option.name} className="flex items-center gap-2">
            <Switch id={id} checked={selected.includes(option.name)} onCheckedChange={(on) => toggle(option.name, on)} />
            <Label htmlFor={id} className="font-normal">
              <span className="font-mono text-xs">{option.name}</span>
              {option.description && <span className="text-muted-foreground"> - {option.description}</span>}
            </Label>
          </div>
        );
      })}
    </div>
  );
}
