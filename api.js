// Fast Data Layer: Batch GET + Stale-While-Revalidate Cache + Timeout
const ENDPOINT_KEY = 'jlgroup_endpoint';
const CACHE_KEY = 'jlgroup_batch_cache_v1';
const BRAND_KEY = 'jlgroup_brand_v1';
const SESSION_KEY = 'jlgroup_session_v1';

// Endpoint default dari proyek Anda
const DEFAULT_ENDPOINT =
  'https://script.google.com/macros/s/AKfycbw5OvfOuJZzM2BkpBdEmHugkBZbqgL2Ur_MgLEFOUhyeGymorECUOaHFlxbIA2MvVyq/exec';

export const SHEETS = [
  'Karyawan',
  'Absensi',
  'AktivitasIzin',
  'JadwalShift',
  'PengaturanDurasi',
  'PengajuanOff',
];

const DEFAULT_DATA = {
  Karyawan: [
    { id: 'K01', nama: 'Admin Utama', divisi: 'Management', fotoUrl: '', pin: '1234', role: 'admin' },
    { id: 'K02', nama: 'Galang', divisi: 'Tim 1', fotoUrl: '', pin: '1111', role: 'staff' },
    { id: 'K03', nama: 'Yogi', divisi: 'Tim 2', fotoUrl: '', pin: '2222', role: 'staff' },
    { id: 'K04', nama: 'Fira', divisi: 'Tim 3', fotoUrl: '', pin: '3333', role: 'staff' },
  ],
  Absensi: [],
  AktivitasIzin: [],
  JadwalShift: [
    { id: 'S01', divisi: 'Tim 1', namaShift: 'Pagi', jamMasuk: '07:00', jamPulang: '15:00' },
    { id: 'S02', divisi: 'Tim 2', namaShift: 'Middle', jamMasuk: '15:00', jamPulang: '23:00' },
    { id: 'S03', divisi: 'Tim 3', namaShift: 'Malam', jamMasuk: '23:00', jamPulang: '07:00' },
  ],
  PengaturanDurasi: [
    { id: 'D01', kategoriIzin: 'Toilet / WC', durasiMenit: 10, limitKuota: 3 },
    { id: 'D02', kategoriIzin: 'Makan / Istirahat', durasiMenit: 30, limitKuota: 1 },
    { id: 'D03', kategoriIzin: 'Merokok / Sebat', durasiMenit: 10, limitKuota: 2 },
    { id: 'D04', kategoriIzin: 'Urusan Mendesak', durasiMenit: 15, limitKuota: 1 },
  ],
  PengajuanOff: [],
};

export function getBrand() {
  try {
    return (
      JSON.parse(localStorage.getItem(BRAND_KEY)) || {
        appName: 'JL GROUP',
        subtitle: 'Portal Absensi & Monitoring Operasional',
        adminPin: '9999',
      }
    );
  } catch {
    return { appName: 'JL GROUP', subtitle: 'Portal Absensi & Monitoring Operasional', adminPin: '9999' };
  }
}

export function saveBrand(brand) {
  localStorage.setItem(BRAND_KEY, JSON.stringify(brand));
}

export function getSession() {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY));
  } catch {
    return null;
  }
}

export function setSession(user) {
  if (user) localStorage.setItem(SESSION_KEY, JSON.stringify(user));
  else localStorage.removeItem(SESSION_KEY);
}

export function getEndpoint() {
  const saved = localStorage.getItem(ENDPOINT_KEY);
  return saved !== null ? saved.trim() : DEFAULT_ENDPOINT;
}

export function setEndpoint(url) {
  localStorage.setItem(ENDPOINT_KEY, (url || '').trim());
  localStorage.removeItem(CACHE_KEY);
}

export function readCachedAll() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return structuredClone(DEFAULT_DATA);
    const parsed = JSON.parse(raw);
    return { ...structuredClone(DEFAULT_DATA), ...(parsed.data || {}) };
  } catch {
    return structuredClone(DEFAULT_DATA);
  }
}

function writeCachedAll(data) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), data }));
  } catch {}
}

async function fetchWithTimeout(url, options = {}, ms = 12000) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(id);
  }
}

let inflightBatch = null;

export async function syncAllSheets() {
  const endpoint = getEndpoint();
  if (!endpoint) return { ok: false, offline: true, data: readCachedAll() };

  if (inflightBatch) return inflightBatch;

  inflightBatch = (async () => {
    try {
      const url = `${endpoint}?sheets=${encodeURIComponent(SHEETS.join(','))}`;
      const res = await fetchWithTimeout(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (!json.success || !json.data) throw new Error(json.error || 'Format respons tidak valid');

      const merged = { ...structuredClone(DEFAULT_DATA), ...json.data };
      writeCachedAll(merged);
      return { ok: true, data: merged };
    } catch (err) {
      return { ok: false, error: err.message, data: readCachedAll() };
    } finally {
      inflightBatch = null;
    }
  })();

  return inflightBatch;
}

export async function mutateSheet(sheet, action, payload) {
  const endpoint = getEndpoint();
  const current = readCachedAll();

  if (!endpoint) {
    // Mode lokal jika endpoint dikosongkan
    const list = current[sheet] || [];
    if (action === 'create') {
      const item = { ...payload, id: payload.id || 'L' + Date.now().toString(36) };
      current[sheet] = [...list, item];
      writeCachedAll(current);
      return { success: true, data: item, local: true };
    }
    if (action === 'update') {
      current[sheet] = list.map((r) => (r.id === payload.id ? { ...r, ...payload } : r));
      writeCachedAll(current);
      return { success: true, data: payload, local: true };
    }
    if (action === 'delete') {
      current[sheet] = list.filter((r) => r.id !== payload.id);
      writeCachedAll(current);
      return { success: true, local: true };
    }
  }

  try {
    const res = await fetchWithTimeout(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ sheet, action, payload }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (!json.success) throw new Error(json.error || 'Gagal menyimpan ke Google Sheets');

    // Update cache instan
    const list = current[sheet] || [];
    const item = json.data || payload;
    if (action === 'create') current[sheet] = [...list, item];
    if (action === 'update') current[sheet] = list.map((r) => (r.id === item.id ? { ...r, ...item } : r));
    if (action === 'delete') current[sheet] = list.filter((r) => r.id !== payload.id);
    writeCachedAll(current);

    return { success: true, data: item };
  } catch (err) {
    return { success: false, error: err.message };
  }
}
