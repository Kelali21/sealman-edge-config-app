import { draftFromRegistration, draftToRegistration, emptyDraft, emptyRoute, emptyUpstream, uiUpstreamErrors } from "./extensionFormTypes";
import { toAuthorManifest } from "./exportManifest";
import { defaultSlug, describeContribution, emptyUiContribution, uiFieldId, validatePanels } from "./uiDraft";
import { SUPPORTED_OUTLETS } from "./outlets/outlets";
import type { ExtensionRegistration } from "./types";

const fullManifest = (): ExtensionRegistration => ({
  schema_version: 1,
  name: "neuronex",
  description: "",
  upstreams: {
    "neuronex-ui": {
      type: "ui",
      base_url: "http://localhost:8080",
      entry: "/ext-ui/neuronex/remoteEntry.js",
      remote_name: "neuronex",
      required_action: "neuronex.view",
      health_path: "/ext-ui/neuronex/remoteEntry.js",
    },
    "neuronex-module": { type: "iotedge", module_name: "neuronex" },
  },
  actions: [{ name: "neuronex.view", description: "" }],
  routes: [],
  ui: {
    contractVersion: 1,
    contributions: [
      {
        target: "module",
        placement: "tab",
        module: "./MethodsPanel",
        label: "NeuronEX tools",
        path: "tools",
        requiredAction: "device.metadata.write",
        when: { moduleId: ["neuronex-manager"], futureKey: ["a,b", "c"] },
      },
      { target: "future-thing", placement: "someday", module: "./Later", label: "Later" },
    ],
  },
});

