import { describe, expect, it } from "vitest";
import { findDesiredRow, formatOldValue, getLanChanges, getRemovedRows, getRowChanges, isRowFieldDirty } from "../deviceConfigChanges";
import { change } from "./fixtures";

describe("getRowChanges", () => {
  const changes = [
    change({ path: "rules.0.srcPort", change: "modified", field: "srcPort", row_index: 0, row_key: "web", old: 80, new: 81 }),
    change({ path: "rules.1", change: "added", row_index: 1, row_key: "ssh" }),
    change({ path: "rules.2", change: "removed", row_key: "old-rule", old: { name: "old-rule" } }),
  ];

  it("maps a modified field to the row's input", () => {
    const row = getRowChanges(changes, 0, "web");
    expect(row.isNewRow).toBe(false);
    expect([...row.fields.keys()]).toEqual(["srcPort"]);
  });

  it("marks a whole added row (added without a field)", () => {
    const row = getRowChanges(changes, 1, "ssh");
    expect(row.isNewRow).toBe(true);
    expect(row.fields.size).toBe(0);
  });

  it("marks the added row's inputs when the server lists them per field", () => {
    const row = getRowChanges(
      [change({ path: "rules.1.destPort", change: "added", field: "destPort", row_index: 1, row_key: "ssh" })],
      1,
      "ssh",
    );
    expect([...row.fields.keys()]).toEqual(["destPort"]);
  });

  it("matches by rule name so marks follow the row when the user deleted another row", () => {
    expect(getRowChanges(changes, 0, "ssh").isNewRow).toBe(true);
    expect(getRowChanges(changes, 1, "ssh").isNewRow).toBe(true);
    expect(getRowChanges(changes, 1, "web").fields.size).toBe(1);
  });

  it("falls back to the row index when the server gave no key", () => {
    const row = getRowChanges([change({ path: "rules.3.name", change: "modified", field: "name", row_index: 3 })], 3, "anything");
    expect([...row.fields.keys()]).toEqual(["name"]);
  });

  it("never marks a row for a removed change", () => {
    const row = getRowChanges(changes, 2, "old-rule");
    expect(row.isNewRow).toBe(false);
    expect(row.fields.size).toBe(0);
  });

  it("derives the field from a deep path when the server sent no field name", () => {
    const row = getRowChanges([change({ path: "nat_rules.0.extIp", change: "modified", row_index: 0, row_key: "a" })], 0, "a");
    expect([...row.fields.keys()]).toEqual(["extIp"]);
  });
});

describe("getRemovedRows", () => {
  it("counts removed rules and lists their names for the tooltip", () => {
    const removed = getRemovedRows([
      change({ path: "rules.0", change: "removed", row_key: "a" }),
      change({ path: "rules.1", change: "removed", row_key: "b" }),
      change({ path: "rules.2.srcPort", change: "modified", field: "srcPort", row_key: "c", row_index: 2 }),
    ]);
    expect(removed).toEqual({ count: 2, names: ["a", "b"] });
  });
});

describe("getLanChanges", () => {
  it("marks the changed input of an interface", () => {
    const lan = getLanChanges([change({ path: "lan2.ip", change: "modified", field: "ip", old: "10.0.0.2", new: "10.0.0.3" })]);
    expect([...lan.lan2.fields.keys()]).toEqual(["ip"]);
    expect(lan.lan2.card).toBe(false);
    expect(lan.lan3.fields.size).toBe(0);
  });

  it("derives the input from the path and highlights the whole card when DHCP/static switched", () => {
    const lan = getLanChanges([
      change({ path: "lan3.dhcp", change: "modified", old: true, new: false }),
      change({ path: "lan3.ip", change: "added", new: "10.1.0.1" }),
    ]);
    expect(lan.lan3.card).toBe(true);
    expect([...lan.lan3.fields.keys()].sort()).toEqual(["dhcp", "ip"]);
  });

  it("highlights the card for a whole interface that was added and notes one that was removed", () => {
    expect(getLanChanges([change({ path: "lan2", change: "added" })]).lan2.card).toBe(true);
    expect(getLanChanges([change({ path: "lan3", change: "removed" })]).lan3.removed).toBe(true);
  });

  it("ignores paths that are not lan2/lan3", () => {
    const lan = getLanChanges([change({ path: "lan1.ip", change: "modified", field: "ip" })]);
    expect(lan.lan2.fields.size + lan.lan3.fields.size).toBe(0);
  });
});

describe("helpers", () => {
  it("formats the value currently on the device, nothing for added rows", () => {
    expect(formatOldValue(change({ path: "x", change: "modified", old: 80 }))).toBe("80");
    expect(formatOldValue(change({ path: "x", change: "added", old: null }))).toBeUndefined();
  });

  it("finds the saved row of an edited row by name, otherwise by position", () => {
    const desired = [{ name: "a" }, { name: "b" }];
    expect(findDesiredRow(desired, 0, "b")).toBe(desired[1]);
    expect(findDesiredRow(desired, 1, "renamed")).toBe(desired[1]);
    expect(findDesiredRow(desired, 2, "new")).toBeUndefined();
  });

  it("treats every input of a new row as an unsaved edit", () => {
    expect(isRowFieldDirty({ name: "a", port: 1 }, undefined, "port")).toBe(true);
    expect(isRowFieldDirty({ name: "a", port: 1 }, { name: "a", port: 1 }, "port")).toBe(false);
    expect(isRowFieldDirty({ name: "a", port: 2 }, { name: "a", port: 1 }, "port")).toBe(true);
  });
});
