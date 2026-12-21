export type ParsedQrKind =
  | 'upi'
  | 'bharatqr'
  | 'aadhaar'
  | 'wifi'
  | 'vcard'
  | 'event'
  | 'whatsapp'
  | 'url'
  | 'phone'
  | 'sms'
  | 'email'
  | 'geo'
  | 'json'
  | 'barcode'
  | 'text';

export interface CheckDigitStatus {
  applicable: boolean;
  valid: boolean;
  standard?: string;
  expected?: string;
  actual?: string;
}

export interface ParsedQrPayload {
  kind: ParsedQrKind;
  badge: string;
  title: string;
  fields: { label: string; value: string; secret?: boolean; mono?: boolean }[];
  primaryLink?: { label: string; href: string };
  secondaryLink?: { label: string; href: string };
  warnings?: string[];
  copyValue?: string;
  vcardRaw?: string;
  icsRaw?: string;
  checkDigit?: CheckDigitStatus;
}

const SHORTENER_HOSTS = new Set([
  'bit.ly',
  'tinyurl.com',
  't.co',
  'cutt.ly',
  'rb.gy',
  'is.gd',
  'shorturl.at',
]);

function isAllowedScheme(href: string, allowed: string[]): boolean {
  try {
    const u = new URL(href);
    return allowed.includes(u.protocol);
  } catch {
    return false;
  }
}

function unescapeWifi(val: string): string {
  return val.replace(/\\([\\;,:"])/g, '$1');
}

function unescapeIcs(val: string): string {
  return val.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1').trim();
}

function formatIcsDate(raw: string): string {
  const clean = raw.replace(/[^0-9TZ]/gi, '');
  const m = clean.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/);
  if (!m) return raw;
  const datePart = `${m[3]}/${m[2]}/${m[1]}`;
  if (m[4] && m[5]) {
    const suffix = clean.endsWith('Z') ? ' UTC' : '';
    return `${datePart} ${m[4]}:${m[5]}${suffix}`;
  }
  return datePart;
}

/**
 * Validates GS1 modulo-10 check digits for EAN-13 / ISBN-13, EAN-8, and UPC-A.
 */
export function validateBarcodeCheckDigit(raw: string, format: string): CheckDigitStatus {
  const digits = raw.replace(/\s+/g, '');
  if (!/^\d+$/.test(digits)) return { applicable: false, valid: true };

  const fmt = (format || '').toUpperCase();
  const isEan13 = digits.length === 13 && (fmt.includes('EAN_13') || fmt.includes('EAN-13') || fmt === 'BARCODE' || fmt === '');
  const isUpcA = digits.length === 12 && (fmt.includes('UPC_A') || fmt.includes('UPC-A'));
  const isEan8 = digits.length === 8 && (fmt.includes('EAN_8') || fmt.includes('EAN-8'));

  if (!isEan13 && !isUpcA && !isEan8) {
    return { applicable: false, valid: true };
  }

  let sum = 0;
  const body = digits.slice(0, -1);
  const actual = digits.slice(-1);

  if (isEan13) {
    for (let i = 0; i < 12; i++) {
      sum += Number(body[i]) * (i % 2 === 0 ? 1 : 3);
    }
    const expected = String((10 - (sum % 10)) % 10);
    const std = digits.startsWith('978') || digits.startsWith('979') ? 'ISBN-13 / EAN-13' : 'EAN-13';
    return { applicable: true, valid: actual === expected, standard: std, expected, actual };
  }

  // UPC-A (12) and EAN-8 (8) alternate 3,1 from left
  for (let i = 0; i < body.length; i++) {
    sum += Number(body[i]) * (i % 2 === 0 ? 3 : 1);
  }
  const expected = String((10 - (sum % 10)) % 10);
  return {
    applicable: true,
    valid: actual === expected,
    standard: isUpcA ? 'UPC-A' : 'EAN-8',
    expected,
    actual,
  };
}

function parseWifi(raw: string): ParsedQrPayload | null {
  if (!/^WIFI:/i.test(raw)) return null;
  const body = raw.slice(5);
  const map: Record<string, string> = {};
  const regex = /([TSPH]):((?:\\.|[^;])*)/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(body)) !== null) {
    map[m[1]] = unescapeWifi(m[2]);
  }
  const ssid = map.S || '(Unknown WiFi)';
  const pwd = map.P || '';
  const enc = map.T || (pwd ? 'WPA' : 'nopass');
  const fields: ParsedQrPayload['fields'] = [
    { label: 'Network (SSID)', value: ssid },
    { label: 'Security', value: enc === 'nopass' ? 'Open (No Password)' : enc },
  ];
  if (pwd) fields.push({ label: 'Password', value: pwd, secret: true, mono: true });
  if (map.H === 'true') fields.push({ label: 'Hidden Network', value: 'Yes' });

  return {
    kind: 'wifi',
    badge: 'WiFi Network',
    title: ssid,
    fields,
    copyValue: pwd || ssid,
  };
}

