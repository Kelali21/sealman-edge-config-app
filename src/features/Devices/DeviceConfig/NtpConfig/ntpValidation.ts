export const MAX_FALLBACK_SERVERS = 4;

// Same rule as the backend: the values are rendered into the device config, so only host names and IPv4 addresses.
const HOST_PATTERN = /^(?=.{1,253}$)[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*$/;

export const isValidHost = (value: string) => HOST_PATTERN.test(value);

/** Drops spaces, tabs and the like but keeps the line breaks. */
export const stripWhitespace = (value: string) => value.replace(/[^\S\n]/g, "");

/** The saved space separated list -> one server per line. */
export const fallbackToLines = (value: string) => value.split(/\s+/).filter(Boolean).join("\n");

/** One server per line -> the space separated list which is saved. Empty lines are dropped. */
export const linesToFallback = (text: string) => text.split("\n").filter((line) => line !== "").join(" ");

export interface NtpErrors {
  ntp_server?: string;
  fallback_servers?: string;
}

export function ntpErrors(ntpServer: string, fallbackText: string): NtpErrors {
  const errors: NtpErrors = {};
  if (ntpServer !== "" && !isValidHost(ntpServer)) {
    errors.ntp_server = "Enter a host name or an IPv4 address.";
  }
  const servers = fallbackText.split("\n").filter((line) => line !== "");
  const invalid = servers.find((server) => !isValidHost(server));
  if (servers.length > MAX_FALLBACK_SERVERS) {
    errors.fallback_servers = `At most ${MAX_FALLBACK_SERVERS} fallback servers are supported.`;
  } else if (invalid !== undefined) {
    errors.fallback_servers = `"${invalid}" is not a valid host name or IPv4 address.`;
  }
  return errors;
}
