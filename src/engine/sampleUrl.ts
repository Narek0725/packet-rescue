export interface SampleRequest {
  id: string;
  unknown: string | null;
}

export function resolveSampleRequest(
  requested: string | null,
  knownIds: readonly string[],
  fallbackId: string,
): SampleRequest {
  if (!requested) return { id: fallbackId, unknown: null };
  if (knownIds.includes(requested)) return { id: requested, unknown: null };
  return { id: fallbackId, unknown: requested };
}
