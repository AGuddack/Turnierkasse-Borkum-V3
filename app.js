const KEY = 'turnierkasse.pwa.v1';

const uuid = () => {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

const defaultState = () => ({
  articles: [
    { id: uuid(), name: 'T-Shirt', price: 25, color: '#1f77b4', stock: { XS: 4, S: 10, M: 15, L: 15, XL: 13, XXL: 5, '3XL': 2 } },
    { id: uuid(), name: 'Hoodie', price: 45, color: '#6f42c1', stock: { XS: 3, S: 5, M: 13, L: 15, XL: 10, XXL: 5, '3XL': 2 } },
    { id: uuid(), name: 'TankTop', price: 30, color: '#ff8c00', stock: { XS: 7, S: 25, M: 35, L: 35, XL: 30, XXL: 15, '3XL': 3 } }
  ],
  sales: [],
  moves: []
});

const $ = id => document.getElementById(id);
const eur = n => Number(n || 0).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));
const safeColor = value => /^#[0-9a-f]{6}$/i.test(String(value)) ? value : '#64748b';
const today = () => {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};
const save = () => localStorage.setItem(KEY, JSON.stringify(state));

function loadState() {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!parsed || !Array.isArray(parsed.articles) || !Array.isArray(parsed.sales)) return defaultState();
    parsed.moves = Array.isArray(parsed.moves) ? parsed.moves : [];
    parsed.articles.forEach(article => {
      article.id ||= uuid();
      article.name = String(article.name || 'Artikel');
      article.price = Number.isFinite(Number(article.price)) ? Number(article.price) : 0;
      article.color = safeColor(article.color);
      article.stock = article.stock && typeof article.stock === 'object' ? article.stock : {};
      for (const [size, quantity] of Object.entries(article.stock)) {
        article.stock[size] = Number.isFinite(Number(quantity)) ? Math.max(0, Number(quantity)) : 0;
      }
    });
    parsed.sales.forEach(sale => {
      sale.id ||= uuid();
      sale.qty = Number.isFinite(Number(sale.qty)) ? Number(sale.qty) : 0;
      sale.price = Number.isFinite(Number(sale.price)) ? Number(sale.price) : 0;
      sale.total = Number.isFinite(Number(sale.total)) ? Number(sale.total) : sale.qty * sale.price;
      sale.note ||= '';
    });
    return parsed;
  } catch (error) {
    console.warn('Gespeicherte Daten konnten nicht gelesen werden. Startdaten werden geladen.', error);
    return defaultState();
  }
}

let state = loadState();
let selectedArticle = state.articles[0]?.id || '';
let selectedSize = 'XS';
let selectedPay = 'Bar';
save();

$('saleDate').value = today();

function art() {
  return state.articles.find(a => a.id === selectedArticle) || state.articles[0];
}

function totalStock(article) {
  return Object.values(article?.stock || {}).reduce((sum, n) => sum + Number(n || 0), 0);
}

function dash() {
  const sum = type => state.sales.filter(s => !type || s.pay === type).reduce((a, s) => a + Number(s.total || 0), 0);
  const pieces = state.sales.reduce((a, s) => a + Number(s.qty || 0), 0);
  const stock = state.articles.reduce((a, x) => a + totalStock(x), 0);
  const todayRevenue = state.sales.filter(s => s.date === today()).reduce((a, s) => a + Number(s.total || 0), 0);
  $('dashboard').innerHTML = [
    ['Umsatz', eur(sum())], ['Bar', eur(sum('Bar'))], ['Karte', eur(sum('Karte'))], ['Restbestand', stock],
    ['Offen', eur(sum('Offen'))], ['Stück', pieces], ['Artikel', state.articles.length], ['Heute', eur(todayRevenue)]
  ].map(([label, value]) => `<div class="tile"><small>${label}</small><strong>${value}</strong></div>`).join('');
}