function parseUpi(raw: string): ParsedQrPayload | null {
  if (!/^upi:\/\/pay/i.test(raw)) return null;
  try {
    const u = new URL(raw);
    const pa = u.searchParams.get('pa') || '';
    const pn = u.searchParams.get('pn') || 'UPI Merchant';
    const am = u.searchParams.get('am') || '';
    const tn = u.searchParams.get('tn') || '';
    const cu = u.searchParams.get('cu') || 'INR';
    const fields: ParsedQrPayload['fields'] = [
      { label: 'Payee Name', value: pn },
      { label: 'UPI ID', value: pa, mono: true },
    ];
    if (am) fields.push({ label: 'Amount', value: `${cu === 'INR' ? '₹' : cu + ' '}${am}` });
    if (tn) fields.push({ label: 'Note', value: tn });

    return {
      kind: 'upi',
      badge: 'UPI Payment',
      title: pn,
      fields,
      primaryLink: isAllowedScheme(raw, ['upi:'])
        ? { label: 'UPI App-এ Pay করুন', href: raw }
        : undefined,
      copyValue: pa || raw,
      warnings: am
        ? ['পেমেন্ট করার আগে Payee Name ও Amount ভালো করে মিলিয়ে নেবেন।']
        : undefined,
    };
  } catch {
    return null;
  }
}

function parseEmvTlv(raw: string): Record<string, string> {
  const map: Record<string, string> = {};
  let i = 0;
  while (i + 4 <= raw.length) {
    const tag = raw.slice(i, i + 2);
    const lenStr = raw.slice(i + 2, i + 4);
    if (!/^\d{2}$/.test(tag) || !/^\d{2}$/.test(lenStr)) break;
    const len = Number(lenStr);
    if (i + 4 + len > raw.length) break;
    map[tag] = raw.slice(i + 4, i + 4 + len);
    i += 4 + len;
  }
  return map;
}

function parseBharatQr(raw: string): ParsedQrPayload | null {
  if (!raw.startsWith('000201')) return null;
  const top = parseEmvTlv(raw);
  if (!top['59'] && !top['53'] && !top['26']) return null;

  const merchantName = top['59'] || 'Bharat QR Merchant';
  const city = top['60'] || '';
  const currency = top['53'] === '356' ? 'INR' : top['53'] || '';
  const amount = top['54'] || '';
  const mcc = top['52'] || '';
  const postal = top['61'] || '';

  // Look for UPI VPA or merchant ID inside template tags 26..51
  let vpa = '';
  for (let t = 26; t <= 51; t++) {
    const key = String(t).padStart(2, '0');
    if (top[key]) {
      const sub = parseEmvTlv(top[key]);
      const found = Object.values(sub).find((v) => v.includes('@') && !v.includes(' '));
      if (found) {
        vpa = found;
        break;
      }
    }
  }

  const fields: ParsedQrPayload['fields'] = [{ label: 'Merchant Name', value: merchantName }];
  if (vpa) fields.push({ label: 'UPI / Merchant ID', value: vpa, mono: true });
  if (amount) fields.push({ label: 'Amount', value: `${currency === 'INR' ? '₹' : currency + ' '}${amount}` });
  if (city) fields.push({ label: 'City', value: city });
  if (postal) fields.push({ label: 'PIN Code', value: postal, mono: true });
  if (mcc) fields.push({ label: 'Category Code (MCC)', value: mcc, mono: true });

  return {
    kind: 'bharatqr',
    badge: 'Bharat QR / EMV',
    title: merchantName,
    fields,
    copyValue: vpa || merchantName,
    warnings: ['পেমেন্ট করার আগে মার্চেন্টের নাম ও পরিমাণ মিলিয়ে নিন।'],
  };
}

