const BACKUP_KEYS = [
  'kaajer-cashbook-v1',
  'kaajer-sponsor-banners-v1',
  'kaajer-deadlines-v1',
  'kaajer-typing-history-v1',
  'kaajer-theme',
  'kaajer-lang',
] as const;

export interface BackupPayload {
  app: 'KaajerTools';
  version: 1;
  exportedAt: string;
  entries: Record<string, string>;
}

export function exportAllLocalBackup(): BackupPayload {
  const entries: Record<string, string> = {};
  for (const key of BACKUP_KEYS) {
    try {
      const val = localStorage.getItem(key);
      if (val !== null) entries[key] = val;
    } catch {
      // ignore
    }
  }
  // Also preserve favorite/recent tools if stored under any kaajer- key
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (
        (k.startsWith('kaajer') || k.startsWith('favorite') || k.startsWith('recent')) &&
        !(k in entries) &&
        k.length < 64
      ) {
        const v = localStorage.getItem(k);
        if (v !== null && v.length < 200_000) {
          entries[k] = v;
        }
      }
    }
  } catch {
    // ignore
  }
  return {
    app: 'KaajerTools',
    version: 1,
    exportedAt: new Date().toISOString(),
    entries,
  };
}

export function importLocalBackup(rawJson: string): { restoredCount: number } {
  const parsed = JSON.parse(rawJson) as Partial<BackupPayload>;
  if (!parsed || typeof parsed !== 'object' || parsed.app !== 'KaajerTools' || !parsed.entries || typeof parsed.entries !== 'object') {
    throw new Error('অবৈধ ব্যাকআপ ফাইল! শুধুমাত্র Kaajer Tools ব্যাকআপ JSON ফাইল ব্যবহার করুন।');
  }

  let restoredCount = 0;
  for (const [k, v] of Object.entries(parsed.entries)) {
    if (typeof k !== 'string' || typeof v !== 'string') continue;
    // Allow only expected kaajer/favorites/recents keys for safety
    if (
      !k.startsWith('kaajer') &&
      !k.startsWith('favorite') &&
      !k.startsWith('recent')
    ) {
      continue;
    }
    try {
      localStorage.setItem(k, v);
      restoredCount++;
    } catch {
      // ignore quota error
    }
  }

  window.dispatchEvent(new CustomEvent('kaajer-sponsors-updated'));
  window.dispatchEvent(new CustomEvent('kaajer-backup-restored'));
  return { restoredCount };
}