function renderArticles() {
  $('articleCards').innerHTML = state.articles.map(a => `
    <button class="card ${a.id === selectedArticle ? 'selected' : ''}" data-id="${escapeHtml(a.id)}">
      <h3><span class="pill" style="background:${safeColor(a.color)}">${escapeHtml(a.name)}</span></h3>
      <b>${eur(a.price)}</b><br><small>Bestand: ${totalStock(a)}</small>
    </button>`).join('');
  document.querySelectorAll('.card[data-id]').forEach(button => {
    button.onclick = () => {
      selectedArticle = button.dataset.id;
      selectedSize = Object.keys(art()?.stock || {})[0] || '';
      render();
    };
  });
}

function renderSizes() {
  const article = art();
  if (!article) {
    $('sizeButtons').innerHTML = '';
    return;
  }
  if (!(selectedSize in article.stock)) selectedSize = Object.keys(article.stock)[0] || '';
  $('sizeButtons').innerHTML = Object.keys(article.stock).map(size => `
    <button class="${size === selectedSize ? 'selected' : ''}" data-size="${escapeHtml(size)}">
      ${escapeHtml(size)}<br><small>${article.stock[size]} Stk.</small>
    </button>`).join('');
  document.querySelectorAll('[data-size]').forEach(button => {
    button.onclick = () => { selectedSize = button.dataset.size; render(); };
  });
}

function preview() {
  const article = art();
  if (!article || !selectedSize) {
    $('preview').textContent = 'Bitte einen Artikel mit Größe auswählen.';
    return;
  }
  const qty = Number($('qty').value);
  const validQty = Number.isInteger(qty) && qty > 0;
  const shownQty = validQty ? qty : 0;
  const remaining = Number(article.stock[selectedSize] || 0) - shownQty;
  $('preview').innerHTML = `${escapeHtml(article.name)} · ${escapeHtml(selectedSize)} · ${shownQty} Stück · <b>${eur(article.price * shownQty)}</b> · Rest danach: <b class="${remaining < 0 ? 'low' : ''}">${remaining}</b>`;
}

function tables() {
  $('sales').innerHTML = '<tr><th>Datum</th><th>Artikel</th><th>Größe</th><th>Menge</th><th>Summe</th><th>Zahlung</th><th>Käufer</th><th>Bemerkung</th><th>Aktion</th></tr>' +
    state.sales.slice().reverse().map(s => `<tr>
      <td>${escapeHtml(s.date)}</td><td>${escapeHtml(s.name)}</td><td>${escapeHtml(s.size)}</td><td>${s.qty}</td>
      <td>${eur(s.total)}</td><td>${escapeHtml(s.pay)}</td><td>${escapeHtml(s.customer || '')}</td><td>${escapeHtml(s.note || '')}</td>
      <td><div class="actionCell"><button class="editSale" data-edit="${escapeHtml(s.id)}">Bearbeiten</button><button class="deleteSale" data-del="${escapeHtml(s.id)}">Löschen</button></div></td>
    </tr>`).join('');
  document.querySelectorAll('[data-edit]').forEach(button => button.onclick = () => openEdit(button.dataset.edit));
  document.querySelectorAll('[data-del]').forEach(button => button.onclick = () => deleteSale(button.dataset.del));

  $('stockTable').innerHTML = '<tr><th>Artikel</th><th>Größe</th><th>Bestand</th><th>Preis</th><th>Aktion</th></tr>' +
    state.articles.flatMap(a => Object.entries(a.stock).map(([size, quantity]) => `<tr>
      <td><span class="pill" style="background:${safeColor(a.color)}">${escapeHtml(a.name)}</span></td>
      <td>${escapeHtml(size)}</td><td class="${quantity < 3 ? 'low' : ''}">${quantity}</td><td>${eur(a.price)}</td>
      <td><button class="stockEdit" data-stock-article="${escapeHtml(a.id)}" data-stock-size="${escapeHtml(size)}">Bearbeiten</button></td>
    </tr>`)).join('');
  document.querySelectorAll('[data-stock-article]').forEach(button => {
    button.onclick = () => openStockEdit(button.dataset.stockArticle, button.dataset.stockSize);
  });

  $('stockMoves').innerHTML = '<tr><th>Datum/Zeit</th><th>Artikel</th><th>Größe</th><th>Alt</th><th>Neu</th><th>Differenz</th><th>Grund</th></tr>' +
    state.moves.slice().reverse().map(move => {
      const oldQty = Number.isFinite(Number(move.oldQty)) ? Number(move.oldQty) : '';
      const newQty = Number.isFinite(Number(move.newQty)) ? Number(move.newQty) : '';
      const diff = Number.isFinite(Number(move.diff)) ? Number(move.diff) : Number(move.qty || 0);
      const diffText = `${diff > 0 ? '+' : ''}${diff}`;
      return `<tr><td>${escapeHtml(move.timestamp || move.date || '')}</td><td>${escapeHtml(move.name || '')}</td><td>${escapeHtml(move.size || '')}</td><td>${oldQty}</td><td>${newQty}</td><td class="${diff < 0 ? 'negative' : diff > 0 ? 'positive' : ''}">${diffText}</td><td>${escapeHtml(move.reason || 'Wareneingang')}</td></tr>`;
    }).join('');
}