function parseAadhaarXml(raw: string): ParsedQrPayload | null {
  if (!/PrintLetterBarcodeData/i.test(raw)) return null;
  const attrs: Record<string, string> = {};
  const re = /(\w+)\s*=\s*["']([^"']*)["']/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    attrs[m[1].toLowerCase()] = m[2].trim();
  }
  const name = attrs.name || 'Aadhaar Holder';
  const uid = attrs.uid ? `XXXX-XXXX-${attrs.uid.slice(-4)}` : '';
  const gender =
    attrs.gender === 'M'
      ? 'Male'
      : attrs.gender === 'F'
        ? 'Female'
        : attrs.gender === 'T'
          ? 'Other'
          : attrs.gender || '';
  const dob = attrs.dob || attrs.yob || '';
  const addressParts = [
    attrs.co,
    attrs.house,
    attrs.street,
    attrs.lm,
    attrs.loc,
    attrs.vtc,
    attrs.po,
    attrs.subdist,
    attrs.dist,
    attrs.state,
    attrs.pc,
  ].filter(Boolean);

  const fields: ParsedQrPayload['fields'] = [{ label: 'Name', value: name }];
  if (uid) fields.push({ label: 'Aadhaar (Masked)', value: uid, mono: true });
  if (gender) fields.push({ label: 'Gender', value: gender });
  if (dob) fields.push({ label: 'DOB / Year', value: dob, mono: true });
  if (addressParts.length > 0) {
    fields.push({ label: 'Address', value: addressParts.join(', ') });
  }

  return {
    kind: 'aadhaar',
    badge: 'Aadhaar QR (Local)',
    title: name,
    fields,
    copyValue: `${name}${dob ? ` | ${dob}` : ''}${addressParts.length ? ` | ${addressParts.join(', ')}` : ''}`,
    warnings: ['ব্যক্তিগত তথ্য সম্পূর্ণ আপনার ব্রাউজারেই প্রসেস হয়েছে, কোথাও আপলোড হয়নি।'],
  };
}

function parseMeCard(raw: string): ParsedQrPayload | null {
  if (!/^MECARD:/i.test(raw)) return null;
  const body = raw.slice(7);
  const get = (key: string) => {
    const m = body.match(new RegExp(`(?:^|;)${key}:([^;]*)`, 'i'));
    return m ? m[1].trim() : '';
  };
  const name = get('N').replace(/,/g, ' ').trim() || 'Contact';
  const tel = get('TEL');
  const email = get('EMAIL');
  const adr = get('ADR').replace(/,+/g, ', ').replace(/^,\s*|,\s*$/g, '');
  const org = get('ORG');
  const url = get('URL');

  const fields: ParsedQrPayload['fields'] = [{ label: 'Name', value: name }];
  if (org) fields.push({ label: 'Organization', value: org });
  if (tel) fields.push({ label: 'Phone', value: tel, mono: true });
  if (email) fields.push({ label: 'Email', value: email });
  if (adr) fields.push({ label: 'Address', value: adr });
  if (url) fields.push({ label: 'Website', value: url });

  const cleanPhone = tel.replace(/[^\d+]/g, '');
  return {
    kind: 'vcard',
    badge: 'Contact (MECARD)',
    title: name,
    fields,
    primaryLink: cleanPhone ? { label: 'Call', href: `tel:${cleanPhone}` } : undefined,
    secondaryLink: email ? { label: 'Email', href: `mailto:${encodeURIComponent(email)}` } : undefined,
    copyValue: tel || email || name,
  };
}

