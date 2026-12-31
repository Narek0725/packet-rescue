import { describe, expect, it } from 'vitest';
import { resolveSampleRequest } from './sampleUrl';

const KNOWN = ['led-strip', 'modbus-rtu'] as const;

describe('resolveSampleRequest', () => {
  it('keeps a known sample id', () => {
    expect(resolveSampleRequest('modbus-rtu', KNOWN, 'led-strip')).toEqual({
      id: 'modbus-rtu',
      unknown: null,
    });
  });

  it('reports an unknown sample instead of pretending the link was valid', () => {
    expect(resolveSampleRequest('not-a-real-sample', KNOWN, 'led-strip')).toEqual({
      id: 'led-strip',
      unknown: 'not-a-real-sample',
    });
  });

  it('uses the fallback when the query is absent', () => {
    expect(resolveSampleRequest(null, KNOWN, 'led-strip')).toEqual({
      id: 'led-strip',
      unknown: null,
    });
  });
});
