import { usePortForwardingConfig } from "./useContext";
import PortForwardingRules from "./PortForwardingRules";
import { RuleConfigSection } from "../RuleConfigSection";
import { RemovedRowsNote, SaveErrorAlert } from "../state/SectionFeedback";


export default function PortForwardingConfig({ footer }: { footer?: React.ReactNode }) {
  const { config, addRule, changes, saveError } = usePortForwardingConfig();

  return (
    <RuleConfigSection
      title="Port Forwarding"
      description="Forward incoming traffic on a port of a LAN interface to a port of a device in any network."
      onAdd={() =>
        addRule({
          name: "",
          interface: "",
          protocol: "tcp",
          srcPort: 0,
          destAddr: "",
          destPort: 0,
        })
      }
      isEmpty={!config?.rules?.length}
      emptyMessage="No port forwarding rules defined."
      footer={footer}
      notice={
        <>
          <RemovedRowsNote changes={changes} />
          <SaveErrorAlert error={saveError} />
        </>
      }
    >
      <PortForwardingRules />
    </RuleConfigSection>
  );
}