function parseVCard(raw: string): ParsedQrPayload | null {
  if (!/BEGIN:VCARD/i.test(raw)) return null;
  const lines = raw.split(/\r?\n/);
  const getVal = (prefix: RegExp) => {
    const line = lines.find((l) => prefix.test(l));
    if (!line) return '';
    const idx = line.indexOf(':');
    return idx >= 0 ? line.slice(idx + 1).trim() : '';
  };

  const fn = getVal(/^FN[;:]/i) || getVal(/^N[;:]/i).replace(/;/g, ' ').trim() || 'Contact';
  const tel = getVal(/^TEL[;:]/i);
  const email = getVal(/^EMAIL[;:]/i);
  const org = getVal(/^ORG[;:]/i);
  const title = getVal(/^TITLE[;:]/i);
  const adr = getVal(/^ADR[;:]/i).replace(/;+/g, ', ').replace(/^,\s*|,\s*$/g, '');

  const fields: ParsedQrPayload['fields'] = [{ label: 'Name', value: fn }];
  if (org) fields.push({ label: 'Organization', value: org });
  if (title) fields.push({ label: 'Role', value: title });
  if (tel) fields.push({ label: 'Phone', value: tel, mono: true });
  if (email) fields.push({ label: 'Email', value: email });
  if (adr) fields.push({ label: 'Address', value: adr });

  const cleanPhone = tel.replace(/[^\d+]/g, '');

  return {
    kind: 'vcard',
    badge: 'Contact (vCard)',
    title: fn,
    fields,
    primaryLink: cleanPhone ? { label: 'Call', href: `tel:${cleanPhone}` } : undefined,
    secondaryLink: email ? { label: 'Email', href: `mailto:${encodeURIComponent(email)}` } : undefined,
    copyValue: tel || email || fn,
    vcardRaw: raw,
  };
}

function parseCalendarEvent(raw: string): ParsedQrPayload | null {
  if (!/BEGIN:VEVENT/i.test(raw)) return null;
  const lines = raw.split(/\r?\n/);
  const getVal = (prefix: RegExp) => {
    const line = lines.find((l) => prefix.test(l));
    if (!line) return '';
    const idx = line.indexOf(':');
    return idx >= 0 ? unescapeIcs(line.slice(idx + 1)) : '';
  };

  const summary = getVal(/^SUMMARY[;:]/i) || 'Calendar Event';
  const dtStart = getVal(/^DTSTART[;:]/i);
  const dtEnd = getVal(/^DTEND[;:]/i);
  const location = getVal(/^LOCATION[;:]/i);
  const description = getVal(/^DESCRIPTION[;:]/i);

  const fields: ParsedQrPayload['fields'] = [{ label: 'Event', value: summary }];
  if (dtStart) fields.push({ label: 'Start', value: formatIcsDate(dtStart), mono: true });
  if (dtEnd) fields.push({ label: 'End', value: formatIcsDate(dtEnd), mono: true });
  if (location) fields.push({ label: 'Location', value: location });
  if (description) fields.push({ label: 'Details', value: description });

  const icsRaw = /BEGIN:VCALENDAR/i.test(raw)
    ? raw
    : `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Kaajer Tools//Scanner//EN\r\n${raw.trim()}\r\nEND:VCALENDAR\r\n`;

  return {
    kind: 'event',
    badge: 'Calendar Event',
    title: summary,
    fields,
    copyValue: `${summary}${dtStart ? ` — ${formatIcsDate(dtStart)}` : ''}${location ? ` (${location})` : ''}`,
    icsRaw,
  };
}

