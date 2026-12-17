import { describe, expect, it } from "vitest";
import { fallbackToLines, linesToFallback, ntpErrors, stripWhitespace } from "../ntpValidation";

describe("ntp validation", () => {
  it("converts between the saved list and one server per line", () => {
    expect(fallbackToLines("a.example.com b.example.com")).toBe("a.example.com\nb.example.com");
    expect(linesToFallback("a.example.com\n\nb.example.com\n")).toBe("a.example.com b.example.com");
    expect(fallbackToLines("")).toBe("");
  });

  it("strips every whitespace but the line breaks", () => {
    expect(stripWhitespace(" a .b\t\r\nc ")).toBe("a.b\nc");
  });

  it("accepts host names and IPv4 addresses", () => {
    expect(ntpErrors("ntp.example.com", "10.0.0.1\npool-1.ntp.org")).toEqual({});
    expect(ntpErrors("", "")).toEqual({});
  });

  it("rejects what is no host name", () => {
    expect(ntpErrors("bad_host", "").ntp_server).toBeDefined();
    expect(ntpErrors("", 'ok.example.com\nbad"host').fallback_servers).toContain('"bad"host"');
    expect(ntpErrors("", "-a.example.com").fallback_servers).toBeDefined();
  });

  it("allows at most 4 fallback servers", () => {
    expect(ntpErrors("", "a.com\nb.com\nc.com\nd.com")).toEqual({});
    expect(ntpErrors("", "a.com\nb.com\nc.com\nd.com\ne.com").fallback_servers).toBe("At most 4 fallback servers are supported.");
  });
});
