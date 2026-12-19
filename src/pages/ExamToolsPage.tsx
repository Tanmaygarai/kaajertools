import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Download, Printer, Upload } from 'lucide-react';
import { downloadBlob, downloadBytes, formatBytes } from '../utils/download';
import { canvasToA4Pdf } from '../utils/pdfUtils';
import { PrivacyNote } from '../components/PrivacyNote';

interface ExamToolsPageProps {
  onBack: () => void;
}

type ExamTab = 'photo-sig-merge' | 'cgpa-calc' | 'omr-sheet';

const CGPA_FORMULAS = [
  { id: 'cbse', label: 'CBSE / General (CGPA × 9.5)', mult: 9.5, offset: 0 },
  { id: 'makaut', label: 'MAKAUT / WBUT ((CGPA - 0.75) × 10)', mult: 10, offset: -0.75 },
  { id: 'direct10', label: '10-Point Direct (CGPA × 10)', mult: 10, offset: 0 },
  { id: 'wbsu', label: 'WBSU / CU Approx (CGPA × 9.0)', mult: 9.0, offset: 0 },
  { id: 'gpa4', label: '4.0 GPA Scale ((GPA / 4) × 100)', mult: 25, offset: 0 },
] as const;

export const ExamToolsPage: React.FC<ExamToolsPageProps> = ({ onBack }) => {
  const [tab, setTab] = useState<ExamTab>('photo-sig-merge');

  // --- Photo + Signature Merge ---
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [sigUrl, setSigUrl] = useState<string | null>(null);
  const [outW, setOutW] = useState(350);
  const [photoH, setPhotoH] = useState(350);
  const [sigH, setSigH] = useState(120);
  const [gap, setGap] = useState(8);
  const [border, setBorder] = useState(true);
  const [stripName, setStripName] = useState('');
  const [stripDate, setStripDate] = useState('');
  const [targetKb, setTargetKb] = useState(50);
  const [mergedUrl, setMergedUrl] = useState<string | null>(null);
  const [mergedBlob, setMergedBlob] = useState<Blob | null>(null);
  const mergeCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // --- Percentage <-> CGPA ---
  const [formulaId, setFormulaId] = useState<string>('cbse');
  const [convDir, setConvDir] = useState<'cgpa-to-pct' | 'pct-to-cgpa'>('cgpa-to-pct');
  const [inputVal, setInputVal] = useState('8.2');
  const [obtainedMarks, setObtainedMarks] = useState('428');
  const [totalMarks, setTotalMarks] = useState('500');
  const [sgpaList, setSgpaList] = useState('7.8, 8.1, 8.4, 8.0');

  // --- OMR Sheet Generator ---
  const [omrTitle, setOmrTitle] = useState('PRACTICE OMR ANSWER SHEET');
  const [omrSub, setOmrSub] = useState('WBCS / SSC / Rail / School Mock Test • Use Black/Blue Ball Pen');
  const [omrQuestions, setOmrQuestions] = useState<20 | 50 | 100 | 150 | 200>(100);
  const [omrOptions, setOmrOptions] = useState<4 | 5>(4);
  const [omrRollDigits, setOmrRollDigits] = useState(8);
  const [omrShowSet, setOmrShowSet] = useState(true);
  const [omrDownloading, setOmrDownloading] = useState(false);
  const omrCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Revoke object URLs on cleanup
  useEffect(() => {
    return () => {
      if (photoUrl) URL.revokeObjectURL(photoUrl);
      if (sigUrl) URL.revokeObjectURL(sigUrl);
    };
  }, [photoUrl, sigUrl]);

  const handleLoadImage = (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: React.Dispatch<React.SetStateAction<string | null>>,
    prev: string | null
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (prev) URL.revokeObjectURL(prev);
    setter(URL.createObjectURL(file));
  };

  // Render Photo + Signature merge live
  useEffect(() => {
    if (tab !== 'photo-sig-merge') return;
    const canvas = mergeCanvasRef.current;
    if (!canvas) return;
    const stripH = stripName.trim() || stripDate.trim() ? 48 : 0;
    const totalH = photoH + stripH + gap + sigH;
    canvas.width = outW;
    canvas.height = totalH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const loadImg = (url: string) =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = reject;
        im.src = url;
      });

    const drawCover = (
      img: HTMLImageElement,
      x: number,
      y: number,
      w: number,
      h: number,
      contain = false
    ) => {
      if (contain) {
        const ratio = Math.min(w / img.width, h / img.height);
        const dw = img.width * ratio;
        const dh = img.height * ratio;
        ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
      } else {
        const ratio = Math.max(w / img.width, h / img.height);
        const sw = w / ratio;
        const sh = h / ratio;
        const sx = (img.width - sw) / 2;
        const sy = (img.height - sh) / 2;
        ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
      }
    };

    let cancelled = false;
    (async () => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, outW, totalH);

      if (photoUrl) {
        try {
          const im = await loadImg(photoUrl);
          if (cancelled) return;
          drawCover(im, 0, 0, outW, photoH, false);
        } catch {
          // ignore
        }
      } else {
        ctx.fillStyle = '#f1f5f9';
        ctx.fillRect(0, 0, outW, photoH);
        ctx.fillStyle = '#64748b';
        ctx.font = '600 18px "Hind Siliguri", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Photo Area', outW / 2, photoH / 2);
      }

      if (stripH > 0) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, photoH, outW, stripH);
        ctx.fillStyle = '#111827';
        ctx.textAlign = 'center';
        if (stripName.trim() && stripDate.trim()) {
          ctx.font = '700 14px "Hind Siliguri", sans-serif';
          ctx.fillText(stripName.trim(), outW / 2, photoH + 20);
          ctx.font = '600 12px "Hind Siliguri", sans-serif';
          ctx.fillText(`DOP: ${stripDate.trim()}`, outW / 2, photoH + 39);
        } else {
          ctx.font = '700 15px "Hind Siliguri", sans-serif';
          ctx.fillText(
            stripName.trim() || `DOP: ${stripDate.trim()}`,
            outW / 2,
            photoH + 30
          );
        }
      }

      const sigY = photoH + stripH + gap;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, sigY, outW, sigH);
      if (sigUrl) {
        try {
          const sim = await loadImg(sigUrl);
          if (cancelled) return;
          drawCover(sim, 6, sigY + 6, outW - 12, sigH - 12, true);
        } catch {
          // ignore
        }
      } else {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, sigY, outW, sigH);
        ctx.fillStyle = '#64748b';
        ctx.font = '600 15px "Hind Siliguri", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Signature Area', outW / 2, sigY + sigH / 2 + 5);
      }

      if (border) {
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        ctx.strokeRect(1, 1, outW - 2, totalH - 2);
        ctx.beginPath();
        ctx.moveTo(0, photoH + stripH + gap / 2);
        ctx.lineTo(outW, photoH + stripH + gap / 2);
        ctx.stroke();
      }

      // Compress to target KB via binary search on JPEG quality
      const targetBytes = Math.max(8, targetKb) * 1024;
      const toJpg = (q: number) =>
        new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', q));

      let bestBlob = await toJpg(0.92);
      if (bestBlob && bestBlob.size > targetBytes) {
        let low = 0.2;
        let high = 0.92;
        for (let i = 0; i < 6; i++) {
          const mid = (low + high) / 2;
          const b = await toJpg(mid);
          if (!b) break;
          if (b.size <= targetBytes) {
            bestBlob = b;
            low = mid;
          } else {
            high = mid;
            bestBlob = b;
          }
        }
      }

      if (!cancelled && bestBlob) {
        setMergedBlob(bestBlob);
        setMergedUrl(canvas.toDataURL('image/jpeg', 0.9));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [tab, photoUrl, sigUrl, outW, photoH, sigH, gap, border, stripName, stripDate, targetKb]);

  // CGPA Calculations
  const formula = CGPA_FORMULAS.find((f) => f.id === formulaId) || CGPA_FORMULAS[0];
  const convResult = useMemo(() => {
    const n = parseFloat(inputVal);
    if (Number.isNaN(n)) return 0;
    if (convDir === 'cgpa-to-pct') {
      return Math.min(100, Math.max(0, (n + formula.offset) * formula.mult));
    }
    return Math.max(0, n / formula.mult - formula.offset);
  }, [inputVal, convDir, formula]);

  const marksPct = useMemo(() => {
    const o = parseFloat(obtainedMarks);
    const tot = parseFloat(totalMarks);
    if (!tot || tot <= 0 || Number.isNaN(o)) return 0;
    return (o / tot) * 100;
  }, [obtainedMarks, totalMarks]);

  const sgpaStats = useMemo(() => {
    const nums = sgpaList
      .split(/[,\s]+/)
      .map((s) => parseFloat(s))
      .filter((n) => !Number.isNaN(n) && n >= 0 && n <= 10);
    if (nums.length === 0) return { count: 0, avg: 0, pct: 0 };
    const avg = nums.reduce((a, b) => a + b, 0) / nums.length;
    const pct = Math.min(100, Math.max(0, (avg + formula.offset) * formula.mult));
    return { count: nums.length, avg, pct };
  }, [sgpaList, formula]);

  // Render OMR Sheet Canvas (A4 Ratio 1240 x 1754)
  useEffect(() => {
    if (tab !== 'omr-sheet') return;
    const canvas = omrCanvasRef.current;
    if (!canvas) return;
    const W = 1240;
    const H = 1754;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    // Corner timing marks
    ctx.fillStyle = '#000000';
    ctx.fillRect(28, 28, 26, 26);
    ctx.fillRect(W - 54, 28, 26, 26);
    ctx.fillRect(28, H - 54, 26, 26);
    ctx.fillRect(W - 54, H - 54, 26, 26);

    // Outer frame
    ctx.strokeStyle = '#0f2a5c';
    ctx.lineWidth = 3;
    ctx.strokeRect(64, 64, W - 128, H - 128);

    // Header
    ctx.fillStyle = '#0f2a5c';
    ctx.fillRect(64, 64, W - 128, 108);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '700 34px "Hind Siliguri", sans-serif';
    ctx.fillText(omrTitle || 'OMR ANSWER SHEET', W / 2, 115);
    ctx.font = '500 18px "Hind Siliguri", sans-serif';
    ctx.fillStyle = '#dbeafe';
    ctx.fillText(omrSub || '', W / 2, 150);

    // Candidate info + Roll Number Grid
    const topY = 192;
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(86, topY, 540, 290);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#0f2a5c';
    ctx.font = '700 17px "Hind Siliguri", sans-serif';
    ctx.fillText('CANDIDATE DETAILS', 104, topY + 28);

    const fields = ['Candidate Name:', 'Exam Center:', 'Date of Exam:', 'Booklet / Subject:'];
    fields.forEach((f, idx) => {
      const fy = topY + 72 + idx * 50;
      ctx.fillStyle = '#1e293b';
      ctx.font = '600 15px "Hind Siliguri", sans-serif';
      ctx.fillText(f, 104, fy);
      ctx.strokeStyle = '#64748b';
      ctx.beginPath();
      ctx.moveTo(240, fy + 4);
      ctx.lineTo(604, fy + 4);
      ctx.stroke();
    });

    // Roll Number Bubble Grid
    const rollX = 650;
    const rollW = omrShowSet ? 375 : 504;
    ctx.strokeStyle = '#334155';
    ctx.strokeRect(rollX, topY, rollW, 290);
    ctx.fillStyle = '#0f2a5c';
    ctx.font = '700 16px "Hind Siliguri", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ROLL NUMBER', rollX + rollW / 2, topY + 26);

    const colW = Math.min(40, (rollW - 24) / omrRollDigits);
    const startRX = rollX + (rollW - colW * omrRollDigits) / 2;

    for (let c = 0; c < omrRollDigits; c++) {
      const cx = startRX + c * colW + colW / 2;
      ctx.strokeStyle = '#0f172a';
      ctx.strokeRect(cx - colW / 2 + 2, topY + 38, colW - 4, 24);
      for (let d = 0; d <= 9; d++) {
        const cy = topY + 80 + d * 20;
        ctx.beginPath();
        ctx.arc(cx, cy, 7.8, 0, Math.PI * 2);
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = '#334155';
        ctx.font = '600 9.5px sans-serif';
        ctx.fillText(String(d), cx, cy + 3.2);
      }
    }

    // Booklet Set Grid (A/B/C/D)
    if (omrShowSet) {
      const setX = 1042;
      const setW = 112;
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(setX, topY, setW, 290);
      ctx.fillStyle = '#0f2a5c';
      ctx.font = '700 15px "Hind Siliguri", sans-serif';
      ctx.fillText('SET CODE', setX + setW / 2, topY + 26);
      ['A', 'B', 'C', 'D'].forEach((ch, idx) => {
        const cy = topY + 78 + idx * 52;
        ctx.beginPath();
        ctx.arc(setX + setW / 2, cy, 14, 0, Math.PI * 2);
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.font = '700 14px sans-serif';
        ctx.fillText(ch, setX + setW / 2, cy + 5);
      });
    }

    // Answer Bubble Section
    const ansTop = 508;
    const ansH = 1090;
    ctx.strokeStyle = '#0f2a5c';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(86, ansTop, W - 172, ansH);

    const cols = omrQuestions <= 20 ? 1 : omrQuestions <= 50 ? 2 : omrQuestions <= 100 ? 4 : 5;
    const perCol = Math.ceil(omrQuestions / cols);
    const colWidth = (W - 172) / cols;
    const rowH = Math.min(34, (ansH - 28) / perCol);
    const bubbleR = Math.min(10.5, rowH * 0.34);
    const letters = omrOptions === 5 ? ['A', 'B', 'C', 'D', 'E'] : ['A', 'B', 'C', 'D'];

    for (let q = 1; q <= omrQuestions; q++) {
      const colIdx = Math.floor((q - 1) / perCol);
      const rowIdx = (q - 1) % perCol;
      const baseX = 86 + colIdx * colWidth;
      const cy = ansTop + 26 + rowIdx * rowH;

      if (rowIdx === 0 && colIdx > 0) {
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(baseX, ansTop);
        ctx.lineTo(baseX, ansTop + ansH);
        ctx.stroke();
      }

      if (rowIdx % 5 === 4) {
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(baseX + 6, cy + rowH / 2);
        ctx.lineTo(baseX + colWidth - 6, cy + rowH / 2);
        ctx.stroke();
      }

      ctx.textAlign = 'right';
      ctx.fillStyle = '#0f2a5c';
      ctx.font = '700 13px sans-serif';
      ctx.fillText(`${q}.`, baseX + 42, cy + 4.5);

      const gapB = Math.min(36, (colWidth - 66) / letters.length);
      ctx.textAlign = 'center';
      letters.forEach((ltr, li) => {
        const bx = baseX + 64 + li * gapB;
        ctx.beginPath();
        ctx.arc(bx, cy, bubbleR, 0, Math.PI * 2);
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = '#334155';
        ctx.font = `600 ${Math.max(8, bubbleR * 0.9)}px sans-serif`;
        ctx.fillText(ltr, bx, cy + bubbleR * 0.34);
      });
    }

    // Footer Signature Lines
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(120, H - 102);
    ctx.lineTo(420, H - 102);
    ctx.moveTo(W - 420, H - 102);
    ctx.lineTo(W - 120, H - 102);
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.font = '600 14px "Hind Siliguri", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText("Candidate's Signature", 270, H - 80);
    ctx.fillText("Invigilator's Signature", W - 270, H - 80);
  }, [tab, omrTitle, omrSub, omrQuestions, omrOptions, omrRollDigits, omrShowSet]);

  const handleOmrPdf = async () => {
    if (!omrCanvasRef.current) return;
    setOmrDownloading(true);
    try {
      const pdfBytes = await canvasToA4Pdf(omrCanvasRef.current);
      downloadBytes(pdfBytes, `omr-sheet-${omrQuestions}q.pdf`);
    } finally {
      setOmrDownloading(false);
    }
  };

  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-[var(--card)] border border-[var(--bd)] text-[var(--tx)] text-sm font-semibold hover:border-[#f57c00] cursor-pointer print:hidden"
      >
        <ArrowLeft className="w-4 h-4" />
        হোম-এ ফিরুন
      </button>

      <section
        className="rounded-[22px] p-6 sm:p-8 text-white print:hidden"
        style={{ background: 'linear-gradient(120deg, #0f2a5c, #1d4ed8 60%, #f57c00)' }}
      >
        <h1 className="text-2xl sm:text-3xl font-bold m-0 mb-1">
          জব ফর্ম ও পরীক্ষার টুলস হাব
        </h1>
        <p className="text-sm sm:text-base text-white/90 m-0">
          Photo + Signature Merge, Percentage ↔ CGPA Calculator এবং প্রিন্ট-রেডি A4 OMR Sheet Maker
        </p>
      </section>

      <div className="flex flex-wrap gap-2 print:hidden">
        {(
          [
            { id: 'photo-sig-merge', label: 'Photo + Signature Merge' },
            { id: 'cgpa-calc', label: 'Percentage ↔ CGPA' },
            { id: 'omr-sheet', label: 'OMR Sheet Maker' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-4 py-2 rounded-[10px] text-sm font-bold cursor-pointer transition-colors ${
              tab === item.id
                ? 'bg-[#0f2a5c] text-white dark:bg-[#f57c00]'
                : 'bg-[var(--card)] border border-[var(--bd)] text-[var(--tx)] hover:border-[#f57c00]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Photo + Signature Merge */}
      {tab === 'photo-sig-merge' && (
        <section className="rounded-[20px] border border-[var(--bd)] bg-[var(--card)] p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-4">
            <h2 className="text-lg font-bold m-0">এক ছবিতেই ফটো + সিগনেচার জোড়া লাগান</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="rounded-xl border-2 border-dashed border-[var(--bd)] hover:border-[#f57c00] p-4 flex flex-col items-center justify-center gap-2 cursor-pointer bg-[var(--bg)] text-center">
                <Upload className="w-5 h-5 text-[#f57c00]" />
                <span className="text-xs font-bold">
                  {photoUrl ? 'ফটো পরিবর্তন করুন' : 'পাসপোর্ট ফটো দিন'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleLoadImage(e, setPhotoUrl, photoUrl)}
                />
              </label>

              <label className="rounded-xl border-2 border-dashed border-[var(--bd)] hover:border-[#f57c00] p-4 flex flex-col items-center justify-center gap-2 cursor-pointer bg-[var(--bg)] text-center">
                <Upload className="w-5 h-5 text-[#0f2a5c] dark:text-[#ffb347]" />
                <span className="text-xs font-bold">
                  {sigUrl ? 'সিগনেচার পরিবর্তন করুন' : 'সিগনেচার ছবি দিন'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleLoadImage(e, setSigUrl, sigUrl)}
                />
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Width (px)</label>
                <input
                  type="number"
                  min={120}
                  max={1000}
                  value={outW}
                  onChange={(e) => setOutW(Math.max(120, Number(e.target.value)))}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Photo H (px)</label>
                <input
                  type="number"
                  min={100}
                  max={1000}
                  value={photoH}
                  onChange={(e) => setPhotoH(Math.max(100, Number(e.target.value)))}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Sign H (px)</label>
                <input
                  type="number"
                  min={50}
                  max={400}
                  value={sigH}
                  onChange={(e) => setSigH(Math.max(50, Number(e.target.value)))}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Target KB</label>
                <input
                  type="number"
                  min={10}
                  max={500}
                  value={targetKb}
                  onChange={(e) => setTargetKb(Math.max(10, Number(e.target.value)))}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="নাম স্ট্রিপ (ঐচ্ছিক, যেমন: SUMAN ROY)"
                value={stripName}
                onChange={(e) => setStripName(e.target.value)}
                className="px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
              />
              <input
                type="text"
                placeholder="তারিখ (ঐচ্ছিক, যেমন: 19/12/2026)"
                value={stripDate}
                onChange={(e) => setStripDate(e.target.value)}
                className="px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={border}
                  onChange={(e) => setBorder(e.target.checked)}
                  className="accent-[#f57c00]"
                />
                চারপাশে বর্ডার ও বিভাজক লাইন
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-semibold">
                গ্যাপ:
                <input
                  type="range"
                  min={0}
                  max={28}
                  value={gap}
                  onChange={(e) => setGap(Number(e.target.value))}
                  className="accent-[#f57c00] w-24"
                />
                <span className="tabular-nums">{gap}px</span>
              </label>
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col items-center gap-3 rounded-2xl border border-[var(--bd)] bg-[var(--bg)] p-4">
            <div className="text-xs font-bold text-[var(--mut)] tabular-nums">
              লাইভ প্রিভিউ {mergedBlob ? `• ${formatBytes(mergedBlob.size)}` : ''}
            </div>
            <canvas ref={mergeCanvasRef} className="hidden" />
            {mergedUrl && (
              <img
                src={mergedUrl}
                alt="Merged photo and signature"
                className="max-w-full max-h-[380px] bg-white rounded-lg shadow border border-[var(--bd)]"
              />
            )}
            <button
              type="button"
              disabled={!mergedBlob}
              onClick={() => mergedBlob && downloadBlob(mergedBlob, 'photo-signature-merged.jpg')}
              className="w-full inline-flex items-center justify-center gap-2 rounded-[10px] py-2.5 text-sm font-bold bg-[#f57c00] hover:bg-[#e06d00] text-white cursor-pointer disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              JPG ডাউনলোড করুন
            </button>
          </div>
        </section>
      )}

      {/* TAB 2: Percentage <-> CGPA */}
      {tab === 'cgpa-calc' && (
        <section className="space-y-4">
          <div className="rounded-[20px] border border-[var(--bd)] bg-[var(--card)] p-5 sm:p-6 space-y-4">
            <h2 className="text-lg font-bold m-0">CGPA ↔ Percentage রূপান্তর</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-bold mb-1">বোর্ড / ইউনিভার্সিটি ফর্মুলা</label>
                <select
                  value={formulaId}
                  onChange={(e) => setFormulaId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
                >
                  {CGPA_FORMULAS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">রূপান্তরের ধরন</label>
                <select
                  value={convDir}
                  onChange={(e) => setConvDir(e.target.value as 'cgpa-to-pct' | 'pct-to-cgpa')}
                  className="w-full px-3 py-2.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
                >
                  <option value="cgpa-to-pct">CGPA → Percentage (%)</option>
                  <option value="pct-to-cgpa">Percentage (%) → CGPA</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">
                  {convDir === 'cgpa-to-pct' ? 'CGPA লিখুন' : 'Percentage (%) লিখুন'}
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={inputVal}
                  onChange={(e) => setInputVal(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm tabular-nums"
                />
              </div>
            </div>

            <div className="rounded-xl bg-[#0f2a5c] text-white p-4 flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-semibold text-white/85">
                {convDir === 'cgpa-to-pct' ? 'মোট শতাংশ (Percentage)' : 'সমতুল্য CGPA'}
              </div>
              <div className="text-3xl font-bold text-[#ffb347] tabular-nums">
                {convDir === 'cgpa-to-pct'
                  ? `${convResult.toFixed(2)}%`
                  : convResult.toFixed(2)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-[20px] border border-[var(--bd)] bg-[var(--card)] p-5 space-y-3">
              <h3 className="text-base font-bold m-0">মার্কশিট নম্বর থেকে শতাংশ (%)</h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">প্রাপ্ত নম্বর (Obtained)</label>
                  <input
                    type="number"
                    value={obtainedMarks}
                    onChange={(e) => setObtainedMarks(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">মোট নম্বর (Full Marks)</label>
                  <input
                    type="number"
                    value={totalMarks}
                    onChange={(e) => setTotalMarks(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm tabular-nums"
                  />
                </div>
              </div>
              <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg)] p-3.5 flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--mut)]">ফলাফল</span>
                <span className="text-2xl font-bold text-[#f57c00] tabular-nums">
                  {marksPct.toFixed(2)}%
                </span>
              </div>
            </div>

            <div className="rounded-[20px] border border-[var(--bd)] bg-[var(--card)] p-5 space-y-3">
              <h3 className="text-base font-bold m-0">সব সেমিস্টারের SGPA → গড় CGPA</h3>
              <textarea
                rows={2}
                value={sgpaList}
                onChange={(e) => setSgpaList(e.target.value)}
                placeholder="যেমন: 7.8, 8.1, 8.4, 8.0"
                className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm tabular-nums"
              />
              <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg)] p-3.5 flex items-center justify-between gap-2 text-sm tabular-nums">
                <span className="text-xs text-[var(--mut)]">{sgpaStats.count}টি সেমিস্টার</span>
                <span className="font-bold text-[var(--tx)]">
                  CGPA: {sgpaStats.avg.toFixed(2)} ({sgpaStats.pct.toFixed(2)}%)
                </span>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* TAB 3: OMR Sheet Maker */}
      {tab === 'omr-sheet' && (
        <section className="rounded-[20px] border border-[var(--bd)] bg-[var(--card)] p-5 sm:p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 print:hidden">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold mb-1">পরীক্ষার শিরোনাম</label>
              <input
                type="text"
                value={omrTitle}
                onChange={(e) => setOmrTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">প্রশ্ন সংখ্যা</label>
              <select
                value={omrQuestions}
                onChange={(e) =>
                  setOmrQuestions(Number(e.target.value) as 20 | 50 | 100 | 150 | 200)
                }
                className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
              >
                <option value={20}>20 Questions</option>
                <option value={50}>50 Questions</option>
                <option value={100}>100 Questions</option>
                <option value={150}>150 Questions</option>
                <option value={200}>200 Questions</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">অপশন সংখ্যা</label>
              <select
                value={omrOptions}
                onChange={(e) => setOmrOptions(Number(e.target.value) as 4 | 5)}
                className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
              >
                <option value={4}>4 (A, B, C, D)</option>
                <option value={5}>5 (A, B, C, D, E)</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold mb-1">নির্দেশনা / সাবটাইটেল</label>
              <input
                type="text"
                value={omrSub}
                onChange={(e) => setOmrSub(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">রোল নম্বর ডিজিট ({omrRollDigits})</label>
              <input
                type="range"
                min={4}
                max={10}
                value={omrRollDigits}
                onChange={(e) => setOmrRollDigits(Number(e.target.value))}
                className="w-full accent-[#f57c00] mt-2"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer pt-5">
              <input
                type="checkbox"
                checked={omrShowSet}
                onChange={(e) => setOmrShowSet(e.target.checked)}
                className="accent-[#f57c00]"
              />
              Set Code (A/B/C/D)
            </label>
          </div>

          <div className="flex flex-wrap gap-2.5 print:hidden">
            <button
              type="button"
              disabled={omrDownloading}
              onClick={handleOmrPdf}
              className="inline-flex items-center gap-2 rounded-[10px] px-4 py-2.5 text-sm font-bold bg-[#f57c00] hover:bg-[#e06d00] text-white cursor-pointer disabled:opacity-60"
            >
              <Download className="w-4 h-4" />
              {omrDownloading ? 'Preparing PDF...' : 'A4 PDF ডাউনলোড'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-[10px] px-4 py-2.5 text-sm font-bold bg-[#0f2a5c] hover:bg-[#193d7f] text-white cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              প্রিন্ট করুন
            </button>
          </div>

          <div className="rounded-xl border border-[var(--bd)] bg-white p-2 flex justify-center overflow-auto">
            <canvas
              ref={omrCanvasRef}
              className="max-w-full h-auto max-h-[820px] shadow-sm border border-slate-200"
            />
          </div>
        </section>
      )}

      <PrivacyNote />
    </div>
  );
};