function parseEmail(raw: string): ParsedQrPayload | null {
  if (/^mailto:/i.test(raw)) {
    try {
      const u = new URL(raw);
      const to = decodeURIComponent(u.pathname);
      const sub = u.searchParams.get('subject') || '';
      const body = u.searchParams.get('body') || '';
      const fields: ParsedQrPayload['fields'] = [{ label: 'To', value: to }];
      if (sub) fields.push({ label: 'Subject', value: sub });
      if (body) fields.push({ label: 'Body', value: body });
      return {
        kind: 'email',
        badge: 'Email',
        title: to,
        fields,
        primaryLink: { label: 'Send Email', href: raw },
        copyValue: to,
      };
    } catch {
      return null;
    }
  }
  if (/^MATMSG:/i.test(raw)) {
    const to = raw.match(/TO:([^;]*)/i)?.[1] || '';
    const sub = raw.match(/SUB:([^;]*)/i)?.[1] || '';
    const body = raw.match(/BODY:([^;]*)/i)?.[1] || '';
    const mailto = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(sub)}&body=${encodeURIComponent(body)}`;
    const fields: ParsedQrPayload['fields'] = [{ label: 'To', value: to }];
    if (sub) fields.push({ label: 'Subject', value: sub });
    if (body) fields.push({ label: 'Body', value: body });
    return {
      kind: 'email',
      badge: 'Email',
      title: to || 'Email',
      fields,
      primaryLink: to ? { label: 'Send Email', href: mailto } : undefined,
      copyValue: to,
    };
  }
  return null;
}

function parseSms(raw: string): ParsedQrPayload | null {
  const m = raw.match(/^(?:SMSTO|SMS):([^:?]+)(?::(.*))?$/i);
  if (!m) return null;
  const num = m[1].trim();
  const msg = (m[2] || '').trim();
  const cleanNum = num.replace(/[^\d+]/g, '');
  const fields: ParsedQrPayload['fields'] = [{ label: 'Phone', value: num, mono: true }];
  if (msg) fields.push({ label: 'Message', value: msg });
  return {
    kind: 'sms',
    badge: 'SMS Message',
    title: num,
    fields,
    primaryLink: cleanNum
      ? {
          label: 'Send SMS',
          href: msg ? `sms:${cleanNum}?body=${encodeURIComponent(msg)}` : `sms:${cleanNum}`,
        }
      : undefined,
    copyValue: num,
  };
}

function parseGeo(raw: string): ParsedQrPayload | null {
  const m = raw.match(/^geo:(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/i);
  if (!m) return null;
  const lat = m[1];
  const lng = m[2];
  return {
    kind: 'geo',
    badge: 'Location (GPS)',
    title: `${lat}, ${lng}`,
    fields: [
      { label: 'Latitude', value: lat, mono: true },
      { label: 'Longitude', value: lng, mono: true },
    ],
    primaryLink: {
      label: 'Open in Google Maps',
      href: `https://www.google.com/maps?q=${encodeURIComponent(`${lat},${lng}`)}`,
    },
    copyValue: `${lat}, ${lng}`,
  };
}

