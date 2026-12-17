import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Plus, X } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ActionCombobox } from "./ActionCombobox";
import { CollapsibleCard } from "./CollapsibleCard";
import { FieldError } from "./FieldError";
import { OutletCombobox } from "./OutletCombobox";
import { SUPPORTED_OUTLETS } from "./outlets/outlets";
import { useFieldErrors } from "./useFieldErrors";
import {
  defaultSlug,
  describeContribution,
  emptyUiCondition,
  emptyUiContribution,
  outletInfo,
  uiFieldId,
  validatePanels,
  type UiConditionDraft,
  type UiContributionDraft,
} from "./uiDraft";

const ALL_CONTEXT_FIELDS = Array.from(new Set(SUPPORTED_OUTLETS.flatMap((o) => o.contextFields)));
const COMPONENT_KIND_NOTE: Record<string, string> = {
  module: "a module context (device and module ids)",
  device: "a device context",
  endpoint: "an endpoint context",
  "field-row": "endpoint context plus row props (fieldKey, item, updateItem)",
  global: "only the signed-in user",
};

interface PanelsEditorProps {
  panels: UiContributionDraft[];
  onChange: (panels: UiContributionDraft[]) => void;
  extensionName: string;
  /** Whether the manifest has an upstream of type ui; panels cannot exist without one. */
  hasUiUpstream: boolean;
  catalogActions: string[];
  declaredActions: string[];
  /** Incremented by the page on every Save attempt; reveals all errors and opens collapsed cards. */
  submitAttempt: number;
}

