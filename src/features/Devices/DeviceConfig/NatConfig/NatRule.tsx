import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { components } from "@/generated/edge-administration/types";
import { useState, useContext } from "react";
import { DeviceNatConfigRulesContext } from "./context";
import { DeleteNatRule } from "./DeleteNatRule";
import NatModeHelp from "./NatModeHelp";
import { parseRuleName } from "@/utils/parseRuleName";
import { RuleRow } from "../RuleConfigSection";
import { cn } from "@/lib/utils";
import { CHANGED_FIELD_CLASS, DIRTY_FIELD_CLASS, findDesiredRow, formatOldValue, getRowChanges, isRowFieldDirty } from "../state/deviceConfigChanges";
import { useLanInterfaces } from "../state/context";
import { deviceConfigMessages as msg } from "../state/deviceConfigMessages";

type NatRuleValue = components["schemas"]["NatRule"]

export const NAT_MODE_OPTIONS: { label: string; value: NatRuleValue["mode"] }[] = [
  { label: "DNAT + SNAT (1:1 NAT)", value: "both" },
  { label: "DNAT only", value: "dnat" },
  { label: "SNAT only", value: "snat" },
]

export default function NatRule({ index, rule }: {index: number, rule: NatRuleValue}) {
  const { updateRule, changes, desiredNatConfig }  = useContext(DeviceNatConfigRulesContext)
  const lanInterfaces = useLanInterfaces()
  const rowChanges = getRowChanges(changes ?? [], index, rule.name)
  const desiredRule = findDesiredRow(desiredNatConfig?.nat_rules ?? [], index, rule.name)
  // Only meaningful once a saved state is known (stays quiet in isolation)
  const fieldClass = (field: keyof typeof rule) => {
    const change = rowChanges.fields.get(field)
    return cn(
      change && CHANGED_FIELD_CLASS,
      desiredNatConfig && isRowFieldDirty(rule, desiredRule, field) && DIRTY_FIELD_CLASS,
    )
  }
  const fieldTitle = (field: keyof typeof rule) => {
    const old = formatOldValue(rowChanges.fields.get(field))
    return old === undefined ? undefined : msg.changes.currentOnDevice(old)
  }
  const [nameError, setNameError] = useState<string | null>(null)

  const handleOnChange = ({name, value}: {name: keyof components["schemas"]["NatRule"], value: string}) => {
    if (name === "name") {
      const { value: parsed, error } = parseRuleName(value)
      setNameError(error)
      updateRule({
        index,
        rule: {
          ...rule,
          name: error ? value : parsed,
        }
      })
    } else {
      updateRule({
        index,
        rule: {
          ...rule,
          [name]: value
        }
      })
    }
  }

  const handleSelect = <K extends "fromInterface" | "toInterface" | "mode">(name: K, value: NatRuleValue[K]) => {
    updateRule({ index, rule: { ...rule, [name]: value } })
  }

  const interfaceSelect = (name: "fromInterface" | "toInterface", label: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={`${name}-${index}`}>{label}</Label>
      <Select value={rule[name]} onValueChange={(value) => handleSelect(name, value as NatRuleValue[typeof name])}>
        <SelectTrigger id={`${name}-${index}`} className={fieldClass(name)} title={fieldTitle(name)}>
          <SelectValue placeholder="Select" />
        </SelectTrigger>
        <SelectContent>
          {lanInterfaces.map((lan) => (
            <SelectItem key={lan} value={lan}>{lan.toUpperCase()}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )

  return (
    <RuleRow onDelete={<DeleteNatRule index={index}/>} changed={rowChanges.isNewRow}>
      <div className="space-y-1.5">
        <Label htmlFor={`name-${index}`}>Name</Label>
        <Input
          id={`name-${index}`}
          value={rule.name}
          className={cn(fieldClass("name"), nameError && "border-destructive")}
          title={fieldTitle("name")}
          aria-invalid={!!nameError}
          onChange={e => handleOnChange({
            name: "name",
            value: (e.target as HTMLInputElement).value
          })}
        />
        {nameError && <p className="text-xs text-destructive">{nameError}</p>}
      </div>
      {interfaceSelect("fromInterface", "External interface")}
      <div className="space-y-1.5">
        <Label htmlFor={`extIp-${index}`}>External IP</Label>
        <Input id={`extIp-${index}`} value={rule.extIp} placeholder="e.g. 10.0.0.10" className={fieldClass("extIp")} title={fieldTitle("extIp")} onChange={e => handleOnChange({
          name: "extIp",
          value: (e.target as HTMLInputElement).value
        })}/>
      </div>
      {interfaceSelect("toInterface", "Internal interface")}
      <div className="space-y-1.5">
        <Label htmlFor={`intIp-${index}`}>Internal IP</Label>
        <Input id={`intIp-${index}`} value={rule.intIp} placeholder="e.g. 192.168.1.100" className={fieldClass("intIp")} title={fieldTitle("intIp")} onChange={e => handleOnChange({
          name: "intIp",
          value: (e.target as HTMLInputElement).value
        })}/>
      </div>
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5">
          <Label htmlFor={`mode-${index}`}>Mode</Label>
          <NatModeHelp />
        </div>
        <Select value={rule.mode} onValueChange={(value) => handleSelect("mode", value as NatRuleValue["mode"])}>
          <SelectTrigger id={`mode-${index}`} className={fieldClass("mode")} title={fieldTitle("mode")}>
            <SelectValue placeholder="Select" />
          </SelectTrigger>
          <SelectContent>
            {NAT_MODE_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </RuleRow>
  )
}
