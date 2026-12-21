import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BrowserMultiFormatReader, IScannerControls } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileUp,
  Flashlight,
  Search,
  Tag,
  Trash2,
  Upload,
  UserPlus,
  Volume2,
  VolumeX,
  ZoomIn,
} from 'lucide-react';
import { downloadBlob } from '../utils/download';
import { parseScannedPayload } from '../utils/qrParser';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const HISTORY_KEY = 'kaajer-scan-history-v1';

interface ScanRecord {
  id: string;
  text: string;
  format: string;
  timestamp: string;
}

interface BarcodeScannerPanelProps {
  onUseCodeForLabel?: (code: string) => void;
}

function loadScanHistory(): ScanRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? (JSON.parse(raw) as ScanRecord[]) : [];
  } catch {
    return [];
  }
}

function playBeep() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 1046;
    gain.gain.value = 0.12;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.1);
    osc.onended = () => {
      void ctx.close();
    };
  } catch {
    // ignore audio block errors
  }
}

function createHints() {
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
  hints.set(DecodeHintType.TRY_HARDER, true);
  return hints;
}

export const BarcodeScannerPanel: React.FC<BarcodeScannerPanelProps> = ({
  onUseCodeForLabel,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const lastScanRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });

  const [scanning, setScanning] = useState(false);
  const [starting, setStarting] = useState(false);
  const [decodingFile, setDecodingFile] = useState(false);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [zoomCaps, setZoomCaps] = useState<{ min: number; max: number; step: number } | null>(null);
  const [zoomVal, setZoomVal] = useState(1);
  const [soundOn, setSoundOn] = useState(true);
  const [continuous, setContinuous] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [latest, setLatest] = useState<ScanRecord | null>(null);
  const [showSecret, setShowSecret] = useState(false);
  const [history, setHistory] = useState<ScanRecord[]>(() => loadScanHistory());
  const [historyFilter, setHistoryFilter] = useState<'all' | 'qr' | 'barcode'>('all');
  const [historySearch, setHistorySearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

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

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const recordResult = useCallback(
    (rawText: string, formatName: string) => {
      const text = rawText.trim();
      if (!text) return;
      const now = Date.now();
      if (text === lastScanRef.current.text && now - lastScanRef.current.at < 1600) {
        return;
      }
      lastScanRef.current = { text, at: now };

      const entry: ScanRecord = {
        id: `sc-${now}-${Math.random().toString(36).slice(2, 6)}`,
        text,
        format: formatName,
        timestamp: new Date().toLocaleString('en-IN'),
      };
      setLatest(entry);
      setShowSecret(false);
      if (soundOn) playBeep();
      navigator.vibrate?.(70);

      setHistory((prev) => {
        const next = [entry, ...prev].slice(0, 60);
        try {
          localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });

      if (!continuous) {
        stopCamera();
      }
    },
    [soundOn, continuous, stopCamera]
  );

  const startCamera = useCallback(
    async (explicitDeviceId?: string) => {
      setError(null);
      setStarting(true);
      stopCamera();

      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('আপনার ব্রাউজারে ক্যামেরা অ্যাক্সেস সাপোর্ট করে না (HTTPS প্রয়োজন)।');
        }

        const reader = new BrowserMultiFormatReader(createHints());
        const videoEl = videoRef.current;
        if (!videoEl) {
          throw new Error('ভিডিও ভিউ প্রস্তুত নয়। আবার চেষ্টা করুন।');
        }

        const targetId = explicitDeviceId ?? (selectedDeviceId || undefined);
        const constraints: MediaStreamConstraints = {
          audio: false,
          video: targetId
            ? { deviceId: { exact: targetId } }
            : {
                facingMode: { ideal: 'environment' },
                width: { ideal: 1280 },
                height: { ideal: 720 },
              },
        };

        const controls = await reader.decodeFromConstraints(
          constraints,
          videoEl,
          (result) => {
            if (result) {
              const fmt = BarcodeFormat[result.getBarcodeFormat()] || 'BARCODE';
              recordResult(result.getText(), fmt);
            }
          }
        );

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

        // Check Torch & Zoom capabilities safely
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

  const decodeAnyFile = useCallback(
    async (file: File | null) => {
      if (!file) return;
      setError(null);
      setDecodingFile(true);
      const reader = new BrowserMultiFormatReader(createHints());

      try {
        if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
          const bytes = await file.arrayBuffer();
          const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(bytes.slice(0)) });
          const doc = await loadingTask.promise;
          let found = false;
          const maxPages = Math.min(doc.numPages, 3);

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
            try {
              const result = reader.decodeFromCanvas(off);
              if (result) {
                const fmt = BarcodeFormat[result.getBarcodeFormat()] || 'QR_CODE';
                recordResult(result.getText(), fmt);
                found = true;
                break;
              }
            } catch {
              // continue to next page
            }
          }
          await loadingTask.destroy();
          if (!found) {
            setError('PDF-এর প্রথম ৩টি পেজে কোনো স্পষ্ট QR কোড বা বারকোড পাওয়া যায়নি।');
          }
          return;
        }

        const url = URL.createObjectURL(file);
        try {
          const img = new Image();
          img.src = url;
          await new Promise<void>((resolve, reject) => {
            img.onload = () => resolve();
            img.onerror = () => reject(new Error('ছবিটি পড়া যায়নি।'));
          });
          const result = await reader.decodeFromImageElement(img);
          const fmt = BarcodeFormat[result.getBarcodeFormat()] || 'BARCODE';
          recordResult(result.getText(), fmt);
        } finally {
          URL.revokeObjectURL(url);
        }
      } catch {
        setError(
          'এই ফাইলে কোনো স্পষ্ট বারকোড বা QR কোড পাওয়া যায়নি। একটু পরিষ্কার ও কাছ থেকে তোলা ছবি/PDF দিন।'
        );
      } finally {
        setDecodingFile(false);
      }
    },
    [recordResult]
  );

  // Support Ctrl+V paste image scanning
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) void decodeAnyFile(f);
          break;
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [decodeAnyFile]);

  const parsedLatest = useMemo(
    () => (latest ? parseScannedPayload(latest.text, latest.format) : null),
    [latest]
  );

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return history.filter((item) => {
      const isQrLike = /QR|DATA_MATRIX|AZTEC|PDF_417/i.test(item.format);
      if (historyFilter === 'qr' && !isQrLike) return false;
      if (historyFilter === 'barcode' && isQrLike) return false;
      if (q && !item.text.toLowerCase().includes(q) && !item.format.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [history, historyFilter, historySearch]);

  const copyText = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
  };

  const downloadVcard = (raw: string, title: string) => {
    const blob = new Blob([raw], { type: 'text/vcard;charset=utf-8' });
    downloadBlob(blob, `${title.replace(/[^\w\u0980-\u09FF-]+/g, '_') || 'contact'}.vcf`);
  };

  const exportCsv = () => {
    if (filteredHistory.length === 0) return;
    const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const rows = [
      'Timestamp,Format,Type,Value',
      ...filteredHistory.map((h) => {
        const parsed = parseScannedPayload(h.text, h.format);
        return `${esc(h.timestamp)},${esc(h.format)},${esc(parsed.badge)},${esc(h.text)}`;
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

  const removeHistoryItem = (id: string) => {
    setHistory((prev) => {
      const next = prev.filter((h) => h.id !== id);
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const clearHistory = () => {
    setHistory([]);
    setLatest(null);
    try {
      localStorage.removeItem(HISTORY_KEY);
    } catch {
      // ignore
    }
  };

  return (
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
                {starting ? 'ক্যামেরা চালু হচ্ছে...' : 'ক্যামেরা দিয়ে স্ক্যান করুন'}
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
              {decodingFile ? <FileUp className="w-4 h-4 text-[#f57c00] animate-bounce" /> : <Upload className="w-4 h-4 text-[#f57c00]" />}
              {decodingFile ? 'পড়া হচ্ছে...' : 'ছবি / PDF থেকে স্ক্যান'}
            </button>
            <input
              ref={fileRef}
              type="file"
              hidden
              accept="image/*,application/pdf,.pdf"
              onChange={(e) => {
                void decodeAnyFile(e.target.files?.[0] || null);
                e.target.value = '';
              }}
            />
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
              onClick={() => setSoundOn((s) => !s)}
              title={soundOn ? 'Beep ON' : 'Beep OFF'}
              className="p-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] cursor-pointer"
            >
              {soundOn ? (
                <Volume2 className="w-4 h-4 text-emerald-600" />
              ) : (
                <VolumeX className="w-4 h-4 text-[var(--mut)]" />
              )}
            </button>
          </div>
        </div>

        {/* Camera selector, continuous mode, zoom */}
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
            একটানা স্ক্যান (Continuous)
          </label>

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
            void decodeAnyFile(e.dataTransfer.files?.[0] || null);
          }}
          className="relative rounded-[16px] overflow-hidden bg-slate-950 aspect-[4/3] sm:aspect-[16/10] flex items-center justify-center border border-[var(--bd)]"
        >
          <video
            ref={videoRef}
            muted
            playsInline
            className={`w-full h-full object-cover ${scanning ? 'block' : 'hidden'}`}
          />

          {scanning ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="w-[74%] h-[58%] max-w-[380px] rounded-2xl border-2 border-[#ffb347] shadow-[0_0_0_9999px_rgba(2,6,23,0.48)] relative">
                <div className="absolute left-3 right-3 top-1/2 -translate-y-1/2 h-0.5 bg-rose-500/90 animate-pulse" />
                <div className="absolute -bottom-7 left-0 right-0 text-center text-[11px] font-bold text-white/95 drop-shadow">
                  QR কোড বা বারকোড এই ফ্রেমের ভেতরে ধরুন
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center px-6 py-8 text-slate-200 space-y-2">
              <Camera className="w-11 h-11 mx-auto text-[#ffb347]" />
              <div className="font-bold text-base">
                ক্যামেরা চালু করুন অথবা ছবি/PDF ড্র্যাগ বা পেস্ট (`Ctrl+V`) করুন
              </div>
              <div className="text-xs text-slate-400">
                Smart Detect: UPI Pay • WiFi • vCard Contact • WhatsApp • Location • URL • Code 128 • EAN • Aztec
              </div>
            </div>
          )}
        </div>

        {error && (
          <div className="rounded-[10px] px-4 py-3 text-xs sm:text-sm font-semibold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
            {error}
          </div>
        )}
      </div>

      {/* Smart Results & History Column */}
      <div className="lg:col-span-5 space-y-4">
        <div className="rounded-[20px] border-2 border-[#f57c00]/45 bg-[var(--card)] p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[var(--mut)]">Smart Scan Result</span>
            {latest && (
              <span className="text-[11px] text-[var(--mut)] tabular-nums">{latest.timestamp}</span>
            )}
          </div>

          {latest && parsedLatest ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-md bg-[#0f2a5c] text-white text-[11px] font-bold">
                  {parsedLatest.badge}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-[var(--bg)] border border-[var(--bd)] text-[10px] font-bold text-[var(--mut)]">
                  {latest.format}
                </span>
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
                  onClick={() =>
                    void copyText(latest.id, parsedLatest.copyValue || latest.text)
                  }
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
                    Save Contact (.vcf)
                  </button>
                )}

                {onUseCodeForLabel && (
                  <button
                    type="button"
                    onClick={() => onUseCodeForLabel(latest.text)}
                    className="inline-flex items-center gap-1.5 rounded-[10px] px-3.5 py-2 text-xs font-bold border border-[var(--bd)] bg-[var(--bg)] hover:border-[#f57c00] cursor-pointer"
                  >
                    <Tag className="w-3.5 h-3.5 text-[#f57c00]" />
                    এই কোডে Label
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-[var(--bg)] border border-dashed border-[var(--bd)] p-5 text-center text-xs sm:text-sm text-[var(--mut)]">
              UPI, WiFi, vCard, লিংক বা যেকোনো বারকোড স্ক্যান করলেই এখানে স্মার্ট অ্যাকশন কার্ড দেখাবে।
            </div>
          )}
        </div>

        {/* Filterable Scan History */}
        <div className="rounded-[20px] border border-[var(--bd)] bg-[var(--card)] p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold m-0 tabular-nums">
              স্ক্যান হিস্ট্রি ({filteredHistory.length})
            </h3>
            {history.length > 0 && (
              <div className="flex items-center gap-1.5">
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
                  onClick={clearHistory}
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
                  { id: 'qr', label: 'QR / UPI / WiFi' },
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
              <div className="relative flex-1 min-w-[120px]">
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
                ? 'স্ক্যান করা সব কোড এখানে ব্রাউজারে সেভ থাকবে (সর্বোচ্চ ৬০টি)।'
                : 'ফিল্টারের সাথে কোনো স্ক্যান মেলেনি।'}
            </div>
          ) : (
            <div className="space-y-2 max-h-[340px] overflow-auto">
              {filteredHistory.map((item) => {
                const p = parseScannedPayload(item.text, item.format);
                return (
                  <div
                    key={item.id}
                    onClick={() => {
                      setLatest(item);
                      setShowSecret(false);
                    }}
                    className="rounded-xl bg-[var(--bg)] border border-[var(--bd)] hover:border-[#f57c00] px-3 py-2 flex items-center justify-between gap-2 cursor-pointer"
                  >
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
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
