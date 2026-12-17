import { toAuthorManifest } from "./exportManifest";
import {
  draftFromRegistration,
  draftToRegistration,
  emptyDraft,
  emptyRoute,
  emptyUpstream,
  HTTP_METHODS,
  type ExtensionFormDraft,
} from "./extensionFormTypes";

function validDraft(): ExtensionFormDraft {
  const draft = emptyDraft();
  draft.name = "catalog";
  const upstream = emptyUpstream();
  upstream.key = "svc";
  upstream.base_url = "http://catalog-service:8080/api";
  draft.upstreams = [upstream];
  const route = emptyRoute("svc");
  route.path = "/catalog/{item_id}";
  route.upstream_path = "/items/{item_id}";
  draft.routes = [route];
  return draft;
}

function validRegistration() {
  const registration = draftToRegistration(validDraft()).registration;
  if (!registration) throw new Error("fixture draft must be valid");
  return registration;
}

describe("extension manifest form contract", () => {
  it("keeps the ui section through the edit form round trip", () => {
    const base = validRegistration();
    const reg = {
      ...base,
      upstreams: {
        ...base.upstreams,
        "catalog-ui": {
          type: "ui" as const,
          base_url: "http://catalog-service:8080",
          entry: "/ext-ui/catalog/remoteEntry.js",
          remote_name: "a",
          required_action: null,
          health_path: "/ext-ui/catalog/remoteEntry.js",
        },
      },
      ui: {
        contractVersion: 1 as const,
        contributions: [{ target: "global", placement: "section", module: "./P", label: "A" }],
      },
    };
    const back = draftToRegistration(draftFromRegistration(reg)).registration;
    expect(back?.ui).toEqual(reg.ui);
    expect(back?.upstreams["catalog-ui"]).toMatchObject({ type: "ui", entry: "/ext-ui/catalog/remoteEntry.js", remote_name: "a" });
    expect(toAuthorManifest(reg).ui).toEqual(reg.ui);
  });

  it("keeps core_permissions through the edit form round trip and the export", () => {
    const reg = { ...validRegistration(), core_permissions: ["device.read", "device.endpoint.read"] };
    const back = draftToRegistration(draftFromRegistration(reg)).registration;
    expect(back?.core_permissions).toEqual(reg.core_permissions);
    expect(toAuthorManifest(reg).core_permissions).toEqual(reg.core_permissions);
  });

  it("tells an empty core_permissions list apart from a manifest without the field", () => {
    // An empty list removes the permissions. Without the field the API keeps the stored list,
    // and an API that does not know the field refuses a body that has it.
    const base = validRegistration();
    const emptied = draftToRegistration(draftFromRegistration({ ...base, core_permissions: [] })).registration;
    expect(emptied?.core_permissions).toEqual([]);
    const absent = draftToRegistration(draftFromRegistration(base)).registration;
    expect(absent && "core_permissions" in absent).toBe(false);
  });

  it("fills backend defaults for fields a pasted manifest leaves out", () => {
    const pasted = {
      name: "catalog",
      upstreams: { svc: { type: "http", base_url: "http://catalog-service:8080" } },
      routes: [{ upstream: "svc", path: "/catalog", method: "GET", query_params: [{ name: "q" }] }],
    } as unknown as Parameters<typeof draftFromRegistration>[0];
    const result = draftToRegistration(draftFromRegistration(pasted));
    expect(result.errors).toEqual([]);
    expect(result.registration?.upstreams.svc).toMatchObject({ health_path: "/health", version_field: "version" });
    expect(result.registration?.routes?.[0].query_params?.[0]).toMatchObject({ type: "string", required: true });
  });

  it("matches the backend method set and device scope default", () => {
    expect(HTTP_METHODS).toEqual(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]);
    expect(emptyRoute().scope_param).toBe("device_id");
  });

  it.each([
    "not a URL",
    "ftp://catalog-service/files",
    "http://user:secret@catalog-service",
    "http://catalog-service/api?token=secret",
    "http://catalog-service/api#fragment",
  ])("rejects invalid HTTP base URL %s", (baseUrl) => {
    const draft = validDraft();
    draft.upstreams[0].base_url = baseUrl;

    const result = draftToRegistration(draft);

    expect(result.registration).toBeUndefined();
    expect(result.errors.some((error) => error.includes("base URL"))).toBe(true);
  });

  it("rejects relative paths and unavailable upstream placeholders", () => {
    const draft = validDraft();
    draft.routes[0].path = "catalog/{item_id}";
    draft.routes[0].upstream_path = "/items/{missing_id}";

    const result = draftToRegistration(draft);

    expect(result.registration).toBeUndefined();
    expect(result.errors).toEqual(expect.arrayContaining([
      expect.stringContaining("path must start with exactly one '/'"),
      expect.stringContaining("unavailable placeholders: missing_id"),
    ]));
  });

  it("defaults an empty HTTP upstream path to the public route path", () => {
    const draft = validDraft();
    draft.routes[0].upstream_path = "";

    const result = draftToRegistration(draft);

    expect(result.errors).toEqual([]);
    expect(result.registration?.routes[0].upstream_path).toBe("/catalog/{item_id}");
  });

  it("rejects a method outside the backend method set", () => {
    const draft = validDraft();
    draft.routes[0].method = "TRACE" as typeof draft.routes[0]["method"];

    const result = draftToRegistration(draft);

    expect(result.registration).toBeUndefined();
    expect(result.errors.some((error) => error.includes('unsupported HTTP method "TRACE"'))).toBe(true);
  });

  it("preserves device visibility through import and export", () => {
    const draft = validDraft();
    draft.routes[0].visibility = "device";
    const result = draftToRegistration(draft);
    expect(result.errors).toEqual([]);
    expect(result.registration?.routes[0].visibility).toBe("device");
    expect(draftFromRegistration(result.registration!).routes[0].visibility).toBe("device");
  });

  it("does not allow device routes to target IoT Edge upstreams", () => {
    const draft = validDraft();
    draft.routes[0].visibility = "device";
    draft.upstreams[0].type = "iotedge";
    draft.upstreams[0].module_name = "test-module";
    draft.routes[0].iotedge_method_name = "test-method";
    expect(draftToRegistration(draft).errors).toContainEqual(expect.stringContaining("device routes require an HTTP upstream"));
  });
});