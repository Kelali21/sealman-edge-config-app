import { useState, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { edgeConfigApiHooks } from "@/api/edgeConfig/edgeConfigApiHooks";
import { ErrorState, InlineAlert, LoadingState } from "@/components/ui/page-state";
import PageTitle from "@/components/Typography/PageTitle";
import { getErrorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { BooleanVariableRow, PresetTemplateVariable, TemplateVariableRow } from "./TemplatesSettings";
import { usePendingChanges } from "./pendingChanges";

export type PresetVariableSection = {
  title: string;
  description?: string;
  /** Marks the section as a danger zone and says what a wrong value can cause. */
  danger?: string;
  variables: PresetTemplateVariable[];
};

export default function PresetTemplateVariablesSettings({
  title,
  description,
  sections,
  header,
  children,
}: {
  title: string;
  description: string;
  sections: PresetVariableSection[];
  header?: ReactNode;
  children?: ReactNode;
}) {
  const { variablesQuery, setVariableMutation, deleteVariableMutation } =
    edgeConfigApiHooks.useDeviceTemplateVariables();
  // Edited values that are not saved yet, by variable name.
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const variables = variablesQuery.data ?? {};
  const savedValue = (v: PresetTemplateVariable) =>
    v.type === "boolean" ? (variables[v.name] ?? v.defaultValue) : (variables[v.name] ?? "");
  const changedVariables = sections
    .flatMap((s) => s.variables)
    .filter((v) => drafts[v.name] !== undefined && drafts[v.name] !== savedValue(v));
  // Emptied variables are removed from all devices on save; some of them need an explicit warning.
  const clearedWarnings = changedVariables
    .filter((v) => v.type !== "boolean" && drafts[v.name] === "" && v.deleteWarning)
    .map((v) => `Clearing "${v.name}": ${v.deleteWarning}`);
  // Required variables must hold a value (saved or drafted) before anything on the page can be saved.
  const missingRequired = variablesQuery.isSuccess
    ? sections
        .flatMap((s) => s.variables)
        .filter((v) => v.required && (drafts[v.name] ?? variables[v.name] ?? "").trim() === "")
        .map((v) => v.name)
    : [];

  usePendingChanges(`preset-variables:${title}`, {
    label: `${title} variables`,
    dirty: changedVariables.length > 0 || missingRequired.length > 0,
    error: missingRequired.length > 0 ? `${missingRequired.join(", ")} must be set` : null,
    warning: clearedWarnings.length > 0 ? clearedWarnings.join(" ") : undefined,
    save: async () => {
      for (const { name, type } of changedVariables) {
        const value = drafts[name];
        if (type !== "boolean" && value === "") {
          if (name in variables) await deleteVariableMutation.mutateAsync(name);
        } else {
          await setVariableMutation.mutateAsync({ name, value });
        }
      }
      setDrafts({});
    },
  });

  if (variablesQuery.isLoading) return <LoadingState label={`Loading ${title} settings...`} />;
  if (variablesQuery.isError) return <ErrorState title={`Could not load ${title} settings`} message={getErrorMessage(variablesQuery.error)} onRetry={() => variablesQuery.refetch()} />;

  const saving = setVariableMutation.isPending || deleteVariableMutation.isPending;

  const setDraft = (name: string, value: string) => setDrafts({ ...drafts, [name]: value });

  return (
    <div className="space-y-6">
      <PageTitle title={title} description={description} />

      {header}

      {sections.map((section) => (
        <section
          key={section.title}
          className={cn("space-y-3", section.danger && "rounded-lg border-2 border-amber-400 bg-amber-50/50 p-4")}
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              {section.danger && <AlertTriangle className="h-5 w-5 text-amber-600" aria-hidden="true" />}
              <h3 className="text-base font-semibold">{section.title}</h3>
              {section.danger && (
                <span className="rounded-full bg-amber-500 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-amber-950">
                  Danger zone
                </span>
              )}
            </div>
            {section.description && (
              <p className="text-sm text-muted-foreground">{section.description}</p>
            )}
          </div>
          {section.danger && <InlineAlert variant="warning">{section.danger}</InlineAlert>}
          {section.variables.some((v) => missingRequired.includes(v.name)) && (
            <InlineAlert variant="error">
              {section.variables.filter((v) => missingRequired.includes(v.name)).map((v) => v.name).join(", ")} must be
              set before the settings can be saved.
            </InlineAlert>
          )}
          <div className="bg-card border rounded-lg p-4">
            <div className="border rounded-md overflow-hidden">
              <table className="w-full text-sm border-separate border-spacing-0">
                <thead>
                  <tr className="bg-gradient-to-r from-slate-100 to-slate-50">
                    <th className="px-4 py-3 text-left font-semibold text-muted-foreground border-b w-1/3">
                      Variable
                    </th>
                    <th className="px-4 py-3 text-left font-semibold text-muted-foreground border-b">
                      Value
                    </th>
                    <th className="px-4 py-3 border-b" />
                  </tr>
                </thead>
                <tbody>
                  {section.variables.map(({ name, defaultValue, placeholder, type, plainText, required }) =>
                    type === "boolean" ? (
                      <BooleanVariableRow
                        key={name}
                        name={name}
                        value={(drafts[name] ?? variables[name] ?? defaultValue) === "true"}
                        changed={changedVariables.some((v) => v.name === name)}
                        onChange={(checked) => setDraft(name, checked ? "true" : "false")}
                        saving={saving}
                      />
                    ) : (
                    <TemplateVariableRow
                      key={name}
                      name={name}
                      value={drafts[name] ?? variables[name] ?? ""}
                      changed={changedVariables.some((v) => v.name === name)}
                      placeholder={placeholder ?? (defaultValue ? `Default: ${defaultValue}` : required ? "Required" : "Optional")}
                      plainText={plainText}
                      onChange={(value) => setDraft(name, value)}
                      onDelete={(variableName) => setDraft(variableName, "")}
                      deleteLabel={`Clear ${name} (removed on Save)`}
                      saving={saving}
                    />
                    )
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      ))}

      {children}
    </div>
  );
}