function openStockEdit(articleId, size) {
  const article = state.articles.find(a => a.id === articleId);
  if (!article || !(size in article.stock)) return;
  const current = Number(article.stock[size] || 0);
  $('stockEditArticleId').value = article.id;
  $('stockEditSizeValue').value = size;
  $('stockEditArticleName').textContent = article.name;
  $('stockEditSizeLabel').textContent = size;
  $('stockEditCurrent').value = current;
  $('stockEditNew').value = current;
  $('stockEditReason').value = 'Inventur';
  $('stockEditCustomReason').value = '';
  $('stockEditCustomReasonLabel').classList.add('hidden');
  updateStockEditPreview();
  $('stockEditModal').classList.add('open');
  $('stockEditModal').setAttribute('aria-hidden', 'false');
  setTimeout(() => $('stockEditNew').focus(), 0);
}

function updateStockEditPreview() {
  const current = Number($('stockEditCurrent').value);
  const next = Number($('stockEditNew').value);
  const valid = Number.isInteger(next) && next >= 0;
  const diff = valid ? next - current : 0;
  $('stockEditDiff').value = valid ? `${diff > 0 ? '+' : ''}${diff}` : '';
  $('stockEditPreview').innerHTML = valid
    ? `Bestand wird von <b>${current}</b> auf <b>${next}</b> geändert. Differenz: <b class="${diff < 0 ? 'negative' : diff > 0 ? 'positive' : ''}">${diff > 0 ? '+' : ''}${diff}</b>`
    : '<span class="low">Bitte eine ganze Zahl ab 0 eingeben.</span>';
}

function closeStockEdit() {
  $('stockEditModal').classList.remove('open');
  $('stockEditModal').setAttribute('aria-hidden', 'true');
}

function saveStockEdit() {
  const article = state.articles.find(a => a.id === $('stockEditArticleId').value);
  const size = $('stockEditSizeValue').value;
  const next = Number($('stockEditNew').value);
  if (!article || !(size in article.stock) || !Number.isInteger(next) || next < 0) {
    alert('Bitte einen gültigen Lagerbestand als ganze Zahl ab 0 eingeben.');
    return;
  }
  const current = Number(article.stock[size] || 0);
  const diff = next - current;
  let reason = $('stockEditReason').value;
  if (reason === 'Sonstiges') {
    reason = $('stockEditCustomReason').value.trim();
    if (!reason) {
      alert('Bitte einen Grund für die Bestandsanpassung eingeben.');
      return;
    }
  }
  if (diff === 0) {
    if (!confirm('Der Bestand ändert sich nicht. Trotzdem speichern?')) return;
  }
  article.stock[size] = next;
  state.moves.push({
    id: uuid(),
    timestamp: new Date().toLocaleString('de-DE'),
    date: today(),
    name: article.name,
    articleId: article.id,
    size,
    oldQty: current,
    newQty: next,
    diff,
    qty: diff,
    reason,
    type: 'Bestandsanpassung'
  });
  save();
  closeStockEdit();
  render();
}

