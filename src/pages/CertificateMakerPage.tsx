import React, { useEffect, useRef, useState } from 'react';
import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import { ArrowLeft, Award, Download, Loader2, Sparkles } from 'lucide-react';
import { downloadBlob, downloadBytes } from '../utils/download';
import { PrivacyNote } from '../components/PrivacyNote';

interface CertificateMakerPageProps {
  onBack: () => void;
}

const CERT_THEMES = {
  navy: { name: 'Royal Navy Gold', primary: '#0f2a5c', accent: '#c9932b', bg: '#fffdf7' },
  emerald: { name: 'Emerald Academic', primary: '#065f46', accent: '#b45309', bg: '#f8fffc' },
  crimson: { name: 'Crimson Heritage', primary: '#7f1d1d', accent: '#ca8a04', bg: '#fffafa' },
} as const;

const INVITE_THEMES = {
  puja: { name: 'পুজো / উৎসব', bg1: '#7f1d1d', bg2: '#b45309', border: '#fde68a', text: '#fffbeb' },
  wedding: { name: 'বিয়ে / অনুষ্ঠান', bg1: '#4c1d95', bg2: '#9d174d', border: '#fbcfe8', text: '#fdf2f8' },
  shop: { name: 'দোকান উদ্বোধন', bg1: '#0f2a5c', bg2: '#1d4ed8', border: '#fde68a', text: '#ffffff' },
  meeting: { name: 'স্কুল/ক্লাব মিটিং', bg1: '#065f46', bg2: '#0f766e', border: '#a7f3d0', text: '#ecfdf5' },
} as const;

