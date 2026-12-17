import { PortForwardingContext } from "./context";
import { PortForwardingRule } from "./types";
import { useSaveDeviceConfigSection, useSectionForm } from "../state/useSectionForm";

/** Port forwarding tab: edits the desired config held by the shared device config state. */
export default function PortForwardingConfigProvider({ children }: { children: React.ReactNode }) {
  const { form, desiredForm, changes, update } = useSectionForm("port_forwarding");
  const { save, isSaving, error } = useSaveDeviceConfigSection("port_forwarding");

  const addRule = (rule: PortForwardingRule) => {
    update(prev => ({ ...prev, rules: [...prev.rules, rule] }));
  };

  const updateRule = (index: number, rule: PortForwardingRule) => {
    update(prev => ({ ...prev, rules: prev.rules.map((r, i) => (i === index ? rule : r)) }));
  };

  const deleteRule = (index: number) => {
    update(prev => ({ ...prev, rules: prev.rules.filter((_, i) => i !== index) }));
  };

  return (
    <PortForwardingContext.Provider
      value={{
        config: form,
        desiredConfig: desiredForm,
        changes,
        addRule,
        updateRule,
        deleteRule,
        save: () => save(form),
        isSaving,
        saveError: error,
      }}
    >
      {children}
    </PortForwardingContext.Provider>
  );
}
