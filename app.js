import {
  getBrand,
  saveBrand,
  getSession,
  setSession,
  getEndpoint,
  setEndpoint,
  readCachedAll,
  syncAllSheets,
  mutateSheet,
} from './api.js';

const state = {
  db: readCachedAll(),
  user: getSession(),
  brand: getBrand(),
  tab: 'dashboard', // dashboard | absen | izin | off | admin
  adminTab: 'karyawan', // karyawan | shift | durasi | off | branding
  syncing: false,
  lastSync: null,
  syncError: '',
  toast: null,
  loginSearch: '',
  selectedUserId: '',
  pinInput: '',
  loginError: '',
};

let toastTimer = null;
function showToast(msg, type = 'info') {
  state.toast = { msg, type };
  render();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    state.toast = null;
    render();
  }, 3200);
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function nowTimeStr() {
  const d = new Date();
  return d.toTimeString().slice(0, 5);
}

function todayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function diffMinutes(startHHMM, endHHMM) {
  if (!startHHMM || !endHHMM) return 0;
  const [sh, sm] = startHHMM.split(':').map(Number);
  const [eh, em] = endHHMM.split(':').map(Number);
  let diff = eh * 60 + em - (sh * 60 + sm);
  if (diff < 0) diff += 24 * 60;
  return diff;
}

async function refreshData(silent = false) {
  state.syncing = true;
  if (!silent) render();
  const res = await syncAllSheets();
  state.syncing = false;
  state.db = res.data;
  if (res.ok) {
    state.lastSync = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    state.syncError = '';
  } else {
    state.syncError = res.error || 'Mode lokal';
  }
  render();
}

// Interval live timer setiap 15 detik untuk update durasi izin aktif tanpa hit API
setInterval(() => {
  const clockEl = document.getElementById('absenLiveClock');
  if (clockEl) {
    clockEl.textContent = new Date().toTimeString().slice(0, 8);
  }
  if (state.user && (state.tab === 'dashboard' || state.tab === 'izin')) {
    render();
  }
}, 1000);

// Auto-sync latar belakang setiap 60 detik
setInterval(() => {
  if (state.user && !document.hidden) {
    refreshData(true);
  }
}, 60000);

