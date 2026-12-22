import { describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import FieldsEditor, { FieldDefinition, FieldRow, buildFieldsPayload, buildMappingPayload, rowsFromFields } from "../FieldsEditor";
import { ENDPOINT_ROLE_OPTIONS, SERVICE_ROLE_OPTIONS } from "../typeRoles";

function stringField(label: string): FieldDefinition {
  return { type: "string", label, required: false, ui: "input", default: null, changeable: true, show_in_list: true };
}

describe("rowsFromFields", () => {
  it("takes each row's role from the mapping", () => {
    const rows = rowsFromFields({ addr: stringField("Address"), note: stringField("Note") }, { addr: "ip" });
    expect(rows.map((r) => [r.key, r.role])).toEqual([["addr", "ip"], ["note", null]]);
  });

  it("leaves roles empty without a mapping", () => {
    expect(rowsFromFields({ addr: stringField("Address") })[0].role).toBeNull();
  });
});

describe("buildMappingPayload", () => {
  it("maps the current, trimmed key of a renamed row", () => {
    const rows = rowsFromFields({ addr: stringField("Address"), title: stringField("Title") }, { addr: "ip", title: "name" });
    rows[0] = { ...rows[0], key: " host " };
    expect(buildMappingPayload(rows)).toEqual({ host: "ip", title: "name" });
  });

  it("skips rows without a role or without a key", () => {
    const rows = rowsFromFields({ a: stringField("A"), b: stringField("B") }, { a: "ip" });
    rows[0] = { ...rows[0], key: "  " };
    expect(buildMappingPayload(rows)).toEqual({});
  });
});

describe("buildFieldsPayload list definitions", () => {
  it("sends removed list item fields as null and omits server-owned item_order", () => {
    const equipment: FieldDefinition = {
      type: "list",
      label: "Equipment",
      required: false,
      ui: null,
      default: null,
      changeable: true,
      show_in_list: true,
      item_fields: {
        serial: { ...stringField("Serial"), item_fields: null, item_order: null },
        model: stringField("Model"),
      },
      item_order: ["serial", "model"],
    };
    const rows = rowsFromFields({ equipment });
    rows[0] = {
      ...rows[0],
      definition: { ...equipment, item_fields: { serial: stringField("Serial") } },
    };

    const payload = buildFieldsPayload(rows, ["equipment"], { equipment });

    expect(payload.equipment).toMatchObject({
      type: "list",
      item_fields: { serial: stringField("Serial"), model: null },
    });
    expect(payload.equipment).not.toHaveProperty("item_order");
    expect(payload.equipment?.item_fields?.serial).not.toHaveProperty("item_order");
    expect(payload.equipment?.item_fields?.serial).not.toHaveProperty("item_fields");
  });

  it("clears the previous item schema when converting a list to a scalar", () => {
    const original: FieldDefinition = {
      ...stringField("Equipment"), type: "list", ui: null,
      item_fields: { serial: stringField("Serial") }, item_order: ["serial"],
    };
    const rows = rowsFromFields({ equipment: original });
    rows[0] = { ...rows[0], definition: stringField("Equipment") };
    expect(buildFieldsPayload(rows, ["equipment"], { equipment: original }).equipment)
      .toMatchObject({ type: "string", item_fields: null });
  });
});

describe("FieldsEditor role selector", () => {
  it("is not rendered without roleOptions", () => {
    render(<FieldsEditor rows={rowsFromFields({ addr: stringField("A") })} onChange={() => {}} />);
    expect(screen.queryByLabelText("Role of field addr")).not.toBeInTheDocument();
  });

  it("disables a role another field already has", () => {
    const rows = rowsFromFields({ addr: stringField("A"), title: stringField("T") }, { addr: "ip" });
    render(<FieldsEditor rows={rows} onChange={() => {}} roleOptions={ENDPOINT_ROLE_OPTIONS} />);
    const titleRole = screen.getByLabelText("Role of field title");
    expect(within(titleRole).getByRole("option", { name: "IP" })).toBeDisabled();
    expect(within(titleRole).getByRole("option", { name: "Name" })).not.toBeDisabled();
    expect(within(screen.getByLabelText("Role of field addr")).getByRole("option", { name: "IP" })).not.toBeDisabled();
  });

  it("sets the row's role on change", async () => {
    const onChange = vi.fn();
    render(<FieldsEditor rows={rowsFromFields({ title: stringField("T") })} onChange={onChange} roleOptions={ENDPOINT_ROLE_OPTIONS} />);
    await userEvent.selectOptions(screen.getByLabelText("Role of field title"), "name");
    expect(onChange).toHaveBeenCalledWith([expect.objectContaining({ key: "title", role: "name" })]);
  });

  it("clears the role when None is chosen", async () => {
    const onChange = vi.fn();
    render(<FieldsEditor rows={rowsFromFields({ addr: stringField("A") }, { addr: "ip" })} onChange={onChange} roleOptions={ENDPOINT_ROLE_OPTIONS} />);
    await userEvent.selectOptions(screen.getByLabelText("Role of field addr"), "");
    expect(onChange).toHaveBeenCalledWith([expect.objectContaining({ key: "addr", role: null })]);
  });

  it("disables roles whose field type differs from the row's type", () => {
    const rows = rowsFromFields({ count: { ...stringField("C"), type: "integer", ui: "number" }, addr: stringField("A") });
    const { rerender } = render(<FieldsEditor rows={rows} onChange={() => {}} roleOptions={ENDPOINT_ROLE_OPTIONS} />);
    const intRole = screen.getByLabelText("Role of field count");
    expect(within(intRole).getByRole("option", { name: "IP" })).toBeDisabled();
    expect(within(intRole).getByRole("option", { name: "Name" })).toBeDisabled();
    rerender(<FieldsEditor rows={rows} onChange={() => {}} roleOptions={SERVICE_ROLE_OPTIONS} />);
    expect(within(screen.getByLabelText("Role of field addr")).getByRole("option", { name: "Port" })).toBeDisabled();
    expect(within(screen.getByLabelText("Role of field count")).getByRole("option", { name: "Port" })).not.toBeDisabled();
  });

  it("disables the selector while the key is empty", () => {
    const rows = rowsFromFields({ a: stringField("A") });
    rows[0] = { ...rows[0], key: "  " };
    render(<FieldsEditor rows={rows} onChange={() => {}} roleOptions={ENDPOINT_ROLE_OPTIONS} />);
    expect(screen.getByLabelText("Role of field")).toBeDisabled();
  });

  it("clears the role when the field type changes to one that does not fit", async () => {
    // jsdom lacks these; Radix Select needs them to open
    Element.prototype.hasPointerCapture ??= () => false;
    Element.prototype.setPointerCapture ??= () => {};
    Element.prototype.releasePointerCapture ??= () => {};
    Element.prototype.scrollIntoView ??= () => {};
    const onChange = vi.fn();
    render(<FieldsEditor rows={rowsFromFields({ addr: stringField("A") }, { addr: "ip" })} onChange={onChange} roleOptions={ENDPOINT_ROLE_OPTIONS} />);
    const typeTrigger = screen.getAllByRole("combobox").find((el) => el.tagName === "BUTTON")!;
    await userEvent.click(typeTrigger);
    await userEvent.click(await screen.findByRole("option", { name: /integer/i }));
    expect(onChange).toHaveBeenCalledWith([expect.objectContaining({ key: "addr", role: null })]);
  });

  it("carries the role to a key renamed through the key input", async () => {
    const latest: { rows: FieldRow[] } = { rows: [] };
    function Harness() {
      const [rows, setRows] = useState(() => rowsFromFields({ addr: stringField("A") }, { addr: "ip" }));
      return (
        <FieldsEditor
          rows={rows}
          onChange={(next) => {
            latest.rows = next;
            setRows(next);
          }}
          roleOptions={ENDPOINT_ROLE_OPTIONS}
        />
      );
    }
    render(<Harness />);
    const keyInput = screen.getByPlaceholderText("field_key");
    await userEvent.clear(keyInput);
    await userEvent.type(keyInput, "host");
    expect(buildMappingPayload(latest.rows)).toEqual({ host: "ip" });
  });
});

describe("FieldsEditor list visibility", () => {
  it("updates show_in_list when the toggle changes", async () => {
    const onChange = vi.fn();
    render(
      <FieldsEditor
        rows={rowsFromFields({ serial: stringField("Serial") })}
        onChange={onChange}
        showListVisibility
      />,
    );

    await userEvent.click(screen.getAllByRole("switch")[2]);

    expect(onChange).toHaveBeenCalledWith([
      expect.objectContaining({
        key: "serial",
        definition: expect.objectContaining({ show_in_list: false }),
      }),
    ]);
  });

  it("keeps toggle explanations on the info buttons instead of native hover titles", () => {
    render(
      <FieldsEditor
        rows={rowsFromFields({ serial: stringField("Serial") })}
        onChange={() => {}}
        showListVisibility
      />,
    );

    expect(screen.getByText("Changeable").closest("label")).not.toHaveAttribute("title");
    expect(screen.getByText("Show in list").closest("label")).not.toHaveAttribute("title");
    expect(screen.getAllByRole("button", { name: "Field information" })).toHaveLength(10);
  });
});

describe("FieldsEditor file type", () => {
  function openTypeSelect() {
    Element.prototype.hasPointerCapture ??= () => false;
    Element.prototype.setPointerCapture ??= () => {};
    Element.prototype.releasePointerCapture ??= () => {};
    Element.prototype.scrollIntoView ??= () => {};
    return userEvent.click(screen.getAllByRole("combobox")[0]);
  }

  it("offers File on every type kind but not as a sub-field", async () => {
    const rows = rowsFromFields({ addr: stringField("A") });
    const { unmount } = render(<FieldsEditor rows={rows} onChange={() => {}} />);
    await openTypeSelect();
    expect(screen.getByRole("option", { name: "File" })).toBeInTheDocument();
    unmount();

    render(<FieldsEditor rows={rows} onChange={() => {}} supportsFileFields={false} />);
    await openTypeSelect();
    expect(screen.queryByRole("option", { name: "File" })).not.toBeInTheDocument();
  });

  it("switching a string row with options to File drops everything a file cannot have", async () => {
    const onChange = vi.fn();
    const rows = rowsFromFields({
      cert: { ...stringField("Cert"), ui: "select", options: ["a", "b"], default: "a", required: true, changeable: false, validation: { pattern: "x", exclusive_minimum: false, exclusive_maximum: false } },
    });
    render(<FieldsEditor rows={rows} onChange={onChange} />);
    await openTypeSelect();
    await userEvent.click(await screen.findByRole("option", { name: "File" }));
    const [next] = onChange.mock.calls[0][0] as FieldRow[];
    expect(next.optionsText).toBe("");
    expect(next.definition).toEqual({
      type: "file",
      label: "Cert",
      required: false,
      changeable: true,
      show_in_list: true,
      secret: false,
    });
  });

  it("switching a secret file back to string leaves no secret in the payload", async () => {
    const onChange = vi.fn();
    const rows = rowsFromFields({
      key: { type: "file", label: "Key", required: false, changeable: true, show_in_list: true, secret: true },
    });
    render(<FieldsEditor rows={rows} onChange={onChange} />);
    await openTypeSelect();
    await userEvent.click(await screen.findByRole("option", { name: "String" }));
    const next = onChange.mock.calls[0][0] as FieldRow[];
    expect(buildFieldsPayload(next, ["key"]).key).not.toHaveProperty("secret");
  });

  it("shows only the controls a file field has", () => {
    const rows = rowsFromFields({
      key: { type: "file", label: "Key", required: false, changeable: true, show_in_list: true, secret: true },
    });
    render(<FieldsEditor rows={rows} onChange={() => {}} showListVisibility />);
    expect(screen.getByText("Secret")).toBeInTheDocument();
    expect(screen.getByText("Show in list")).toBeInTheDocument();
    for (const gone of ["Widget", "Required", "Changeable", "Default value", "Validation options", "Options (comma separated)"]) {
      expect(screen.queryByText(gone)).not.toBeInTheDocument();
    }
    expect(screen.queryByText("Test this field")).not.toBeInTheDocument();
  });

  it("sends only what a file field has", () => {
    const rows = rowsFromFields({
      key: {
        type: "file",
        label: "Key",
        description: "Private key",
        required: true,
        changeable: false,
        show_in_list: false,
        secret: true,
        ui: "input",
        options: ["x"],
        default: "x",
        validation: { exclusive_minimum: false, exclusive_maximum: false },
      },
    });
    expect(buildFieldsPayload(rows, ["key"]).key).toEqual({
      type: "file",
      label: "Key",
      description: "Private key",
      secret: true,
      required: false,
      show_in_list: false,
    });
  });
});

describe("FieldsEditor default removal", () => {
  it.each([
    { type: "string" as const, ui: "input" as const, value: "" },
    { type: "integer" as const, ui: "number" as const, value: 0 },
    { type: "boolean" as const, ui: "toggle" as const, value: false },
  ])("explicitly clears a $type default without substituting an empty value", async ({ type, ui, value }) => {
    const original: FieldDefinition = { ...stringField("Value"), type, ui, default: value };
    const onChange = vi.fn();
    render(<FieldsEditor rows={rowsFromFields({ value: original })} onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: "Clear default for value" }));
    const rows: FieldRow[] = onChange.mock.calls[0][0];
    expect(buildFieldsPayload(rows, ["value"], { value: original }).value).toHaveProperty("default", null);
  });
});