function fillEditSizes(selected) {
  const article = state.articles.find(x => x.id === $('editArticle').value);
  $('editSize').innerHTML = article ? Object.keys(article.stock).map(size => `<option>${escapeHtml(size)}</option>`).join('') : '';
  if (selected && article && selected in article.stock) $('editSize').value = selected;
  updateEditPreview();
}

function updateEditPreview() {
  const sale = state.sales.find(s => s.id === $('editSaleId').value);
  const article = state.articles.find(x => x.id === $('editArticle').value);
  if (!sale || !article) return;
  const size = $('editSize').value;
  const qty = Number($('editQty').value);
  const validQty = Number.isInteger(qty) && qty > 0;
  const available = Number(article.stock[size] || 0) + (sale.articleId === article.id && sale.size === size ? Number(sale.qty || 0) : 0);
  $('editPreview').innerHTML = `Neuer Gesamtbetrag: <b>${eur(article.price * (validQty ? qty : 0))}</b> · Verfügbar: <b class="${validQty && available < qty ? 'low' : ''}">${available}</b>`;
}

function openEdit(id) {
  const sale = state.sales.find(s => s.id === id);
  if (!sale) return;
  $('editSaleId').value = id;
  $('editDate').value = sale.date || today();
  $('editArticle').innerHTML = state.articles.map(a => `<option value="${escapeHtml(a.id)}">${escapeHtml(a.name)}</option>`).join('');
  const current = state.articles.find(a => a.id === sale.articleId) || state.articles.find(a => a.name === sale.name);
  if (current) $('editArticle').value = current.id;
  fillEditSizes(sale.size);
  $('editQty').value = sale.qty;
  $('editPay').value = sale.pay;
  $('editCustomer').value = sale.customer || '';
  $('editNote').value = sale.note || '';
  $('editModal').classList.add('open');
  $('editModal').setAttribute('aria-hidden', 'false');
  updateEditPreview();
}

function closeEdit() {
  $('editModal').classList.remove('open');
  $('editModal').setAttribute('aria-hidden', 'true');
}

function saveEditedSale() {
  const id = $('editSaleId').value;
  const index = state.sales.findIndex(s => s.id === id);
  if (index < 0) return;

  const old = state.sales[index];
  const oldArticle = state.articles.find(a => a.id === old.articleId) || state.articles.find(a => a.name === old.name);
  const newArticle = state.articles.find(a => a.id === $('editArticle').value);
  const newSize = $('editSize').value;
  const newQty = Number($('editQty').value);

  if (!newArticle || !(newSize in newArticle.stock) || !Number.isInteger(newQty) || newQty < 1) {
    alert('Bitte Artikel, Größe und eine positive ganze Menge prüfen.');
    return;
  }

  if (oldArticle) oldArticle.stock[old.size] = Number(oldArticle.stock[old.size] || 0) + Number(old.qty || 0);

  if (Number(newArticle.stock[newSize] || 0) < newQty) {
    if (oldArticle) oldArticle.stock[old.size] = Number(oldArticle.stock[old.size] || 0) - Number(old.qty || 0);
    alert('Bestand reicht für die Änderung nicht aus.');
    return;
  }

  newArticle.stock[newSize] = Number(newArticle.stock[newSize] || 0) - newQty;
  state.sales[index] = {
    ...old,
    date: $('editDate').value || today(),
    name: newArticle.name,
    articleId: newArticle.id,
    color: newArticle.color,
    size: newSize,
    qty: newQty,
    price: newArticle.price,
    total: newArticle.price * newQty,
    pay: $('editPay').value,
    customer: $('editCustomer').value.trim(),
    note: $('editNote').value.trim()
  };
  save();
  closeEdit();
  render();
}

