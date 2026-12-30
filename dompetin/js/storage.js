(function (global) {
  'use strict';

  const KEY = 'dompetin.v1';

  const DEFAULT_CATEGORIES = {
    expense: ['Makanan & Minuman', 'Transportasi', 'Belanja', 'Tagihan & Utilitas',
              'Hiburan', 'Kesehatan', 'Pendidikan', 'Rumah', 'Lainnya'],
    income: ['Gaji', 'Bonus', 'Investasi', 'Hadiah', 'Lainnya']
  };

  function defaults() {
    return {
      version: 1,
      transactions: [],
      categories: {
        expense: DEFAULT_CATEGORIES.expense.slice(),
        income: DEFAULT_CATEGORIES.income.slice()
      },
      settings: { monthlyBudget: 0, theme: 'Claude Sonnet-4.6' }
    };
  }

  let state = load();

  function load() {
    try {
      const raw = global.localStorage.getItem(KEY);
      if (!raw) return defaults();
      return normalize(JSON.parse(raw));
    } catch (err) {
      console.warn('[Dompetin] Data rusak, mulai dari awal.', err);
      return defaults();
    }
  }

  function normalize(data) {
    const base = defaults();
    const src = (data && typeof data === 'object') ? data : {};
    const cats = src.categories || {};
    return {
      version: 1,
      transactions: Array.isArray(src.transactions)
        ? src.transactions.map(sanitize).filter(Boolean)
        : [],
      categories: {
        expense: Array.isArray(cats.expense) && cats.expense.length
          ? cats.expense.slice() : base.categories.expense,
        income: Array.isArray(cats.income) && cats.income.length
          ? cats.income.slice() : base.categories.income
      },
      settings: Object.assign({}, base.settings, src.settings || {})
    };
  }

  function sanitize(t) {
    if (!t || typeof t !== 'object') return null;
    const type = t.type === 'income' ? 'income' : 'expense';
    const amount = Math.round(Number(t.amount));
    if (!isFinite(amount) || amount <= 0) return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(t.date || '')) return null;
    const category = String(t.category || 'Lainnya').slice(0, 28) || 'Lainnya';
    return {
      id: String(t.id || global.U.uid()),
      type: type,
      amount: amount,
      category: category,
      date: t.date,
      note: String(t.note || '').slice(0, 120),
      createdAt: Number(t.createdAt) || Date.now()
    };
  }

  function persist() {
    try {
      global.localStorage.setItem(KEY, JSON.stringify(state));
    } catch (err) {
      console.error('[Dompetin] Gagal menyimpan data.', err);
    }
  }

  function csvCell(v) {
    const s = String(v == null ? '' : v);
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  const api = {
    getTransactions: function () { return state.transactions.slice(); },
    getTransaction: function (id) { return state.transactions.find(t => t.id === id) || null; },

    addTransaction: function (input) {
      const tx = sanitize(Object.assign({}, input, { id: global.U.uid(), createdAt: Date.now() }));
      if (!tx) throw new Error('Data transaksi tidak valid');
      state.transactions.push(tx);
      persist();
      return tx;
    },

    updateTransaction: function (id, patch) {
      const idx = state.transactions.findIndex(t => t.id === id);
      if (idx === -1) return null;
      const merged = sanitize(Object.assign({}, state.transactions[idx], patch, { id: id }));
      if (!merged) return null;
      merged.createdAt = state.transactions[idx].createdAt;
      state.transactions[idx] = merged;
      persist();
      return merged;
    },

    deleteTransaction: function (id) {
      const before = state.transactions.length;
      state.transactions = state.transactions.filter(t => t.id !== id);
      if (state.transactions.length === before) return false;
      persist();
      return true;
    },

    getCategories: function (type) {
      return (state.categories[type] || []).slice();
    },

    addCategory: function (type, name) {
      const clean = String(name || '').trim().slice(0, 28);
      if (!clean) return { ok: false, reason: 'Nama kategori kosong' };
      const list = state.categories[type] || (state.categories[type] = []);
      if (list.some(c => c.toLowerCase() === clean.toLowerCase())) {
        return { ok: false, reason: 'Kategori sudah ada' };
      }
      list.push(clean);
      persist();
      return { ok: true };
    },

    deleteCategory: function (type, name) {
      const list = state.categories[type] || [];
      if (list.length <= 1) return { ok: false, reason: 'Minimal harus ada 1 kategori' };
      if (state.transactions.some(t => t.type === type && t.category === name)) {
        return { ok: false, reason: 'Kategori masih dipakai transaksi' };
      }
      state.categories[type] = list.filter(c => c !== name);
      persist();
      return { ok: true };
    },

    getSettings: function () { return Object.assign({}, state.settings); },

    updateSettings: function (patch) {
      state.settings = Object.assign({}, state.settings, patch || {});
      persist();
      return Object.assign({}, state.settings);
    },

    toCSV: function () {
      const rows = [['Tanggal', 'Jenis', 'Kategori', 'Catatan', 'Nominal']];
      const sorted = state.transactions.slice().sort((a, b) =>
        a.date.localeCompare(b.date) || a.createdAt - b.createdAt);
      sorted.forEach(t => rows.push([
        t.date,
        t.type === 'income' ? 'Pemasukan' : 'Pengeluaran',
        t.category, t.note, t.amount
      ]));
      return '\ufeff' + rows.map(r => r.map(csvCell).join(',')).join('\r\n');
    },

    toJSON: function () { return JSON.stringify(state, null, 2); },

    importJSON: function (text) {
      const next = normalize(JSON.parse(text));
      next.transactions.forEach(t => {
        const list = next.categories[t.type];
        if (!list.includes(t.category)) list.push(t.category);
      });
      state = next;
      persist();
      return state.transactions.length;
    },

    clearAll: function () {
      state = defaults();
      persist();
    }
  };

  global.ExpenseStore = api;
})(window);