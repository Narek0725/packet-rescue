import { describe, expect, it } from 'vitest';
import { canDownloadRemote } from './remoteBuilderState';

describe('canDownloadRemote', () => {
  it('blocks download when the remote is bound to a different capture', () => {
    expect(
      canDownloadRemote({
        exportErrors: [],
        boundCaptureKey: 'sample:led-strip:6:2:2',
        captureKey: 'sample:modbus-rtu:8:2:3',
      }),
    ).toBe(false);
  });

  it('allows download after the remote is prefilled from the current capture', () => {
    expect(
      canDownloadRemote({
        exportErrors: [],
        boundCaptureKey: 'sample:modbus-rtu:8:2:3',
        captureKey: 'sample:modbus-rtu:8:2:3',
      }),
    ).toBe(true);
  });

  it('still blocks invalid hex after prefill', () => {
    expect(
      canDownloadRemote({
        exportErrors: ['Send Action: "0G" is not hex.'],
        boundCaptureKey: 'sample:led-strip:6:2:2',
        captureKey: 'sample:led-strip:6:2:2',
      }),
    ).toBe(false);
  });

  it('blocks download before the remote is bound to a capture', () => {
    expect(
      canDownloadRemote({
        exportErrors: [],
        boundCaptureKey: null,
        captureKey: 'sample:led-strip:6:2:2',
      }),
    ).toBe(false);
  });
});
