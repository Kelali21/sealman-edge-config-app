import { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

vi.mock("@/api/edgeConfig/edgeConfigApiHooks", () => ({
  edgeConfigApiHooks: { useGetActions: () => ({ data: [{ name: "device.read" }, { name: "device.metadata.write" }] }) },
}));

vi.mock("@/generated/edge-administration/api", () => ({ edgeApi: { useQuery: () => ({ data: [] }) } }));

import { ExtensionFormFields } from "./ExtensionFormFields";
import { FormErrorSummary } from "./FormErrorSummary";
import { draftFromRegistration, draftToRegistration, emptyDraft, emptyUpstream, type ExtensionFormDraft } from "./extensionFormTypes";
import type { ExtensionRegistration } from "./types";

function baseDraft(withUi = true): ExtensionFormDraft {
  const draft = emptyDraft();
  draft.name = "neuronex";
  draft.upstreams = [
    { ...emptyUpstream(), key: "edge", type: "iotedge", module_name: "m" },
    ...(withUi ? [{ ...emptyUpstream(), key: "neuronex-ui", type: "ui" as const, base_url: "http://localhost:8080", health_path: "" }] : []),
  ];
  return draft;
}

function Harness({ initial, attempt = 0 }: { initial: ExtensionFormDraft; attempt?: number }) {
  const [draft, setDraft] = useState(initial);
  const result = draftToRegistration(draft);
  return (
    <>
      <ExtensionFormFields draft={draft} onChange={setDraft} submitAttempt={attempt} />
      <output data-testid="manifest">{JSON.stringify(result.registration ?? null)}</output>
      <FormErrorSummary messages={attempt > 0 ? result.errors : []} fieldErrors={result.fieldErrors} attempt={attempt} />
    </>
  );
}

const manifest = () => JSON.parse(screen.getByTestId("manifest").textContent ?? "null");
const outletButton = () => screen.getByRole("combobox", { name: /panel 1 location/i });

describe("panels editor", () => {
  it("places panels from a select without writing JSON", async () => {
    const user = userEvent.setup();
    render(<Harness initial={baseDraft()} />);
    expect(screen.queryByText(/where does it appear/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /add panel/i }));
    expect(outletButton()).toHaveFocus();
    await user.click(outletButton());
    await user.type(screen.getByPlaceholderText(/search locations/i), "zzz");
    expect(screen.getByText(/no location matches/i)).toBeInTheDocument();
    await user.clear(screen.getByPlaceholderText(/search locations/i));
    await user.type(screen.getByPlaceholderText(/search locations/i), "module tab");
    await user.click(await screen.findByRole("option", { name: /Module tab/ }));
    expect(outletButton()).toHaveTextContent("module / tab");
    await user.type(screen.getByLabelText("Label"), "NeuronEX tools");
    await user.type(screen.getByLabelText("Module"), "./MethodsPanel");
    expect(manifest().ui).toEqual({
      contractVersion: 1,
      contributions: [{ target: "module", placement: "tab", module: "./MethodsPanel", label: "NeuronEX tools" }],
    });
    expect(manifest().upstreams["neuronex-ui"]).toMatchObject({ entry: "/ext-ui/neuronex/remoteEntry.js", remote_name: "neuronex" });
    // no summary box, no collapsible "advanced" section
    expect(screen.queryByLabelText(/summary of placement/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/advanced/i)).not.toBeInTheDocument();
  });

  it("records a condition in the 'When' subbox", async () => {
    const user = userEvent.setup();
    render(<Harness initial={baseDraft()} />);
    await user.click(screen.getByRole("button", { name: /add panel/i }));
    await user.click(screen.getByRole("button", { name: /add condition/i }));
    await user.type(screen.getByLabelText("Condition 1 context field"), "moduleId");
    await user.type(screen.getByLabelText("Condition 1 matching values"), "opcua{Enter}");
    expect(screen.getByText("When")).toBeInTheDocument();
    expect(screen.getByText("opcua")).toBeInTheDocument();
  });

  it("explains that panels need a ui upstream and disables adding", () => {
    render(<Harness initial={baseDraft(false)} />);
    expect(screen.getByText(/add an upstream of type/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /add panel/i })).toBeDisabled();
  });

  it("keeps an imported unsupported location visible with a warning", () => {
    const imported: ExtensionRegistration = {
      schema_version: 1,
      name: "neuronex",
      description: "",
      upstreams: { "neuronex-ui": { type: "ui", base_url: "http://localhost:8080", entry: "/ext-ui/neuronex/remoteEntry.js", remote_name: "neuronex" } },
      routes: [],
      ui: { contractVersion: 1, contributions: [{ target: "future", placement: "someday", module: "./X", label: "Later", when: { custom: ["a"] } }] },
    };
    render(<Harness initial={draftFromRegistration(imported)} />);
    expect(screen.getAllByText(/not available in this (sealman )?version/i).length).toBeGreaterThan(0);
    expect(outletButton()).toHaveTextContent("future / someday");
    expect(manifest().ui.contributions[0].target).toBe("future");
  });

  it("shows errors only after a failed save, as a linked summary", async () => {
    const user = userEvent.setup();
    const initial = baseDraft();
    const { rerender } = render(<Harness initial={initial} />);
    await user.click(screen.getByRole("button", { name: /add panel/i }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    rerender(<Harness initial={initial} attempt={1} />);
    const alerts = await screen.findAllByRole("alert");
    expect(within(alerts[alerts.length - 1]).getAllByRole("button").length).toBeGreaterThan(0);
  });

  it("confirms before removing a panel with content and keeps the others", async () => {
    const user = userEvent.setup();
    render(<Harness initial={baseDraft()} />);
    await user.click(screen.getByRole("button", { name: /add panel/i }));
    await user.type(screen.getAllByLabelText("Label")[0], "First");
    await user.click(screen.getByRole("button", { name: /add panel/i }));
    await user.type(screen.getAllByLabelText("Label")[1], "Second");
    await user.click(screen.getByRole("button", { name: /remove panel first/i }));
    expect(await screen.findByText(/remove this panel\?/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^remove$/i }));
    expect(screen.getAllByLabelText("Label")).toHaveLength(1);
    expect(screen.getByLabelText("Label")).toHaveValue("Second");
  });
});

describe("ui upstream fields", () => {
  it("labels the fields with their plain manifest names", async () => {
    render(<Harness initial={baseDraft()} />);
    expect(screen.getAllByPlaceholderText("/ext-ui/neuronex/remoteEntry.js").length).toBeGreaterThan(0);
    expect(screen.getByPlaceholderText("neuronex")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: /Required action/ })).toHaveTextContent("None");
    for (const label of ["Entry", "Remote name", "Required action"]) expect(screen.getAllByText(label, { exact: true }).length).toBeGreaterThan(0);
  });
});
