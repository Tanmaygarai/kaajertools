import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFNumber, PDFRawStream, PDFString } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

// ======================================================
// Pure TypeScript MD5 (RFC 1321) for PDF V=2 R=3 Crypto
// ======================================================
function leftRotate(x: number, c: number): number {
  return (x << c) | (x >>> (32 - c));
}

function md5Bytes(input: Uint8Array): Uint8Array {
  const s = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
  ];
  const K = new Uint32Array(64);
  for (let i = 0; i < 64; i++) {
    K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0;
  }

  const origLenBits = input.length * 8;
  const padLen = ((56 - ((input.length + 1) % 64)) + 64) % 64;
  const totalLen = input.length + 1 + padLen + 8;
  const buf = new Uint8Array(totalLen);
  buf.set(input, 0);
  buf[input.length] = 0x80;

  const view = new DataView(buf.buffer);
  view.setUint32(totalLen - 8, origLenBits >>> 0, true);
  view.setUint32(totalLen - 4, Math.floor(origLenBits / 0x100000000) >>> 0, true);

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;

  for (let offset = 0; offset < totalLen; offset += 64) {
    const M = new Uint32Array(16);
    for (let j = 0; j < 16; j++) {
      M[j] = view.getUint32(offset + j * 4, true);
    }

    let A = a0;
    let B = b0;
    let C = c0;
    let D = d0;

    for (let i = 0; i < 64; i++) {
      let F = 0;
      let g = 0;
      if (i < 16) {
        F = (B & C) | (~B & D);
        g = i;
      } else if (i < 32) {
        F = (D & B) | (~D & C);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        F = B ^ C ^ D;
        g = (3 * i + 5) % 16;
      } else {
        F = C ^ (B | ~D);
        g = (7 * i) % 16;
      }
      F = (F + A + K[i] + M[g]) >>> 0;
      A = D;
      D = C;
      C = B;
      B = (B + leftRotate(F, s[i])) >>> 0;
    }

    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }

  const out = new Uint8Array(16);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, a0, true);
  outView.setUint32(4, b0, true);
  outView.setUint32(8, c0, true);
  outView.setUint32(12, d0, true);
  return out;
}

// =====================================
// Pure TypeScript RC4 Cipher (PDF R=3)
// =====================================
function rc4(key: Uint8Array, data: Uint8Array): Uint8Array {
  const S = new Uint8Array(256);
  for (let i = 0; i < 256; i++) S[i] = i;
  let j = 0;
  for (let i = 0; i < 256; i++) {
    j = (j + S[i] + key[i % key.length]) & 0xff;
    const tmp = S[i];
    S[i] = S[j];
    S[j] = tmp;
  }

  const out = new Uint8Array(data.length);
  let iIdx = 0;
  j = 0;
  for (let k = 0; k < data.length; k++) {
    iIdx = (iIdx + 1) & 0xff;
    j = (j + S[iIdx]) & 0xff;
    const tmp = S[iIdx];
    S[iIdx] = S[j];
    S[j] = tmp;
    out[k] = data[k] ^ S[(S[iIdx] + S[j]) & 0xff];
  }
  return out;
}

// Standard 32-byte PDF Padding String (ISO 32000-1 Table 28 / §7.6.3.3)
const PDF_PADDING = new Uint8Array([
  0x28, 0xbf, 0x4e, 0x5e, 0x4e, 0x75, 0x8a, 0x41,
  0x64, 0x00, 0x4e, 0x56, 0xff, 0xfa, 0x01, 0x08,
  0x2e, 0x2e, 0x00, 0xb6, 0xd0, 0x68, 0x3e, 0x80,
  0x2f, 0x0c, 0xa9, 0xfe, 0x64, 0x53, 0x69, 0x7a,
]);

function padPassword(password: string): Uint8Array {
  const out = new Uint8Array(32);
  const raw = new TextEncoder().encode(password);
  const copyLen = Math.min(raw.length, 32);
  out.set(raw.subarray(0, copyLen), 0);
  if (copyLen < 32) {
    out.set(PDF_PADDING.subarray(0, 32 - copyLen), copyLen);
  }
  return out;
}