function drawCertificateOnCanvas(
  canvas: HTMLCanvasElement,
  opts: {
    theme: keyof typeof CERT_THEMES;
    org: string;
    title: string;
    subtitle: string;
    recipient: string;
    body: string;
    date: string;
    sig1: string;
    sig2: string;
  }
) {
  const W = 1600;
  const H = 1131; // A4 Landscape ratio
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const th = CERT_THEMES[opts.theme];

  ctx.fillStyle = th.bg;
  ctx.fillRect(0, 0, W, H);

  // Ornamental Double Border
  ctx.strokeStyle = th.primary;
  ctx.lineWidth = 22;
  ctx.strokeRect(36, 36, W - 72, H - 72);

  ctx.strokeStyle = th.accent;
  ctx.lineWidth = 6;
  ctx.strokeRect(66, 66, W - 132, H - 132);

  // Corner accents
  const corners = [
    [66, 66],
    [W - 66, 66],
    [66, H - 66],
    [W - 66, H - 66],
  ];
  ctx.fillStyle = th.accent;
  for (const [cx, cy] of corners) {
    ctx.beginPath();
    ctx.arc(cx, cy, 14, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = th.primary;
  ctx.font = '700 34px "Hind Siliguri", Georgia, serif';
  ctx.fillText(opts.org, W / 2, 190);

  ctx.fillStyle = th.accent;
  ctx.font = '800 72px Georgia, "Hind Siliguri", serif';
  ctx.fillText(opts.title, W / 2, 310);

  ctx.fillStyle = '#475569';
  ctx.font = '600 28px "Hind Siliguri", sans-serif';
  ctx.fillText(opts.subtitle, W / 2, 390);

  ctx.fillStyle = th.primary;
  ctx.font = 'italic 700 76px Georgia, "Hind Siliguri", serif';
  ctx.fillText(opts.recipient || 'Student Name', W / 2, 535);

  ctx.strokeStyle = th.accent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 360, 565);
  ctx.lineTo(W / 2 + 360, 565);
  ctx.stroke();

  // Wrap body text
  ctx.fillStyle = '#1e293b';
  ctx.font = '500 28px "Hind Siliguri", sans-serif';
  const words = opts.body.split(/\s+/);
  let line = '';
  let y = 650;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > 1180) {
      ctx.fillText(line, W / 2, y);
      line = w;
      y += 46;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, W / 2, y);

  // Signatures & Date
  const sigY = 930;
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(220, sigY);
  ctx.lineTo(520, sigY);
  ctx.moveTo(W - 520, sigY);
  ctx.lineTo(W - 220, sigY);
  ctx.stroke();

  ctx.fillStyle = th.primary;
  ctx.font = '700 24px "Hind Siliguri", sans-serif';
  ctx.fillText(opts.sig1, 370, sigY + 40);
  ctx.fillText(opts.sig2, W - 370, sigY + 40);

  // Seal Circle in center
  ctx.fillStyle = th.accent;
  ctx.beginPath();
  ctx.arc(W / 2, sigY - 12, 56, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 18px sans-serif';
  ctx.fillText('VERIFIED', W / 2, sigY - 6);

  ctx.fillStyle = '#475569';
  ctx.font = '600 22px "Hind Siliguri", sans-serif';
  ctx.fillText(`Date: ${opts.date}`, W / 2, 1020);
}

export const CertificateMakerPage: React.FC<CertificateMakerPageProps> = ({ onBack }) => {
  const [tab, setTab] = useState<'cert' | 'invite'>('cert');

  // Certificate state
  const certCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [certTheme, setCertTheme] = useState<keyof typeof CERT_THEMES>('navy');
  const [org, setOrg] = useState('Kaajer Coaching & Skill Academy');
  const [title, setTitle] = useState('CERTIFICATE OF ACHIEVEMENT');
  const [subtitle, setSubtitle] = useState('This certificate is proudly presented to');
  const [recipient, setRecipient] = useState('Arjun Mukherjee');
  const [body, setBody] = useState(
    'for outstanding participation and successful completion of the Basic Computer & Digital Services Training Program held in December 2026.'
  );
  const [date, setDate] = useState(new Date().toLocaleDateString('en-IN'));
  const [sig1, setSig1] = useState('Coordinator');
  const [sig2, setSig2] = useState('Principal / Director');
  const [bulkNames, setBulkNames] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);

  // Invite Card state
  const inviteCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [inviteTheme, setInviteTheme] = useState<keyof typeof INVITE_THEMES>('puja');
  const [invTitle, setInvTitle] = useState('সাদর আমন্ত্রণপত্র');
  const [invHost, setInvHost] = useState('সর্বজনীন দুর্গোৎসব কমিটি / পরিবার');
  const [invEvent, setInvEvent] = useState('শুভ উদ্বোধন ও প্রীতি সম্মেলন');
  const [invDate, setInvDate] = useState('রবিবার, ২৫ ডিসেম্বর ২০২৬ • সন্ধ্যা ৬টা');
  const [invVenue, setInvVenue] = useState('স্থান: মূল মণ্ডপ প্রাঙ্গণ, কলকাতা');
  const [invMsg, setInvMsg] = useState('আপনার সপরিবার উপস্থিতি আমাদের অনুষ্ঠানকে আরও আনন্দময় করে তুলবে।');
  const [invPhone, setInvPhone] = useState('যোগাযোগ: 90000 00000');

  useEffect(() => {
    if (!certCanvasRef.current || tab !== 'cert') return;
    drawCertificateOnCanvas(certCanvasRef.current, {
      theme: certTheme,
      org,
      title,
      subtitle,
      recipient,
      body,
      date,
      sig1,
      sig2,
    });
  }, [tab, certTheme, org, title, subtitle, recipient, body, date, sig1, sig2]);

  useEffect(() => {
    const c = inviteCanvasRef.current;
    if (!c || tab !== 'invite') return;
    const W = 1200;
    const H = 1600;
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d')!;
    const th = INVITE_THEMES[inviteTheme];

    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, th.bg1);
    grad.addColorStop(1, th.bg2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = th.border;
    ctx.lineWidth = 10;
    ctx.strokeRect(48, 48, W - 96, H - 96);
    ctx.lineWidth = 3;
    ctx.strokeRect(74, 74, W - 148, H - 148);

    ctx.textAlign = 'center';
    ctx.fillStyle = th.border;
    ctx.font = '700 42px "Hind Siliguri", sans-serif';
    ctx.fillText('✦  ' + invTitle + '  ✦', W / 2, 260);

    ctx.fillStyle = th.text;
    ctx.font = '600 34px "Hind Siliguri", sans-serif';
    ctx.fillText(invHost, W / 2, 410);

    ctx.fillStyle = th.border;
    ctx.font = '800 66px "Hind Siliguri", sans-serif';
    ctx.fillText(invEvent, W / 2, 570);

    ctx.strokeStyle = th.border;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(260, 640);
    ctx.lineTo(W - 260, 640);
    ctx.stroke();

    ctx.fillStyle = th.text;
    ctx.font = '500 38px "Hind Siliguri", sans-serif';
    const words = invMsg.split(/\s+/);
    let line = '';
    let y = 760;
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > 900) {
        ctx.fillText(line, W / 2, y);
        line = w;
        y += 60;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, W / 2, y);

    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(140, 1020, W - 280, 250);
    ctx.strokeStyle = th.border;
    ctx.lineWidth = 2;
    ctx.strokeRect(140, 1020, W - 280, 250);

    ctx.fillStyle = th.border;
    ctx.font = '700 36px "Hind Siliguri", sans-serif';
    ctx.fillText(invDate, W / 2, 1110);
    ctx.fillStyle = th.text;
    ctx.font = '600 34px "Hind Siliguri", sans-serif';
    ctx.fillText(invVenue, W / 2, 1195);

    ctx.fillStyle = th.border;
    ctx.font = '700 32px "Hind Siliguri", sans-serif';
    ctx.fillText(invPhone, W / 2, 1410);
  }, [tab, inviteTheme, invTitle, invHost, invEvent, invDate, invVenue, invMsg, invPhone]);

  const downloadCertPng = () => {
    certCanvasRef.current?.toBlob((b) => {
      if (b) downloadBlob(b, `certificate-${recipient.trim().replace(/\s+/g, '-') || 'award'}.png`);
    }, 'image/png');
  };

  const downloadCertPdf = async () => {
    if (!certCanvasRef.current) return;
    const pdf = await PDFDocument.create();
    const url = certCanvasRef.current.toDataURL('image/jpeg', 0.94);
    const bytes = await fetch(url).then((r) => r.arrayBuffer());
    const img = await pdf.embedJpg(bytes);
    const page = pdf.addPage([841.89, 595.28]); // A4 Landscape
    page.drawImage(img, { x: 0, y: 0, width: 841.89, height: 595.28 });
    const out = await pdf.save();
    downloadBytes(out, `certificate-${recipient.trim().replace(/\s+/g, '-') || 'award'}.pdf`);
  };

  const downloadBulkZip = async () => {
    const names = bulkNames
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 100);
    if (names.length === 0) return;
    setBulkBusy(true);
    try {
      const zip = new JSZip();
      const off = document.createElement('canvas');
      for (const name of names) {
        drawCertificateOnCanvas(off, {
          theme: certTheme,
          org,
          title,
          subtitle,
          recipient: name,
          body,
          date,
          sig1,
          sig2,
        });
        const blob = await new Promise<Blob | null>((resolve) =>
          off.toBlob((b) => resolve(b), 'image/png')
        );
        if (blob) {
          zip.file(`certificate-${name.replace(/[^\w\u0980-\u09FF-]+/g, '_')}.png`, blob);
        }
      }
      const z = await zip.generateAsync({ type: 'blob' });
      downloadBlob(z, `certificates-${names.length}.zip`);
    } finally {
      setBulkBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-[var(--card)] border border-[var(--bd)] text-[var(--tx)] text-sm font-semibold hover:border-[#f57c00] cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Home
      </button>

      <section
        className="rounded-[22px] p-6 sm:p-8 text-white"
        style={{ background: 'linear-gradient(120deg, #4c1d95, #b45309 65%, #d97706)' }}
      >
        <div className="flex items-center gap-3 mb-2">
          <span className="text-3xl">🏆</span>
          <h1 className="text-2xl sm:text-3xl font-bold m-0">
            Certificate ও Event Invite Maker
          </h1>
        </div>
        <p className="text-sm sm:text-base text-white/95 m-0">
          স্কুল, কোচিং বা ক্লাবের জন্য A4 Landscape সার্টিফিকেট (Bulk ZIP সহ) এবং পুজো/অনুষ্ঠান/উদ্বোধনের আমন্ত্রণ কার্ড তৈরি করুন।
        </p>
      </section>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab('cert')}
          className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[12px] text-sm font-bold cursor-pointer ${
            tab === 'cert'
              ? 'bg-[#0f2a5c] text-white'
              : 'bg-[var(--card)] border border-[var(--bd)]'
          }`}
        >
          <Award className="w-4 h-4" />
          Certificate Maker (A4)
        </button>
        <button
          type="button"
          onClick={() => setTab('invite')}
          className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[12px] text-sm font-bold cursor-pointer ${
            tab === 'invite'
              ? 'bg-[#0f2a5c] text-white'
              : 'bg-[var(--card)] border border-[var(--bd)]'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          Event / Puja Invite Card
        </button>
      </div>

      {tab === 'cert' ? (
        <section className="bg-[var(--card)] border border-[var(--bd)] rounded-[22px] p-5 sm:p-6 grid grid-cols-1 xl:grid-cols-5 gap-6">
          <div className="xl:col-span-2 space-y-3">
            <div className="flex flex-wrap gap-2">
              {(Object.keys(CERT_THEMES) as (keyof typeof CERT_THEMES)[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setCertTheme(k)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                    certTheme === k
                      ? 'bg-[#f57c00] text-white border-[#f57c00]'
                      : 'bg-[var(--bg)] border-[var(--bd)]'
                  }`}
                >
                  {CERT_THEMES[k].name}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={org}
              onChange={(e) => setOrg(e.target.value)}
              placeholder="Organization Name"
              className="w-full px-3 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-sm"
            />
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Certificate Title"
              className="w-full px-3 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-sm"
            />
            <input
              type="text"
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              placeholder="Recipient Name"
              className="w-full px-3 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-sm font-bold"
            />
            <textarea
              rows={3}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full px-3 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-sm"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                placeholder="Date"
                className="px-2.5 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-xs"
              />
              <input
                type="text"
                value={sig1}
                onChange={(e) => setSig1(e.target.value)}
                placeholder="Signatory 1"
                className="px-2.5 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-xs"
              />
              <input
                type="text"
                value={sig2}
                onChange={(e) => setSig2(e.target.value)}
                placeholder="Signatory 2"
                className="px-2.5 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={downloadCertPng}
                className="inline-flex items-center justify-center gap-1.5 rounded-[10px] py-2.5 text-sm font-bold bg-[#f57c00] text-white cursor-pointer"
              >
                <Download className="w-4 h-4" />
                PNG
              </button>
              <button
                type="button"
                onClick={downloadCertPdf}
                className="inline-flex items-center justify-center gap-1.5 rounded-[10px] py-2.5 text-sm font-bold bg-[#0f2a5c] text-white cursor-pointer"
              >
                <Download className="w-4 h-4" />
                A4 PDF
              </button>
            </div>

            <div className="rounded-xl bg-[var(--bg)] border border-[var(--bd)] p-3 space-y-2">
              <label className="block text-xs font-bold">
                Bulk Export (প্রতি লাইনে একটি নাম লিখুন — সর্বোচ্চ ১০০টি)
              </label>
              <textarea
                rows={3}
                value={bulkNames}
                onChange={(e) => setBulkNames(e.target.value)}
                placeholder={'Rahul Das\nPriya Roy\nAmit Sen'}
                className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--card)] text-xs"
              />
              <button
                type="button"
                disabled={bulkBusy || !bulkNames.trim()}
                onClick={downloadBulkZip}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white cursor-pointer"
              >
                {bulkBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                Download All Certificates (ZIP)
              </button>
            </div>
          </div>

          <div className="xl:col-span-3 rounded-[16px] border border-[var(--bd)] bg-[var(--bg)] p-3 flex items-center justify-center">
            <canvas ref={certCanvasRef} className="w-full h-auto rounded shadow-md" />
          </div>
        </section>
      ) : (
        <section className="bg-[var(--card)] border border-[var(--bd)] rounded-[22px] p-5 sm:p-6 grid grid-cols-1 xl:grid-cols-5 gap-6">
          <div className="xl:col-span-2 space-y-3">
            <div className="flex flex-wrap gap-2">
              {(Object.keys(INVITE_THEMES) as (keyof typeof INVITE_THEMES)[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setInviteTheme(k)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                    inviteTheme === k
                      ? 'bg-[#f57c00] text-white border-[#f57c00]'
                      : 'bg-[var(--bg)] border-[var(--bd)]'
                  }`}
                >
                  {INVITE_THEMES[k].name}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={invTitle}
              onChange={(e) => setInvTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-sm"
            />
            <input
              type="text"
              value={invHost}
              onChange={(e) => setInvHost(e.target.value)}
              className="w-full px-3 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-sm"
            />
            <input
              type="text"
              value={invEvent}
              onChange={(e) => setInvEvent(e.target.value)}
              className="w-full px-3 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-sm font-bold"
            />
            <textarea
              rows={2}
              value={invMsg}
              onChange={(e) => setInvMsg(e.target.value)}
              className="w-full px-3 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-sm"
            />
            <input
              type="text"
              value={invDate}
              onChange={(e) => setInvDate(e.target.value)}
              className="w-full px-3 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-sm"
            />
            <input
              type="text"
              value={invVenue}
              onChange={(e) => setInvVenue(e.target.value)}
              className="w-full px-3 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-sm"
            />
            <input
              type="text"
              value={invPhone}
              onChange={(e) => setInvPhone(e.target.value)}
              className="w-full px-3 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-sm"
            />
            <button
              type="button"
              onClick={() =>
                inviteCanvasRef.current?.toBlob((b) => {
                  if (b) downloadBlob(b, `invitation-${inviteTheme}.png`);
                }, 'image/png')
              }
              className="w-full inline-flex items-center justify-center gap-2 rounded-[10px] py-2.5 text-sm font-bold bg-[#f57c00] text-white cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Download Invitation PNG
            </button>
          </div>

          <div className="xl:col-span-3 rounded-[16px] border border-[var(--bd)] bg-[var(--bg)] p-3 flex items-center justify-center">
            <canvas
              ref={inviteCanvasRef}
              className="max-w-[440px] w-full h-auto rounded shadow-md"
            />
          </div>
        </section>
      )}
      <PrivacyNote />
    </div>
  );
};
