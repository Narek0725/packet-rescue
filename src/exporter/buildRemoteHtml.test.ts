import { describe, expect, it } from 'vitest';
import {
  buildControlFrame,
  buildRemoteHtml,
  formatHexBytes,
  fitChecksumToFrame,
  parseHexTemplate,
  validateRemoteControls,
  type RemoteControl,
  type RemoteProfile,
} from './buildRemoteHtml';

const xorChecksum = {
  algoId: 'xor8' as const,
  endian: 'NA' as const,
  sliceStart: 0,
  sliceEnd: 5,
  outOffset: 5,
};

const sumChecksum = {
  algoId: 'sum8' as const,
  endian: 'NA' as const,
  sliceStart: 0,
  sliceEnd: 5,
  outOffset: 5,
};

function mixedProfile(): RemoteProfile {
  return {
    title: 'Mixed Checksum Remote',
    transport: 'serial',
    baudRate: 115200,
    serviceUuid: '',
    writeCharUuid: '',
    notifyCharUuid: '',
    controls: [
      {
        id: 'xor-btn',
        type: 'button',
        label: 'XOR Action',
        hexTemplate: 'AA 03 00 00 55 00',
        checksum: xorChecksum,
      },
      {
        id: 'sum-btn',
        type: 'button',
        label: 'SUM Action',
        hexTemplate: 'AA 03 00 00 55 00',
        checksum: sumChecksum,
      },
    ],
  };
}

function extractEmbeddedProfile(html: string): RemoteProfile {
  const match = html.match(/var PROFILE = (.*?);\n/);
  expect(match).not.toBeNull();
  return JSON.parse(match![1]) as RemoteProfile;
}

function runExportedBuildFrame(html: string): (ctrl: RemoteControl, value?: number) => Uint8Array {
  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  expect(scriptMatch).not.toBeNull();
  const script = scriptMatch![1];

  const fakeEl = {
    addEventListener() {},
    style: {} as Record<string, string>,
    className: '',
    textContent: '',
    appendChild() {},
    prepend() {},
    removeChild() {},
    children: [] as unknown[],
    lastChild: null,
  };

  const document = {
    getElementById: () => fakeEl,
    querySelector: () => fakeEl,
    createElement: () => fakeEl,
  };

  const factory = new Function(
    'document',
    'navigator',
    `${script}\nreturn { buildFrame, PROFILE };`,
  ) as (
    document: unknown,
    navigator: unknown,
  ) => {
    buildFrame: (ctrl: RemoteControl, value?: number) => Uint8Array;
    PROFILE: RemoteProfile;
  };

  return factory(document, {}).buildFrame;
}

describe('parseHexTemplate', () => {
  it('accepts importer-style hex tokens', () => {
    const parsed = parseHexTemplate('AA 03 00 00 55 FC');
    expect(parsed.ok).toBe(true);
    expect(Array.from(parsed.bytes)).toEqual([0xaa, 0x03, 0x00, 0x00, 0x55, 0xfc]);
  });

  it('rejects typos instead of silently changing bytes', () => {
    const parsed = parseHexTemplate('AA 03 0G 00 55 FC');
    expect(parsed.ok).toBe(false);
    expect(parsed.error).toMatch(/not hex/i);
    expect(parsed.bytes).toHaveLength(0);
  });
});

