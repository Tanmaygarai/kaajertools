import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader, IScannerControls } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import {
  Camera,
  CameraOff,
  Check,
  Copy,
  Download,
  ExternalLink,
  Flashlight,
  Search,
  Tag,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { downloadBlob } from '../utils/download';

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

function isSafeHttpUrl(val: string): boolean {
  try {
    const u = new URL(val.trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function playBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [continuous, setContinuous] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [latest, setLatest] = useState<ScanRecord | null>(null);
  const [history, setHistory] = useState<ScanRecord[]>(() => loadScanHistory());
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
      if (soundOn) playBeep();
      navigator.vibrate?.(70);

      setHistory((prev) => {
        const next = [entry, ...prev].slice(0, 50);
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

        // Enumerate devices after permission granted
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

        // Check Torch capability safely
        const stream = videoEl.srcObject as MediaStream | null;
        const track = stream?.getVideoTracks?.()[0];
        if (track && typeof track.getCapabilities === 'function') {
          const caps = track.getCapabilities() as { torch?: boolean };
          setTorchSupported(Boolean(caps?.torch));
        }
      } catch (err) {
        stopCamera();
        const msg = err instanceof Error ? err.message : String(err);
        if (/permission|denied|notallowed/i.test(msg)) {
          setError('ক্যামেরা পারমিশন বন্ধ করা আছে। ব্রাউজার সেটিংস থেকে Camera Allow করুন অথবা ছবি আপলোড করে স্ক্যান করুন।');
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
    const videoEl = videoRef.current;
    const track = (videoEl?.srcObject as MediaStream | null)?.getVideoTracks?.()[0];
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

  const decodeImageFile = useCallback(
    async (file: File | null) => {
      if (!file) return;
      setError(null);
      const url = URL.createObjectURL(file);
      try {
        const reader = new BrowserMultiFormatReader(createHints());
        const img = new Image();
        img.src = url;
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('ছবিটি পড়া যায়নি।'));
        });
        const result = await reader.decodeFromImageElement(img);
        const fmt = BarcodeFormat[result.getBarcodeFormat()] || 'BARCODE';
        recordResult(result.getText(), fmt);
      } catch {
        setError('এই ছবিতে কোনো স্পষ্ট বারকোড বা QR কোড পাওয়া যায়নি। একটু পরিষ্কার ও কাছ থেকে তোলা ছবি দিন।');
      } finally {
        URL.revokeObjectURL(url);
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
          if (f) void decodeImageFile(f);
          break;
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [decodeImageFile]);

  const copyText = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
  };

  const exportCsv = () => {
    if (history.length === 0) return;
    const escape = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const rows = [
      'Timestamp,Format,Value',
      ...history.map((h) => `${escape(h.timestamp)},${escape(h.format)},${escape(h.text)}`),
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' });
    downloadBlob(blob, 'kaajer-barcode-scans.csv');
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
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-[10px] px-3.5 py-2.5 text-xs sm:text-sm font-bold border border-[var(--bd)] bg-[var(--bg)] hover:border-[#f57c00] cursor-pointer"
            >
              <Upload className="w-4 h-4 text-[#f57c00]" />
              ছবি থেকে স্ক্যান
            </button>
            <input
              ref={fileRef}
              type="file"
              hidden
              accept="image/*"
              onChange={(e) => {
                void decodeImageFile(e.target.files?.[0] || null);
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
              {soundOn ? <Volume2 className="w-4 h-4 text-emerald-600" /> : <VolumeX className="w-4 h-4 text-[var(--mut)]" />}
            </button>
          </div>
        </div>

        {/* Camera selector & scan mode */}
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
            একটানা স্ক্যান চালু রাখুন (Continuous Scan)
          </label>
        </div>

        {/* Live Video Viewfinder */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void decodeImageFile(e.dataTransfer.files?.[0] || null);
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
              <div className="w-[78%] h-[48%] max-w-[420px] rounded-xl border-2 border-[#ffb347] shadow-[0_0_0_9999px_rgba(2,6,23,0.45)] relative">
                <div className="absolute left-3 right-3 top-1/2 -translate-y-1/2 h-0.5 bg-rose-500/90 animate-pulse" />
                <div className="absolute -bottom-7 left-0 right-0 text-center text-[11px] font-bold text-white/95 drop-shadow">
                  বারকোড বা QR কোড এই ফ্রেমের ভেতরে ধরুন
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center px-6 py-8 text-slate-200 space-y-2">
              <Camera className="w-11 h-11 mx-auto text-[#ffb347]" />
              <div className="font-bold text-base">
                ক্যামেরা চালু করুন অথবা বারকোডের ছবি ড্র্যাগ/পেস্ট (`Ctrl+V`) করুন
              </div>
              <div className="text-xs text-slate-400">
                Code 128 • EAN-13 • EAN-8 • UPC • Code 39 • ITF • QR Code • Data Matrix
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

      {/* Results & History Column */}
      <div className="lg:col-span-5 space-y-4">
        <div className="rounded-[20px] border-2 border-[#f57c00]/45 bg-[var(--card)] p-4 sm:p-5 space-y-3">
          <div className="text-xs font-bold text-[var(--mut)]">সর্বশেষ স্ক্যান ফলাফল (Latest Result)</div>
          {latest ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2.5 py-0.5 rounded-md bg-[#0f2a5c] text-white text-[11px] font-bold">
                  {latest.format}
                </span>
                <span className="text-[11px] text-[var(--mut)] tabular-nums">{latest.timestamp}</span>
              </div>
              <div className="rounded-xl bg-[var(--bg)] border border-[var(--bd)] p-3 font-mono text-base sm:text-lg font-bold break-all select-all">
                {latest.text}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void copyText(latest.id, latest.text)}
                  className="inline-flex items-center gap-1.5 rounded-[10px] px-3.5 py-2 text-xs font-bold bg-[#f57c00] text-white cursor-pointer"
                >
                  {copiedId === latest.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedId === latest.id ? 'Copied!' : 'Copy'}
                </button>
                {isSafeHttpUrl(latest.text) ? (
                  <a
                    href={latest.text.trim()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-[10px] px-3.5 py-2 text-xs font-bold bg-[#0f2a5c] text-white"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open Link
                  </a>
                ) : (
                  <a
                    href={`https://www.google.com/search?q=${encodeURIComponent(latest.text)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-[10px] px-3.5 py-2 text-xs font-bold bg-[#0f2a5c] text-white"
                  >
                    <Search className="w-3.5 h-3.5" />
                    Search Product
                  </a>
                )}
                {onUseCodeForLabel && (
                  <button
                    type="button"
                    onClick={() => onUseCodeForLabel(latest.text)}
                    className="inline-flex items-center gap-1.5 rounded-[10px] px-3.5 py-2 text-xs font-bold border border-[var(--bd)] bg-[var(--bg)] hover:border-[#f57c00] cursor-pointer"
                  >
                    <Tag className="w-3.5 h-3.5 text-[#f57c00]" />
                    এই কোডে Label বানান
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-[var(--bg)] border border-dashed border-[var(--bd)] p-5 text-center text-xs sm:text-sm text-[var(--mut)]">
              এখনও কোনো বারকোড স্ক্যান হয়নি। ক্যামেরা চালু করে বা ছবি আপলোড করে শুরু করুন।
            </div>
          )}
        </div>

        <div className="rounded-[20px] border border-[var(--bd)] bg-[var(--card)] p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold m-0 tabular-nums">
              স্ক্যান হিস্ট্রি ({history.length})
            </h3>
            {history.length > 0 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={exportCsv}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-[11px] font-bold hover:border-[#f57c00] cursor-pointer"
                >
                  <Download className="w-3 h-3" /> CSV
                </button>
                <button
                  type="button"
                  onClick={clearHistory}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-[11px] font-bold text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" /> Clear
                </button>
              </div>
            )}
          </div>

          {history.length === 0 ? (
            <div className="text-xs text-[var(--mut)] py-4 text-center">
              স্ক্যান করা সব কোড এখানে ব্রাউজারে সেভ থাকবে (সর্বোচ্চ ৫০টি)।
            </div>
          ) : (
            <div className="space-y-2 max-h-[340px] overflow-auto">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl bg-[var(--bg)] border border-[var(--bd)] px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-xs sm:text-sm font-bold truncate">
                      {item.text}
                    </div>
                    <div className="text-[10px] text-[var(--mut)] tabular-nums">
                      {item.format} • {item.timestamp}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyText(item.id, item.text)}
                    className="p-1.5 rounded-lg border border-[var(--bd)] bg-[var(--card)] hover:border-[#f57c00] shrink-0 cursor-pointer"
                    title="Copy"
                  >
                    {copiedId === item.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