function concatBytes(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((sum, a) => sum + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join('');
}

function int32LE(value: number): Uint8Array {
  const buf = new Uint8Array(4);
  new DataView(buf.buffer).setInt32(0, value, true);
  return buf;
}

function computeObjectKey(fileKey: Uint8Array, objNum: number, genNum: number): Uint8Array {
  const ext = new Uint8Array(5);
  ext[0] = objNum & 0xff;
  ext[1] = (objNum >>> 8) & 0xff;
  ext[2] = (objNum >>> 16) & 0xff;
  ext[3] = genNum & 0xff;
  ext[4] = (genNum >>> 8) & 0xff;
  const digest = md5Bytes(concatBytes(fileKey, ext));
  return digest.subarray(0, Math.min(fileKey.length + 5, 16));
}

function encryptObjectTree(
  obj: unknown,
  objKey: Uint8Array,
  visited = new Set<unknown>()
): void {
  if (!obj || typeof obj !== 'object' || visited.has(obj)) return;
  visited.add(obj);

  if (obj instanceof PDFRawStream) {
    encryptObjectTree(obj.dict, objKey, visited);
    return;
  }

  if (obj instanceof PDFDict) {
    const entries = Array.from(obj.entries());
    for (const [key, value] of entries) {
      if (value instanceof PDFString || value instanceof PDFHexString) {
        const plain = value.asBytes();
        const encrypted = rc4(objKey, plain);
        obj.set(key, PDFHexString.of(bytesToHex(encrypted)));
      } else {
        encryptObjectTree(value, objKey, visited);
      }
    }
    return;
  }

  if (obj instanceof PDFArray) {
    for (let i = 0; i < obj.size(); i++) {
      const value = obj.get(i);
      if (value instanceof PDFString || value instanceof PDFHexString) {
        const encrypted = rc4(objKey, value.asBytes());
        obj.set(i, PDFHexString.of(bytesToHex(encrypted)));
      } else {
        encryptObjectTree(value, objKey, visited);
      }
    }
  }
}

/**
 * Encrypts a PDF with standard ISO 32000-1 V=2 R=3 128-bit RC4 password protection.
 * Supported natively by Chrome, Edge, Adobe Reader, Preview, and Android PDF viewers.
 */
export async function protectPdfWithPassword(
  bytes: ArrayBuffer,
  userPassword: string,
  ownerPassword?: string
): Promise<Uint8Array> {
  if (!userPassword.trim()) {
    throw new Error('দয়া করে একটি পাসওয়ার্ড লিখুন।');
  }

  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const context = doc.context;

  // Generate random 16-byte File ID
  const fileId = new Uint8Array(16);
  crypto.getRandomValues(fileId);

  const userPad = padPassword(userPassword);
  const ownerPad = padPassword((ownerPassword && ownerPassword.trim()) || userPassword);

  // Algorithm 3: Compute /O (owner entry) for R=3
  let ownerHash = md5Bytes(ownerPad);
  for (let i = 0; i < 50; i++) {
    ownerHash = md5Bytes(ownerHash);
  }
  const ownerKey = ownerHash.subarray(0, 16);
  let O = rc4(ownerKey, userPad);
  for (let i = 1; i <= 19; i++) {
    const iterKey = ownerKey.map((b) => b ^ i);
    O = rc4(iterKey, O);
  }

  // Permissions: allow print (bit 3), copy (bit 5), form fill (bit 9), accessibility (bit 10), high-res print (bit 12)
  const P = -1068; // 0xFFFFFBD4 (bits 1-2 clear, bits 7-8 set, bits 13-32 set)
  const pBytes = int32LE(P);

  // Algorithm 2: Compute encryption key (128-bit)
  const keyInput = concatBytes(userPad, O, pBytes, fileId);
  let fileKey = md5Bytes(keyInput);
  for (let i = 0; i < 50; i++) {
    fileKey = md5Bytes(fileKey.subarray(0, 16));
  }
  fileKey = fileKey.subarray(0, 16);

  // Algorithm 5: Compute /U (user entry) for R=3
  const uHash = md5Bytes(concatBytes(PDF_PADDING, fileId));
  let UBase = rc4(fileKey, uHash);
  for (let i = 1; i <= 19; i++) {
    const iterKey = fileKey.map((b) => b ^ i);
    UBase = rc4(iterKey, UBase);
  }
  const U = concatBytes(UBase, new Uint8Array(16)); // pad to 32 bytes

  // Create and register /Encrypt dictionary
  const encryptDict = context.obj({
    Filter: PDFName.of('Standard'),
    V: PDFNumber.of(2),
    R: PDFNumber.of(3),
    Length: PDFNumber.of(128),
    P: PDFNumber.of(P),
    O: PDFHexString.of(bytesToHex(O)),
    U: PDFHexString.of(bytesToHex(U)),
  });
  const encryptRef = context.register(encryptDict);

  // Encrypt all indirect objects except the /Encrypt dictionary itself
  for (const [ref, indirectObj] of context.enumerateIndirectObjects()) {
    if (ref.objectNumber === encryptRef.objectNumber && ref.generationNumber === encryptRef.generationNumber) {
      continue;
    }
    const objKey = computeObjectKey(fileKey, ref.objectNumber, ref.generationNumber);
    if (indirectObj instanceof PDFRawStream) {
      encryptObjectTree(indirectObj.dict, objKey);
      const encryptedBytes = rc4(objKey, indirectObj.contents);
      context.assign(ref, PDFRawStream.of(indirectObj.dict, encryptedBytes));
    } else {
      encryptObjectTree(indirectObj, objKey);
    }
  }

  // Attach /ID and /Encrypt to trailer info
  const idHex = PDFHexString.of(bytesToHex(fileId));
  context.trailerInfo.ID = context.obj([idHex, idHex]);
  context.trailerInfo.Encrypt = encryptRef;

  // Must disable object streams so classic xref table & per-object encryption work universally
  return doc.save({ useObjectStreams: false });
}

/**
 * Unlocks a password-protected PDF using the known password via pdfjs-dist,
 * rendering clean high-DPI pages into an unlocked printable PDF.
 */
export async function unlockPdfWithPassword(
  bytes: ArrayBuffer,
  password: string,
  dpi = 180
): Promise<Uint8Array> {
  const copy = bytes.slice(0);
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(copy),
    password,
  });

  let pdf;
  try {
    pdf = await loadingTask.promise;
  } catch (err) {
    await loadingTask.destroy().catch(() => {});
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes('password')) {
      throw new Error('ভুল পাসওয়ার্ড! সঠিক PDF পাসওয়ার্ড দিয়ে আবার চেষ্টা করুন।');
    }
    throw new Error('PDF খোলা যায়নি। ফাইলটি সঠিক ও পাসওয়ার্ড নির্ভুল কিনা দেখুন।');
  }

  const out = await PDFDocument.create();
  const scale = dpi / 72;

  try {
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const baseViewport = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: ctx, viewport }).promise;

      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Page render failed'))),
          'image/jpeg',
          0.92
        )
      );
      const embedded = await out.embedJpg(await blob.arrayBuffer());
      const outPage = out.addPage([baseViewport.width, baseViewport.height]);
      outPage.drawImage(embedded, {
        x: 0,
        y: 0,
        width: baseViewport.width,
        height: baseViewport.height,
      });
    }
  } finally {
    await loadingTask.destroy().catch(() => {});
  }

  return out.save();
}

