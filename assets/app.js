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

  // Info kursi: {main, pLabel, pVal}
  function seatInfo(t) {
    if (!t || !t.kursi) return null;
    const w = t.kategori === 'Wisudawan';
    return { main: t.kursi, pLabel: t.kursiPendamping ? (w ? 'Kursi orang tua/wali (2 kursi)' : 'Kursi pendamping') : '', pVal: t.kursiPendamping || '' };
  }
  function seatBoxHtml(t) {
    const si = seatInfo(t); if (!si) return '';
    return '<div class="seat-box"><div class="sb-k">Nomor Kursi Anda</div><div class="sb-v">' + esc(si.main) + '</div>' +
      (si.pVal ? '<div class="sb-p">' + esc(si.pLabel) + ': <b>' + esc(si.pVal) + '</b></div>' : '') + '</div>';
  }

  function loadImg(src) {
    return new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
  }

  // Unduh QR sebagai gambar PNG bergaya pamflet (logo, judul, nama, kursi, QR)
  async function downloadQr(qrEl, t, judulAcara, tanggal) {
    const cv = qrEl.querySelector('canvas');
    const im = qrEl.querySelector('img');
    const src = cv ? cv.toDataURL('image/png') : (im && im.src);
    if (!src) return;
    const [qr, logo, title, archer] = await Promise.all([loadImg(src), loadImg(LOGO), loadImg(TITLE), loadImg(ARCHER)]);
    const W = 720, H = 1180, c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    // latar biru bercahaya
    let gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#0d2a7a'); gr.addColorStop(.5, '#0a1f5c'); gr.addColorStop(1, '#050f2c');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    let rg = g.createRadialGradient(W / 2, 260, 20, W / 2, 260, 420); rg.addColorStop(0, 'rgba(60,120,255,.55)'); rg.addColorStop(1, 'rgba(60,120,255,0)');
    g.fillStyle = rg; g.fillRect(0, 0, W, H);
    g.save(); g.globalAlpha = .5;
    [[60, '#f6d77c', 2], [120, '#82afff', 1.5], [170, '#f6d77c', 1]].forEach(([x, col, lw]) => {
      g.strokeStyle = col; g.lineWidth = lw;
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 90, H); g.stroke();
      g.beginPath(); g.moveTo(W - x, 0); g.lineTo(W - x - 90, H); g.stroke();
    });
    g.restore();
    if (archer) { g.save(); g.globalAlpha = .3; const ah = 380, aw = ah * archer.width / archer.height; g.drawImage(archer, W / 2 - aw * .38, 400 - ah, aw, ah); g.restore(); }
    g.strokeStyle = 'rgba(217,169,58,.8)'; g.lineWidth = 2; g.strokeRect(18, 18, W - 36, H - 36);
    g.textAlign = 'center';
    if (logo) g.drawImage(logo, W / 2 - 42, 44, 84, 84);
    g.fillStyle = '#f6d77c'; g.font = '600 24px Cinzel, Georgia, serif'; g.fillText('Rapat Terbuka Senat &', W / 2, 168);
    if (title) { const tw = 470, th = tw * title.height / title.width; g.drawImage(title, W / 2 - tw / 2, 180, tw, th); }
    g.fillStyle = '#ffffff'; g.font = '700 22px "Plus Jakarta Sans", sans-serif';
    g.fillText(tanggal || 'Institut Teknologi dan Bisnis Tuban', W / 2, 368);
    // kartu putih
    const cx = 70, cy = 400, cw = W - 140, ch = 700;
    g.fillStyle = '#ffffff'; g.fillRect(cx, cy, cw, ch);
    g.fillStyle = '#d9a93a'; g.fillRect(cx, cy, cw, 5);
    g.fillStyle = '#687385'; g.font = '600 18px "Plus Jakarta Sans", sans-serif'; g.fillText('QR ABSENSI · TUNJUKKAN SAAT REGISTRASI', W / 2, cy + 44);
    if (qr) g.drawImage(qr, W / 2 - 160, cy + 64, 320, 320);
    g.fillStyle = '#0f2a4a'; g.font = '700 28px "Plus Jakarta Sans", sans-serif';
    const words = String(displayName(t)).split(' '); let line = '', lines = [];
    words.forEach(w => { const x = line ? line + ' ' + w : w; if (g.measureText(x).width > cw - 50 && line) { lines.push(line); line = w; } else line = x; });
    lines.push(line); lines = lines.slice(0, 2);
    lines.forEach((l, i) => g.fillText(l, W / 2, cy + 428 + i * 34));
    const si = seatInfo(t);
    let y = cy + 428 + lines.length * 34 + 16;
    if (si) {
      g.fillStyle = '#0d2a7a'; g.fillRect(cx + 60, y, cw - 120, si.pVal ? 128 : 96);
      g.fillStyle = '#f6d77c'; g.font = '700 15px "Plus Jakarta Sans", sans-serif'; g.fillText('NOMOR KURSI', W / 2, y + 26);
      g.font = '700 46px Cinzel, Georgia, serif'; g.fillText(si.main, W / 2, y + 76);
      if (si.pVal) { g.fillStyle = '#d6def3'; g.font = '600 17px "Plus Jakarta Sans", sans-serif'; g.fillText(si.pLabel + ': ' + si.pVal, W / 2, y + 110); }
      y += (si.pVal ? 128 : 96) + 34;
    } else y += 20;
    g.fillStyle = '#687385'; g.font = '700 22px monospace'; g.fillText(t.kode, W / 2, Math.min(y + 6, cy + ch - 24));
    const a = document.createElement('a');
    a.href = c.toDataURL('image/png'); a.download = 'QR-Wisuda-' + t.kode + '.png';
    document.body.appendChild(a); a.click(); a.remove();
    toast('QR diunduh. Jika tidak tersimpan, screenshot layar ini.');
  }

  const LOGO = 'assets/logo-itb-tuban.webp';
  const TITLE = 'assets/wisuda-perdana.webp';
  const ARCHER = 'assets/pemanah.webp';
  function heroHtml(S) {
    return '<div class="hero-perdana"><div class="sparkle"></div><div class="floor"></div>' +
      '<img class="hp-archer" src="' + ARCHER + '" alt="" aria-hidden="true">' +
      '<img class="hp-logo" src="' + LOGO + '" alt="Logo ITB Tuban">' +
      '<div class="hp-pre">Rapat Terbuka Senat &amp;</div>' +
      '<img class="hp-title" src="' + TITLE + '" alt="Wisuda Perdana">' +
      '<div class="hp-pill"><span class="a">INSTITUT TEKNOLOGI<br>DAN BISNIS TUBAN</span><i></i><span class="b">Founder of Change:<br>The Trend Setters</span></div>' +
      (S && S.tanggal ? '<div class="hp-date">' + esc(S.tanggal) + '</div>' : '') +
      '<div class="hp-tag">The Change Maker Assembly Here</div></div>';
  }
  // kepala kartu login panitia/admin, bergaya sampul undangan
  function staffHero(role) {
    return '<div class="staff-hero"><img class="sh-logo" src="' + LOGO + '" alt="Logo ITB Tuban">' +
      '<img class="sh-title" src="' + TITLE + '" alt="Wisuda Perdana">' +
      '<div class="sh-inst">Institut Teknologi dan Bisnis Tuban</div>' +
      '<div class="ornament"><span></span><i></i><span></span></div>' +
      '<div class="sh-role">' + esc(role) + '</div></div>';
  }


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

  window.App = { $, $$, esc, api, store, toast, modal, confirmBox, busy, siteBase, inviteUrl, displayName, displaySub, initials, katBadge, konfBadge, hadirBadge, makeQR, pct, icon, fmtTanggal, downloadQr, LOGO, TITLE, seatInfo, seatBoxHtml, heroHtml, staffHero };
})();
