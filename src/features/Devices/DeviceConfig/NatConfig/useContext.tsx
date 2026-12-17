import useGetSmartEmsStatus from "@/generated/edge-administration/hooks/useGetSmartEmsStatus"
import { components } from "@/generated/edge-administration/types"
import { NatConfigRulesContextType } from "./context"
import { useSaveDeviceConfigSection, useSectionForm } from "../state/useSectionForm"

/** NAT tab: edits the desired config held by the shared device config state, saving stores it as desired only. */
export default function useDeviceNatConfigContext(deviceId: string): NatConfigRulesContextType {
  const { data: smartEmsData, isLoading } = useGetSmartEmsStatus(deviceId ?? "")
  const { form, desiredForm, changes, update } = useSectionForm("nat")
  const { save, isSaving, error } = useSaveDeviceConfigSection("nat")

  const addNatRule = (rule: components["schemas"]["NatRule"]) => {
    update(p => ({ nat_enabled: true, nat_rules: [...p.nat_rules, rule] }))
  }

  const updateRule = ({index, rule}: {index: number, rule: components["schemas"]["NatRule"]}) => {
    update(p => ({ ...p, nat_rules: p.nat_rules.map((r, i) => (i === index ? { ...r, ...rule } : r)) }))
  }

  const deleteRule = (index: number) => {
    update(p => {
      const nat_rules = p.nat_rules.filter((_, i) => i !== index)
      return { nat_enabled: nat_rules.length > 0, nat_rules }
    })
  }

  const postConfig = () => save(form)

  return {
    smartEmsData,
    natConfig: form,
    desiredNatConfig: desiredForm,
    changes,
    addNatRule,
    updateRule,
    deleteRule,
    postConfig,
    postError: error,
    isLoading,
    postIsPending: isSaving,
    deviceId,
  }
}
