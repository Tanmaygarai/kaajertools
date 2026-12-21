import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BrowserMultiFormatReader, IScannerControls } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  CalendarPlus,
  Camera,
  CameraOff,
  Check,
  CheckCircle2,
  Contrast,
  Copy,
  Crop,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  FileUp,
  Flashlight,
  FlipHorizontal2,
  GitCompare,
  Minus,
  Package,
  Plus,
  QrCode,
  RotateCw,
  Search,
  Share2,
  ShieldCheck,
  Star,
  Tag,
  Trash2,
  Upload,
  UserPlus,
  Volume2,
  VolumeX,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import { downloadBlob } from '../utils/download';
import { parseScannedPayload } from '../utils/qrParser';
import {
  decodeCanvasSmart,
  exportScansPdfReport,
  formatNameFromResult,
  imageToScaledCanvas,
  playScanSound,
  ScannerHistoryRecord,
  ScanSoundPreset,
  speakScannedText,
} from '../utils/scannerTools';
import {
  AadhaarSecureQrDetails,
  decodeAadhaarSecureQr,
  isNumericSecureQr,
} from '../utils/aadhaarSecureQr';
import { CropScanModal } from './CropScanModal';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const HISTORY_KEY = 'kaajer-scan-history-v1';

type ScannerMode = 'normal' | 'inventory' | 'compare';
type FramePreset = 'qr' | 'barcode' | 'full';

interface BarcodeScannerPanelProps {
  onUseCodeForLabel?: (code: string) => void;
}

function loadScanHistory(): ScannerHistoryRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Partial<ScannerHistoryRecord>[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((r): r is Partial<ScannerHistoryRecord> & { id: string; text: string } =>
        Boolean(r && typeof r.id === 'string' && typeof r.text === 'string')
      )
      .map((r) => ({
        id: r.id,
        text: r.text,
        format: r.format || 'BARCODE',
        timestamp: r.timestamp || '',
        qty: typeof r.qty === 'number' && r.qty > 0 ? r.qty : 1,
        note: typeof r.note === 'string' ? r.note : '',
        pinned: Boolean(r.pinned),
      }));
  } catch {
    return [];
  }
}

function persistHistory(next: ScannerHistoryRecord[]) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
}

function createHints(tryHarder: boolean) {
  const hints = new Map<DecodeHintType, unknown>();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [
    BarcodeFormat.CODE_128,
    BarcodeFormat.EAN_13,
    BarcodeFormat.EAN_8,
    BarcodeFormat.UPC_A,
    BarcodeFormat.UPC_E,
    BarcodeFormat.CODE_39,
    BarcodeFormat.CODE_93,
    BarcodeFormat.ITF,
    BarcodeFormat.CODABAR,
    BarcodeFormat.QR_CODE,
    BarcodeFormat.DATA_MATRIX,
    BarcodeFormat.PDF_417,
    BarcodeFormat.AZTEC,
  ]);
  if (tryHarder) {
    hints.set(DecodeHintType.TRY_HARDER, true);
  }
  return hints;
}

