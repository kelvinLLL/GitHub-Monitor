function parseStringArray(raw: string | null): string[] | null {
  if (!raw) {
    return null;
  }

  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return null;
    }

    const values = parsed.filter((item): item is string => typeof item === "string");
    return values;
  } catch {
    return null;
  }
}

export function serializeExpandedKeys(keys: Set<string>): string {
  return JSON.stringify([...keys]);
}

export function deserializeExpandedKeys(raw: string | null): Set<string> | null {
  const values = parseStringArray(raw);
  if (!values) {
    return null;
  }

  return new Set(values);
}

export function resolveExpandedKeysForTree(input: {
  storedRaw: string | null;
  defaultKeys: Set<string>;
  validKeys?: Set<string>;
}): Set<string> {
  const restored = deserializeExpandedKeys(input.storedRaw);
  if (!restored) {
    return new Set(input.defaultKeys);
  }

  if (!input.validKeys) {
    return restored;
  }

  const filtered = new Set<string>();
  for (const key of restored) {
    if (input.validKeys.has(key)) {
      filtered.add(key);
    }
  }

  return filtered;
}
