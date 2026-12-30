(function () {
  'use strict';

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const S = window.ExpenseStore;

  const ui = {
    view: 'home',
    month: U.currentMonthKey(),
    formType: 'expense',
    formCategory: '',
    editingId: null,
    search: '',
    sheetOpen: false
  };

  const ICONS = {
    'Makanan & Minuman': '🍜', 'Transportasi': '🚌', 'Belanja': '🛍️',
    'Tagihan & Utilitas': '🧾', 'Hiburan': '🎬', 'Kesehatan': '💊',
    'Pendidikan': '📚', 'Rumah': '🏠', 'Lainnya': '🏷️',
    'Gaji': '💼', 'Bonus': '🎁', 'Investasi': '📈', 'Hadiah': '🎀'
  };
  function iconFor(cat, isIncome) {
    return ICONS[cat] || (isIncome ? '💰' : '🏷️');
  }

  /* ------------------------- Boot ------------------------- */
  document.addEventListener('DOMContentLoaded', init);

  function init() {
    initTheme();
    bindEvents();
    $('#monthLabel').textContent = U.monthLabel(ui.month);
    refresh();
    showView('home');
    registerServiceWorker();
  }

  /* ------------------------- Theme ------------------------- */
  function resolveTheme(t) {
    if (t === 'dark' || t === 'light') return t;
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  function initTheme() {
    applyTheme(resolveTheme(S.getSettings().theme));
  }
  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    const btn = $('#themeToggle');
    if (btn) btn.textContent = theme === 'dark' ? '☀️' : '🌙';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0f1115' : '#f3f5fa');
  }
  function toggleTheme() {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    S.updateSettings({ theme: next });
    if (ui.view === 'report') renderReport();
  }

  /* ------------------------- Navigasi ------------------------- */
  function showView(view) {
    ui.view = view;
    $$('.view').forEach(v => v.classList.toggle('is-active', v.id === 'view-' + view));
    $$('.nav-btn').forEach(b => b.classList.toggle('is-active', b.dataset.view === view));
    $('#fabAdd').classList.toggle('is-hidden', view !== 'home');
    if (view === 'report') renderReport();
    if (view === 'settings') renderSettings();
    window.scrollTo(0, 0);
  }

  function setMonth(month) {
    ui.month = month;
    $('#monthLabel').textContent = U.monthLabel(month);
    refresh();
  }

  /* ------------------------- Helpers ------------------------- */
  function monthTransactions(month, all) {
    const src = all || S.getTransactions();
    return src.filter(t => t.date.slice(0, 7) === month);
  }
  function sumAmount(list, type) {
    return list.reduce((acc, t) => (t.type === type ? acc + t.amount : acc), 0);
  }
  function activeDays(month) {
    const [y, m] = month.split('-').map(Number);
    const total = new Date(y, m, 0).getDate();
    const nowKey = U.currentMonthKey();
    if (month === nowKey) return new Date().getDate();
    if (month < nowKey) return total;
    return 1;
  }
  function refresh() {
    renderHome();
    if (ui.view === 'report') renderReport();
  }

  /* ------------------------- Beranda ------------------------- */
  function renderHome() {
    const txs = monthTransactions(ui.month);
    const income = sumAmount(txs, 'income');
    const expense = sumAmount(txs, 'expense');
    const balance = income - expense;

    const hero = $('#heroBalance');
    hero.textContent = U.formatRupiah(balance);
    hero.classList.toggle('neg', balance < 0);

    $('#sumIncome').textContent = U.formatRupiah(income);
    $('#sumExpense').textContent = U.formatRupiah(expense);
    $('#sumCount').textContent = txs.length + ' transaksi';

    renderBudget(expense);
    renderTxList(txs);
  }

  function renderBudget(expense) {
    const budget = Number(S.getSettings().monthlyBudget) || 0;
    const box = $('#budgetBox');
    if (!budget) { box.hidden = true; return; }
    box.hidden = false;

    const pct = Math.min(100, (expense / budget) * 100);
    const rest = budget - expense;
    const bar = $('#budgetBar');
    bar.style.width = pct + '%';
    bar.classList.toggle('over', rest < 0);
    $('#budgetPct').textContent = Math.round(pct) + '%';
    $('#budgetInfo').textContent = rest >= 0
      ? 'Sisa ' + U.formatRupiah(rest) + ' dari ' + U.formatRupiah(budget)
      : 'Lewat ' + U.formatRupiah(Math.abs(rest)) + ' dari ' + U.formatRupiah(budget);
  }

  function txRowHtml(t) {
    const isIncome = t.type === 'income';
    return '<button class="tx" type="button" data-id="' + t.id + '">' +
      '<span class="tx-icon">' + iconFor(t.category, isIncome) + '</span>' +
      '<span class="tx-main">' +
        '<span class="tx-cat">' + U.escapeHtml(t.category) + '</span>' +
        '<span class="tx-note">' + U.escapeHtml(t.note || (isIncome ? 'Pemasukan' : 'Pengeluaran')) + '</span>' +
      '</span>' +
      '<span class="tx-amount ' + (isIncome ? 'in' : 'out') + '">' +
        (isIncome ? '+' : '-') + U.formatRupiah(t.amount, false) +
      '</span></button>';
  }

  function renderTxList(txs) {
    const list = $('#txList');
    const empty = $('#txEmpty');
    const q = ui.search.trim().toLowerCase();

    let items = txs;
    if (q) {
      items = txs.filter(t =>
        (t.category + ' ' + (t.note || '')).toLowerCase().includes(q));
    }
    items = items.slice().sort((a, b) =>
      b.date.localeCompare(a.date) || b.createdAt - a.createdAt);

    if (!items.length) {
      list.innerHTML = '';
      empty.hidden = false;
      return;
    }
    empty.hidden = true;

    const groups = new Map();
    items.forEach(t => {
      if (!groups.has(t.date)) groups.set(t.date, []);
      groups.get(t.date).push(t);
    });

    let html = '';
    groups.forEach((dayItems, date) => {
      const dayTotal = dayItems.reduce(
        (acc, t) => acc + (t.type === 'income' ? t.amount : -t.amount), 0);
      html += '<div class="day-group">' +
        '<div class="day-head"><span>' + U.escapeHtml(U.dateLabel(date)) + '</span>' +
        '<span class="day-total">' + (dayTotal >= 0 ? '+' : '') +
        U.formatRupiah(dayTotal, false) + '</span></div>';
      dayItems.forEach(t => { html += txRowHtml(t); });
      html += '</div>';
    });
    list.innerHTML = html;
  }

  /* ------------------------- Laporan ------------------------- */
  function renderReport() {
    const all = S.getTransactions();
    const txs = monthTransactions(ui.month, all);
    const income = sumAmount(txs, 'income');
    const expense = sumAmount(txs, 'expense');

    $('#repIncome').textContent = U.formatRupiah(income);
    $('#repExpense').textContent = U.formatRupiah(expense);
    $('#repNet').textContent = U.formatRupiah(income - expense);
    const days = activeDays(ui.month);
    $('#repAvg').textContent = U.formatRupiah(days ? Math.round(expense / days) : 0);

    // Kategori
    const map = new Map();
    txs.forEach(t => {
      if (t.type !== 'expense') return;
      map.set(t.category, (map.get(t.category) || 0) + t.amount);
    });
    const entries = Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
    const host = $('#repCatList');

    if (!entries.length) {
      host.innerHTML = '<p class="empty sm">Belum ada pengeluaran di bulan ini.</p>';
    } else {
      const max = entries[0][1];
      host.innerHTML = entries.map(([name, val]) =>
        '<div class="cat-bar">' +
          '<div class="cat-bar-top">' +
            '<span class="cat-bar-name"><span class="cat-emoji">' +
              iconFor(name, false) + '</span>' + U.escapeHtml(name) + '</span>' +
            '<span class="cat-bar-val">' + U.formatRupiah(val) + '</span>' +
          '</div>' +
          '<div class="bar-track"><div class="bar-fill" style="width:' +
            Math.max(4, (val / max) * 100) + '%"></div></div>' +
          '<span class="cat-bar-pct">' +
            Math.round((val / (expense || 1)) * 100) + '% dari total pengeluaran</span>' +
        '</div>').join('');
    }

    // Tren 6 bulan
    const series = [];
    for (let i = 5; i >= 0; i--) {
      const key = U.shiftMonth(ui.month, -i);
      const mtx = monthTransactions(key, all);
      series.push({
        label: U.monthShort(key),
        income: sumAmount(mtx, 'income'),
        expense: sumAmount(mtx, 'expense')
      });
    }
    drawTrend($('#trendChart'), series);
  }

  function niceMax(v) {
    if (v <= 0) return 1;
    const mag = Math.pow(10, Math.floor(Math.log10(v)));
    const n = v / mag;
    let nice;
    if (n <= 1) nice = 1;
    else if (n <= 2) nice = 2;
    else if (n <= 2.5) nice = 2.5;
    else if (n <= 5) nice = 5;
    else nice = 10;
    return nice * mag;
  }

  function compactNumber(n) {
    if (n >= 1e9) return (n / 1e9).toFixed(1).replace('.', ',') + 'M';
    if (n >= 1e6) return (n / 1e6).toFixed(1).replace('.', ',') + 'jt';
    if (n >= 1e3) return Math.round(n / 1e3) + 'rb';
    return String(Math.round(n));
  }

  function drawTrend(canvas, series) {
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const width = rect.width || 320;
    const height = rect.height || 210;
    const dpr = window.devicePixelRatio || 1;

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const css = getComputedStyle(document.documentElement);
    const colText = css.getPropertyValue('--text-dim').trim() || '#97a1b4';
    const colGrid = css.getPropertyValue('--border').trim() || '#2a2f3a';
    const colIncome = css.getPropertyValue('--income').trim() || '#22c55e';
    const colExpense = css.getPropertyValue('--expense').trim() || '#f43f5e';

    const padL = 46, padR = 8, padT = 14, padB = 28;
    const plotW = Math.max(10, width - padL - padR);
    const plotH = Math.max(10, height - padT - padB);

    const rawMax = Math.max(1, ...series.map(s => Math.max(s.income, s.expense)));
    const max = niceMax(rawMax);

    ctx.font = '11px ui-sans-serif, system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    ctx.strokeStyle = colGrid;
    ctx.lineWidth = 1;

    const steps = 3;
    for (let i = 0; i <= steps; i++) {
      const val = (max / steps) * i;
      const y = padT + plotH - (val / max) * plotH;
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.moveTo(padL, Math.round(y) + 0.5);
      ctx.lineTo(width - padR, Math.round(y) + 0.5);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = colText;
      ctx.fillText(compactNumber(val), padL - 8, y);
    }

    const groupW = plotW / series.length;
    const barW = Math.max(6, Math.min(15, groupW * 0.28));
    const gap = Math.max(3, barW * 0.25);

    function bar(x, value, color) {
      const h = (value / max) * plotH;
      if (h <= 0.5) return;
      const y = padT + plotH - h;
      const r = Math.min(5, barW / 2, h);
      ctx.fillStyle = color;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, y, barW, h, [r, r, 0, 0]);
      else ctx.rect(x, y, barW, h);
      ctx.fill();
    }

    series.forEach((s, i) => {
      const cx = padL + groupW * i + groupW / 2;
      bar(cx - barW - gap / 2, s.income, colIncome);
      bar(cx + gap / 2, s.expense, colExpense);

      ctx.fillStyle = colText;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(s.label, cx, padT + plotH + 10);
    });
  }

  /* ------------------------- Pengaturan ------------------------- */
  function renderSettings() {
    const s = S.getSettings();
    $('#budgetInput').value = s.monthlyBudget
      ? U.formatThousands(String(s.monthlyBudget)) : '';
    $('#budgetHint').textContent = s.monthlyBudget
      ? 'Aktif: ' + U.formatRupiah(s.monthlyBudget) + ' / bulan'
      : 'Belum diatur';

    renderCategoryManager('expense');
    renderCategoryManager('income');
  }

  function renderCategoryManager(type) {
    const host = $(type === 'expense' ? '#catListExpense' : '#catListIncome');
    const list = S.getCategories(type);
    host.innerHTML = list.map(name =>
      '<li class="cat-row">' +
        '<span class="cat-row-name"><span class="cat-emoji">' +
          iconFor(name, type === 'income') + '</span>' + U.escapeHtml(name) + '</span>' +
        '<button class="cat-del" type="button" data-type="' + type +
          '" data-name="' + U.escapeHtml(name) + '" aria-label="Hapus kategori">✕</button>' +
      '</li>').join('');
  }

  function addCategoryFromInput(type) {
    const input = $(type === 'expense' ? '#catInputExpense' : '#catInputIncome');
    const res = S.addCategory(type, input.value);
    if (!res.ok) { toast(res.reason); return; }
    input.value = '';
    renderCategoryManager(type);
    toast('Kategori ditambahkan');
  }

  function handleCategoryDelete(e) {
    const btn = e.target.closest('.cat-del');
    if (!btn) return;
    const res = S.deleteCategory(btn.dataset.type, btn.dataset.name);
    if (!res.ok) { toast(res.reason); return; }
    renderCategoryManager(btn.dataset.type);
    refresh();
    toast('Kategori dihapus');
  }

  /* ------------------------- Sheet transaksi ------------------------- */
  function openSheet(tx) {
    ui.editingId = tx ? tx.id : null;
    ui.formType = tx ? tx.type : 'expense';
    ui.formCategory = tx ? tx.category : '';

    $('#sheetTitle').textContent = tx ? 'Ubah Transaksi' : 'Catat Transaksi';
    $('#txAmount').value = tx ? U.formatThousands(String(tx.amount)) : '';
    $('#txDate').value = tx ? tx.date : U.todayISO();
    $('#txNote').value = tx ? (tx.note || '') : '';
    $('#btnDelete').hidden = !tx;

    renderTypeToggle();
    renderCategoryChips();
    updateSaveButton();

    ui.sheetOpen = true;
    $('#sheetAdd').classList.add('is-open');
    $('#sheetBackdrop').classList.add('is-open');
    document.body.classList.add('no-scroll');
    setTimeout(() => $('#txAmount').focus(), 280);
  }

  function closeSheet() {
    ui.sheetOpen = false;
    ui.editingId = null;
    $('#sheetAdd').classList.remove('is-open');
    $('#sheetBackdrop').classList.remove('is-open');
    document.body.classList.remove('no-scroll');
  }

  function renderTypeToggle() {
    $$('#typeToggle .seg-btn').forEach(b =>
      b.classList.toggle('is-active', b.dataset.type === ui.formType));
  }

  function renderCategoryChips() {
    const cats = S.getCategories(ui.formType);
    if (!ui.formCategory || !cats.includes(ui.formCategory)) {
      ui.formCategory = cats[0] || '';
    }
    const host = $('#catChips');
    host.innerHTML = cats.map(c =>
      '<button type="button" class="chip' + (c === ui.formCategory ? ' is-active' : '') +
      '" data-cat="' + U.escapeHtml(c) + '">' + iconFor(c, ui.formType === 'income') +
      ' ' + U.escapeHtml(c) + '</button>').join('') +
      '<button type="button" class="chip new" data-cat="__new">+ Baru</button>';
  }

  function updateSaveButton() {
    const amount = U.parseDigits($('#txAmount').value);
    const btn = $('#btnSave');
    btn.disabled = amount <= 0;
    btn.textContent = ui.editingId ? 'Simpan Perubahan' : 'Simpan';
  }

  function handleSave() {
    const amount = U.parseDigits($('#txAmount').value);
    if (amount <= 0) { toast('Isi nominal dulu'); return; }

    const date = /^\d{4}-\d{2}-\d{2}$/.test($('#txDate').value)
      ? $('#txDate').value : U.todayISO();
    const category = ui.formCategory || S.getCategories(ui.formType)[0];
    const note = $('#txNote').value.trim();
    const wasEdit = !!ui.editingId;

    const payload = { type: ui.formType, amount: amount, category: category, date: date, note: note };

    try {
      if (wasEdit) S.updateTransaction(ui.editingId, payload);
      else S.addTransaction(payload);
    } catch (err) {
      toast('Gagal menyimpan: ' + err.message);
      return;
    }

    const txMonth = date.slice(0, 7);
    if (txMonth !== ui.month) {
      ui.month = txMonth;
      $('#monthLabel').textContent = U.monthLabel(txMonth);
    }

    closeSheet();
    refresh();
    toast(wasEdit ? 'Transaksi diperbarui' : 'Transaksi disimpan');
  }

  function handleDelete() {
    if (!ui.editingId) return;
    if (!window.confirm('Hapus transaksi ini?')) return;
    S.deleteTransaction(ui.editingId);
    closeSheet();
    refresh();
    toast('Transaksi dihapus');
  }

  /* ------------------------- Event binding ------------------------- */
  function bindEvents() {
    $('#themeToggle').addEventListener('click', toggleTheme);
    $('#prevMonth').addEventListener('click', () => setMonth(U.shiftMonth(ui.month, -1)));
    $('#nextMonth').addEventListener('click', () => setMonth(U.shiftMonth(ui.month, 1)));

    $$('.nav-btn').forEach(b =>
      b.addEventListener('click', () => showView(b.dataset.view)));

    $('#fabAdd').addEventListener('click', () => openSheet(null));
    $('#sheetClose').addEventListener('click', closeSheet);
    $('#sheetBackdrop').addEventListener('click', closeSheet);
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && ui.sheetOpen) closeSheet();
    });

    $('#typeToggle').addEventListener('click', e => {
      const btn = e.target.closest('[data-type]');
      if (!btn) return;
      ui.formType = btn.dataset.type;
      ui.formCategory = '';
      renderTypeToggle();
      renderCategoryChips();
    });

    $('#catChips').addEventListener('click', e => {
      const chip = e.target.closest('[data-cat]');
      if (!chip) return;
      if (chip.dataset.cat === '__new') {
        const raw = window.prompt('Nama kategori baru:');
        if (!raw) return;
        const name = raw.trim();
        if (!name) return;
        const res = S.addCategory(ui.formType, name);
        if (!res.ok) { toast(res.reason); return; }
        ui.formCategory = name.trim().slice(0, 28);
        renderCategoryChips();
        return;
      }
      ui.formCategory = chip.dataset.cat;
      renderCategoryChips();
    });

    $('#txAmount').addEventListener('input', e => {
      const digits = e.target.value.replace(/\D/g, '').slice(0, 12);
      e.target.value = digits ? U.formatThousands(digits) : '';
      updateSaveButton();
    });

    $('#btnSave').addEventListener('click', handleSave);
    $('#btnDelete').addEventListener('click', handleDelete);

    $('#txList').addEventListener('click', e => {
      const row = e.target.closest('.tx');
      if (!row) return;
      const tx = S.getTransaction(row.dataset.id);
      if (tx) openSheet(tx);
    });

    $('#searchInput').addEventListener('input', e => {
      ui.search = e.target.value;
      renderTxList(monthTransactions(ui.month));
    });

    // Pengaturan: anggaran
    $('#budgetInput').addEventListener('input', e => {
      const digits = e.target.value.replace(/\D/g, '').slice(0, 12);
      e.target.value = digits ? U.formatThousands(digits) : '';
    });
    $('#btnSaveBudget').addEventListener('click', () => {
      const val = U.parseDigits($('#budgetInput').value);
      S.updateSettings({ monthlyBudget: val });
      renderSettings();
      renderHome();
      toast(val ? 'Anggaran disimpan' : 'Anggaran dihapus');
    });

    // Pengaturan: kategori
    $('#catBtnExpense').addEventListener('click', () => addCategoryFromInput('expense'));
    $('#catBtnIncome').addEventListener('click', () => addCategoryFromInput('income'));
    $('#catListExpense').addEventListener('click', handleCategoryDelete);
    $('#catListIncome').addEventListener('click', handleCategoryDelete);
    ['#catInputExpense', '#catInputIncome'].forEach(sel => {
      $(sel).addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          addCategoryFromInput(sel === '#catInputExpense' ? 'expense' : 'income');
        }
      });
    });

    // Data
    $('#btnExportCsv').addEventListener('click', () => {
      downloadFile('dompetin-' + U.currentMonthKey() + '.csv', S.toCSV(), 'text/csv;charset=utf-8');
      toast('File CSV diunduh');
    });
    $('#btnBackup').addEventListener('click', () => {
      downloadFile('dompetin-backup-' + U.todayISO() + '.json', S.toJSON(), 'application/json');
      toast('Backup diunduh');
    });
    $('#btnImport').addEventListener('click', () => $('#importFile').click());
    $('#importFile').addEventListener('change', async e => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const count = S.importJSON(text);
        refresh();
        renderSettings();
        toast('Berhasil memulihkan ' + count + ' transaksi');
      } catch (err) {
        toast('File tidak valid: ' + err.message);
      }
      e.target.value = '';
    });
    $('#btnReset').addEventListener('click', () => {
      if (!window.confirm('Hapus SEMUA data (transaksi, kategori, pengaturan)?')) return;
      if (!window.confirm('Yakin? Tindakan ini tidak bisa dibatalkan.')) return;
      S.clearAll();
      ui.month = U.currentMonthKey();
      ui.search = '';
      $('#searchInput').value = '';
      $('#monthLabel').textContent = U.monthLabel(ui.month);
      initTheme();
      refresh();
      renderSettings();
      toast('Semua data dihapus');
    });

    // Redraw grafik saat orientasi/ukuran berubah
    let resizeTimer;
    window.addEventListener('resize', () => {
      if (ui.view !== 'report') return;
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(renderReport, 180);
    });
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  let toastTimer;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2200);
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (!location.protocol.startsWith('http')) return;
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(err =>
        console.warn('[Dompetin] Service worker gagal didaftarkan:', err));
    });
  }
})();