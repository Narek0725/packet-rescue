export function canDownloadRemote(input: {
  exportErrors: string[];
  boundCaptureKey: string | null;
  captureKey: string;
}): boolean {
  return (
    input.exportErrors.length === 0 &&
    input.boundCaptureKey !== null &&
    input.boundCaptureKey === input.captureKey
  );
}