describe('validateRemoteControls', () => {
  it('blocks export when any control has invalid hex', () => {
    const errors = validateRemoteControls([
      {
        id: 'bad',
        type: 'button',
        label: 'Broken',
        hexTemplate: 'AA 03 ZZ',
      },
    ]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('Broken');
  });

  it('blocks export when checksum offsets do not fit the template', () => {
    const errors = validateRemoteControls([
      {
        id: 'mismatch',
        type: 'button',
        label: 'Short Frame',
        hexTemplate: 'AA 03 00 00 55 FC',
        checksum: {
          algoId: 'sum8',
          endian: 'NA',
          sliceStart: 0,
          sliceEnd: 6,
          outOffset: 6,
        },
      },
    ]);
    expect(errors[0]).toMatch(/do not fit/);
  });
});

describe('fitChecksumToFrame', () => {
  it('rewrites trailing offsets when a detected rule is longer than the template', () => {
    const fitted = fitChecksumToFrame(
      {
        algoId: 'sum8',
        endian: 'NA',
        sliceStart: 0,
        sliceEnd: 6,
        outOffset: 6,
      },
      6,
    );
    expect(fitted).toEqual({
      algoId: 'sum8',
      endian: 'NA',
      sliceStart: 0,
      sliceEnd: 5,
      outOffset: 5,
    });
  });
});

describe('mixed checksums', () => {
  it('preview frames use each control checksum algorithm', () => {
    const profile = mixedProfile();
    const xorFrame = buildControlFrame(profile.controls[0]);
    const sumFrame = buildControlFrame(profile.controls[1]);

    expect(formatHexBytes(xorFrame)).toBe('AA 03 00 00 55 FC');
    expect(formatHexBytes(sumFrame)).toBe('AA 03 00 00 55 02');
    expect(xorFrame[5]).not.toBe(sumFrame[5]);
  });

  it('exported remote keeps every control checksum and matches preview', () => {
    const profile = mixedProfile();
    const html = buildRemoteHtml(profile);
    const embedded = extractEmbeddedProfile(html);

    expect(embedded.controls[0].checksum?.algoId).toBe('xor8');
    expect(embedded.controls[1].checksum?.algoId).toBe('sum8');
    expect(html).toContain("algoId === 'xor8'");
    expect(html).toContain("algoId === 'sum8'");
    expect(html).not.toContain('PROFILE.checksumWidth');

    const exportedBuildFrame = runExportedBuildFrame(html);
    for (const control of profile.controls) {
      const preview = buildControlFrame(control);
      const exported = exportedBuildFrame(embedded.controls.find((c) => c.id === control.id)!);
      expect(Array.from(exported)).toEqual(Array.from(preview));
    }
  });

  it('disconnected serial remote refuses to log TX before a connection', () => {
    const html = buildRemoteHtml(mixedProfile());
    expect(html).toContain('Connect the device before sending.');
    expect(html).toMatch(/if \(!port \|\| !port\.writable\)/);
    const sendIndex = html.indexOf('async function sendBytes');
    const logIndex = html.indexOf("appendLog('TX', bytes)", sendIndex);
    const guardIndex = html.indexOf('Connect the device before sending.', sendIndex);
    expect(guardIndex).toBeGreaterThan(sendIndex);
    expect(guardIndex).toBeLessThan(logIndex);
  });

  it('escapes a hostile control label and keeps each checksum', () => {
    const profile = mixedProfile();
    profile.controls[0].label = `<img src=x onerror=alert(1)>`;
    const html = buildRemoteHtml(profile);
    expect(html).not.toContain('<img src=x onerror=alert(1)>');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    const embedded = extractEmbeddedProfile(html);
    expect(embedded.controls[0].checksum?.algoId).toBe('xor8');
    expect(embedded.controls[1].checksum?.algoId).toBe('sum8');
  });

  it('rejects non-finite slider bounds instead of writing raw attributes', () => {
    const html = buildRemoteHtml({
      title: 'Slider',
      transport: 'serial',
      baudRate: 115200,
      serviceUuid: '',
      writeCharUuid: '',
      notifyCharUuid: '',
      controls: [
        {
          id: 'bright',
          type: 'slider',
          label: 'Brightness',
          hexTemplate: 'AA 03 00 00 55 FC',
          payloadOffset: 2,
          min: Number.NaN,
          max: 255,
          step: 1,
        },
      ],
    });
    expect(html).toContain('min="0"');
    expect(html).not.toContain('min="NaN"');
  });

  it('exported CRC-16 frames match the workbench preview', () => {
    const control: RemoteControl = {
      id: 'modbus',
      type: 'button',
      label: 'Write',
      hexTemplate: '01 06 00 01 00 00 00 00',
      checksum: {
        algoId: 'crc:CRC-16/MODBUS',
        endian: 'LE',
        sliceStart: 0,
        sliceEnd: 6,
        outOffset: 6,
      },
    };
    const html = buildRemoteHtml({
      title: 'Modbus',
      transport: 'serial',
      baudRate: 115200,
      serviceUuid: '',
      writeCharUuid: '',
      notifyCharUuid: '',
      controls: [control],
    });
    const preview = buildControlFrame(control);
    expect(formatHexBytes(preview)).toBe('01 06 00 01 00 00 D8 0A');

    const exportedBuildFrame = runExportedBuildFrame(html);
    const embedded = extractEmbeddedProfile(html);
    expect(Array.from(exportedBuildFrame(embedded.controls[0]))).toEqual(Array.from(preview));
  });
});
