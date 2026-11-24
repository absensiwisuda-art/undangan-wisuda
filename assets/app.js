/* Shared helpers — Sistem Undangan Wisuda */
(function () {
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  async function api(action, payload) {
    const url = (window.CONFIG || {}).API_URL;
    if (!url || url.indexOf('http') !== 0) throw new Error('URL API belum diatur di assets/config.js');
    let res;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(Object.assign({ action }, payload || {}))
      });
    } catch (e) {
      throw new Error('Tidak dapat terhubung. Periksa koneksi internet.');
    }
    let data;
    try { data = await res.json(); } catch (e) { throw new Error('Respons server tidak valid'); }
    if (!data.ok) throw new Error(data.error || 'Terjadi kesalahan');
    return data;
  }

  const store = {
    get(k, d) { try { const v = sessionStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return store._m[k] !== undefined ? store._m[k] : d; } },
    set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { store._m[k] = v; } },
    del(k) { try { sessionStorage.removeItem(k); } catch (e) { delete store._m[k]; } },
    local: {
      get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
      set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
    },
    _m: {}
  };

  let toastTimer;
  function toast(msg, type) {
    let w = $('.toast-wrap');
    if (!w) { w = document.createElement('div'); w.className = 'toast-wrap'; document.body.appendChild(w); }
    w.innerHTML = '<div class="toast ' + (type || '') + '">' + esc(msg) + '</div>';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { w.innerHTML = ''; }, 3200);
  }

  function modal(html, opts) {
    opts = opts || {};
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = '<div class="modal" role="dialog" aria-modal="true">' + html + '</div>';
    const close = () => { bg.remove(); document.body.style.overflow = ''; if (opts.onClose) opts.onClose(); };
    bg.addEventListener('click', e => { if (e.target === bg && !opts.locked) close(); });
    $$('[data-close]', bg).forEach(b => b.addEventListener('click', close));
    document.body.appendChild(bg);
    document.body.style.overflow = 'hidden';
    return { el: $('.modal', bg), close };
  }

  function confirmBox(title, text, okText, danger) {
    return new Promise(resolve => {
      const m = modal(
        '<div class="m-head"><h3>' + esc(title) + '</h3></div>' +
        '<p class="muted mt-0">' + esc(text) + '</p>' +
        '<div class="btn-row mt-3"><button class="btn outline" data-no>Batal</button>' +
        '<button class="btn ' + (danger ? 'danger' : '') + '" data-yes>' + esc(okText || 'Ya') + '</button></div>',
        { onClose: () => resolve(false) });
      $('[data-no]', m.el).onclick = () => { m.close(); };
      $('[data-yes]', m.el).onclick = () => { resolve(true); m.el.parentNode.remove(); document.body.style.overflow = ''; };
    });
  }

  async function busy(btn, fn) {
    if (!btn) return fn();
    const html = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span>';
    try { return await fn(); } finally { btn.disabled = false; btn.innerHTML = html; }
  }

  function siteBase() {
    const u = new URL(window.location.href);
    u.search = ''; u.hash = '';
    u.pathname = u.pathname.replace(/[^/]*$/, '');
    return u.toString();
  }

  function inviteUrl(kode) { return siteBase() + '?k=' + encodeURIComponent(kode); }

  function displayName(t) { return t.nama || t.jabatan || '-'; }
  function displaySub(t) {
    if (t.kategori === 'Wisudawan') return [t.prodi, 'Wisudawan'].filter(Boolean).join(' · ');
    const parts = [];
    if (t.nama && t.jabatan) parts.push(t.jabatan);
    if (t.instansi) parts.push(t.instansi);
    return parts.join(' — ');
  }
  function initials(s) {
    const w = String(s || '').replace(/[^A-Za-z\s]/g, ' ').trim().split(/\s+/).filter(x => x.length > 1 && !/^(dr|prof|h|hj|ir|kh|drs)$/i.test(x));
    return ((w[0] || '?')[0] + ((w[1] || '')[0] || '')).toUpperCase();
  }

  function katBadge(k) {
    const cls = { VVIP: 'vvip', VIP: 'vip', Sivitas: 'sivitas', Wisudawan: 'wisudawan' }[k] || 'muted';
    return '<span class="badge ' + cls + '">' + esc(k || '-') + '</span>';
  }
  function konfBadge(s) {
    const cls = { 'Hadir': 'ok', 'Diwakilkan': 'warn', 'Tidak hadir': 'err' }[s] || 'muted';
    return '<span class="badge ' + cls + '">' + esc(s || 'Belum konfirmasi') + '</span>';
  }
  function hadirBadge(s, jam) {
    return s === 'Hadir' ? '<span class="badge ok">✓ Datang' + (jam ? ' ' + esc(jam) : '') + '</span>' : '<span class="badge muted">Belum datang</span>';
  }

  function makeQR(el, text, size) {
    el.innerHTML = '';
    /* global QRCode */
    new QRCode(el, { text, width: size || 220, height: size || 220, colorDark: '#0f2a4a', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.M });
  }

  function pct(a, b) { return b ? Math.round((a / b) * 100) : 0; }

  // "2026-12-15" → "Selasa, 15 Desember 2026"
  function fmtTanggal(s) {
    const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return s || '';
    const d = new Date(+m[1], +m[2] - 1, +m[3]);
    const hari = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'][d.getDay()];
    const bulan = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'][d.getMonth()];
    return hari + ', ' + d.getDate() + ' ' + bulan + ' ' + d.getFullYear();
  }

  // Unduh QR sebagai gambar PNG berlabel (nama + kode)
  function downloadQr(qrEl, t, judulAcara) {
    const cv = qrEl.querySelector('canvas');
    const im = qrEl.querySelector('img');
    const src = cv ? cv.toDataURL('image/png') : (im && im.src);
    if (!src) return;
    const c = document.createElement('canvas');
    const W = 600, H = 760; c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#0f2a4a'; g.fillRect(0, 0, W, 96);
    g.fillStyle = '#b8893b'; g.fillRect(0, 96, W, 4);
    g.fillStyle = '#ffffff'; g.textAlign = 'center';
    g.font = '700 26px "Plus Jakarta Sans", sans-serif'; g.fillText('QR Absensi Wisuda', W / 2, 46);
    g.font = '500 17px "Plus Jakarta Sans", sans-serif'; g.fillText(judulAcara || '', W / 2, 76, W - 40);
    const img = new Image();
    img.onload = () => {
      g.drawImage(img, 110, 130, 380, 380);
      g.fillStyle = '#0f2a4a'; g.font = '700 26px "Plus Jakarta Sans", sans-serif';
      const words = String(displayName(t)).split(' '); let line = '', lines = [];
      words.forEach(w => { const x = line ? line + ' ' + w : w; if (g.measureText(x).width > W - 60 && line) { lines.push(line); line = w; } else line = x; });
      lines.push(line);
      lines.slice(0, 3).forEach((l, i) => g.fillText(l, W / 2, 570 + i * 32));
      g.fillStyle = '#687385'; g.font = '600 22px monospace'; g.fillText(t.kode, W / 2, 700);
      const a = document.createElement('a');
      a.href = c.toDataURL('image/png'); a.download = 'QR-Wisuda-' + t.kode + '.png';
      document.body.appendChild(a); a.click(); a.remove();
      toast('QR diunduh. Jika tidak tersimpan, screenshot layar ini.');
    };
    img.src = src;
  }

  const LOGO = 'assets/logo-itb.png';

  const icon = {
    calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="1"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 8v5M12 16.5v.5"/><circle cx="12" cy="12" r="9.5"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    chev: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 6l6 6-6 6"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="5" y="10.5" width="14" height="10" rx="1"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>',
    user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>'
  };

  window.App = { $, $$, esc, api, store, toast, modal, confirmBox, busy, siteBase, inviteUrl, displayName, displaySub, initials, katBadge, konfBadge, hadirBadge, makeQR, pct, icon, fmtTanggal, downloadQr, LOGO };
})();
