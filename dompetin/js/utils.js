(function (global) {
  'use strict';

  const pad2 = n => String(n).padStart(2, '0');
  const MONTHS = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
  const MONTHS_SHORT = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function currentMonthKey() { return todayISO().slice(0, 7); }
  function monthKeyOf(dateISO) { return String(dateISO).slice(0, 7); }

  function shiftMonth(key, delta) {
    const [y, m] = key.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
  }

  function shiftDay(iso, delta) {
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y, m - 1, d + delta);
    return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
  }

  function formatRupiah(value, withSymbol) {
    const n = Math.round(Number(value) || 0);
    const sign = n < 0 ? '-' : '';
    const body = Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return sign + (withSymbol === false ? '' : 'Rp ') + body;
  }

  function formatThousands(digits) {
    return String(digits).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  function parseDigits(str) {
    const d = String(str == null ? '' : str).replace(/\D/g, '');
    return d ? parseInt(d, 10) : 0;
  }

  function monthLabel(key) {
    const [y, m] = key.split('-').map(Number);
    return `${MONTHS[m - 1]} ${y}`;
  }

  function monthShort(key) { return MONTHS_SHORT[Number(key.slice(5, 7)) - 1]; }

  function dateLabel(iso) {
    const today = todayISO();
    if (iso === today) return 'Hari ini';
    if (iso === shiftDay(today, -1)) return 'Kemarin';
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('id-ID', {
      weekday: 'long', day: 'numeric', month: 'long'
    });
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  global.U = {
    pad2, uid, todayISO, currentMonthKey, monthKeyOf, shiftMonth, shiftDay,
    formatRupiah, formatThousands, parseDigits, monthLabel, monthShort,
    dateLabel, escapeHtml
  };
})(window);