function ChipInput({
  id,
  values,
  onChange,
  onBlur,
  invalid,
  describedBy,
  label,
}: {
  id: string;
  values: string[];
  onChange: (values: string[]) => void;
  onBlur?: () => void;
  invalid?: boolean;
  describedBy?: string;
  label: string;
}) {
  const [text, setText] = useState("");
  const commit = () => {
    const value = text.trim();
    if (value && !values.includes(value)) onChange([...values, value]);
    setText("");
  };
  return (
    <div className="space-y-1.5">
      {values.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label={`${label}: current values`}>
          {values.map((value) => (
            <li key={value}>
              <Badge variant="secondary" className="gap-1 font-mono">
                {value}
                <button
                  type="button"
                  aria-label={`Remove value ${value}`}
                  className="rounded-sm hover:text-destructive"
                  onClick={() => onChange(values.filter((v) => v !== value))}
                >
                  <X className="h-3 w-3" aria-hidden />
                </button>
              </Badge>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <Input
          id={id}
          aria-label={label}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          placeholder="Type a value, press Enter"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => {
            commit();
            onBlur?.();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            }
          }}
        />
        <Button type="button" variant="outline" size="sm" onClick={commit} disabled={!text.trim()}>
          Add value
        </Button>
      </div>
    </div>
  );
}

export function PanelsEditor({
  panels,
  onChange,
  extensionName,
  hasUiUpstream,
  catalogActions,
  declaredActions,
  submitAttempt,
}: PanelsEditorProps) {
  const errors = useMemo(
    () => new Map(validatePanels(panels, { extensionName, hasUiUpstream }).map((e) => [e.id, e.message])),
    [panels, extensionName, hasUiUpstream]
  );
  const fields = useFieldErrors(errors, submitAttempt);
  const [openCards, setOpenCards] = useState<Record<string, boolean>>({});
  const [moveWarnings, setMoveWarnings] = useState<Record<string, string>>({});
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const pendingFocus = useRef<string | null>(null);

  useEffect(() => {
    if (!pendingFocus.current) return;
    document.getElementById(pendingFocus.current)?.focus();
    pendingFocus.current = null;
  });

  const patch = (id: string, change: Partial<UiContributionDraft>) =>
    onChange(panels.map((c) => (c.id === id ? { ...c, ...change } : c)));

  function add() {
    const panel = emptyUiContribution();
    onChange([...panels, panel]);
    setOpenCards((prev) => ({ ...prev, [panel.id]: true }));
    pendingFocus.current = uiFieldId.contribution(panel.id, "outlet");
  }

  function changeOutlet(c: UiContributionDraft, target: string, placement: string) {
    const before = outletInfo(c.target, c.placement);
    const after = outletInfo(target, placement);
    patch(c.id, { target, placement });
    setMoveWarnings((prev) => {
      const next = { ...prev };
      if (before && after && before.componentKind !== after.componentKind) {
        next[c.id] = `You moved this panel from “${before.label}” to “${after.label}”. The exposed component then receives ${COMPONENT_KIND_NOTE[after.componentKind]}, not ${COMPONENT_KIND_NOTE[before.componentKind]}. Sealman cannot adapt the component; make sure it supports this location.`;
      } else delete next[c.id];
      return next;
    });
  }

  function remove(id: string) {
    const index = panels.findIndex((c) => c.id === id);
    onChange(panels.filter((c) => c.id !== id));
    // Keep keyboard focus near where it was instead of dropping it to the page top.
    setTimeout(() => {
      const neighbour = panels[index + 1] ?? panels[index - 1];
      document.getElementById(neighbour ? uiFieldId.contribution(neighbour.id, "outlet") : "ui-add-panel")?.focus();
    }, 0);
  }

  const isPristine = (c: UiContributionDraft) =>
    !c.target && !c.placement && !c.module && !c.label && !c.path && !c.requiredAction && c.conditions.length === 0;

  return (
    <div className="space-y-3">
      {!hasUiUpstream && (
        <p className="text-sm italic text-muted-foreground">
          Panels are loaded from a bundle. Add an upstream of type <span className="font-mono">ui</span> above to place them.
        </p>
      )}
      {hasUiUpstream && panels.length === 0 && (
        <p className="text-sm italic text-muted-foreground">No panels yet. Add one to place a component in Sealman.</p>
      )}
      {panels.map((c, index) => {
        const field = (name: string) => uiFieldId.contribution(c.id, name);
        const info = outletInfo(c.target, c.placement);
        const unsupported = Boolean(c.target && c.placement && !info);
        const routed = c.placement === "tab" || c.placement === "page";
        const datalistId = `${c.id}-context-fields`;
        const patchCondition = (conditionId: string, change: Partial<UiConditionDraft>) =>
          patch(c.id, { conditions: c.conditions.map((x) => (x.id === conditionId ? { ...x, ...change } : x)) });
        return (
          <CollapsibleCard
            key={c.id}
            title={describeContribution(c)}
            open={(openCards[c.id] ?? true) || fields.hasErrorIn(`ui-c-${c.id}-`)}
            onOpenChange={(open) => setOpenCards((prev) => ({ ...prev, [c.id]: open }))}
            removeLabel={`Remove panel ${c.label.trim() || index + 1}`}
            onRemove={() => (isPristine(c) ? remove(c.id) : setConfirmRemove(c.id))}
            badge={
              unsupported && (
                <Badge variant="outline" className="shrink-0 border-amber-600 text-amber-700">
                  <AlertTriangle className="mr-1 h-3 w-3" aria-hidden /> Not available in this version
                </Badge>
              )
            }
          >
            <div className="space-y-1.5">
              <OutletCombobox
                id={field("outlet")}
                ariaLabel={`Panel ${index + 1} location`}
                target={c.target}
                placement={c.placement}
                onChange={(target, placement) => changeOutlet(c, target, placement)}
                onBlur={() => fields.touch(field("outlet"))}
                invalid={Boolean(fields.errorFor(field("outlet")))}
                describedBy={fields.errorFor(field("outlet")) ? `${field("outlet")}-error` : undefined}
              />
              <FieldError id={field("outlet")} message={fields.errorFor(field("outlet"))} />
              {info && <p className="text-xs text-muted-foreground">{info.description}</p>}
              {unsupported && (
                <p className="flex items-start gap-1 text-xs text-amber-700">
                  <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
                  This Sealman version does not render “{c.target} / {c.placement}”, so the panel is ignored. Keep it for a
                  newer version, or pick a supported location.
                </p>
              )}
              {moveWarnings[c.id] && (
                <p role="status" className="flex items-start gap-1 text-xs text-amber-700">
                  <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
                  {moveWarnings[c.id]}
                </p>
              )}
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor={field("label")}>Label</Label>
                <Input
                  id={field("label")}
                  value={c.label}
                  maxLength={80}
                  onChange={(e) => patch(c.id, { label: e.target.value })}
                  onBlur={() => fields.touch(field("label"))}
                  {...fields.aria(field("label"))}
                />
                <FieldError id={field("label")} message={fields.errorFor(field("label"))} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={field("module")}>Module</Label>
                <Input
                  id={field("module")}
                  className="font-mono text-xs"
                  placeholder="./MethodsPanel"
                  value={c.module}
                  onChange={(e) => patch(c.id, { module: e.target.value })}
                  onBlur={() => fields.touch(field("module"))}
                  {...fields.aria(field("module"))}
                />
                <FieldError id={field("module")} message={fields.errorFor(field("module"))} />
              </div>
            </div>

            {routed && (
              <div className="max-w-sm space-y-1.5">
                <Label htmlFor={field("path")}>Path</Label>
                <Input
                  id={field("path")}
                  className="font-mono text-xs"
                  placeholder={defaultSlug(c.label)}
                  value={c.path}
                  onChange={(e) => patch(c.id, { path: e.target.value })}
                  onBlur={() => fields.touch(field("path"))}
                  {...fields.aria(field("path"))}
                />
                <FieldError id={field("path")} message={fields.errorFor(field("path"))} />
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor={field("requiredAction")}>Required action</Label>
              <ActionCombobox
                id={field("requiredAction")}
                value={c.requiredAction}
                onChange={(requiredAction) => patch(c.id, { requiredAction })}
                catalogActions={catalogActions}
                declaredActions={declaredActions}
                emptyLabel="None"
              />
            </div>

            <div className="space-y-3 rounded-md border bg-muted/20 p-3">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">When</p>
              <datalist id={datalistId}>
                {(info?.contextFields ?? ALL_CONTEXT_FIELDS).map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
              {c.conditions.map((condition, conditionIndex) => {
                const keyId = uiFieldId.condition(c.id, condition.id, "key");
                const valuesId = uiFieldId.condition(c.id, condition.id, "values");
                return (
                  <div key={condition.id} className="grid gap-2 md:grid-cols-[14rem_1fr_auto]">
                    <div className="space-y-1">
                      <Input
                        id={keyId}
                        list={datalistId}
                        className="font-mono text-xs"
                        aria-label={`Condition ${conditionIndex + 1} context field`}
                        placeholder="context field, e.g. moduleId"
                        value={condition.key}
                        onChange={(e) => patchCondition(condition.id, { key: e.target.value })}
                        onBlur={() => fields.touch(keyId)}
                        {...fields.aria(keyId)}
                      />
                      <FieldError id={keyId} message={fields.errorFor(keyId)} />
                    </div>
                    <div className="space-y-1">
                      <ChipInput
                        id={valuesId}
                        label={`Condition ${conditionIndex + 1} matching values`}
                        values={condition.values}
                        onChange={(values) => patchCondition(condition.id, { values })}
                        onBlur={() => fields.touch(valuesId)}
                        invalid={Boolean(fields.errorFor(valuesId))}
                        describedBy={fields.errorFor(valuesId) ? `${valuesId}-error` : undefined}
                      />
                      <FieldError id={valuesId} message={fields.errorFor(valuesId)} />
                    </div>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      aria-label={`Remove condition ${conditionIndex + 1}`}
                      onClick={() => patch(c.id, { conditions: c.conditions.filter((x) => x.id !== condition.id) })}
                    >
                      <X className="h-4 w-4" aria-hidden />
                    </Button>
                  </div>
                );
              })}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => patch(c.id, { conditions: [...c.conditions, emptyUiCondition()] })}
              >
                <Plus className="mr-1 h-3.5 w-3.5" /> Add condition
              </Button>
            </div>
          </CollapsibleCard>
        );
      })}
      <Button id="ui-add-panel" type="button" variant="outline" size="sm" onClick={add} disabled={!hasUiUpstream}>
        <Plus className="h-3.5 w-3.5 mr-1" /> Add panel
      </Button>

      <AlertDialog open={confirmRemove !== null} onOpenChange={(open) => !open && setConfirmRemove(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this panel?</AlertDialogTitle>
            <AlertDialogDescription>The panel is dropped from this form. Nothing changes until you save.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (confirmRemove) remove(confirmRemove);
                setConfirmRemove(null);
              }}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
