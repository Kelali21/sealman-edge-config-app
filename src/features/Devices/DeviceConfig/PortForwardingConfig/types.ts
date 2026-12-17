export type Protocol = "tcp" | "udp" | "both";

export type PortForwardingRule = {
  name: string;
  interface: string;
  protocol: Protocol;
  srcPort?: number;
  destAddr: string;
  destPort?: number;
}

export interface PortForwardingConfig {
  rules: PortForwardingRule[];
}
