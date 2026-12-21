export type ParsedQrKind =
  | 'upi'
  | 'wifi'
  | 'vcard'
  | 'whatsapp'
  | 'url'
  | 'phone'
  | 'sms'
  | 'email'
  | 'geo'
  | 'json'
  | 'barcode'
  | 'text';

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

  const wifi = parseWifi(text);
  if (wifi) return wifi;

  const vcard = parseVCard(text);
  if (vcard) return vcard;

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

  // Try pretty JSON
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
    return {
      kind: 'barcode',
      badge: `Barcode (${format})`,
      title: text,
      fields: [
        { label: 'Code', value: text, mono: true },
        { label: 'Format', value: format },
      ],
      primaryLink: {
        label: 'Search Product',
        href: `https://www.google.com/search?q=${encodeURIComponent(text)}`,
      },
      copyValue: text,
    };
  }

  return {
    kind: 'text',
    badge: format || 'Plain Text',
    title: text.slice(0, 60),
    fields: [{ label: 'Content', value: text }],
    primaryLink: {
      label: 'Search Google',
      href: `https://www.google.com/search?q=${encodeURIComponent(text)}`,
    },
    copyValue: text,
  };
}
