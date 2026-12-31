export interface ParsedImport {
  frames: Uint8Array[];
  errors: string[];
}

/** Strip a serial-monitor timestamp or RX/TX prefix and keep the hex frame. */
export function payloadFromCaptureLine(line: string): string {
  const marked = line.match(/(?:^|\s)(?:RX|TX)\s*[:-]?\s+(.+)$/i);
  if (marked?.[1]) return marked[1].trim();

  const timed = line.match(
    /^(?:\d{4}-\d{2}-\d{2}[ T])?\d{1,2}:\d{2}:\d{2}(?:\.\d+)?\s+(?:->\s+)?(.+)$/,
  );
  if (timed?.[1]) return timed[1].trim();

  return line;
}

export function parseHexLines(raw: string, maxFrames = 200, maxBytes = 512): ParsedImport {
  const frames: Uint8Array[] = [];
  const errors: string[] = [];
  const lines = raw.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const lineNo = i + 1;
    const withoutComment = lines[i].split('#')[0].split('//')[0].trim();
    if (!withoutComment) continue;

    if (frames.length >= maxFrames) {
      errors.push(`Stopped after ${maxFrames} frames (limit reached).`);
      break;
    }

    const payload = payloadFromCaptureLine(withoutComment);
    const tokens = payload.split(/[\s,;:|]+/).filter(Boolean);
    const bytes: number[] = [];
    let lineError: string | null = null;

    for (const token of tokens) {
      const hasPrefix = /^0x/i.test(token);
      const hex = hasPrefix ? token.slice(2) : token;

      if (!/^[0-9a-fA-F]+$/.test(hex)) {
        lineError = `Line ${lineNo}: "${token}" is not hex.`;
        break;
      }

      if (hasPrefix && hex.length === 1) {
        bytes.push(parseInt(hex, 16));
        continue;
      }

      if (hex.length % 2 !== 0) {
        lineError = `Line ${lineNo}: "${token}" has odd hex length.`;
        break;
      }

      for (let j = 0; j < hex.length; j += 2) {
        bytes.push(parseInt(hex.slice(j, j + 2), 16));
      }
    }

    if (lineError) {
      errors.push(lineError);
      continue;
    }

    if (bytes.length === 0) continue;

    if (bytes.length > maxBytes) {
      errors.push(`Line ${lineNo}: frame exceeds ${maxBytes} bytes (${bytes.length}).`);
      continue;
    }

    frames.push(new Uint8Array(bytes));
  }

  return { frames, errors };
}