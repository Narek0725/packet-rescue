import { findChecksumMatches } from './checksums';
import type { ChecksumMatch } from './checksums';

export interface CrcWorkerRequest {
  requestId: number;
  frames: Uint8Array[];
}

export interface CrcWorkerResponse {
  requestId: number;
  matches: ChecksumMatch[];
  durationMs: number;
}

const workerScope = self as unknown as {
  onmessage: ((event: MessageEvent<CrcWorkerRequest>) => void) | null;
  postMessage: (message: CrcWorkerResponse) => void;
};

workerScope.onmessage = (event) => {
  const { requestId, frames } = event.data;
  const start = performance.now();
  const matches = findChecksumMatches(frames);
  const durationMs = performance.now() - start;

  workerScope.postMessage({ requestId, matches, durationMs });
};