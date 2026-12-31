export type ByteSpan = 1 | 2 | 4;

export interface DecodedField {
  label: string;
  numericValue: number | null;
  display: string;
}

export function formatNumber(val: number): string {
  if (!Number.isFinite(val)) return String(val);
  if (val === 0) return '0';
  if (Math.abs(val) < 1e-6 || Math.abs(val) >= 1e9) {
    return val.toExponential(3);
  }
  return Number(val.toPrecision(6)).toString();
}

export function decodeSlice(bytes: Uint8Array, start: number, span: ByteSpan): DecodedField[] {
  if (start < 0 || start + span > bytes.length) return [];

  const view = new DataView(bytes.buffer, bytes.byteOffset + start, span);

  if (span === 1) {
    const u8 = view.getUint8(0);
    const i8 = view.getInt8(0);
    const ascii = u8 >= 32 && u8 <= 126 ? `'${String.fromCharCode(u8)}'` : '·';
    return [
      { label: 'uint8', numericValue: u8, display: String(u8) },
      { label: 'int8', numericValue: i8, display: String(i8) },
      { label: 'ASCII', numericValue: null, display: ascii },
    ];
  }

  if (span === 2) {
    const u16le = view.getUint16(0, true);
    const u16be = view.getUint16(0, false);
    const i16le = view.getInt16(0, true);
    const i16be = view.getInt16(0, false);
    return [
      { label: 'uint16 LE', numericValue: u16le, display: String(u16le) },
      { label: 'uint16 BE', numericValue: u16be, display: String(u16be) },
      { label: 'int16 LE', numericValue: i16le, display: String(i16le) },
      { label: 'int16 BE', numericValue: i16be, display: String(i16be) },
    ];
  }

  const u32le = view.getUint32(0, true);
  const u32be = view.getUint32(0, false);
  const i32le = view.getInt32(0, true);
  const i32be = view.getInt32(0, false);
  const f32le = view.getFloat32(0, true);
  const f32be = view.getFloat32(0, false);

  return [
    { label: 'uint32 LE', numericValue: u32le, display: String(u32le) },
    { label: 'uint32 BE', numericValue: u32be, display: String(u32be) },
    { label: 'int32 LE', numericValue: i32le, display: String(i32le) },
    { label: 'int32 BE', numericValue: i32be, display: String(i32be) },
    { label: 'float32 LE', numericValue: f32le, display: formatNumber(f32le) },
    { label: 'float32 BE', numericValue: f32be, display: formatNumber(f32be) },
  ];
}