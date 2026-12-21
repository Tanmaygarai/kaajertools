import React, { useMemo, useState } from 'react';
import { ArrowLeft, Copy, FileText, Printer } from 'lucide-react';
import { PrivacyNote } from '../components/PrivacyNote';

interface FormTemplatesPageProps {
  onBack: () => void;
}

type TemplateId =
  | 'self-declaration'
  | 'bank-kyc'
  | 'leave-letter'
  | 'noc'
  | 'lost-doc'
  | 'rent-agreement';

const TEMPLATE_LIST: { id: TemplateId; label: string; lang: string }[] = [
  { id: 'self-declaration', label: 'স্ব-ঘোষণাপত্র (Self-Declaration)', lang: 'বাংলা' },
  { id: 'bank-kyc', label: 'Bank KYC / Mobile Link', lang: 'English' },
  { id: 'leave-letter', label: 'ছুটির আবেদন (Leave Letter)', lang: 'বাংলা' },
  { id: 'noc', label: 'NOC / অনাপত্তিপত্র', lang: 'English' },
  { id: 'lost-doc', label: 'Lost Document GD Draft', lang: 'English' },
  { id: 'rent-agreement', label: 'Simple Rent Agreement (1-Page)', lang: 'English' },
];

export const FormTemplatesPage: React.FC<FormTemplatesPageProps> = ({ onBack }) => {
  const [tpl, setTpl] = useState<TemplateId>('self-declaration');
  const [name, setName] = useState('Rahul Mondal');
  const [guardian, setGuardian] = useState('Sujit Mondal');
  const [address, setAddress] = useState('Vill+PO: Sonarpur, Dist: South 24 Parganas, WB - 700150');
  const [phone, setPhone] = useState('90000 00000');
  const [date, setDate] = useState(new Date().toLocaleDateString('en-IN'));
  const [target, setTarget] = useState('The Branch Manager / Principal / Officer-in-Charge');
  const [subjectRef, setSubjectRef] = useState('Aadhaar / Account / Doc No: XXXX-XXXX-1234');
  const [detail, setDetail] = useState('ব্যক্তিগত ও অফিশিয়াল প্রয়োজনে / for official verification purposes');
  const [extra1, setExtra1] = useState('₹5,000');
  const [extra2, setExtra2] = useState('₹10,000 (11 Months)');
  const [copied, setCopied] = useState(false);

  const generated = useMemo(() => {
    switch (tpl) {
      case 'self-declaration':
        return {
          heading: 'স্ব-ঘোষণাপত্র (SELF-DECLARATION)',
          body: [
            `আমি, শ্রী/শ্রীমতী ${name}, পিতা/স্বামী: ${guardian}, ঠিকানা: ${address}, মোবাইল: ${phone} — সজ্ঞানে ও স্বেচ্ছায় ঘোষণা করছি যে:`,
            `১. ${detail}।`,
            `২. আমার প্রদত্ত তথ্য ও সংযুক্ত কাগজপত্র (${subjectRef}) আমার জ্ঞানমতে সম্পূর্ণ সত্য ও সঠিক।`,
            `৩. ভবিষ্যতে কোনো তথ্য মিথ্যা বা অসত্য প্রমাণিত হলে আইন অনুযায়ী যেকোনো ব্যবস্থা নেওয়া যাবে এবং এর জন্য আমি সম্পূর্ণ দায়ী থাকব।`,
          ],
          signLeft: `স্থান ও তারিখ: ${date}`,
          signRight: `ঘোষণাকারীর স্বাক্ষর\n(${name})`,
        };

      case 'bank-kyc':
        return {
          heading: 'APPLICATION FOR BANK KYC / MOBILE NUMBER UPDATE',
          body: [
            `Date: ${date}`,
            `To,\n${target}`,
            `Subject: Request for KYC / Mobile Number Updation (${subjectRef})`,
            `Respected Sir/Madam,`,
            `I, ${name}, S/O / W/O ${guardian}, residing at ${address}, hold a savings account with your branch. I kindly request you to update my KYC details and link my active mobile number (${phone}) with my account (${subjectRef}).`,
            `Purpose / Note: ${detail}.`,
            `I have enclosed self-attested copies of my Aadhaar Card and PAN Card for verification. I shall be grateful for your kind cooperation.`,
          ],
          signLeft: `Mobile: ${phone}`,
          signRight: `Yours faithfully,\n${name}`,
        };

      case 'leave-letter':
        return {
          heading: 'ছুটির আবেদনপত্র',
          body: [
            `তারিখ: ${date}`,
            `মাননীয়/মাননীয়া,\n${target}`,
            `বিষয়: ছুটির জন্য আবেদন।`,
            `মহাশয়/মহাশয়া,`,
            `সবিনয় নিবেদন এই যে, আমি ${name} (${subjectRef})। ${detail} — এই কারণে আমি আগামী কয়েকদিন উপস্থিত থাকতে পারব না।`,
            `অতএব, মহাশয়ের নিকট বিনীত প্রার্থনা, আমাকে উক্ত সময়ের জন্য ছুটি মঞ্জুর করে বাধিত করবেন।`,
          ],
          signLeft: `যোগাযোগ: ${phone}`,
          signRight: `বিনীত,\n${name}`,
        };

      case 'noc':
        return {
          heading: 'NO OBJECTION CERTIFICATE (NOC)',
          body: [
            `Date: ${date}`,
            `TO WHOMSOEVER IT MAY CONCERN`,
            `I, ${guardian}, residing at ${address}, hereby certify that I have no objection regarding ${name} using the premises / documents / authorization referenced as "${subjectRef}" for the purpose of: ${detail}.`,
            `This certificate is issued at the request of ${name} without any legal liability upon me.`,
          ],
          signLeft: `Contact: ${phone}`,
          signRight: `Signature of Issuer\n(${guardian})`,
        };

      case 'lost-doc':
        return {
          heading: 'APPLICATION FOR GENERAL DIARY (LOST DOCUMENT)',
          body: [
            `Date: ${date}`,
            `To,\n${target}`,
            `Subject: Missing / Lost Document Report — ${subjectRef}`,
            `Respected Sir/Madam,`,
            `I, ${name}, S/O / W/O ${guardian}, residing at ${address} (Mobile: ${phone}), beg to state that I have lost/misplaced my original document (${subjectRef}) recently.`,
            `Details: ${detail}.`,
            `Despite sincere efforts, the document could not be traced. I request you to kindly record a General Diary (GD) entry and provide me with a copy of the diary slip to help prevent misuse and apply for a duplicate copy.`,
          ],
          signLeft: `Phone: ${phone}`,
          signRight: `Yours faithfully,\n${name}`,
        };

      case 'rent-agreement':
        return {
          heading: 'SIMPLE TENANCY / RENT AGREEMENT (DRAFT)',
          body: [
            `This Rent Agreement is made on ${date} between:`,
            `LANDLORD (Owner): ${guardian}, residing at ${address}.`,
            `TENANT: ${name}, Contact: ${phone}, ID Ref: ${subjectRef}.`,
            `1. Premises & Purpose: The Landlord agrees to let out the premises for: ${detail}.`,
            `2. Monthly Rent: ${extra1} per month, payable on or before the 5th day of every month.`,
            `3. Security Deposit & Tenure: ${extra2}. Refundable at the time of vacating after deducting unpaid dues or damages.`,
            `4. Notice Period: Either party may terminate this agreement by giving 1 (one) month prior written notice.`,
            `Note: This is a simple printable draft. For formal registration or high-value leases, execute on appropriate stamp paper with legal advice.`,
          ],
          signLeft: `Landlord Signature\n(${guardian})`,
          signRight: `Tenant Signature\n(${name})`,
        };
    }
  }, [tpl, name, guardian, address, phone, date, target, subjectRef, detail, extra1, extra2]);

  const copyText = async () => {
    const text = [generated.heading, '', ...generated.body, '', `${generated.signLeft}   |   ${generated.signRight}`].join('\n');
    await navigator.clipboard.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-[var(--card)] border border-[var(--bd)] text-[var(--tx)] text-sm font-semibold hover:border-[#f57c00] cursor-pointer print:hidden"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Home
      </button>

      <section
        className="rounded-[22px] p-6 sm:p-8 text-white print:hidden"
        style={{ background: 'linear-gradient(120deg, #0f2a5c, #334155 60%, #0d9488)' }}
      >
        <div className="flex items-center gap-3 mb-2">
          <span className="text-3xl">📋</span>
          <h1 className="text-2xl sm:text-3xl font-bold m-0">
            Ready-made Form ও Self-Declaration টেমপ্লেট
          </h1>
        </div>
        <p className="text-sm sm:text-base text-white/95 m-0">
          বাংলা ও ইংরেজিতে স্ব-ঘোষণাপত্র, Bank KYC, ছুটির আবেদন, NOC, Lost Document GD এবং সহজ Rent Agreement — ১ ক্লিকে পূরণ করে A4 প্রিন্ট বা PDF সেভ করুন।
        </p>
      </section>

      <div className="flex flex-wrap gap-2 print:hidden">
        {TEMPLATE_LIST.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTpl(t.id)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] text-xs sm:text-sm font-bold cursor-pointer ${
              tpl === t.id
                ? 'bg-[#0f2a5c] text-white'
                : 'bg-[var(--card)] border border-[var(--bd)]'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            {t.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-5">
        <section className="xl:col-span-2 bg-[var(--card)] border border-[var(--bd)] rounded-[22px] p-5 space-y-3 print:hidden">
          <h2 className="text-base font-bold m-0">তথ্য পূরণ করুন</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold mb-1">আবেদনকারীর নাম / Tenant</label>
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm" />
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1">পিতা/স্বামী / Landlord</label>
              <input type="text" value={guardian} onChange={(e) => setGuardian(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm" />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-bold mb-1">ঠিকানা (Address)</label>
            <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold mb-1">মোবাইল</label>
              <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm" />
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1">তারিখ</label>
              <input type="text" value={date} onChange={(e) => setDate(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm" />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-bold mb-1">প্রাপক (To)</label>
            <input type="text" value={target} onChange={(e) => setTarget(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm" />
          </div>
          <div>
            <label className="block text-[11px] font-bold mb-1">নম্বর / রেফারেন্স (Account/Doc/Roll)</label>
            <input type="text" value={subjectRef} onChange={(e) => setSubjectRef(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm" />
          </div>
          <div>
            <label className="block text-[11px] font-bold mb-1">কারণ / উদ্দেশ্য / বিবরণ</label>
            <textarea rows={3} value={detail} onChange={(e) => setDetail(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm" />
          </div>
          {tpl === 'rent-agreement' && (
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold mb-1">মাসিক ভাড়া</label>
                <input type="text" value={extra1} onChange={(e) => setExtra1(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm" />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">জামানত ও মেয়াদ</label>
                <input type="text" value={extra2} onChange={(e) => setExtra2(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm" />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 pt-2">
            <button
              type="button"
              onClick={copyText}
              className="inline-flex items-center justify-center gap-1.5 rounded-[10px] py-2.5 text-sm font-bold border border-[var(--bd)] bg-[var(--bg)] cursor-pointer"
            >
              <Copy className="w-4 h-4" />
              {copied ? 'Copied!' : 'Copy Text'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center justify-center gap-1.5 rounded-[10px] py-2.5 text-sm font-bold bg-[#f57c00] text-white cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Print / Save A4 PDF
            </button>
          </div>
        </section>

        {/* Printable A4 Live Preview */}
        <section className="xl:col-span-3 flex justify-center">
          <div className="w-full max-w-[760px] bg-white text-slate-900 rounded-[14px] border border-slate-300 shadow-sm p-8 sm:p-12 space-y-5 min-h-[680px] flex flex-col justify-between print:border-0 print:shadow-none print:p-6 print:max-w-none">
            <div className="space-y-4">
              <h2 className="text-center text-lg sm:text-xl font-bold underline underline-offset-4 tracking-wide m-0 pb-2">
                {generated.heading}
              </h2>
              {generated.body.map((para, i) => (
                <p
                  key={i}
                  className="text-sm sm:text-[15px] leading-[1.8] whitespace-pre-line m-0"
                >
                  {para}
                </p>
              ))}
            </div>

            <div className="pt-14 flex items-end justify-between gap-6 text-sm font-semibold whitespace-pre-line">
              <div>{generated.signLeft}</div>
              <div className="text-right border-t border-slate-700 pt-2 min-w-[190px]">
                {generated.signRight}
              </div>
            </div>
          </div>
        </section>
      </div>
      <div className="print:hidden">
        <PrivacyNote />
      </div>
    </div>
  );
};