export interface XeroxOptions {
  mode: 'bw-clean' | 'grayscale-crisp' | 'high-contrast';
  threshold: number; // 110 - 235
  contrast: number; // 0.8 - 2.4
  brightness: number; // -40 - +60
  dpi?: number;
}

function applyXeroxFilter(
  imageData: ImageData,
  options: XeroxOptions
): ImageData {
  const data = imageData.data;
  const { mode, threshold, contrast, brightness } = options;

  for (let i = 0; i < data.length; i += 4) {
    // Perceived luminance
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    let val = (lum - 128) * contrast + 128 + brightness;
    val = Math.min(255, Math.max(0, val));

    if (mode === 'bw-clean') {
      // Soft knee whitening removes faint gray shadows while keeping crisp dark text
      if (val >= threshold) {
        val = 255;
      } else if (val >= threshold - 28) {
        const t = (val - (threshold - 28)) / 28;
        val = val * (1 - t) + 255 * t;
      } else {
        val = Math.max(0, val * 0.45);
      }
    } else if (mode === 'high-contrast') {
      val = val >= threshold ? 255 : 0;
    } else {
      // grayscale-crisp: push near-white pixels straight to pure white to save ink
      if (val >= threshold + 18) {
        val = 255;
      }
    }

    data[i] = val;
    data[i + 1] = val;
    data[i + 2] = val;
  }

  return imageData;
}

export async function renderXeroxPreviewPair(
  bytes: ArrayBuffer,
  options: XeroxOptions
): Promise<{ beforeUrl: string; afterUrl: string }> {
  const copy = bytes.slice(0);
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(copy) });
  const pdf = await loadingTask.promise;
  try {
    const page = await pdf.getPage(1);
    const viewport = page.getViewport({ scale: 1.0 });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: ctx, viewport }).promise;
    const beforeUrl = canvas.toDataURL('image/jpeg', 0.82);

    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    ctx.putImageData(applyXeroxFilter(imgData, options), 0, 0);
    const afterUrl = canvas.toDataURL('image/jpeg', 0.85);

    return { beforeUrl, afterUrl };
  } finally {
    await loadingTask.destroy().catch(() => {});
  }
}

export async function enhancePdfForXerox(
  bytes: ArrayBuffer,
  options: XeroxOptions
): Promise<Uint8Array> {
  const copy = bytes.slice(0);
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(copy) });
  const pdf = await loadingTask.promise;
  const out = await PDFDocument.create();
  const scale = (options.dpi || 170) / 72;

  try {
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const baseViewport = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: ctx, viewport }).promise;

      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      ctx.putImageData(applyXeroxFilter(imgData, options), 0, 0);

      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Canvas export failed'))),
          'image/jpeg',
          0.86
        )
      );
      const embedded = await out.embedJpg(await blob.arrayBuffer());
      const outPage = out.addPage([baseViewport.width, baseViewport.height]);
      outPage.drawImage(embedded, {
        x: 0,
        y: 0,
        width: baseViewport.width,
        height: baseViewport.height,
      });
    }
  } finally {
    await loadingTask.destroy().catch(() => {});
  }

  return out.save();
}
