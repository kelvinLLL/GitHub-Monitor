import { describe, expect, it } from "vitest";

import {
  deserializeExpandedKeys,
  resolveExpandedKeysForTree,
  serializeExpandedKeys,
} from "@/lib/sidebar-state";

describe("sidebar expansion state helpers", () => {
  it("serializes and deserializes expanded keys", () => {
    const serialized = serializeExpandedKeys(new Set(["/ai/", "/ai/agentic/"]));
    expect(serialized).toBe('["/ai/","/ai/agentic/"]');
    expect(deserializeExpandedKeys(serialized)).toEqual(new Set(["/ai/", "/ai/agentic/"]));
  });

  it("falls back to default keys when storage is empty", () => {
    const restored = resolveExpandedKeysForTree({
      storedRaw: null,
      defaultKeys: new Set(["/ai/", "/framework/"]),
    });

    expect(restored).toEqual(new Set(["/ai/", "/framework/"]));
  });

  it("keeps only valid keys from storage when tree keys changed", () => {
    const restored = resolveExpandedKeysForTree({
      storedRaw: '["/ai/","/legacy/"]',
      defaultKeys: new Set(["/ai/", "/framework/"]),
      validKeys: new Set(["/ai/", "/framework/"]),
    });

    expect(restored).toEqual(new Set(["/ai/"]));
  });
});