function deleteSale(id) {
  const index = state.sales.findIndex(s => s.id === id);
  if (index < 0) return;
  const sale = state.sales[index];
  if (!confirm(`Verkauf löschen?\n${sale.date} · ${sale.name} · ${sale.size} · ${sale.qty} Stück · ${eur(sale.total)}`)) return;

  const article = state.articles.find(x => x.id === sale.articleId) || state.articles.find(x => x.name === sale.name);
  if (article) article.stock[sale.size] = Number(article.stock[sale.size] || 0) + Number(sale.qty || 0);
  state.sales.splice(index, 1);
  save();
  render();
}

function selects() {
  $('stockArticle').innerHTML = state.articles.map(a => `<option value="${escapeHtml(a.id)}">${escapeHtml(a.name)}</option>`).join('');
  const article = state.articles.find(x => x.id === $('stockArticle').value) || state.articles[0];
  $('stockSize').innerHTML = article ? Object.keys(article.stock).map(size => `<option>${escapeHtml(size)}</option>`).join('') : '';
}

function report() {
  const cash = state.sales.filter(s => s.pay === 'Bar').reduce((a, s) => a + Number(s.total || 0), 0);
  const actual = Number($('cashActual').value) || 0;
  $('closeReport').innerHTML = `<h3>Kassenbericht</h3>
    <p>Gesamtumsatz: <b>${eur(state.sales.reduce((a, s) => a + Number(s.total || 0), 0))}</b></p>
    <p>Bar-Soll: <b>${eur(cash)}</b></p><p>Kassen-Ist: <b>${eur(actual)}</b></p><p>Differenz: <b>${eur(actual - cash)}</b></p>
    <p>Karte: <b>${eur(state.sales.filter(s => s.pay === 'Karte').reduce((a, s) => a + Number(s.total || 0), 0))}</b></p>
    <p>Offen: <b>${eur(state.sales.filter(s => s.pay === 'Offen').reduce((a, s) => a + Number(s.total || 0), 0))}</b></p>`;
}

function render() {
  dash();
  renderArticles();
  renderSizes();
  preview();
  tables();
  selects();
  report();
  $('articleList').innerHTML = state.articles.map(a => `<p><span class="pill" style="background:${safeColor(a.color)}">${escapeHtml(a.name)}</span> ${eur(a.price)} · Bestand ${totalStock(a)}</p>`).join('');
}

document.querySelectorAll('.tabs button').forEach(button => {
  button.onclick = () => {
    document.querySelectorAll('.tabs button,.view').forEach(x => x.classList.remove('active'));
    button.classList.add('active');
    $(button.dataset.view).classList.add('active');
  };
});

$('qty').oninput = preview;
$('cashActual').oninput = report;
document.querySelectorAll('[data-pay]').forEach(button => {
  button.onclick = () => {
    selectedPay = button.dataset.pay;
    document.querySelectorAll('[data-pay]').forEach(x => x.classList.remove('selected'));
    button.classList.add('selected');
  };
});

$('bookSale').onclick = () => {
  const article = art();
  const qty = Number($('qty').value);
  if (!article || !(selectedSize in article.stock) || !Number.isInteger(qty) || qty < 1) {
    alert('Bitte Artikel, Größe und eine positive ganze Menge prüfen.');
    return;
  }
  if (Number(article.stock[selectedSize] || 0) < qty) {
    alert('Bestand reicht nicht aus.');
    return;
  }
  article.stock[selectedSize] = Number(article.stock[selectedSize] || 0) - qty;
  state.sales.push({
    id: uuid(), date: $('saleDate').value || today(), name: article.name, articleId: article.id,
    color: article.color, size: selectedSize, qty, price: article.price, total: article.price * qty,
    pay: selectedPay, customer: $('customer').value.trim(), note: $('note').value.trim()
  });
  $('customer').value = '';
  $('note').value = '';
  $('qty').value = 1;
  save();
  render();
};

