export interface AadhaarSecureQrDetails {
  version: string;
  refIdLast4?: string;
  name: string;
  dob: string;
  gender: string;
  careOf: string;
  house: string;
  street: string;
  landmark: string;
  location: string;
  vtc: string;
  postOffice: string;
  subDistrict: string;
  district: string;
  state: string;
  pincode: string;
  address: string;
}

/**
 * Converts a base-10 numeric string (used by UIDAI Aadhaar Secure QR) into bytes
 * without external libraries using native BigInt.
 */
function bigIntDecimalToBytes(decimalStr: string): Uint8Array {
  let n = BigInt(decimalStr.trim());
  if (n <= 0n) return new Uint8Array(0);
  let hex = n.toString(16);
  if (hex.length % 2 !== 0) hex = '0' + hex;
  const len = hex.length / 2;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

async function inflateBytes(data: Uint8Array, format: 'deflate' | 'gzip' | 'deflate-raw'): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('DecompressionStream not supported');
  }
  const stream = new DecompressionStream(format);
  const writer = stream.writable.getWriter();
  await writer.write(new Uint8Array(data));
  await writer.close();
  const ab = await new Response(stream.readable).arrayBuffer();
  return new Uint8Array(ab);
}

async function tryInflateAny(bytes: Uint8Array): Promise<Uint8Array> {
  // Check common zlib header (0x78 0x9c / 0x78 0x01 / 0x78 0xda) or gzip (0x1f 0x8b)
  const formats: Array<'deflate' | 'gzip' | 'deflate-raw'> =
    bytes[0] === 0x1f && bytes[1] === 0x8b
      ? ['gzip', 'deflate', 'deflate-raw']
      : ['deflate', 'deflate-raw', 'gzip'];

  let lastErr: unknown = null;
  for (const fmt of formats) {
    try {
      return await inflateBytes(bytes, fmt);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr ?? new Error('Unable to decompress Secure QR');
}

function splitBy255(bytes: Uint8Array, maxParts = 22): Uint8Array[] {
  const parts: Uint8Array[] = [];
  let start = 0;
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] === 0xff) {
      parts.push(bytes.slice(start, i));
      start = i + 1;
      if (parts.length >= maxParts) break;
    }
  }
  if (start < bytes.length && parts.length < maxParts) {
    parts.push(bytes.slice(start));
  }
  return parts;
}

export function isNumericSecureQr(text: string): boolean {
  const trimmed = text.trim();
  return /^\d{100,}$/.test(trimmed);
}

/**
 * Decodes Indian Aadhaar Secure QR (V1/V2/V3/V4 base-10 zlib payload) 100% locally
 * in the browser. Never sends any data over the network.
 */
export async function decodeAadhaarSecureQr(rawText: string): Promise<AadhaarSecureQrDetails | null> {
  const trimmed = rawText.trim();
  if (!isNumericSecureQr(trimmed)) return null;

  try {
    const compressed = bigIntDecimalToBytes(trimmed);
    if (compressed.length < 20) return null;
    const raw = await tryInflateAny(compressed);
    if (raw.length < 15) return null;

    const decoder = new TextDecoder('iso-8859-1');
    const parts = splitBy255(raw, 20).map((chunk) => decoder.decode(chunk).trim());

    // Detect V2/V3/V4 (first field is "V2"/"V3"/"V4" and second field is email/mobile indicator)
    const isVersioned = /^V\d+$/i.test(parts[0] || '');
    const version = isVersioned ? parts[0].toUpperCase() : 'V1';
    const offset = isVersioned ? 2 : 1; // skip version + indicator (or indicator only in V1)

    const refId = parts[offset] || '';
    const name = parts[offset + 1] || '';
    const dob = parts[offset + 2] || '';
    const rawGender = (parts[offset + 3] || '').toUpperCase();
    const careOf = parts[offset + 4] || '';
    const district = parts[offset + 5] || '';
    const landmark = parts[offset + 6] || '';
    const house = parts[offset + 7] || '';
    const location = parts[offset + 8] || '';
    const pincode = parts[offset + 9] || '';
    const postOffice = parts[offset + 10] || '';
    const state = parts[offset + 11] || '';
    const street = parts[offset + 12] || '';
    const subDistrict = parts[offset + 13] || '';
    const vtc = parts[offset + 14] || '';

    if (!name && !dob && !pincode) return null;

    const gender =
      rawGender === 'M'
        ? 'Male'
        : rawGender === 'F'
          ? 'Female'
          : rawGender === 'T'
            ? 'Other'
            : rawGender;

    const address = [
      careOf,
      house,
      street,
      landmark,
      location,
      vtc,
      postOffice,
      subDistrict,
      district,
      state,
      pincode,
    ]
      .filter(Boolean)
      .join(', ');

    return {
      version,
      refIdLast4: refId ? refId.slice(0, 4) : undefined,
      name: name || 'Aadhaar Holder',
      dob,
      gender,
      careOf,
      house,
      street,
      landmark,
      location,
      vtc,
      postOffice,
      subDistrict,
      district,
      state,
      pincode,
      address,
    };
  } catch {
    return null;
  }
}