export const BarcodeScannerPanel: React.FC<BarcodeScannerPanelProps> = ({
  onUseCodeForLabel,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const lastScanRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });
  const readerRef = useRef<BrowserMultiFormatReader | null>(null);
  const lastImageUrlRef = useRef<string | null>(null);
  const compareRef = useRef<{ a: string | null; b: string | null }>({ a: null, b: null });

  if (!readerRef.current) {
    readerRef.current = new BrowserMultiFormatReader(createHints(true));
  }

  const [mode, setMode] = useState<ScannerMode>('normal');
  const [scanning, setScanning] = useState(false);
  const [starting, setStarting] = useState(false);
  const [decodingFile, setDecodingFile] = useState(false);
  const [batchSummary, setBatchSummary] = useState<string | null>(null);

  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [zoomCaps, setZoomCaps] = useState<{ min: number; max: number; step: number } | null>(null);
  const [zoomVal, setZoomVal] = useState(1);

  const [mirror, setMirror] = useState(false);
  const [rotation, setRotation] = useState<0 | 90 | 180 | 270>(0);
  const [framePreset, setFramePreset] = useState<FramePreset>('qr');
  const [invertBoost, setInvertBoost] = useState(true);

  const [soundPreset, setSoundPreset] = useState<ScanSoundPreset>('beep');
  const [autoCopy, setAutoCopy] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [continuous, setContinuous] = useState(true);

  const [error, setError] = useState<string | null>(null);
  const [latest, setLatest] = useState<ScannerHistoryRecord | null>(null);
  const [aadhaarState, setAadhaarState] = useState<{
    forText: string;
    details: AadhaarSecureQrDetails;
  } | null>(null);
  const [scanFlash, setScanFlash] = useState(false);
  const [showSecret, setShowSecret] = useState(false);
  const [regenQr, setRegenQr] = useState<{ forText: string; url: string } | null>(null);
  const resultCardRef = useRef<HTMLDivElement | null>(null);

  const [compareA, setCompareA] = useState<string | null>(null);
  const [compareB, setCompareB] = useState<string | null>(null);

  const [cropImageUrl, setCropImageUrl] = useState<string | null>(null);
  const [lastImageUrl, setLastImageUrl] = useState<string | null>(null);

  const [history, setHistory] = useState<ScannerHistoryRecord[]>(() => loadScanHistory());
  const historyRef = useRef<ScannerHistoryRecord[]>(history);
  historyRef.current = history;
  const [historyFilter, setHistoryFilter] = useState<'all' | 'pinned' | 'qr' | 'barcode'>('all');
  const [historySearch, setHistorySearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);

  const modeRef = useRef<ScannerMode>(mode);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const stopCamera = useCallback(() => {
    try {
      controlsRef.current?.stop();
    } catch {
      // ignore
    }
    controlsRef.current = null;
    const videoEl = videoRef.current;
    if (videoEl?.srcObject) {
      const stream = videoEl.srcObject as MediaStream;
      stream.getTracks().forEach((t) => t.stop());
      videoEl.srcObject = null;
    }
    setScanning(false);
    setStarting(false);
    setTorchOn(false);
    setTorchSupported(false);
    setZoomCaps(null);
    setZoomVal(1);
  }, []);

  // Keep latest stopCamera in a ref so unmount cleanup NEVER fires during normal re-renders
  const stopCameraRef = useRef(stopCamera);
  stopCameraRef.current = stopCamera;

  useEffect(() => {
    return () => {
      stopCameraRef.current();
      if (lastImageUrlRef.current) {
        URL.revokeObjectURL(lastImageUrlRef.current);
        lastImageUrlRef.current = null;
      }
    };
  }, []);

  // Regenerate crisp downloadable QR preview strictly tied to latest.text
  useEffect(() => {
    let active = true;
    const text = latest?.text || '';
    if (!text || text.length > 1400) {
      setRegenQr(null);
      return;
    }
    setRegenQr(null);
    QRCode.toDataURL(text, {
      width: 240,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f2a5c', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setRegenQr({ forText: text, url });
      })
      .catch(() => {
        if (active) setRegenQr(null);
      });
    return () => {
      active = false;
    };
  }, [latest]);

  const recordResult = useCallback(
    (rawText: string, formatName: string, options?: { skipDuplicateGuard?: boolean; keepCamera?: boolean }) => {
      const text = rawText.trim();
      if (!text) return;
      const now = Date.now();
      if (!options?.skipDuplicateGuard && text === lastScanRef.current.text && now - lastScanRef.current.at < 1400) {
        return;
      }
      lastScanRef.current = { text, at: now };

      const activeMode = modeRef.current;

      if (soundPreset !== 'off') playScanSound(soundPreset);
      const isLinear = !/QR|DATA_MATRIX|AZTEC|PDF_417/i.test(formatName);
      navigator.vibrate?.(isLinear ? [60, 40, 60] : 70);

      if (activeMode === 'compare') {
        const cur = compareRef.current;
        if (cur.a === null || (cur.a !== null && cur.b !== null)) {
          compareRef.current = { a: text, b: null };
          setCompareA(text);
          setCompareB(null);
        } else {
          compareRef.current = { a: cur.a, b: text };
          setCompareB(text);
        }
      }

      const timestamp = new Date().toLocaleString('en-IN');
      const newEntry: ScannerHistoryRecord = {
        id: `sc-${now}-${Math.random().toString(36).slice(2, 6)}`,
        text,
        format: formatName,
        timestamp,
        qty: 1,
        note: '',
        pinned: false,
      };

      const prevHistory = historyRef.current;
      let displayEntry: ScannerHistoryRecord = newEntry;
      let nextHistory: ScannerHistoryRecord[];

      if (activeMode === 'inventory') {
        const existingIdx = prevHistory.findIndex((item) => item.text === text);
        if (existingIdx >= 0) {
          const existing = prevHistory[existingIdx];
          displayEntry = {
            ...existing,
            qty: (existing.qty || 1) + 1,
            timestamp,
          };
          nextHistory = [displayEntry, ...prevHistory.filter((_, i) => i !== existingIdx)].slice(0, 80);
        } else {
          nextHistory = [newEntry, ...prevHistory].slice(0, 80);
        }
      } else {
        nextHistory = [newEntry, ...prevHistory].slice(0, 80);
      }

      historyRef.current = nextHistory;
      setHistory(nextHistory);
      persistHistory(nextHistory);

      setLatest(displayEntry);
      setShowSecret(false);
      setScanFlash(true);
      window.setTimeout(() => setScanFlash(false), 1100);
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        window.setTimeout(() => {
          resultCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, 120);
      }

      if (autoCopy) {
        navigator.clipboard?.writeText(text).catch(() => {});
        setCopiedId(displayEntry.id);
        window.setTimeout(() => setCopiedId((prev) => (prev === displayEntry.id ? null : prev)), 1400);
      }

      if (autoSpeak) {
        const parsed = parseScannedPayload(text, formatName);
        speakScannedText(parsed.title || text);
      }

      if (!continuous && !options?.keepCamera) {
        stopCamera();
      }
    },
    [soundPreset, autoCopy, autoSpeak, continuous, stopCamera]
  );

  const startCamera = useCallback(
    async (explicitDeviceId?: string) => {
      setError(null);
      setBatchSummary(null);
      stopCamera();
      setStarting(true);

      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('আপনার ব্রাউজারে ক্যামেরা অ্যাক্সেস সাপোর্ট করে না (HTTPS প্রয়োজন)।');
        }

        const liveReader = new BrowserMultiFormatReader(createHints(false), {
          delayBetweenScanAttempts: 220,
          delayBetweenScanSuccess: 600,
        });
        const videoEl = videoRef.current;
        if (!videoEl) {
          throw new Error('ভিডিও ভিউ প্রস্তুত নয়। আবার চেষ্টা করুন।');
        }

        const targetId = explicitDeviceId ?? (selectedDeviceId || undefined);
        const onFrame = (result: { getText: () => string; getBarcodeFormat: () => BarcodeFormat } | undefined) => {
          if (result) {
            recordResult(result.getText(), BarcodeFormat[result.getBarcodeFormat()] || 'BARCODE');
          }
        };

        // Try preferred camera first, then fall back cleanly if Overconstrained/NotFound occurs
        let controls: IScannerControls;
        try {
          const primaryConstraints: MediaStreamConstraints = {
            audio: false,
            video: targetId
              ? { deviceId: { exact: targetId } }
              : {
                  facingMode: { ideal: 'environment' },
                  width: { ideal: 1280 },
                  height: { ideal: 720 },
                },
          };
          controls = await liveReader.decodeFromConstraints(primaryConstraints, videoEl, onFrame);
        } catch (firstErr) {
          const firstMsg = firstErr instanceof Error ? `${firstErr.name} ${firstErr.message}` : String(firstErr);
          if (/permission|denied|notallowed/i.test(firstMsg)) {
            throw firstErr;
          }
          controls = await liveReader.decodeFromConstraints({ audio: false, video: true }, videoEl, onFrame);
        }

        controlsRef.current = controls;
        setScanning(true);

        try {
          const list = await BrowserMultiFormatReader.listVideoInputDevices();
          setDevices(list);
          if (!targetId && list.length > 0) {
            const backCam = list.find((d) => /back|rear|environment/i.test(d.label));
            if (backCam) setSelectedDeviceId(backCam.deviceId);
          }
        } catch {
          // ignore enumerate errors
        }

        const stream = videoEl.srcObject as MediaStream | null;
        const track = stream?.getVideoTracks?.()[0];
        if (track && typeof track.getCapabilities === 'function') {
          const caps = track.getCapabilities() as {
            torch?: boolean;
            zoom?: { min: number; max: number; step?: number };
          };
          setTorchSupported(Boolean(caps?.torch));
          if (caps?.zoom && typeof caps.zoom.max === 'number' && caps.zoom.max > caps.zoom.min) {
            const min = caps.zoom.min || 1;
            setZoomCaps({
              min,
              max: Math.min(caps.zoom.max, 6),
              step: caps.zoom.step || 0.1,
            });
            setZoomVal(min);
          }
        }
      } catch (err) {
        stopCamera();
        const msg = err instanceof Error ? err.message : String(err);
        if (/permission|denied|notallowed/i.test(msg)) {
          setError(
            'ক্যামেরা পারমিশন বন্ধ করা আছে। ব্রাউজার সেটিংস থেকে Camera Allow করুন অথবা ছবি/PDF আপলোড করে স্ক্যান করুন।'
          );
        } else {
          setError(msg || 'ক্যামেরা চালু করা যায়নি।');
        }
      } finally {
        setStarting(false);
      }
    },
    [selectedDeviceId, stopCamera, recordResult]
  );

  const toggleTorch = async () => {
    const track = (videoRef.current?.srcObject as MediaStream | null)?.getVideoTracks?.()[0];
    if (!track) return;
    try {
      const next = !torchOn;
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const handleZoomChange = async (nextZoom: number) => {
    setZoomVal(nextZoom);
    const track = (videoRef.current?.srcObject as MediaStream | null)?.getVideoTracks?.()[0];
    if (!track) return;
    try {
      await track.applyConstraints({
        advanced: [{ zoom: nextZoom } as MediaTrackConstraintSet],
      });
    } catch {
      // ignore unsupported dynamic zoom
    }
  };

  const decodeFilesBatch = useCallback(
    async (fileList: File[] | null) => {
      if (!fileList || fileList.length === 0) return;
      setError(null);
      setBatchSummary(null);
      setDecodingFile(true);

      // Use a fresh reader instance per upload batch so internal ZXing state never carries over
      const reader = new BrowserMultiFormatReader(createHints(true));
      lastScanRef.current = { text: '', at: 0 };
      let foundCount = 0;
      let failedCount = 0;

      try {
        for (const file of fileList) {
          if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
            try {
              const bytes = await file.arrayBuffer();
              const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(bytes.slice(0)) });
              const doc = await loadingTask.promise;
              const maxPages = Math.min(doc.numPages, 15);
              let pdfFound = 0;

              for (let p = 1; p <= maxPages; p++) {
                const page = await doc.getPage(p);
                const vp = page.getViewport({ scale: 2.2 });
                const off = document.createElement('canvas');
                off.width = Math.round(vp.width);
                off.height = Math.round(vp.height);
                const ctx = off.getContext('2d')!;
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, off.width, off.height);
                await page.render({ canvasContext: ctx, viewport: vp, canvas: off }).promise;
                const result = decodeCanvasSmart(reader, off, invertBoost);
                if (result) {
                  recordResult(result.getText(), formatNameFromResult(result), {
                    skipDuplicateGuard: true,
                    keepCamera: true,
                  });
                  foundCount++;
                  pdfFound++;
                }
              }
              await loadingTask.destroy();
              if (pdfFound === 0) failedCount++;
            } catch {
              failedCount++;
            }
            continue;
          }

          // Image file: remember safely via ref so Crop-to-Scan always works without breaking live camera
          const url = URL.createObjectURL(file);
          const prevUrl = lastImageUrlRef.current;
          lastImageUrlRef.current = url;
          setLastImageUrl(url);
          if (prevUrl && prevUrl !== cropImageUrl) {
            URL.revokeObjectURL(prevUrl);
          }

          try {
            const img = new Image();
            img.src = url;
            await new Promise<void>((resolve, reject) => {
              img.onload = () => resolve();
              img.onerror = () => reject(new Error('ছবিটি পড়া যায়নি।'));
            });
            // Scale down huge phone photos cleanly & add white quiet-zone padding
            const scaled = imageToScaledCanvas(img, 1400, 28);
            const result = decodeCanvasSmart(reader, scaled, invertBoost);
            if (result) {
              recordResult(result.getText(), formatNameFromResult(result), {
                skipDuplicateGuard: true,
                keepCamera: true,
              });
              foundCount++;
            } else {
              // Retry direct element decode as final fallback
              try {
                const direct = await reader.decodeFromImageElement(img);
                if (direct) {
                  recordResult(direct.getText(), formatNameFromResult(direct), {
                    skipDuplicateGuard: true,
                    keepCamera: true,
                  });
                  foundCount++;
                  continue;
                }
              } catch {
                // fall through
              }
              failedCount++;
              if (fileList.length === 1) {
                setCropImageUrl(url);
              }
            }
          } catch {
            failedCount++;
          }
        }

        if (fileList.length > 1 || foundCount > 1) {
          setBatchSummary(
            `ব্যাচ স্ক্যান সম্পন্ন: ${foundCount}টি কোড পাওয়া গেছে${failedCount > 0 ? `, ${failedCount}টি ফাইলে কিছু মেলেনি` : ''}।`
          );
        } else if (foundCount === 0) {
          setError(
            'সরাসরি কোনো স্পষ্ট কোড পাওয়া যায়নি। Crop-to-Scan ব্যবহার করে QR/বারকোডের অংশটুকু সিলেক্ট করুন।'
          );
        }
      } finally {
        setDecodingFile(false);
      }
    },
    [recordResult, invertBoost, cropImageUrl]
  );

  // Support Ctrl+V paste image scanning
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const files: File[] = [];
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) files.push(f);
        }
      }
      if (files.length > 0) void decodeFilesBatch(files);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [decodeFilesBatch]);

  // Decode modern numeric Indian Aadhaar Secure QR locally, strictly scoped to latest.text
  useEffect(() => {
    let active = true;
    const text = latest?.text || '';
    if (!text || !isNumericSecureQr(text)) {
      setAadhaarState(null);
      return;
    }
    setAadhaarState(null);
    void decodeAadhaarSecureQr(text).then((details) => {
      if (active && details) setAadhaarState({ forText: text, details });
    });
    return () => {
      active = false;
    };
  }, [latest]);

  const parsedLatest = useMemo(() => {
    if (!latest) return null;
    if (aadhaarState && aadhaarState.forText === latest.text) {
      const aadhaarDetails = aadhaarState.details;
      const fields: Array<{ label: string; value: string; mono?: boolean; secret?: boolean }> = [
        { label: 'Name', value: aadhaarDetails.name },
      ];
      if (aadhaarDetails.refIdLast4) {
        fields.push({ label: 'Ref ID (Prefix)', value: `${aadhaarDetails.refIdLast4}••••`, mono: true });
      }
      if (aadhaarDetails.dob) {
        fields.push({ label: 'Date of Birth / Year', value: aadhaarDetails.dob, mono: true });
      }
      if (aadhaarDetails.gender) {
        fields.push({ label: 'Gender', value: aadhaarDetails.gender });
      }
      if (aadhaarDetails.address) {
        fields.push({ label: 'Address', value: aadhaarDetails.address });
      }
      return {
        kind: 'aadhaar' as const,
        badge: `Aadhaar Secure QR (${aadhaarDetails.version})`,
        title: aadhaarDetails.name,
        fields,
        copyValue: `${aadhaarDetails.name}${aadhaarDetails.dob ? ` | ${aadhaarDetails.dob}` : ''}${aadhaarDetails.address ? ` | ${aadhaarDetails.address}` : ''}`,
        warnings: ['ব্যক্তিগত তথ্য সম্পূর্ণ আপনার ব্রাউজারেই ডিকোড হয়েছে, কোথাও আপলোড হয়নি।'],
        checkDigit: undefined,
        primaryLink: undefined,
        secondaryLink: undefined,
        vcardRaw: undefined,
        icsRaw: undefined,
      };
    }
    return parseScannedPayload(latest.text, latest.format);
  }, [latest, aadhaarState]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    const list = history.filter((item) => {
      const isQrLike = /QR|DATA_MATRIX|AZTEC|PDF_417/i.test(item.format);
      if (historyFilter === 'pinned' && !item.pinned) return false;
      if (historyFilter === 'qr' && !isQrLike) return false;
      if (historyFilter === 'barcode' && isQrLike) return false;
      if (
        q &&
        !item.text.toLowerCase().includes(q) &&
        !item.format.toLowerCase().includes(q) &&
        !(item.note || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
    // Pinned items always float to the top
    return [...list].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  }, [history, historyFilter, historySearch]);

  const copyText = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
  };

  const shareText = async (text: string) => {
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Kaajer Tools Scan', text });
        return;
      }
    } catch {
      // fall through to copy
    }
    await copyText('share', text);
  };

  const downloadVcard = (raw: string, title: string) => {
    const blob = new Blob([raw], { type: 'text/vcard;charset=utf-8' });
    downloadBlob(blob, `${title.replace(/[^\w\u0980-\u09FF-]+/g, '_') || 'contact'}.vcf`);
  };

  const downloadIcs = (raw: string, title: string) => {
    const blob = new Blob([raw], { type: 'text/calendar;charset=utf-8' });
    downloadBlob(blob, `${title.replace(/[^\w\u0980-\u09FF-]+/g, '_') || 'event'}.ics`);
  };

  const downloadDataUrlPng = (dataUrl: string, name: string) => {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = name;
    a.click();
  };

  const exportCsv = () => {
    if (filteredHistory.length === 0) return;
    const esc = (s: string) => `"${String(s).replace(/"/g, '""')}"`;
    const rows = [
      'Timestamp,Pinned,Format,Type,Qty,Note,Value',
      ...filteredHistory.map((h) => {
        const parsed = parseScannedPayload(h.text, h.format);
        return `${esc(h.timestamp)},${esc(h.pinned ? 'YES' : '')},${esc(h.format)},${esc(parsed.badge)},${h.qty || 1},${esc(h.note || '')},${esc(h.text)}`;
      }),
    ];
    downloadBlob(new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' }), 'kaajer-scans.csv');
  };

  const exportJson = () => {
    if (filteredHistory.length === 0) return;
    downloadBlob(
      new Blob([JSON.stringify(filteredHistory, null, 2)], { type: 'application/json' }),
      'kaajer-scans.json'
    );
  };

  const handleExportPdf = async () => {
    if (filteredHistory.length === 0 || exportingPdf) return;
    setExportingPdf(true);
    try {
      await exportScansPdfReport(filteredHistory, parseScannedPayload);
    } finally {
      setExportingPdf(false);
    }
  };

  const updateHistoryItem = (id: string, patch: Partial<ScannerHistoryRecord>) => {
    setHistory((prev) => {
      const next = prev.map((h) => (h.id === id ? { ...h, ...patch } : h));
      persistHistory(next);
      return next;
    });
    setLatest((prev) => (prev && prev.id === id ? { ...prev, ...patch } : prev));
  };

  const removeHistoryItem = (id: string) => {
    setHistory((prev) => {
      const next = prev.filter((h) => h.id !== id);
      persistHistory(next);
      return next;
    });
  };

  const clearUnpinnedHistory = () => {
    setHistory((prev) => {
      const next = prev.filter((h) => h.pinned);
      persistHistory(next);
      return next;
    });
    setLatest((prev) => (prev?.pinned ? prev : null));
  };

  const frameBoxClass =
    framePreset === 'barcode'
      ? 'w-[88%] h-[34%] max-w-[440px]'
      : framePreset === 'full'
        ? 'w-[92%] h-[82%]'
        : 'w-[62%] aspect-square max-w-[260px]';

  const videoTransform = `scaleX(${mirror ? -1 : 1}) rotate(${rotation}deg)`;
  const isMatch = compareA !== null && compareB !== null && compareA === compareB;
  const totalQty = history.reduce((sum, h) => sum + (h.qty || 1), 0);

  return (
    <div className="space-y-4">
      {/* Scanner Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] border border-[var(--bd)] bg-[var(--card)] p-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'normal', label: 'Smart Scan', icon: QrCode },
              { id: 'inventory', label: `Inventory / Stock (${totalQty})`, icon: Package },
              { id: 'compare', label: 'Compare / Match', icon: GitCompare },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setMode(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] text-xs font-bold cursor-pointer transition-colors ${
                mode === id
                  ? 'bg-[#0f2a5c] text-white'
                  : 'bg-[var(--bg)] border border-[var(--bd)] hover:border-[#f57c00]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="inline-flex items-center gap-1 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={autoCopy}
              onChange={(e) => setAutoCopy(e.target.checked)}
              className="accent-[#f57c00]"
            />
            Auto Copy
          </label>
          <label className="inline-flex items-center gap-1 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={autoSpeak}
              onChange={(e) => setAutoSpeak(e.target.checked)}
              className="accent-[#f57c00]"
            />
            Voice Read
          </label>
          <label className="inline-flex items-center gap-1 font-semibold cursor-pointer" title="White-on-dark QR & low-light contrast boost">
            <Contrast className="w-3.5 h-3.5 text-sky-600" />
            <input
              type="checkbox"
              checked={invertBoost}
              onChange={(e) => setInvertBoost(e.target.checked)}
              className="accent-[#f57c00]"
            />
            Invert/Boost
          </label>
        </div>
      </div>

      {/* Compare / Match Live Banner */}
      {mode === 'compare' && (
        <div className="rounded-[18px] border border-[var(--bd)] bg-[var(--card)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-bold flex items-center gap-2">
              <GitCompare className="w-4 h-4 text-[#f57c00]" />
              দুটি কোড মিলিয়ে দেখুন (Match / Compare Mode)
            </div>
            <button
              type="button"
              onClick={() => {
                compareRef.current = { a: null, b: null };
                setCompareA(null);
                setCompareB(null);
              }}
              className="px-3 py-1 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-xs font-bold cursor-pointer"
            >
              Reset
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg)] p-3">
              <div className="text-[10px] font-bold uppercase text-[var(--mut)]">Code A (প্রথম স্ক্যান)</div>
              <div className="font-mono text-xs sm:text-sm font-bold break-all mt-1">
                {compareA ?? 'অপেক্ষা করছি...'}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg)] p-3">
              <div className="text-[10px] font-bold uppercase text-[var(--mut)]">Code B (দ্বিতীয় স্ক্যান)</div>
              <div className="font-mono text-xs sm:text-sm font-bold break-all mt-1">
                {compareB ?? 'অপেক্ষা করছি...'}
              </div>
            </div>
          </div>

          {compareA !== null && compareB !== null && (
            <div
              className={`rounded-xl px-4 py-3 text-sm font-bold flex items-center gap-2 ${
                isMatch
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35'
                  : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/35'
              }`}
            >
              {isMatch ? (
                <>
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  হুবহু মিলেছে (MATCH) — দুটি কোড সম্পূর্ণ এক!
                </>
              ) : (
                <>
                  <XCircle className="w-5 h-5 shrink-0" />
                  আলাদা (MISMATCH) — দুটি কোড মিলছে না!
                </>
              )}
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Camera / Upload Column */}
        <div className="lg:col-span-7 rounded-[20px] border border-[var(--bd)] bg-[var(--card)] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {!scanning ? (
                <button
                  type="button"
                  disabled={starting}
                  onClick={() => void startCamera()}
                  className="inline-flex items-center gap-2 rounded-[10px] px-4 py-2.5 text-sm font-bold bg-[#f57c00] hover:bg-[#e06d00] disabled:opacity-60 text-white cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  {starting ? 'ক্যামেরা চালু হচ্ছে...' : 'ক্যামেরা দিয়ে স্ক্যান'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="inline-flex items-center gap-2 rounded-[10px] px-4 py-2.5 text-sm font-bold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
                >
                  <CameraOff className="w-4 h-4" />
                  Stop Camera
                </button>
              )}

              <button
                type="button"
                disabled={decodingFile}
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-[10px] px-3.5 py-2.5 text-xs sm:text-sm font-bold border border-[var(--bd)] bg-[var(--bg)] hover:border-[#f57c00] disabled:opacity-60 cursor-pointer"
              >
                {decodingFile ? (
                  <FileUp className="w-4 h-4 text-[#f57c00] animate-bounce" />
                ) : (
                  <Upload className="w-4 h-4 text-[#f57c00]" />
                )}
                {decodingFile ? 'পড়া হচ্ছে...' : 'ছবি / PDF ব্যাচ স্ক্যান'}
              </button>
              <input
                ref={fileRef}
                type="file"
                hidden
                multiple
                accept="image/*,application/pdf,.pdf"
                onChange={(e) => {
                  const files = e.target.files ? Array.from(e.target.files) : null;
                  void decodeFilesBatch(files);
                  e.target.value = '';
                }}
              />

              {lastImageUrl && (
                <button
                  type="button"
                  onClick={() => setCropImageUrl(lastImageUrl)}
                  title="Crop & Scan last image"
                  className="inline-flex items-center gap-1 rounded-[10px] px-3 py-2.5 text-xs font-bold border border-[var(--bd)] bg-[var(--bg)] hover:border-[#f57c00] cursor-pointer"
                >
                  <Crop className="w-3.5 h-3.5 text-[#f57c00]" />
                  Crop
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {torchSupported && scanning && (
                <button
                  type="button"
                  onClick={() => void toggleTorch()}
                  title="Flash / Torch"
                  className={`p-2 rounded-[10px] border cursor-pointer ${
                    torchOn
                      ? 'bg-amber-400 text-slate-900 border-amber-500'
                      : 'bg-[var(--bg)] border-[var(--bd)]'
                  }`}
                >
                  <Flashlight className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setMirror((m) => !m)}
                title="Mirror Camera"
                className={`p-2 rounded-[10px] border cursor-pointer ${
                  mirror
                    ? 'bg-sky-500/20 border-sky-400 text-sky-700 dark:text-sky-200'
                    : 'bg-[var(--bg)] border-[var(--bd)]'
                }`}
              >
                <FlipHorizontal2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setRotation((r) => (((r + 90) % 360) as 0 | 90 | 180 | 270))}
                title={`Rotate ${rotation}°`}
                className="p-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] cursor-pointer"
              >
                <RotateCw className="w-4 h-4" />
              </button>
              <select
                aria-label="Scan sound preset"
                value={soundPreset}
                onChange={(e) => setSoundPreset(e.target.value as ScanSoundPreset)}
                className="px-2 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-[11px] font-bold cursor-pointer"
              >
                <option value="beep">Beep</option>
                <option value="chime">Chime</option>
                <option value="register">Cash</option>
                <option value="off">Mute</option>
              </select>
              <span className="sr-only">
                {soundPreset === 'off' ? <VolumeX /> : <Volume2 />}
              </span>
            </div>
          </div>

          {/* Camera selector, continuous mode, frame preset, zoom */}
          <div className="flex flex-wrap items-center gap-3 text-xs">
            {devices.length > 1 && (
              <select
                value={selectedDeviceId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSelectedDeviceId(nextId);
                  if (scanning) void startCamera(nextId);
                }}
                className="px-3 py-1.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] font-semibold"
              >
                {devices.map((d, idx) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label || `Camera ${idx + 1}`}
                  </option>
                ))}
              </select>
            )}

            <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={continuous}
                onChange={(e) => setContinuous(e.target.checked)}
                className="accent-[#f57c00]"
              />
              Continuous
            </label>

            <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--bd)] bg-[var(--bg)] p-0.5">
              {(
                [
                  { id: 'qr', label: 'QR Box' },
                  { id: 'barcode', label: 'Wide Bar' },
                  { id: 'full', label: 'Full' },
                ] as const
              ).map((fp) => (
                <button
                  key={fp.id}
                  type="button"
                  onClick={() => setFramePreset(fp.id)}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-bold cursor-pointer ${
                    framePreset === fp.id ? 'bg-[#0f2a5c] text-white' : 'text-[var(--mut)]'
                  }`}
                >
                  {fp.label}
                </button>
              ))}
            </div>

            {zoomCaps && scanning && (
              <label className="inline-flex items-center gap-1.5 font-semibold tabular-nums ml-auto">
                <ZoomIn className="w-3.5 h-3.5 text-[#f57c00]" />
                {zoomVal.toFixed(1)}×
                <input
                  type="range"
                  min={zoomCaps.min}
                  max={zoomCaps.max}
                  step={zoomCaps.step}
                  value={zoomVal}
                  onChange={(e) => void handleZoomChange(Number(e.target.value))}
                  className="w-24 accent-[#f57c00]"
                />
              </label>
            )}
          </div>

          {/* Live Video Viewfinder */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const files = e.dataTransfer.files ? Array.from(e.dataTransfer.files) : null;
              void decodeFilesBatch(files);
            }}
            className="relative rounded-[16px] overflow-hidden bg-slate-950 aspect-[4/3] sm:aspect-[16/10] flex items-center justify-center border border-[var(--bd)]"
          >
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              style={{ transform: videoTransform }}
              className={`absolute inset-0 w-full h-full object-cover transition-transform duration-200 ${
                scanning ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
            />

            {scanning ? (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div
                  className={`${frameBoxClass} rounded-2xl border-2 border-[#ffb347] shadow-[0_0_0_9999px_rgba(2,6,23,0.48)] relative transition-all duration-200`}
                >
                  <div className="absolute left-3 right-3 top-1/2 -translate-y-1/2 h-0.5 bg-rose-500/90 animate-pulse" />
                  <div className="absolute -bottom-7 left-0 right-0 text-center text-[11px] font-bold text-white/95 drop-shadow">
                    {mode === 'compare'
                      ? compareA === null
                        ? 'Code A স্ক্যান করুন'
                        : 'Code B স্ক্যান করুন'
                      : 'QR কোড বা বারকোড এই ফ্রেমের ভেতরে ধরুন'}
                  </div>
                </div>
              </div>
            ) : (
              <div className="relative z-10 text-center px-6 py-8 text-slate-200 space-y-2">
                <Camera className="w-11 h-11 mx-auto text-[#ffb347]" />
                <div className="font-bold text-base">
                  {starting
                    ? 'ক্যামেরা চালু হচ্ছে... পারমিশন চাইলে Allow করুন'
                    : 'ক্যামেরা চালু করুন অথবা একাধিক ছবি/PDF ড্র্যাগ বা পেস্ট (`Ctrl+V`) করুন'}
                </div>
                <div className="text-xs text-slate-400">
                  Aadhaar XML • Bharat QR • UPI • WiFi • vCard • Calendar (.ics) • URL • EAN-13 Check • Inverted QR
                </div>
              </div>
            )}
          </div>

          {latest && parsedLatest && (
            <div className="rounded-[12px] px-3.5 py-2.5 bg-emerald-500/12 border border-emerald-500/35 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-300 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 uppercase">
                    স্ক্যান সম্পন্ন • {parsedLatest.badge}
                  </div>
                  <div className="text-xs sm:text-sm font-bold truncate">{parsedLatest.title}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => resultCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                className="px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer shrink-0"
              >
                বিস্তারিত দেখুন ↓
              </button>
            </div>
          )}

          {batchSummary && (
            <div className="rounded-[10px] px-4 py-2.5 text-xs sm:text-sm font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
              {batchSummary}
            </div>
          )}

          {error && (
            <div className="rounded-[10px] px-4 py-3 text-xs sm:text-sm font-semibold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 space-y-2">
              <div>{error}</div>
              {typeof window !== 'undefined' &&
                window.self !== window.top &&
                /ক্যামেরা|camera|permission|allow/i.test(error) && (
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#f57c00] hover:bg-[#e06d00] text-white px-3 py-1.5 text-xs font-bold"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    নতুন ট্যাবে খুলে ক্যামেরা চালু করুন
                  </a>
                )}
            </div>
          )}
        </div>

        {/* Smart Results & History Column */}
        <div className="lg:col-span-5 space-y-4">
          <div
            ref={resultCardRef}
            id="scan-result-card"
            className={`rounded-[20px] border-2 bg-[var(--card)] p-4 sm:p-5 space-y-3 transition-shadow duration-300 ${
              scanFlash
                ? 'border-emerald-500 shadow-[0_0_0_4px_rgba(16,185,129,0.2)]'
                : 'border-[#f57c00]/45'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[var(--mut)]">Smart Scan Result</span>
              {latest && (
                <span className="text-[11px] text-[var(--mut)] tabular-nums">{latest.timestamp}</span>
              )}
            </div>

            {latest && parsedLatest ? (
              <div key={latest.id} className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-md bg-[#0f2a5c] text-white text-[11px] font-bold">
                    {parsedLatest.badge}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-[var(--bg)] border border-[var(--bd)] text-[10px] font-bold text-[var(--mut)]">
                    {latest.format}
                  </span>
                  {parsedLatest.checkDigit?.applicable && (
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${
                        parsedLatest.checkDigit.valid
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      <ShieldCheck className="w-3 h-3" />
                      {parsedLatest.checkDigit.valid ? 'Check Digit Valid' : 'Invalid Check Digit'}
                    </span>
                  )}
                  {latest.qty > 1 && (
                    <span className="px-2 py-0.5 rounded-md bg-orange-500/15 text-orange-700 dark:text-orange-300 text-[10px] font-bold tabular-nums">
                      Qty: {latest.qty}
                    </span>
                  )}
                </div>

                {parsedLatest.warnings && parsedLatest.warnings.length > 0 && (
                  <div className="space-y-1.5">
                    {parsedLatest.warnings.map((w, i) => (
                      <div
                        key={i}
                        className="rounded-xl bg-amber-500/15 border border-amber-500/35 px-3 py-2 text-xs font-semibold text-amber-800 dark:text-amber-300 flex items-start gap-2"
                      >
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{w}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="rounded-xl bg-[var(--bg)] border border-[var(--bd)] divide-y divide-[var(--bd)] overflow-hidden">
                  {parsedLatest.fields.map((f, idx) => (
                    <div key={idx} className="px-3 py-2 space-y-0.5">
                      <div className="text-[10px] font-bold uppercase tracking-wide text-[var(--mut)]">
                        {f.label}
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-xs sm:text-sm font-bold break-all whitespace-pre-wrap select-all ${
                            f.mono ? 'font-mono' : ''
                          }`}
                        >
                          {f.secret && !showSecret ? '••••••••••' : f.value}
                        </span>
                        {f.secret && (
                          <button
                            type="button"
                            onClick={() => setShowSecret((s) => !s)}
                            className="p-1 rounded border border-[var(--bd)] bg-[var(--card)] shrink-0 cursor-pointer"
                            title={showSecret ? 'Hide' : 'Show'}
                          >
                            {showSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <details className="rounded-xl bg-[var(--bg)] border border-[var(--bd)] px-3 py-2 text-[11px]">
                  <summary className="cursor-pointer font-bold text-[var(--mut)] select-none">
                    সম্পূর্ণ Raw Data দেখুন ({latest.text.length} chars)
                  </summary>
                  <pre className="mt-2 font-mono text-[11px] break-all whitespace-pre-wrap max-h-36 overflow-auto select-all m-0">
                    {latest.text}
                  </pre>
                </details>

                {/* Regenerated Clean QR Preview (strictly matched to current scan text) */}
                {regenQr && regenQr.forText === latest.text && (
                  <div className="flex items-center gap-3 rounded-xl border border-[var(--bd)] bg-white dark:bg-slate-900 p-2.5">
                    <img
                      key={regenQr.forText}
                      src={regenQr.url}
                      alt="Clean regenerated QR"
                      className="w-16 h-16 rounded border border-slate-200 bg-white shrink-0"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="text-xs font-bold text-[#0f2a5c] dark:text-sky-200">
                        পরিষ্কার নতুন QR কপি রেডি
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => downloadDataUrlPng(regenQr.url, `kaajer-qr-${Date.now()}.png`)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#0f2a5c] text-white cursor-pointer"
                        >
                          <Download className="w-3 h-3" /> PNG ডাউনলোড
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Action Buttons */}
                <div className="flex flex-wrap gap-2">
                  {parsedLatest.primaryLink && (
                    <a
                      href={parsedLatest.primaryLink.href}
                      target={parsedLatest.primaryLink.href.startsWith('http') ? '_blank' : undefined}
                      rel={parsedLatest.primaryLink.href.startsWith('http') ? 'noopener noreferrer' : undefined}
                      className="inline-flex items-center gap-1.5 rounded-[10px] px-3.5 py-2 text-xs font-bold bg-[#0f2a5c] text-white hover:bg-[#193d7f]"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      {parsedLatest.primaryLink.label}
                    </a>
                  )}

                  {parsedLatest.secondaryLink && (
                    <a
                      href={parsedLatest.secondaryLink.href}
                      className="inline-flex items-center gap-1.5 rounded-[10px] px-3.5 py-2 text-xs font-bold border border-[var(--bd)] bg-[var(--bg)] hover:border-[#f57c00]"
                    >
                      {parsedLatest.secondaryLink.label}
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => void copyText(latest.id, parsedLatest.copyValue || latest.text)}
                    className="inline-flex items-center gap-1.5 rounded-[10px] px-3.5 py-2 text-xs font-bold bg-[#f57c00] text-white cursor-pointer"
                  >
                    {copiedId === latest.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedId === latest.id
                      ? 'Copied!'
                      : parsedLatest.kind === 'wifi'
                        ? 'Copy Password'
                        : parsedLatest.kind === 'upi'
                          ? 'Copy UPI ID'
                          : 'Copy'}
                  </button>

                  {parsedLatest.vcardRaw && (
                    <button
                      type="button"
                      onClick={() => downloadVcard(parsedLatest.vcardRaw!, parsedLatest.title)}
                      className="inline-flex items-center gap-1.5 rounded-[10px] px-3.5 py-2 text-xs font-bold bg-emerald-600 text-white cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      .vcf
                    </button>
                  )}

                  {parsedLatest.icsRaw && (
                    <button
                      type="button"
                      onClick={() => downloadIcs(parsedLatest.icsRaw!, parsedLatest.title)}
                      className="inline-flex items-center gap-1.5 rounded-[10px] px-3.5 py-2 text-xs font-bold bg-indigo-600 text-white cursor-pointer"
                    >
                      <CalendarPlus className="w-3.5 h-3.5" />
                      .ics Event
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => speakScannedText(parsedLatest.title || latest.text)}
                    className="inline-flex items-center gap-1 rounded-[10px] px-3 py-2 text-xs font-bold border border-[var(--bd)] bg-[var(--bg)] hover:border-[#f57c00] cursor-pointer"
                    title="Read aloud"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => void shareText(latest.text)}
                    className="inline-flex items-center gap-1 rounded-[10px] px-3 py-2 text-xs font-bold border border-[var(--bd)] bg-[var(--bg)] hover:border-[#f57c00] cursor-pointer"
                    title="Share / WhatsApp"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    Share
                  </button>

                  {onUseCodeForLabel && (
                    <button
                      type="button"
                      onClick={() => onUseCodeForLabel(latest.text)}
                      className="inline-flex items-center gap-1.5 rounded-[10px] px-3.5 py-2 text-xs font-bold border border-[var(--bd)] bg-[var(--bg)] hover:border-[#f57c00] cursor-pointer"
                    >
                      <Tag className="w-3.5 h-3.5 text-[#f57c00]" />
                      Label
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-xl bg-[var(--bg)] border border-dashed border-[var(--bd)] p-5 text-center text-xs sm:text-sm text-[var(--mut)]">
                Aadhaar, Bharat QR, UPI, WiFi, vCard, Event বা যেকোনো বারকোড স্ক্যান করলেই এখানে স্মার্ট অ্যাকশন কার্ড দেখাবে।
              </div>
            )}
          </div>

          {/* Filterable Pinned Scan History */}
          <div className="rounded-[20px] border border-[var(--bd)] bg-[var(--card)] p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold m-0 tabular-nums">
                স্ক্যান হিস্ট্রি ({filteredHistory.length})
              </h3>
              {history.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={exportingPdf}
                    onClick={() => void handleExportPdf()}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-[11px] font-bold hover:border-[#f57c00] cursor-pointer disabled:opacity-60"
                  >
                    <FileText className="w-3 h-3 text-[#f57c00]" /> {exportingPdf ? '...' : 'PDF'}
                  </button>
                  <button
                    type="button"
                    onClick={exportCsv}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-[11px] font-bold hover:border-[#f57c00] cursor-pointer"
                  >
                    <Download className="w-3 h-3" /> CSV
                  </button>
                  <button
                    type="button"
                    onClick={exportJson}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-[11px] font-bold hover:border-[#f57c00] cursor-pointer"
                  >
                    JSON
                  </button>
                  <button
                    type="button"
                    onClick={clearUnpinnedHistory}
                    title="Clear unpinned items"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-[11px] font-bold text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" /> Clear
                  </button>
                </div>
              )}
            </div>

            {history.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'pinned', label: '★ Pinned' },
                    { id: 'qr', label: 'QR' },
                    { id: 'barcode', label: 'Barcodes' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setHistoryFilter(f.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      historyFilter === f.id
                        ? 'bg-[#0f2a5c] text-white'
                        : 'bg-[var(--bg)] border border-[var(--bd)]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
                <div className="relative flex-1 min-w-[110px]">
                  <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-[var(--mut)]" />
                  <input
                    type="text"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="খুঁজুন..."
                    className="w-full pl-6 pr-2 py-1 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-[11px]"
                  />
                </div>
              </div>
            )}

            {filteredHistory.length === 0 ? (
              <div className="text-xs text-[var(--mut)] py-4 text-center">
                {history.length === 0
                  ? 'স্ক্যান করা সব কোড এখানে ব্রাউজারে সেভ থাকবে (পিন করা আইটেম Clear করলেও থাকবে)।'
                  : 'ফিল্টারের সাথে কোনো স্ক্যান মেলেনি।'}
              </div>
            ) : (
              <div className="space-y-2 max-h-[380px] overflow-auto">
                {filteredHistory.map((item) => {
                  const p = parseScannedPayload(item.text, item.format);
                  return (
                    <div
                      key={item.id}
                      onClick={() => {
                        setLatest(item);
                        setShowSecret(false);
                      }}
                      className={`rounded-xl border px-3 py-2 space-y-1.5 cursor-pointer ${
                        item.pinned
                          ? 'bg-amber-500/8 border-amber-400/60'
                          : 'bg-[var(--bg)] border-[var(--bd)] hover:border-[#f57c00]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#0f2a5c]/12 text-[#0f2a5c] dark:text-[#ffb347] dark:bg-[#ffb347]/15 shrink-0">
                              {p.badge}
                            </span>
                            <span className="font-mono text-xs font-bold truncate">{p.title}</span>
                          </div>
                          <div className="text-[10px] text-[var(--mut)] tabular-nums mt-0.5">
                            {item.timestamp}
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => updateHistoryItem(item.id, { pinned: !item.pinned })}
                            className="p-1.5 rounded-lg border border-[var(--bd)] bg-[var(--card)] cursor-pointer"
                            title={item.pinned ? 'Unpin' : 'Pin'}
                          >
                            <Star
                              className={`w-3.5 h-3.5 ${
                                item.pinned ? 'fill-amber-400 text-amber-500' : 'text-[var(--mut)]'
                              }`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => void copyText(item.id, p.copyValue || item.text)}
                            className="p-1.5 rounded-lg border border-[var(--bd)] bg-[var(--card)] hover:border-[#f57c00] cursor-pointer"
                            title="Copy"
                          >
                            {copiedId === item.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => removeHistoryItem(item.id)}
                            className="p-1.5 rounded-lg border border-[var(--bd)] bg-[var(--card)] text-rose-600 cursor-pointer"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Inventory Qty & Note Row (always editable in inventory mode, shown if qty>1 or note set) */}
                      {(mode === 'inventory' || item.qty > 1 || item.note) && (
                        <div className="flex items-center gap-2 pt-1" onClick={(e) => e.stopPropagation()}>
                          <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--bd)] bg-[var(--card)] px-1 py-0.5 text-[11px] font-bold tabular-nums">
                            <button
                              type="button"
                              onClick={() =>
                                updateHistoryItem(item.id, { qty: Math.max(1, (item.qty || 1) - 1) })
                              }
                              className="p-0.5 hover:text-[#f57c00] cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="px-1">Qty {item.qty || 1}</span>
                            <button
                              type="button"
                              onClick={() => updateHistoryItem(item.id, { qty: (item.qty || 1) + 1 })}
                              className="p-0.5 hover:text-[#f57c00] cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                          <input
                            type="text"
                            value={item.note || ''}
                            onChange={(e) => updateHistoryItem(item.id, { note: e.target.value })}
                            placeholder="পণ্যের নাম / দাম / নোট..."
                            className="flex-1 min-w-0 px-2 py-1 rounded-lg border border-[var(--bd)] bg-[var(--card)] text-[11px]"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Crop-to-Scan Modal */}
      {cropImageUrl && (
        <CropScanModal
          imageUrl={cropImageUrl}
          reader={readerRef.current}
          tryInvert={invertBoost}
          onDecoded={(text, format) => recordResult(text, format, { skipDuplicateGuard: true })}
          onClose={() => setCropImageUrl(null)}
        />
      )}
    </div>
  );
};