$('stockArticle').onchange = selects;
$('addStock').onclick = () => {
  const article = state.articles.find(x => x.id === $('stockArticle').value);
  const size = $('stockSize').value;
  const qty = Number($('stockQty').value);
  if (!article || !(size in article.stock) || !Number.isInteger(qty) || qty < 1) {
    alert('Bitte Artikel, Größe und eine positive ganze Menge prüfen.');
    return;
  }
  article.stock[size] = Number(article.stock[size] || 0) + qty;
  state.moves.push({
    id: uuid(), timestamp: new Date().toLocaleString('de-DE'), date: today(), name: article.name,
    articleId: article.id, size, oldQty: Number(article.stock[size] || 0) - qty,
    newQty: Number(article.stock[size] || 0), diff: qty, qty, reason: 'Wareneingang', type: 'Wareneingang'
  });
  save();
  render();
};

$('newArticle').onclick = () => {
  const name = $('newName').value.trim();
  const price = Number($('newPrice').value);
  const stock = {};
  try {
    const parts = $('newSizes').value.split(',').map(p => p.trim()).filter(Boolean);
    if (!parts.length) throw new Error();
    parts.forEach(part => {
      const [size, rawQty] = part.split(':').map(x => x?.trim());
      const qty = Number(rawQty);
      if (!size || !Number.isInteger(qty) || qty < 0) throw new Error();
      stock[size] = qty;
    });
  } catch {
    alert('Größenformat prüfen: XS:5, S:10. Mengen müssen ganze Zahlen ab 0 sein.');
    return;
  }
  if (!name || !Number.isFinite(price) || price < 0) {
    alert('Name und Preis prüfen.');
    return;
  }
  if (state.articles.some(a => a.name.toLocaleLowerCase('de') === name.toLocaleLowerCase('de'))) {
    alert('Ein Artikel mit diesem Namen existiert bereits.');
    return;
  }
  state.articles.push({ id: uuid(), name, price, color: safeColor($('newColor').value), stock });
  $('newName').value = '';
  $('newPrice').value = '';
  $('newSizes').value = '';
  save();
  render();
};

$('exportCsv').onclick = () => {
  const rows = [
    ['Datum', 'Artikel', 'Größe', 'Menge', 'Einzelpreis', 'Summe', 'Zahlung', 'Käufer', 'Bemerkung'],
    ...state.sales.map(s => [s.date, s.name, s.size, s.qty, s.price, s.total, s.pay, s.customer || '', s.note || ''])
  ];
  const csv = '\uFEFF' + rows.map(row => row.map(value => `"${String(value ?? '').replaceAll('"', '""')}"`).join(';')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'turnierkasse.csv';
  link.click();
  URL.revokeObjectURL(url);
};

$('printReport').onclick = () => print();
$('reset').onclick = () => {
  if (confirm('Wirklich alles zurücksetzen?')) {
    localStorage.removeItem(KEY);
    state = defaultState();
    selectedArticle = state.articles[0]?.id || '';
    selectedSize = Object.keys(state.articles[0]?.stock || {})[0] || '';
    selectedPay = 'Bar';
    $('saleDate').value = today();
    save();
    render();
  }
};

$('editArticle').onchange = () => fillEditSizes();
$('editSize').onchange = updateEditPreview;
$('editQty').oninput = updateEditPreview;
$('cancelEdit').onclick = closeEdit;
$('saveEdit').onclick = saveEditedSale;
$('editModal').onclick = event => { if (event.target === $('editModal')) closeEdit(); };

$('stockEditNew').oninput = updateStockEditPreview;
$('stockEditReason').onchange = () => {
  $('stockEditCustomReasonLabel').classList.toggle('hidden', $('stockEditReason').value !== 'Sonstiges');
};
$('cancelStockEdit').onclick = closeStockEdit;
$('saveStockEdit').onclick = saveStockEdit;
$('stockEditModal').onclick = event => { if (event.target === $('stockEditModal')) closeStockEdit(); };

document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  if ($('stockEditModal').classList.contains('open')) closeStockEdit();
  else if ($('editModal').classList.contains('open')) closeEdit();
});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(error => console.warn('Service Worker konnte nicht registriert werden.', error));
}

render();