function getAvatar(emp) {
  if (emp?.fotoUrl && emp.fotoUrl.startsWith('http')) {
    return `<img src="${esc(emp.fotoUrl)}" alt="${esc(emp.nama)}" class="w-10 h-10 rounded-full object-cover border border-sky-400/40" onerror="this.style.display='none'" />`;
  }
  const initials = (emp?.nama || 'U')
    .split(' ')
    .map((s) => s[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return `<div class="w-10 h-10 rounded-full bg-gradient-to-br from-sky-500 to-blue-700 flex items-center justify-center font-bold text-white text-sm border border-sky-300/30">${esc(initials)}</div>`;
}

// ================= VIEWS =================

function renderLogin() {
  const employees = state.db.Karyawan || [];
  const filtered = employees.filter(
    (e) =>
      e.nama.toLowerCase().includes(state.loginSearch.toLowerCase()) ||
      (e.divisi || '').toLowerCase().includes(state.loginSearch.toLowerCase())
  );
  const selected = employees.find((e) => String(e.id) === String(state.selectedUserId));

  return `
    <div class="min-h-screen flex items-center justify-center p-4">
      <div class="glass-card w-full max-w-md rounded-2xl p-6 md:p-8">
        <div class="flex items-center justify-between mb-6">
          <div>
            <span class="text-xs uppercase tracking-widest text-sky-400 font-semibold">Portal Operasional</span>
            <h1 class="text-2xl font-bold text-white mt-0.5">${esc(state.brand.appName)}</h1>
            <p class="text-xs text-slate-400 mt-1">${esc(state.brand.subtitle)}</p>
          </div>
          <button data-action="sync-now" class="px-3 py-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-xs text-sky-300 border border-sky-500/20">
            ${state.syncing ? 'Memuat...' : '↻ Sync'}
          </button>
        </div>

        <div class="space-y-4">
          <div>
            <label class="block text-xs text-slate-300 mb-1.5">Cari Nama / Divisi</label>
            <input id="loginSearch" type="text" value="${esc(state.loginSearch)}" placeholder="Ketik nama staf atau tim..."
              class="w-full px-3.5 py-2.5 rounded-xl bg-slate-900/90 border border-slate-700 text-sm text-white focus:outline-none focus:border-sky-400" />
          </div>

          <div>
            <label class="block text-xs text-slate-300 mb-1.5">Pilih Akun (${filtered.length})</label>
            <div class="max-h-48 overflow-y-auto space-y-1.5 pr-1">
              ${
                filtered.length === 0
                  ? `<div class="text-xs text-slate-400 p-3 text-center bg-slate-900/50 rounded-xl">Nama tidak ditemukan</div>`
                  : filtered
                      .map((emp) => {
                        const active = String(emp.id) === String(state.selectedUserId);
                        return `
                        <button type="button" data-select-user="${esc(emp.id)}"
                          class="w-full flex items-center justify-between p-2.5 rounded-xl border text-left transition ${
                            active
                              ? 'bg-sky-500/20 border-sky-400 text-white'
                              : 'bg-slate-900/60 border-slate-800 hover:border-slate-600 text-slate-200'
                          }">
                          <div class="flex items-center gap-3">
                            ${getAvatar(emp)}
                            <div>
                              <div class="font-medium text-sm">${esc(emp.nama)}</div>
                              <div class="text-xs text-slate-400">${esc(emp.divisi || '-')}</div>
                            </div>
                          </div>
                          ${
                            emp.role === 'admin'
                              ? `<span class="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/30">Admin</span>`
                              : ''
                          }
                        </button>`;
                      })
                      .join('')
              }
            </div>
          </div>

          ${
            selected
              ? `
            <form id="loginForm" class="pt-2 border-t border-slate-800 space-y-3">
              <div>
                <label class="block text-xs text-slate-300 mb-1">Masukkan PIN untuk <b class="text-sky-300">${esc(selected.nama)}</b></label>
                <input id="pinInput" type="password" inputmode="numeric" maxlength="8" value="${esc(state.pinInput)}" placeholder="••••"
                  class="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-sky-500/40 text-center tracking-[0.5em] text-lg text-white focus:outline-none focus:border-sky-400" autofocus />
              </div>
              ${state.loginError ? `<p class="text-xs text-rose-400">${esc(state.loginError)}</p>` : ''}
              <button type="submit" class="w-full py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 font-semibold text-white text-sm shadow-lg shadow-sky-500/20">
                Masuk Portal
              </button>
            </form>
          `
              : ''
          }
        </div>

        <div class="mt-6 pt-4 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
          <span>${state.lastSync ? `Tersinkron: ${state.lastSync}` : 'Cache lokal siap'}</span>
          <button data-action="quick-admin" class="text-sky-400 hover:underline">Akses Admin Darurat</button>
        </div>
      </div>
    </div>
  `;
}

function renderDashboard() {
  const { Karyawan, AktivitasIzin, JadwalShift, PengajuanOff, PengaturanDurasi } = state.db;
  const activeIzin = AktivitasIzin.filter((i) => i.status === 'Aktif');
  const today = todayStr();
  const todayIzin = AktivitasIzin.filter((i) => !i.tanggal || i.tanggal === today);
  const offToday = PengajuanOff.filter((o) => o.tanggal === today && o.status === 'Disetujui');

  return `
    <div class="space-y-6">
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="glass-card rounded-2xl p-4">
          <div class="text-xs text-slate-400">Total Karyawan</div>
          <div class="text-2xl font-bold text-white mt-1">${Karyawan.length}</div>
          <div class="text-[11px] text-sky-400 mt-1">Terdaftar di sistem</div>
        </div>
        <div class="glass-card rounded-2xl p-4">
          <div class="text-xs text-slate-400">Sedang Izin / Keluar</div>
          <div class="text-2xl font-bold text-amber-400 mt-1">${activeIzin.length}</div>
          <div class="text-[11px] text-slate-400 mt-1">Timer berjalan live</div>
        </div>
        <div class="glass-card rounded-2xl p-4">
          <div class="text-xs text-slate-400">Total Log Izin Hari Ini</div>
          <div class="text-2xl font-bold text-emerald-400 mt-1">${todayIzin.length}</div>
          <div class="text-[11px] text-slate-400 mt-1">${today}</div>
        </div>
        <div class="glass-card rounded-2xl p-4">
          <div class="text-xs text-slate-400">Off / Libur Hari Ini</div>
          <div class="text-2xl font-bold text-purple-400 mt-1">${offToday.length}</div>
          <div class="text-[11px] text-slate-400 mt-1">Jadwal disetujui</div>
        </div>
      </div>

      <div class="grid lg:grid-cols-3 gap-6">
        <!-- Monitoring Izin Live -->
        <div class="lg:col-span-2 glass-card rounded-2xl p-5">
          <div class="flex items-center justify-between mb-4">
            <h2 class="font-semibold text-white">Monitoring Izin Sementara (Live)</h2>
            <button data-nav="izin" class="text-xs px-3 py-1.5 rounded-lg bg-sky-500/20 text-sky-300 border border-sky-400/30 hover:bg-sky-500/30">
              + Catat Izin
            </button>
          </div>

          ${
            activeIzin.length === 0
              ? `<div class="p-8 text-center text-sm text-slate-400 bg-slate-900/40 rounded-xl border border-slate-800/70">
                  Semua staf berada di posisi kerja (tidak ada izin aktif).
                </div>`
              : `<div class="space-y-2.5">
                  ${activeIzin
                    .map((item) => {
                      const elapsed = diffMinutes(item.waktuMulai, nowTimeStr());
                      const rule = PengaturanDurasi.find((d) => d.kategoriIzin === item.jenisIzin);
                      const maxMin = rule ? Number(rule.durasiMenit) : 15;
                      const over = elapsed > maxMin;
                      return `
                        <div class="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-900/80 border ${
                          over ? 'border-rose-500/60' : 'border-amber-500/30'
                        }">
                          <div>
                            <div class="font-semibold text-white text-sm">${esc(item.nama)}</div>
                            <div class="text-xs text-slate-400">${esc(item.jenisIzin)} • Keluar pukul <b class="text-slate-200">${esc(item.waktuMulai)}</b></div>
                          </div>
                          <div class="flex items-center gap-3">
                            <span class="px-2.5 py-1 rounded-lg text-xs font-semibold ${
                              over ? 'bg-rose-500/20 text-rose-300' : 'bg-amber-500/20 text-amber-300'
                            }">
                              ${elapsed} mnt ${over ? `(Lewat batas ${maxMin}m!)` : `/ ${maxMin}m`}
                            </span>
                            <button data-finish-izin="${esc(item.id)}"
                              class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium">
                              Selesai / Kembali
                            </button>
                          </div>
                        </div>`;
                    })
                    .join('')}
                </div>`
          }
        </div>

        <!-- Ringkasan Shift -->
        <div class="glass-card rounded-2xl p-5">
          <h2 class="font-semibold text-white mb-4">Jadwal Shift Operasional</h2>
          <div class="space-y-2.5">
            ${
              JadwalShift.length === 0
                ? `<p class="text-xs text-slate-400">Belum ada jadwal shift.</p>`
                : JadwalShift.map(
                    (s) => `
                  <div class="p-3 rounded-xl bg-slate-900/70 border border-slate-800 flex items-center justify-between">
                    <div>
                      <div class="text-sm font-medium text-white">${esc(s.divisi)}</div>
                      <div class="text-xs text-sky-400">${esc(s.namaShift)}</div>
                    </div>
                    <div class="text-xs font-mono bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-800 text-slate-200">
                      ${esc(s.jamMasuk)} - ${esc(s.jamPulang)}
                    </div>
                  </div>`
                  ).join('')
            }
          </div>
        </div>
      </div>
    </div>
  `;
}

function formatNowWIB() {
  return new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' WIB';
}

function getTodayAbsensiForUser(nama) {
  const today = todayStr();
  const list = (state.db.Absensi || []).filter((a) => a.nama === nama && a.tanggal === today);
  const masuk = list.find((a) => a.tipe === 'Masuk') || null;
  const pulang = list.find((a) => a.tipe === 'Pulang') || null;
  return { list, masuk, pulang };
}

function renderAbsen() {
  const { Karyawan, Absensi, JadwalShift } = state.db;
  const isAdmin = state.user?.role === 'admin';
  const today = todayStr();
  const { masuk, pulang } = getTodayAbsensiForUser(state.user.nama);
  const shiftUser = JadwalShift.find((s) => s.divisi === state.user.divisi) || JadwalShift[0];
  const todayLogs = [...Absensi]
    .filter((a) => !a.tanggal || a.tanggal === today)
    .reverse();

  const dateLabel = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return `
    <div class="grid lg:grid-cols-3 gap-6">
      <!-- Panel Absen Masuk & Pulang -->
      <div class="glass-card rounded-2xl p-5 space-y-5">
        <div class="flex items-center justify-between border-b border-slate-800 pb-3">
          <div class="flex items-center gap-3">
            <img src="./launchericon-192x192.png" alt="JL GRUP" class="w-10 h-10 rounded-xl object-cover border border-sky-400/30" onerror="this.style.display='none'" />
            <div>
              <h2 class="font-bold text-white text-base">Absensi Kehadiran</h2>
              <p class="text-[11px] text-slate-400">${esc(dateLabel)}</p>
            </div>
          </div>
          <span class="px-2.5 py-1 rounded-full text-[11px] bg-sky-500/15 text-sky-300 border border-sky-400/30 font-mono">
            ${esc(state.user.id || 'STAFF')}
          </span>
        </div>

        <div class="bg-slate-950/80 border border-slate-800 rounded-xl p-4 text-center space-y-1">
          <div class="text-[11px] uppercase tracking-wider text-slate-400">Jam Operasional Real-Time</div>
          <div id="absenLiveClock" class="text-2xl font-bold font-mono text-sky-400">${new Date().toTimeString().slice(0, 8)}</div>
          <div class="text-xs text-slate-300 pt-1">
            ${
              shiftUser
                ? `Shift ${esc(shiftUser.namaShift)} (${esc(shiftUser.divisi)}): <b class="font-mono text-white">${esc(shiftUser.jamMasuk)} - ${esc(shiftUser.jamPulang)}</b>`
                : 'Jadwal Shift: Reguler'
            }
          </div>
        </div>

        ${
          isAdmin
            ? `
          <div>
            <label class="block text-xs text-slate-300 mb-1">Catat Atas Nama Karyawan</label>
            <select id="absenTargetNama" class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white">
              ${Karyawan.map(
                (k) => `<option value="${esc(k.nama)}" ${k.nama === state.user.nama ? 'selected' : ''}>${esc(k.nama)} (${esc(k.divisi || '-')})</option>`
              ).join('')}
            </select>
          </div>
        `
            : `<div class="text-xs text-slate-400">Karyawan: <b class="text-white">${esc(state.user.nama)}</b> • Divisi: <b class="text-sky-300">${esc(state.user.divisi || '-')}</b></div>`
        }

        <div class="grid grid-cols-2 gap-3 pt-1">
          <button type="button" data-absen-tipe="Masuk" ${masuk ? 'disabled' : ''}
            class="p-4 rounded-2xl border text-left transition flex flex-col justify-between gap-2 ${
              masuk
                ? 'bg-slate-900/50 border-slate-800 text-slate-500 cursor-not-allowed'
                : 'bg-gradient-to-br from-emerald-600/90 to-emerald-700/90 hover:from-emerald-500 hover:to-emerald-600 border-emerald-400/40 text-white shadow-lg shadow-emerald-900/30'
            }">
            <span class="text-lg">📥</span>
            <div>
              <div class="font-bold text-sm">Absen Masuk</div>
              <div class="text-[11px] opacity-90 font-mono mt-0.5">${masuk ? `Tercatat ${esc(masuk.waktu)}` : 'Belum absen'}</div>
            </div>
          </button>

          <button type="button" data-absen-tipe="Pulang" ${!masuk || pulang ? 'disabled' : ''}
            class="p-4 rounded-2xl border text-left transition flex flex-col justify-between gap-2 ${
              !masuk || pulang
                ? 'bg-slate-900/50 border-slate-800 text-slate-500 cursor-not-allowed'
                : 'bg-gradient-to-br from-rose-600/90 to-rose-700/90 hover:from-rose-500 hover:to-rose-600 border-rose-400/40 text-white shadow-lg shadow-rose-900/30'
            }">
            <span class="text-lg">📤</span>
            <div>
              <div class="font-bold text-sm">Absen Pulang</div>
              <div class="text-[11px] opacity-90 font-mono mt-0.5">${
                pulang ? `Tercatat ${esc(pulang.waktu)}` : !masuk ? 'Menunggu masuk' : 'Siap pulang'
              }</div>
            </div>
          </button>
        </div>

        <div class="text-[11px] text-slate-400 bg-slate-900/50 p-3 rounded-xl border border-slate-800/80">
          Status hari ini: <b class="text-slate-200">${
            pulang ? 'Lengkap (Masuk & Pulang)' : masuk ? 'Sudah Absen Masuk' : 'Belum Absen Masuk'
          }</b>. Data otomatis tersimpan ke cache lokal & sheet <code class="text-sky-300">Absensi</code>.
        </div>
      </div>

      <!-- Tabel Log Kehadiran Hari Ini -->
      <div class="lg:col-span-2 glass-card rounded-2xl p-5">
        <div class="flex items-center justify-between mb-4">
          <div>
            <h2 class="font-semibold text-white">Log Absensi Masuk & Pulang Hari Ini</h2>
            <p class="text-xs text-slate-400">Tanggal: ${esc(today)}</p>
          </div>
          <span class="text-xs text-slate-400">${todayLogs.length} catatan</span>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead>
              <tr class="border-b border-slate-800 text-slate-400">
                <th class="py-2.5 px-2">Nama</th>
                <th class="py-2.5 px-2">Divisi</th>
                <th class="py-2.5 px-2">Jenis</th>
                <th class="py-2.5 px-2">Waktu</th>
                <th class="py-2.5 px-2">Status</th>
                ${isAdmin ? `<th class="py-2.5 px-2 text-right">Aksi</th>` : ''}
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/70">
              ${
                todayLogs.length === 0
                  ? `<tr><td colspan="6" class="py-8 text-center text-slate-400">Belum ada absensi masuk/pulang hari ini.</td></tr>`
                  : todayLogs
                      .map(
                        (row) => `
                    <tr class="hover:bg-slate-900/50">
                      <td class="py-2.5 px-2 font-medium text-white">${esc(row.nama)}</td>
                      <td class="py-2.5 px-2 text-slate-300">${esc(row.divisi || '-')}</td>
                      <td class="py-2.5 px-2">
                        <span class="px-2 py-0.5 rounded-full text-[11px] font-medium ${
                          row.tipe === 'Masuk'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-rose-500/20 text-rose-300'
                        }">${esc(row.tipe)}</span>
                      </td>
                      <td class="py-2.5 px-2 font-mono text-sky-300">${esc(row.waktu)}</td>
                      <td class="py-2.5 px-2 text-slate-300">${esc(row.status || 'Tercatat')}</td>
                      ${
                        isAdmin
                          ? `<td class="py-2.5 px-2 text-right">
                              <button data-del-sheet="Absensi" data-del-id="${esc(row.id)}" class="px-2 py-1 rounded bg-rose-500/20 text-rose-300">Hapus</button>
                            </td>`
                          : ''
                      }
                    </tr>`
                      )
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

function renderIzin() {
  const { Karyawan, AktivitasIzin, PengaturanDurasi } = state.db;
  const isAdmin = state.user?.role === 'admin';
  const sorted = [...AktivitasIzin].reverse();

  return `
    <div class="grid lg:grid-cols-3 gap-6">
      <div class="glass-card rounded-2xl p-5 h-fit">
        <h2 class="font-semibold text-white mb-4">Form Izin Sementara</h2>
        <form id="formIzin" class="space-y-3.5">
          <div>
            <label class="block text-xs text-slate-300 mb-1">Nama Karyawan</label>
            <select name="nama" class="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white">
              ${
                isAdmin
                  ? Karyawan.map(
                      (k) =>
                        `<option value="${esc(k.nama)}" ${k.nama === state.user.nama ? 'selected' : ''}>${esc(k.nama)} (${esc(k.divisi)})</option>`
                    ).join('')
                  : `<option value="${esc(state.user.nama)}">${esc(state.user.nama)}</option>`
              }
            </select>
          </div>
          <div>
            <label class="block text-xs text-slate-300 mb-1">Kategori Izin</label>
            <select name="jenisIzin" class="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white">
              ${PengaturanDurasi.map(
                (d) =>
                  `<option value="${esc(d.kategoriIzin)}">${esc(d.kategoriIzin)} (Maks ${d.durasiMenit} mnt)</option>`
              ).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs text-slate-300 mb-1">Jam Mulai</label>
            <input type="time" name="waktuMulai" value="${nowTimeStr()}" required
              class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white" />
          </div>
          <button type="submit" class="w-full py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white font-semibold text-sm">
            Mulai Izin Sekarang
          </button>
        </form>
      </div>

      <div class="lg:col-span-2 glass-card rounded-2xl p-5">
        <div class="flex items-center justify-between mb-4">
          <h2 class="font-semibold text-white">Riwayat Aktivitas Izin</h2>
          <span class="text-xs text-slate-400">${sorted.length} catatan</span>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead>
              <tr class="border-b border-slate-800 text-slate-400">
                <th class="py-2.5 px-2">Nama</th>
                <th class="py-2.5 px-2">Kategori</th>
                <th class="py-2.5 px-2">Mulai</th>
                <th class="py-2.5 px-2">Selesai</th>
                <th class="py-2.5 px-2">Durasi</th>
                <th class="py-2.5 px-2">Status</th>
                <th class="py-2.5 px-2 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/70">
              ${
                sorted.length === 0
                  ? `<tr><td colspan="7" class="py-6 text-center text-slate-400">Belum ada data izin.</td></tr>`
                  : sorted
                      .map(
                        (r) => `
                    <tr class="hover:bg-slate-900/50">
                      <td class="py-2.5 px-2 font-medium text-white">${esc(r.nama)}</td>
                      <td class="py-2.5 px-2 text-slate-300">${esc(r.jenisIzin)}</td>
                      <td class="py-2.5 px-2 font-mono">${esc(r.waktuMulai)}</td>
                      <td class="py-2.5 px-2 font-mono">${esc(r.waktuSelesai || '-')}</td>
                      <td class="py-2.5 px-2">${esc(r.durasi || '-')}</td>
                      <td class="py-2.5 px-2">
                        <span class="px-2 py-0.5 rounded-full text-[11px] ${
                          r.status === 'Aktif'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-emerald-500/20 text-emerald-300'
                        }">${esc(r.status)}</span>
                      </td>
                      <td class="py-2.5 px-2 text-right space-x-1">
                        ${
                          r.status === 'Aktif'
                            ? `<button data-finish-izin="${esc(r.id)}" class="px-2 py-1 rounded bg-emerald-600 text-white">Kembali</button>`
                            : ''
                        }
                        ${
                          isAdmin
                            ? `<button data-del-sheet="AktivitasIzin" data-del-id="${esc(r.id)}" class="px-2 py-1 rounded bg-rose-500/20 text-rose-300">Hapus</button>`
                            : ''
                        }
                      </td>
                    </tr>`
                      )
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

function renderOff() {
  const { Karyawan, PengajuanOff } = state.db;
  const isAdmin = state.user?.role === 'admin';
  const sorted = [...PengajuanOff].reverse();

  return `
    <div class="grid lg:grid-cols-3 gap-6">
      <div class="glass-card rounded-2xl p-5 h-fit">
        <h2 class="font-semibold text-white mb-4">Pengajuan Off / Libur</h2>
        <form id="formOff" class="space-y-3.5">
          <div>
            <label class="block text-xs text-slate-300 mb-1">Nama Karyawan</label>
            <select name="nama" class="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white">
              ${
                isAdmin
                  ? Karyawan.map(
                      (k) =>
                        `<option value="${esc(k.nama)}" ${k.nama === state.user.nama ? 'selected' : ''}>${esc(k.nama)} (${esc(k.divisi)})</option>`
                    ).join('')
                  : `<option value="${esc(state.user.nama)}">${esc(state.user.nama)}</option>`
              }
            </select>
          </div>
          <div>
            <label class="block text-xs text-slate-300 mb-1">Tanggal Off</label>
            <input type="date" name="tanggal" value="${todayStr()}" required
              class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white" />
          </div>
          <div>
            <label class="block text-xs text-slate-300 mb-1">Keterangan / Alasan</label>
            <input type="text" name="alasan" placeholder="Contoh: Jatah off bulanan" required
              class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white" />
          </div>
          <button type="submit" class="w-full py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white font-semibold text-sm">
            Kirim Pengajuan Off
          </button>
        </form>
      </div>

      <div class="lg:col-span-2 glass-card rounded-2xl p-5">
        <h2 class="font-semibold text-white mb-4">Matriks & Daftar Pengajuan Off</h2>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead>
              <tr class="border-b border-slate-800 text-slate-400">
                <th class="py-2.5 px-2">Nama</th>
                <th class="py-2.5 px-2">Tanggal</th>
                <th class="py-2.5 px-2">Alasan</th>
                <th class="py-2.5 px-2">Status</th>
                ${isAdmin ? `<th class="py-2.5 px-2 text-right">Persetujuan</th>` : ''}
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/70">
              ${
                sorted.length === 0
                  ? `<tr><td colspan="5" class="py-6 text-center text-slate-400">Belum ada pengajuan off.</td></tr>`
                  : sorted
                      .map((o) => {
                        const badge =
                          o.status === 'Disetujui'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : o.status === 'Ditolak'
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-amber-500/20 text-amber-300';
                        return `
                        <tr>
                          <td class="py-2.5 px-2 font-medium text-white">${esc(o.nama)}</td>
                          <td class="py-2.5 px-2 font-mono">${esc(o.tanggal)}</td>
                          <td class="py-2.5 px-2 text-slate-300">${esc(o.alasan)}</td>
                          <td class="py-2.5 px-2"><span class="px-2 py-0.5 rounded-full ${badge}">${esc(o.status)}</span></td>
                          ${
                            isAdmin
                              ? `<td class="py-2.5 px-2 text-right space-x-1">
                                  <button data-off-status="Disetujui" data-off-id="${esc(o.id)}" class="px-2 py-1 rounded bg-emerald-600/80 text-white">Setujui</button>
                                  <button data-off-status="Ditolak" data-off-id="${esc(o.id)}" class="px-2 py-1 rounded bg-rose-600/80 text-white">Tolak</button>
                                </td>`
                              : ''
                          }
                        </tr>`;
                      })
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

function renderAdmin() {
  if (state.user?.role !== 'admin') {
    return `<div class="glass-card rounded-2xl p-8 text-center text-rose-300">Akses khusus Admin.</div>`;
  }

  const tabs = [
    { id: 'karyawan', label: 'Karyawan & PIN' },
    { id: 'shift', label: 'Jadwal Shift' },
    { id: 'durasi', label: 'Aturan Durasi' },
    { id: 'branding', label: 'Database & Domain' },
  ];

  let content = '';
  if (state.adminTab === 'karyawan') {
    content = `
      <div class="grid lg:grid-cols-3 gap-6">
        <form id="formAddKaryawan" class="space-y-3 bg-slate-900/60 p-4 rounded-xl border border-slate-800 h-fit">
          <h3 class="font-semibold text-white text-sm">Tambah Karyawan</h3>
          <input name="nama" placeholder="Nama lengkap" required class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white" />
          <input name="divisi" placeholder="Divisi / Tim (misal: Tim 1)" required class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white" />
          <input name="pin" placeholder="PIN Login (4-6 angka)" required class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white" />
          <input name="fotoUrl" placeholder="URL Foto (opsional)" class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white" />
          <select name="role" class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white">
            <option value="staff">Staff</option>
            <option value="admin">Admin</option>
          </select>
          <button type="submit" class="w-full py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-white text-xs font-semibold">Simpan Karyawan</button>
        </form>
        <div class="lg:col-span-2 overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead><tr class="border-b border-slate-800 text-slate-400">
              <th class="py-2">Nama</th><th class="py-2">Divisi</th><th class="py-2">PIN</th><th class="py-2">Role</th><th class="py-2 text-right">Aksi</th>
            </tr></thead>
            <tbody class="divide-y divide-slate-800">
              ${state.db.Karyawan.map(
                (k) => `
                <tr>
                  <td class="py-2.5 font-medium text-white flex items-center gap-2">${getAvatar(k)} ${esc(k.nama)}</td>
                  <td class="py-2.5">${esc(k.divisi)}</td>
                  <td class="py-2.5 font-mono text-sky-300">${esc(k.pin)}</td>
                  <td class="py-2.5">${esc(k.role || 'staff')}</td>
                  <td class="py-2.5 text-right">
                    <button data-del-sheet="Karyawan" data-del-id="${esc(k.id)}" class="px-2 py-1 rounded bg-rose-500/20 text-rose-300">Hapus</button>
                  </td>
                </tr>`
              ).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
  } else if (state.adminTab === 'shift') {
    content = `
      <div class="grid lg:grid-cols-3 gap-6">
        <form id="formAddShift" class="space-y-3 bg-slate-900/60 p-4 rounded-xl border border-slate-800 h-fit">
          <h3 class="font-semibold text-white text-sm">Tambah Jadwal Shift</h3>
          <input name="divisi" placeholder="Divisi / Tim" required class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white" />
          <input name="namaShift" placeholder="Nama Shift (Pagi / Middle / Malam)" required class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white" />
          <div class="grid grid-cols-2 gap-2">
            <div><label class="text-[11px] text-slate-400">Masuk</label><input type="time" name="jamMasuk" required class="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-xs text-white" /></div>
            <div><label class="text-[11px] text-slate-400">Pulang</label><input type="time" name="jamPulang" required class="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-xs text-white" /></div>
          </div>
          <button type="submit" class="w-full py-2 rounded-lg bg-sky-500 text-white text-xs font-semibold">Simpan Shift</button>
        </form>
        <div class="lg:col-span-2 overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead><tr class="border-b border-slate-800 text-slate-400">
              <th class="py-2">Divisi</th><th class="py-2">Shift</th><th class="py-2">Jam</th><th class="py-2 text-right">Aksi</th>
            </tr></thead>
            <tbody class="divide-y divide-slate-800">
              ${state.db.JadwalShift.map(
                (s) => `
                <tr>
                  <td class="py-2.5 text-white font-medium">${esc(s.divisi)}</td>
                  <td class="py-2.5">${esc(s.namaShift)}</td>
                  <td class="py-2.5 font-mono">${esc(s.jamMasuk)} - ${esc(s.jamPulang)}</td>
                  <td class="py-2.5 text-right"><button data-del-sheet="JadwalShift" data-del-id="${esc(s.id)}" class="px-2 py-1 rounded bg-rose-500/20 text-rose-300">Hapus</button></td>
                </tr>`
              ).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
  } else if (state.adminTab === 'durasi') {
    content = `
      <div class="grid lg:grid-cols-3 gap-6">
        <form id="formAddDurasi" class="space-y-3 bg-slate-900/60 p-4 rounded-xl border border-slate-800 h-fit">
          <h3 class="font-semibold text-white text-sm">Tambah Kategori Durasi</h3>
          <input name="kategoriIzin" placeholder="Nama Kategori (misal: Toilet)" required class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white" />
          <input type="number" name="durasiMenit" placeholder="Batas Menit (misal: 10)" required class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white" />
          <input type="number" name="limitKuota" placeholder="Kuota Harian (misal: 3)" required class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white" />
          <button type="submit" class="w-full py-2 rounded-lg bg-sky-500 text-white text-xs font-semibold">Simpan Aturan</button>
        </form>
        <div class="lg:col-span-2 overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead><tr class="border-b border-slate-800 text-slate-400">
              <th class="py-2">Kategori</th><th class="py-2">Maks Durasi</th><th class="py-2">Kuota/Hari</th><th class="py-2 text-right">Aksi</th>
            </tr></thead>
            <tbody class="divide-y divide-slate-800">
              ${state.db.PengaturanDurasi.map(
                (d) => `
                <tr>
                  <td class="py-2.5 text-white font-medium">${esc(d.kategoriIzin)}</td>
                  <td class="py-2.5">${esc(d.durasiMenit)} menit</td>
                  <td class="py-2.5">${esc(d.limitKuota)}x</td>
                  <td class="py-2.5 text-right"><button data-del-sheet="PengaturanDurasi" data-del-id="${esc(d.id)}" class="px-2 py-1 rounded bg-rose-500/20 text-rose-300">Hapus</button></td>
                </tr>`
              ).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
  } else {
    content = `
      <form id="formBranding" class="max-w-xl space-y-4">
        <div>
          <label class="block text-xs text-slate-300 mb-1">Nama Aplikasi / Perusahaan</label>
          <input name="appName" value="${esc(state.brand.appName)}" class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white" />
        </div>
        <div>
          <label class="block text-xs text-slate-300 mb-1">Subjudul Portal</label>
          <input name="subtitle" value="${esc(state.brand.subtitle)}" class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white" />
        </div>
        <div>
          <label class="block text-xs text-slate-300 mb-1">PIN Admin Darurat</label>
          <input name="adminPin" value="${esc(state.brand.adminPin)}" class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white" />
        </div>
        <div>
          <label class="block text-xs text-slate-300 mb-1">URL Google Apps Script Web App (/exec)</label>
          <input name="endpoint" value="${esc(getEndpoint())}" placeholder="https://script.google.com/macros/s/.../exec"
            class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-sky-500/40 text-xs font-mono text-sky-300" />
          <p class="text-[11px] text-slate-400 mt-1">Kosongkan jika ingin menjalankan mode offline lokal.</p>
        </div>
        <button type="submit" class="px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-sm font-semibold">
          Simpan Konfigurasi & Sync Ulang
        </button>
      </form>`;
  }

  return `
    <div class="glass-card rounded-2xl p-5 space-y-5">
      <div class="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
        ${tabs
          .map(
            (t) => `
          <button data-admin-tab="${t.id}" class="px-3.5 py-1.5 rounded-lg text-xs font-medium transition ${
              state.adminTab === t.id ? 'bg-sky-500 text-white' : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
            }">${t.label}</button>`
          )
          .join('')}
      </div>
      ${content}
    </div>
  `;
}

function renderShell() {
  const navs = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'absen', label: 'Absen Masuk/Pulang' },
    { id: 'izin', label: 'Izin Sementara' },
    { id: 'off', label: 'Jadwal Off' },
  ];
  if (state.user?.role === 'admin') {
    navs.push({ id: 'admin', label: 'Admin Panel' });
  }

  let body = '';
  if (state.tab === 'dashboard') body = renderDashboard();
  else if (state.tab === 'absen') body = renderAbsen();
  else if (state.tab === 'izin') body = renderIzin();
  else if (state.tab === 'off') body = renderOff();
  else if (state.tab === 'admin') body = renderAdmin();

  return `
    <div class="min-h-screen flex flex-col">
      <header class="glass sticky top-0 z-30 border-b border-slate-800/80">
        <div class="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-400 to-blue-700 flex items-center justify-center font-black text-white text-sm">JL</div>
            <div>
              <div class="font-bold text-white text-sm leading-tight">${esc(state.brand.appName)}</div>
              <div class="text-[11px] text-slate-400">
                ${state.syncing ? 'Menyinkronkan...' : state.lastSync ? `Sync ${state.lastSync}` : 'Siap'}
                ${state.syncError ? `• <span class="text-amber-400">${esc(state.syncError)}</span>` : ''}
              </div>
            </div>
          </div>

          <nav class="flex items-center gap-1.5 bg-slate-950/70 p-1 rounded-xl border border-slate-800">
            ${navs
              .map(
                (n) => `
              <button data-nav="${n.id}" class="px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                  state.tab === n.id ? 'bg-sky-500 text-white shadow' : 'text-slate-300 hover:text-white'
                }">${n.label}</button>`
              )
              .join('')}
          </nav>

          <div class="flex items-center gap-2.5">
            <button data-action="sync-now" title="Refresh dari Google Sheets"
              class="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs text-sky-300">
              ${state.syncing ? '...' : '↻'}
            </button>
            <div class="hidden sm:flex items-center gap-2 text-xs">
              ${getAvatar(state.user)}
              <div>
                <div class="font-medium text-white">${esc(state.user.nama)}</div>
                <div class="text-[10px] text-slate-400">${esc(state.user.divisi || '')}</div>
              </div>
            </div>
            <button data-action="logout" class="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs">
              Keluar
            </button>
          </div>
        </div>
      </header>

      <main class="flex-1 max-w-7xl w-full mx-auto px-4 py-6">
        ${body}
      </main>
    </div>
  `;
}

function render() {
  const root = document.getElementById('app');
  const toastHtml = state.toast
    ? `<div class="fixed bottom-4 right-4 z-50 px-4 py-2.5 rounded-xl text-xs font-medium shadow-xl border ${
        state.toast.type === 'error'
          ? 'bg-rose-950/95 border-rose-500 text-rose-200'
          : 'bg-slate-900/95 border-sky-500 text-sky-200'
      }">${esc(state.toast.msg)}</div>`
    : '';

  root.innerHTML = (state.user ? renderShell() : renderLogin()) + toastHtml;
  bindEvents();
}

