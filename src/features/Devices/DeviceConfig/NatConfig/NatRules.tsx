import React, { useContext } from "react";
import { DeviceNatConfigRulesContext } from "./context";
import NatRule from "./NatRule";
import SaveNat from "./SaveNatConfig";
import { RuleConfigSection } from "../RuleConfigSection";
import { RemovedRowsNote, SaveErrorAlert } from "../state/SectionFeedback";
import { useLanInterfaces } from "../state/context";

export default function NatRules() {
  const { natConfig, addNatRule, changes, postError } = useContext(DeviceNatConfigRulesContext)
  const lanInterfaces = useLanInterfaces()
  const rules = natConfig?.nat_rules ?? []

  const handleOnClick = () => {
    // The classic case: an address on LAN2 for a machine behind LAN3 (behind LAN1 on devices without LAN3)
    addNatRule({
      extIp: "10.0.0.1",
      intIp: "127.0.0.1",
      name: "new_rule_name",
      fromInterface: "lan2",
      toInterface: lanInterfaces.includes("lan3") ? "lan3" : "lan1",
      mode: "both",
    })
  }

  return (
    <RuleConfigSection
      title="NAT"
      description="Make a machine behind one LAN interface reachable under an external IP on another one. Any combination of LAN interfaces can be used. NAT is enabled automatically as soon as at least one rule is defined."
      onAdd={handleOnClick}
      isEmpty={rules.length === 0}
      emptyMessage="No NAT rules defined – NAT is disabled."
      footer={<SaveNat />}
      notice={
        <>
          <RemovedRowsNote changes={changes ?? []} />
          <SaveErrorAlert error={postError} />
        </>
      }
    >
      {rules.map((r, i) => (
        <React.Fragment key={i}>
          <NatRule index={i} rule={r}/>
        </React.Fragment>
      ))}
    </RuleConfigSection>
  )
}
