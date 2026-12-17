import { useContext, useState } from "react";
import { PortForwardingContext } from "./context";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { PortForwardingRule as Rule } from "./types";
import { isValidIP } from "@/lib/validateIP";
import { parseRuleName } from "@/utils/parseRuleName";
import { DeleteRuleButton, RuleRow } from "../RuleConfigSection";
import { cn } from "@/lib/utils";
import { CHANGED_FIELD_CLASS, DIRTY_FIELD_CLASS, findDesiredRow, formatOldValue, getRowChanges, isRowFieldDirty } from "../state/deviceConfigChanges";
import { deviceConfigMessages as msg } from "../state/deviceConfigMessages";
import { useLanInterfaces } from "../state/context";

const PROTOCOL_OPTIONS = [
  { label: "TCP", value: "tcp" },
  { label: "UDP", value: "udp" },
  { label: "TCP + UDP", value: "both" },
] as const;

export default function PortForwardingRule({
  index,
  rule,
}: {
  index: number;
  rule: Rule;
}) {
  const ctx = useContext(PortForwardingContext);
  const lanInterfaces = useLanInterfaces();
  const [nameError, setNameError] = useState<string | null>(null);

  const rowChanges = getRowChanges(ctx?.changes ?? [], index, rule.name);
  const desiredRule = findDesiredRow(ctx?.desiredConfig?.rules ?? [], index, rule.name);
  const fieldClass = (field: keyof Rule) =>
    cn(
      rowChanges.fields.has(field) && CHANGED_FIELD_CLASS,
      ctx?.desiredConfig && isRowFieldDirty(rule, desiredRule, field) && DIRTY_FIELD_CLASS,
    );
  const fieldTitle = (field: keyof Rule) => {
    const old = formatOldValue(rowChanges.fields.get(field));
    return old === undefined ? undefined : msg.changes.currentOnDevice(old);
  };

const isInvalidDestAddr = !!rule.destAddr && !isValidIP(String(rule.destAddr).trim());


  if (!ctx) return null;

  const { updateRule, deleteRule } = ctx;

  const onChange = <K extends keyof Rule>(key: K, value: Rule[K]) => {
    if (key === "name") {
      const { value: parsed, error } = parseRuleName(value as string);
      setNameError(error);
      updateRule(index, { ...rule, name: error ? (value as string) : parsed });
    } else {
      updateRule(index, { ...rule, [key]: value });
    }
  };

  return (
    <RuleRow onDelete={<DeleteRuleButton onClick={() => deleteRule(index)} />} changed={rowChanges.isNewRow}>
      <div className="space-y-1.5">
        <Label htmlFor={`pf-name-${index}`}>Name</Label>
        <Input
          id={`pf-name-${index}`}
          value={rule.name}
          className={cn(fieldClass("name"), nameError && "border-destructive")}
          title={fieldTitle("name")}
          aria-invalid={!!nameError}
          onChange={(e) => onChange("name", e.target.value)}
        />
        {nameError && <p className="text-xs text-destructive">{nameError}</p>}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`pf-interface-${index}`}>Interface</Label>
        <Select
          value={rule.interface ?? ""}
          onValueChange={(value) => onChange("interface", value as Rule["interface"])}
        >
          <SelectTrigger id={`pf-interface-${index}`} className={fieldClass("interface")} title={fieldTitle("interface")}>
            <SelectValue placeholder="Select" />
          </SelectTrigger>
          <SelectContent>
            {lanInterfaces.map((lan) => (
              <SelectItem key={lan} value={lan}>
                {lan.toUpperCase()}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`pf-protocol-${index}`}>Protocol</Label>
        <Select
          value={rule.protocol ?? "tcp"}
          onValueChange={(value) => onChange("protocol", value as Rule["protocol"])}
        >
          <SelectTrigger id={`pf-protocol-${index}`} className={fieldClass("protocol")} title={fieldTitle("protocol")}>
            <SelectValue placeholder="Select" />
          </SelectTrigger>
          <SelectContent>
            {PROTOCOL_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`pf-srcPort-${index}`}>Source Port</Label>
        <Input
          id={`pf-srcPort-${index}`}
          type="number"
          className={fieldClass("srcPort")}
          title={fieldTitle("srcPort")}
          value={rule.srcPort}
          onChange={(e) => onChange("srcPort", e.target.value === "" ? undefined : Number(e.target.value))}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`pf-destAddr-${index}`}>Destination IP</Label>
        <Input
          id={`pf-destAddr-${index}`}
          value={rule.destAddr ?? ""}
          onChange={(e) => onChange("destAddr", e.target.value as typeof rule.destAddr)}
          inputMode="numeric"
          placeholder="e.g. 192.168.1.100"
          className={cn(fieldClass("destAddr"), isInvalidDestAddr && "border-destructive")}
          title={fieldTitle("destAddr")}
          aria-invalid={isInvalidDestAddr}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`pf-destPort-${index}`}>Destination Port</Label>
        <Input
          id={`pf-destPort-${index}`}
          type="number"
          className={fieldClass("destPort")}
          title={fieldTitle("destPort")}
          value={rule.destPort}
          onChange={(e) => onChange("destPort", e.target.value === "" ? undefined : Number(e.target.value))}
        />
      </div>
    </RuleRow>
  );
}