function bindEvents() {
  const searchEl = document.getElementById('loginSearch');
  if (searchEl) {
    searchEl.oninput = (e) => {
      state.loginSearch = e.target.value;
      render();
      const el = document.getElementById('loginSearch');
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    };
  }

  const pinEl = document.getElementById('pinInput');
  if (pinEl) {
    pinEl.oninput = (e) => {
      state.pinInput = e.target.value;
    };
  }

  document.querySelectorAll('[data-select-user]').forEach((btn) => {
    btn.onclick = () => {
      state.selectedUserId = btn.dataset.selectUser;
      state.pinInput = '';
      state.loginError = '';
      render();
    };
  });

  const loginForm = document.getElementById('loginForm');
  if (loginForm) {
    loginForm.onsubmit = (e) => {
      e.preventDefault();
      const emp = state.db.Karyawan.find((k) => String(k.id) === String(state.selectedUserId));
      if (!emp) return;
      if (String(emp.pin).trim() === String(state.pinInput).trim()) {
        state.user = emp;
        setSession(emp);
        state.tab = 'dashboard';
        render();
        refreshData(true);
      } else {
        state.loginError = 'PIN tidak sesuai.';
        render();
      }
    };
  }

  document.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.onclick = () => {
      state.tab = btn.dataset.nav;
      render();
    };
  });

  document.querySelectorAll('[data-admin-tab]').forEach((btn) => {
    btn.onclick = () => {
      state.adminTab = btn.dataset.adminTab;
      render();
    };
  });

  document.querySelectorAll('[data-action="sync-now"]').forEach((btn) => {
    btn.onclick = () => refreshData(false);
  });

  document.querySelectorAll('[data-action="logout"]').forEach((btn) => {
    btn.onclick = () => {
      state.user = null;
      setSession(null);
      render();
    };
  });

  document.querySelectorAll('[data-action="quick-admin"]').forEach((btn) => {
    btn.onclick = () => {
      const pin = prompt('Masukkan PIN Admin Darurat:');
      if (pin && pin === state.brand.adminPin) {
        state.user = { id: 'ADMIN0', nama: 'Super Admin', divisi: 'Management', role: 'admin' };
        setSession(state.user);
        state.tab = 'admin';
        render();
      } else if (pin !== null) {
        showToast('PIN Admin salah', 'error');
      }
    };
  });

  // Absen Masuk & Pulang
  document.querySelectorAll('[data-absen-tipe]').forEach((btn) => {
    btn.onclick = async () => {
      const tipe = btn.dataset.absenTipe;
      const targetSelect = document.getElementById('absenTargetNama');
      const targetNama = targetSelect ? targetSelect.value : state.user.nama;
      const emp = state.db.Karyawan.find((k) => k.nama === targetNama) || state.user;
      const { masuk, pulang } = getTodayAbsensiForUser(targetNama);

      if (tipe === 'Masuk' && masuk) {
        showToast(`${targetNama} sudah Absen Masuk hari ini`, 'error');
        return;
      }
      if (tipe === 'Pulang' && !masuk) {
        showToast(`${targetNama} belum Absen Masuk hari ini`, 'error');
        return;
      }
      if (tipe === 'Pulang' && pulang) {
        showToast(`${targetNama} sudah Absen Pulang hari ini`, 'error');
        return;
      }

      const payload = {
        nama: targetNama,
        divisi: emp.divisi || state.user.divisi || '-',
        tipe,
        waktu: formatNowWIB(),
        tanggal: todayStr(),
        status: 'Tercatat',
      };

      showToast(`Menyimpan Absen ${tipe}...`);
      const res = await mutateSheet('Absensi', 'create', payload);
      if (res.success) {
        state.db = readCachedAll();
        showToast(`Absen ${tipe} (${targetNama}) berhasil dicatat`);
        render();
      } else {
        showToast('Gagal mencatat absen: ' + res.error, 'error');
      }
    };
  });

  // Form Izin
  const formIzin = document.getElementById('formIzin');
  if (formIzin) {
    formIzin.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(formIzin);
      const payload = {
        nama: fd.get('nama'),
        jenisIzin: fd.get('jenisIzin'),
        waktuMulai: fd.get('waktuMulai'),
        waktuSelesai: '',
        durasi: '',
        status: 'Aktif',
        tanggal: todayStr(),
      };
      showToast('Menyimpan izin...');
      const res = await mutateSheet('AktivitasIzin', 'create', payload);
      if (res.success) {
        state.db = readCachedAll();
        showToast('Izin dimulai!');
        state.tab = 'dashboard';
        render();
      } else {
        showToast('Gagal: ' + res.error, 'error');
      }
    };
  }

  // Selesaikan Izin
  document.querySelectorAll('[data-finish-izin]').forEach((btn) => {
    btn.onclick = async () => {
      const id = btn.dataset.finishIzin;
      const item = state.db.AktivitasIzin.find((x) => String(x.id) === String(id));
      if (!item) return;
      const end = nowTimeStr();
      const mins = diffMinutes(item.waktuMulai, end);
      showToast('Menyelesaikan izin...');
      const res = await mutateSheet('AktivitasIzin', 'update', {
        ...item,
        waktuSelesai: end,
        durasi: `${mins} menit`,
        status: 'Selesai',
      });
      if (res.success) {
        state.db = readCachedAll();
        showToast(`Selesai (${mins} menit)`);
        render();
      } else {
        showToast('Gagal update: ' + res.error, 'error');
      }
    };
  });

  // Form Off
  const formOff = document.getElementById('formOff');
  if (formOff) {
    formOff.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(formOff);
      const payload = {
        nama: fd.get('nama'),
        tanggal: fd.get('tanggal'),
        alasan: fd.get('alasan'),
        status: 'Menunggu',
      };
      showToast('Mengirim pengajuan...');
      const res = await mutateSheet('PengajuanOff', 'create', payload);
      if (res.success) {
        state.db = readCachedAll();
        showToast('Pengajuan off terkirim');
        render();
      } else {
        showToast('Gagal: ' + res.error, 'error');
      }
    };
  }

  // Approve / Reject Off
  document.querySelectorAll('[data-off-status]').forEach((btn) => {
    btn.onclick = async () => {
      const id = btn.dataset.offId;
      const status = btn.dataset.offStatus;
      const item = state.db.PengajuanOff.find((x) => String(x.id) === String(id));
      if (!item) return;
      const res = await mutateSheet('PengajuanOff', 'update', { ...item, status });
      if (res.success) {
        state.db = readCachedAll();
        showToast(`Pengajuan ${status}`);
        render();
      } else {
        showToast('Gagal: ' + res.error, 'error');
      }
    };
  });

  // Admin Forms
  const formAddKaryawan = document.getElementById('formAddKaryawan');
  if (formAddKaryawan) {
    formAddKaryawan.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(formAddKaryawan);
      const res = await mutateSheet('Karyawan', 'create', Object.fromEntries(fd.entries()));
      if (res.success) {
        state.db = readCachedAll();
        showToast('Karyawan ditambahkan');
        render();
      } else showToast(res.error, 'error');
    };
  }

  const formAddShift = document.getElementById('formAddShift');
  if (formAddShift) {
    formAddShift.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(formAddShift);
      const res = await mutateSheet('JadwalShift', 'create', Object.fromEntries(fd.entries()));
      if (res.success) {
        state.db = readCachedAll();
        showToast('Shift ditambahkan');
        render();
      } else showToast(res.error, 'error');
    };
  }

  const formAddDurasi = document.getElementById('formAddDurasi');
  if (formAddDurasi) {
    formAddDurasi.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(formAddDurasi);
      const data = Object.fromEntries(fd.entries());
      data.durasiMenit = Number(data.durasiMenit);
      data.limitKuota = Number(data.limitKuota);
      const res = await mutateSheet('PengaturanDurasi', 'create', data);
      if (res.success) {
        state.db = readCachedAll();
        showToast('Aturan durasi ditambahkan');
        render();
      } else showToast(res.error, 'error');
    };
  }

  const formBranding = document.getElementById('formBranding');
  if (formBranding) {
    formBranding.onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(formBranding);
      const newBrand = {
        appName: fd.get('appName'),
        subtitle: fd.get('subtitle'),
        adminPin: fd.get('adminPin'),
      };
      saveBrand(newBrand);
      state.brand = newBrand;
      setEndpoint(fd.get('endpoint'));
      showToast('Konfigurasi disimpan, menyinkronkan...');
      refreshData(false);
    };
  }

  // Delete buttons
  document.querySelectorAll('[data-del-sheet]').forEach((btn) => {
    btn.onclick = async () => {
      if (!confirm('Hapus data ini?')) return;
      const sheet = btn.dataset.delSheet;
      const id = btn.dataset.delId;
      const res = await mutateSheet(sheet, 'delete', { id });
      if (res.success) {
        state.db = readCachedAll();
        showToast('Data dihapus');
        render();
      } else showToast(res.error, 'error');
    };
  });
}

// Initial render + background sync
render();
refreshData(true);
