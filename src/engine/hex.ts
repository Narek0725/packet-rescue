export interface HexFrameParseResult {
  ok: boolean;
  bytes: Uint8Array;
  error: string | null;
}

const TOKEN_SPLIT = /[\s,;:|]+/;

/**
 * Parse a single hex frame using the same token rules as the packet importer:
 * whitespace / comma / semicolon / colon / pipe separators, optional 0x prefixes.
 * Invalid characters are rejected instead of being stripped.
 */
export function parseHexFrame(raw: string, maxBytes = 512): HexFrameParseResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, bytes: new Uint8Array(0), error: 'Hex input is empty.' };
  }

  const tokens = trimmed.split(TOKEN_SPLIT).filter(Boolean);
  const bytes: number[] = [];

  for (const token of tokens) {
    const hasPrefix = /^0x/i.test(token);
    const hex = hasPrefix ? token.slice(2) : token;

    if (!hex || !/^[0-9a-fA-F]+$/.test(hex)) {
      return { ok: false, bytes: new Uint8Array(0), error: `"${token}" is not hex.` };
    }

    if (hasPrefix && hex.length === 1) {
      bytes.push(parseInt(hex, 16));
      continue;
    }

    if (hex.length % 2 !== 0) {
      return {
        ok: false,
        bytes: new Uint8Array(0),
        error: `"${token}" has odd hex length.`,
      };
    }

    for (let j = 0; j < hex.length; j += 2) {
      bytes.push(parseInt(hex.slice(j, j + 2), 16));
    }
  }

  if (bytes.length === 0) {
    return { ok: false, bytes: new Uint8Array(0), error: 'Hex input is empty.' };
  }

  if (bytes.length > maxBytes) {
    return {
      ok: false,
      bytes: new Uint8Array(0),
      error: `Frame exceeds ${maxBytes} bytes (${bytes.length}).`,
    };
  }

  return { ok: true, bytes: new Uint8Array(bytes), error: null };
}

export function formatHexBytes(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
    .join(' ');
}