describe("ui upstream and panels draft", () => {
  it("round-trips the ui upstream, unknown conditions and unsupported outlets without loss", () => {
    const reg = fullManifest();
    const result = draftToRegistration(draftFromRegistration(reg));
    expect(result.errors).toEqual([]);
    expect(result.registration?.ui).toEqual(reg.ui);
    expect(result.registration?.upstreams["neuronex-ui"]).toMatchObject({
      type: "ui",
      entry: "/ext-ui/neuronex/remoteEntry.js",
      remote_name: "neuronex",
      required_action: "neuronex.view",
    });
    expect(toAuthorManifest(result.registration!).ui).toEqual(reg.ui);
  });

  it("applies suggestions to empty bundle fields only", () => {
    const draft = emptyDraft();
    draft.name = "alpha";
    draft.upstreams = [{ ...emptyUpstream(), key: "ui", type: "ui", base_url: "http://localhost:8080" }];
    const upstream = draftToRegistration(draft).registration?.upstreams.ui;
    expect(upstream).toMatchObject({ entry: "/ext-ui/alpha/remoteEntry.js", remote_name: "alpha" });
    draft.upstreams[0].entry = "/ext-ui/alpha/custom.js";
    draft.upstreams[0].remote_name = "custom";
    expect(draftToRegistration(draft).registration?.upstreams.ui).toMatchObject({ entry: "/ext-ui/alpha/custom.js", remote_name: "custom" });
  });

  it("requires a ui upstream for panels, and a ui upstream gets an (empty) ui section", () => {
    const draft = draftFromRegistration(fullManifest());
    draft.upstreams = draft.upstreams.filter((u) => u.type !== "ui");
    const noUpstream = draftToRegistration(draft);
    expect(noUpstream.registration).toBeUndefined();
    expect(noUpstream.fieldErrors?.[0].id).toBe("ui-add-panel");

    const bare = emptyDraft();
    bare.name = "alpha";
    bare.upstreams = [{ ...emptyUpstream(), key: "ui", type: "ui", base_url: "http://localhost:8080" }];
    expect(draftToRegistration(bare).registration?.ui).toEqual({ contractVersion: 1, contributions: [] });
  });

  it("rejects routes on the ui upstream and a second ui upstream", () => {
    const draft = draftFromRegistration(fullManifest());
    draft.routes = [{ ...emptyRoute("neuronex-ui"), path: "/x" }];
    expect(draftToRegistration(draft).errors.join(" ")).toMatch(/only serves the UI bundle/);
    const two = draftFromRegistration(fullManifest());
    two.upstreams.push({ ...two.upstreams[0], id: "second", key: "other-ui" });
    expect(draftToRegistration(two).errors.join(" ")).toMatch(/only one upstream of type ui/);
  });

  describe("ui upstream validation", () => {
    const base = () => ({ ...emptyUpstream(), key: "ui", type: "ui" as const, base_url: "http://localhost:8080" });
    const ids = (u: ReturnType<typeof base>, name = "alpha") => uiUpstreamErrors(u, name, false).map((e) => e.id);

    it("accepts the suggested defaults", () => {
      expect(ids(base())).toEqual([]);
    });

    it.each([
      "https://evil.example/remoteEntry.js",
      "//evil/remoteEntry.js",
      "/ext-ui/other/remoteEntry.js",
      "/ext-ui/alpha/../x.js",
      "/ext-ui/alpha/a.css",
      "/ext-ui/alpha/a b.js",
      "/ext-ui/alpha/a.js?x=1",
    ])("rejects entry %s", (entry) => {
      const u = base();
      expect(ids({ ...u, entry })).toContain(uiFieldId.upstream(u.id, "entry"));
    });

    it("validates base URL, remote name and extension name", () => {
      const u = base();
      expect(ids({ ...u, base_url: "" })).toContain(uiFieldId.upstream(u.id, "base_url"));
      expect(ids({ ...u, base_url: "http://localhost:8080/prefix" })).toContain(uiFieldId.upstream(u.id, "base_url"));
      expect(ids({ ...u, remote_name: "1bad" })).toContain(uiFieldId.upstream(u.id, "remote_name"));
      expect(ids(u, "bad name")).toContain(uiFieldId.upstream(u.id, "key"));
    });
  });

  describe("panel validation", () => {
    const ctx = { extensionName: "alpha", hasUiUpstream: true };
    const ids = (panels: ReturnType<typeof emptyUiContribution>[]) => validatePanels(panels, ctx).map((e) => e.id);

    it("validates field by field with focusable ids", () => {
      const a = { ...emptyUiContribution(), label: "", module: "Panel" };
      const b = { ...emptyUiContribution(), target: "device", placement: "tab", module: "./P", label: "B", path: "Bad Slug" };
      const c = { ...emptyUiContribution(), target: "device", placement: "tab", module: "./P", label: "C", path: "same" };
      const d = { ...c, id: "d-id", label: "D" };
      expect(ids([a, b, c, d])).toEqual(
        expect.arrayContaining([
          uiFieldId.contribution(a.id, "outlet"),
          uiFieldId.contribution(a.id, "module"),
          uiFieldId.contribution(a.id, "label"),
          uiFieldId.contribution(b.id, "path"),
          uiFieldId.contribution("d-id", "path"),
        ])
      );
    });

    it("validates condition rows", () => {
      const c = {
        ...emptyUiContribution(),
        target: "module",
        placement: "tab",
        module: "./P",
        label: "P",
        conditions: [
          { id: "k1", key: "", values: ["x"] },
          { id: "k2", key: "moduleId", values: [] },
        ],
      };
      expect(ids([c])).toEqual(
        expect.arrayContaining([uiFieldId.condition(c.id, "k1", "key"), uiFieldId.condition(c.id, "k2", "values")])
      );
    });
  });

  it("summarizes panels readably", () => {
    const draft = draftFromRegistration(fullManifest());
    expect(describeContribution(draft.panels[0])).toMatch(/^NeuronEX tools - Module tab - neuronex-manager/);
    expect(describeContribution(draft.panels[1])).toBe("Later - future-thing / someday");
    expect(defaultSlug("NeuronEX tools")).toBe("neuronex-tools");
  });

  it("describes every supported outlet", () => {
    for (const outlet of SUPPORTED_OUTLETS) {
      expect(outlet.label).toBeTruthy();
      expect(outlet.description).toBeTruthy();
    }
    expect(SUPPORTED_OUTLETS).toHaveLength(8);
  });
});
