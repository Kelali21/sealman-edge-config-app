import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ActionsEditor } from "./ActionsEditor";
import { CorePermissionsEditor } from "./CorePermissionsEditor";
import { RoutesEditor } from "./RoutesEditor";
import { PanelsEditor } from "./PanelsEditor";
import { UpstreamsEditor } from "./UpstreamsEditor";
import { edgeConfigApiHooks } from "@/api/edgeConfig/edgeConfigApiHooks";
import { edgeApi } from "@/generated/edge-administration/api";
import { useMemo } from "react";
import type { ExtensionFormDraft } from "./extensionFormTypes";

export function SectionLabel({ children, id }: { children: React.ReactNode; id?: string }) {
  return <p id={id} className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">{children}</p>;
}

interface ExtensionFormFieldsProps {
  draft: ExtensionFormDraft;
  onChange: (draft: ExtensionFormDraft) => void;
  /** Locks the name field, since renaming an already-registered extension isn't supported. */
  nameLocked?: boolean;
  /** Incremented by the page on each failed Save so the UI editor reveals every problem. */
  submitAttempt?: number;
}

/** The extension registration/edit form body - shared between the full-page "register new"
 * flow and the "edit extension" dialog so both stay in sync. */
export function ExtensionFormFields({ draft, onChange, nameLocked, submitAttempt = 0 }: ExtensionFormFieldsProps) {
  const catalog = edgeConfigApiHooks.useGetActions();
  const catalogActions = useMemo(() => (catalog.data ?? []).map((a) => a.name), [catalog.data]);
  const declaredActions = useMemo(() => draft.actions.map((a) => a.name.trim()).filter(Boolean), [draft.actions]);
  // The installation decides which core permissions an extension may hold.
  const grantable = edgeApi.useQuery("get", "/extensions/core-permissions", {}, { retry: false });
  return (
    <div className="space-y-6">
      <section>
        <SectionLabel>Basic</SectionLabel>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="extension-name">Name</Label>
            <Input
              id="extension-name"
              placeholder="my-extension"
              value={draft.name}
              disabled={nameLocked}
              onChange={(e) => onChange({ ...draft, name: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Description</Label>
            <Input
              placeholder="What does this extension do?"
              value={draft.description}
              onChange={(e) => onChange({ ...draft, description: e.target.value })}
            />
          </div>
        </div>
      </section>

      <section>
        <SectionLabel>Upstreams</SectionLabel>
        <UpstreamsEditor
          upstreams={draft.upstreams}
          onChange={(upstreams) => onChange({ ...draft, upstreams })}
          extensionName={draft.name}
          catalogActions={catalogActions}
          declaredActions={declaredActions}
          submitAttempt={submitAttempt}
        />
      </section>

      <section>
        <SectionLabel>RBAC actions</SectionLabel>
        <ActionsEditor actions={draft.actions} onChange={(actions) => onChange({ ...draft, actions })} />
      </section>

      <section>
        <SectionLabel>Core permissions</SectionLabel>
        <CorePermissionsEditor
          value={draft.core_permissions}
          onChange={(core_permissions) => onChange({ ...draft, core_permissions })}
          grantable={grantable.data}
        />
      </section>

      <section>
        <SectionLabel>Routes</SectionLabel>
        <RoutesEditor
          routes={draft.routes}
          upstreams={draft.upstreams}
          actions={draft.actions}
          catalogActions={catalogActions}
          onChange={(routes) => onChange({ ...draft, routes })}
        />
      </section>

      <section>
        <SectionLabel>UI panels</SectionLabel>
        <PanelsEditor
          panels={draft.panels}
          onChange={(panels) => onChange({ ...draft, panels })}
          extensionName={draft.name}
          hasUiUpstream={draft.upstreams.some((u) => u.type === "ui")}
          catalogActions={catalogActions}
          declaredActions={declaredActions}
          submitAttempt={submitAttempt}
        />
      </section>
    </div>
  );
}