export function parseScannedPayload(rawText: string, format: string): ParsedQrPayload {
  const text = rawText.trim();

  const upi = parseUpi(text);
  if (upi) return upi;

  const bharat = parseBharatQr(text);
  if (bharat) return bharat;

  const aadhaar = parseAadhaarXml(text);
  if (aadhaar) return aadhaar;

  const wifi = parseWifi(text);
  if (wifi) return wifi;

  const vcard = parseVCard(text);
  if (vcard) return vcard;

  const mecard = parseMeCard(text);
  if (mecard) return mecard;

  const ev = parseCalendarEvent(text);
  if (ev) return ev;

  const email = parseEmail(text);
  if (email) return email;

  const sms = parseSms(text);
  if (sms) return sms;

  const geo = parseGeo(text);
  if (geo) return geo;

  if (/^tel:/i.test(text)) {
    const clean = text.slice(4).replace(/[^\d+]/g, '');
    return {
      kind: 'phone',
      badge: 'Phone Number',
      title: clean || text,
      fields: [{ label: 'Number', value: clean || text, mono: true }],
      primaryLink: clean ? { label: 'Call Now', href: `tel:${clean}` } : undefined,
      copyValue: clean || text,
    };
  }

  if (isAllowedScheme(text, ['http:', 'https:'])) {
    const u = new URL(text);
    const host = u.hostname.toLowerCase();
    const isWa = host === 'wa.me' || host.endsWith('.whatsapp.com') || host === 'whatsapp.com';
    const warnings: string[] = [];
    if (u.protocol === 'http:') {
      warnings.push('সতর্কতা: এটি HTTP (unencrypted) লিংক — ব্যক্তিগত তথ্য বা পাসওয়ার্ড দেবেন না।');
    }
    if (SHORTENER_HOSTS.has(host)) {
      warnings.push('সতর্কতা: এটি একটি শর্টেন করা লিংক (URL Shortener) — খোলার আগে সতর্ক থাকুন।');
    }
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
      warnings.push('সতর্কতা: এই লিংকটি সরাসরি একটি IP Address ব্যবহার করছে — সন্দেহজনক হতে পারে।');
    }

    return {
      kind: isWa ? 'whatsapp' : 'url',
      badge: isWa ? 'WhatsApp Link' : u.protocol === 'https:' ? 'Website (HTTPS)' : 'Website (HTTP)',
      title: host,
      fields: [
        { label: 'Domain', value: host, mono: true },
        { label: 'Full URL', value: text },
      ],
      primaryLink: {
        label: isWa ? 'Open WhatsApp' : 'Open Link',
        href: text,
      },
      warnings: warnings.length > 0 ? warnings : undefined,
      copyValue: text,
    };
  }

  if ((text.startsWith('{') && text.endsWith('}')) || (text.startsWith('[') && text.endsWith(']'))) {
    try {
      const pretty = JSON.stringify(JSON.parse(text), null, 2);
      return {
        kind: 'json',
        badge: 'JSON Data',
        title: 'Structured JSON',
        fields: [{ label: 'Formatted JSON', value: pretty, mono: true }],
        copyValue: pretty,
      };
    } catch {
      // fall through
    }
  }

  const isLinearBarcode = !/QR|DATA_MATRIX|AZTEC|PDF_417/i.test(format);
  if (isLinearBarcode) {
    const checkDigit = validateBarcodeCheckDigit(text, format);
    const warnings: string[] = [];
    if (checkDigit.applicable && !checkDigit.valid) {
      warnings.push(
        `সতর্কতা: ${checkDigit.standard} চেক-ডিজিট ভুল (শেষ সংখ্যা ${checkDigit.expected} হওয়া উচিত, আছে ${checkDigit.actual}) — বারকোডটি ক্ষতিগ্রস্ত বা নকল হতে পারে।`
      );
    }
    const fields: ParsedQrPayload['fields'] = [
      { label: 'Code', value: text, mono: true },
      { label: 'Format', value: format },
    ];
    if (checkDigit.applicable) {
      fields.push({
        label: 'Check Digit',
        value: checkDigit.valid
          ? `Valid (${checkDigit.standard})`
          : `Invalid (expected ${checkDigit.expected}, got ${checkDigit.actual})`,
        mono: true,
      });
    }
    return {
      kind: 'barcode',
      badge: `Barcode (${format})`,
      title: text,
      fields,
      primaryLink: {
        label: 'Search Product',
        href: `https://www.google.com/search?q=${encodeURIComponent(text)}`,
      },
      warnings: warnings.length > 0 ? warnings : undefined,
      copyValue: text,
      checkDigit,
    };
  }

  // Handle numeric-only secure Aadhaar QR hint (very long digits without delimiters)
  const numericAadhaarLike = /^\d{120,}$/.test(text);
  return {
    kind: 'text',
    badge: numericAadhaarLike ? 'Secure QR (Encrypted)' : format || 'Plain Text',
    title: numericAadhaarLike ? 'Encrypted Aadhaar / Govt Secure QR' : text.slice(0, 60),
    fields: [{ label: numericAadhaarLike ? 'Encoded Data' : 'Content', value: text }],
    primaryLink: numericAadhaarLike
      ? undefined
      : {
          label: 'Search Google',
          href: `https://www.google.com/search?q=${encodeURIComponent(text)}`,
        },
    warnings: numericAadhaarLike
      ? ['এটি একটি এনক্রিপ্টেড/সাইনড Secure QR ডেটা। সরকারি Verify অ্যাপ ছাড়া এটি সম্পূর্ণ খোলা যাবে না।']
      : undefined,
    copyValue: text,
  };
}
