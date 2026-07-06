import {
  getState,
  subscribe,
  getClient,
  unbilledEntriesForClient,
  entryAmount,
  updateEntry,
  createInvoice,
  updateInvoice,
  deleteInvoice,
  getInvoice,
  nextInvoiceNumber,
} from '../state.js';
import { escapeHTML, money, hoursFmt, formatDate, formatDateShort, todayISO, toCSV, downloadBlob, round2 } from '../utils.js';
import { openModal, closeModal } from '../modal.js';

let rootEl = null;
let mode = 'list'; // 'list' | 'draft'
let draft = null; // { clientId, entryIds: Set, date, dueDate, notes, number }
let previewInvoiceId = null;
let overlayInitialized = false;

export function mount(root) {
  rootEl = root;
  root.addEventListener('click', onClick);
  root.addEventListener('change', onChange);
  root.addEventListener('focusout', onFocusOut);
  subscribe(() => render());
  initOverlay();
  render();
}

export function startInvoiceDraft(clientId, entryIds) {
  const state = getState();
  const ids = entryIds && entryIds.length ? entryIds : unbilledEntriesForClient(clientId).map((e) => e.id);
  const due = new Date();
  due.setDate(due.getDate() + (state.settings.paymentTermsDays || 0));
  draft = {
    clientId,
    entryIds: new Set(ids),
    date: todayISO(),
    dueDate: due.toISOString().slice(0, 10),
    notes: '',
    number: nextInvoiceNumber(),
  };
  mode = 'draft';
  render();
}

function render() {
  if (!rootEl) return;
  rootEl.innerHTML = mode === 'draft' ? draftHTML() : listHTML();
}

// ---------- List view ----------

function listHTML() {
  const state = getState();
  const symbol = state.settings.currencySymbol;
  const invoices = state.invoices.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return `
    <div class="page-header">
      <div>
        <h1>Invoices</h1>
        <p>Turn unbilled hours into a client-ready invoice.</p>
      </div>
      <button class="btn btn-primary" id="new-invoice-btn" type="button">+ New invoice</button>
    </div>

    <div class="card">
      ${
        invoices.length === 0
          ? `<div class="empty-state"><div class="empty-icon">🧾</div><p><strong>No invoices yet</strong></p><p>Create one from your unbilled time entries.</p></div>`
          : `<div class="table-wrap"><table class="data-table"><thead><tr>
              <th>Number</th><th>Client</th><th>Date</th><th class="num">Total</th><th class="center">Status</th><th></th>
            </tr></thead><tbody>
              ${invoices
                .map((inv) => `
                  <tr>
                    <td data-label="Number">${escapeHTML(inv.number)}</td>
                    <td data-label="Client">${escapeHTML(inv.clientSnapshot?.name || '—')}</td>
                    <td data-label="Date">${formatDate(inv.date)}</td>
                    <td data-label="Total" class="num">${money(inv.total, symbol)}</td>
                    <td data-label="Status" class="center"><span class="badge ${inv.status === 'paid' ? 'badge-paid' : 'badge-unpaid'}">${inv.status === 'paid' ? 'Paid' : 'Unpaid'}</span></td>
                    <td data-label="">
                      <div class="entity-actions">
                        <button class="btn btn-sm" data-action="view-invoice" data-id="${inv.id}" type="button">View</button>
                        <button class="btn btn-sm btn-danger" data-action="delete-invoice" data-id="${inv.id}" type="button">Delete</button>
                      </div>
                    </td>
                  </tr>
                `)
                .join('')}
            </tbody></table></div>`
      }
    </div>
  `;
}

// ---------- New invoice draft ----------

function draftHTML() {
  const state = getState();
  const symbol = state.settings.currencySymbol;
  const client = getClient(draft.clientId);
  const entries = unbilledEntriesForClient(draft.clientId).sort((a, b) => a.date.localeCompare(b.date));
  const subtotal = entries.filter((e) => draft.entryIds.has(e.id)).reduce((s, e) => s + entryAmount(e), 0);

  return `
    <div class="page-header">
      <div>
        <h1>New invoice — ${escapeHTML(client ? client.name : 'Client')}</h1>
        <p>Pick the entries to bill, tweak them if needed, then generate.</p>
      </div>
      <button class="btn" id="cancel-draft-btn" type="button">Cancel</button>
    </div>

    <div class="card">
      <div class="form-grid">
        <div class="field">
          <label for="d-number">Invoice number</label>
          <input id="d-number" name="number" value="${escapeHTML(draft.number)}" />
        </div>
        <div class="field">
          <label for="d-date">Invoice date</label>
          <input id="d-date" name="date" type="date" value="${draft.date}" />
        </div>
        <div class="field">
          <label for="d-due">Due date</label>
          <input id="d-due" name="dueDate" type="date" value="${draft.dueDate}" />
        </div>
      </div>
      <div class="field" style="margin-top: 14px;">
        <label for="d-notes">Notes (optional, shown on invoice)</label>
        <textarea id="d-notes" name="notes" placeholder="Payment instructions, thank-you note, etc.">${escapeHTML(draft.notes)}</textarea>
      </div>
    </div>

    <div class="card">
      <h2>Entries to bill</h2>
      ${
        entries.length === 0
          ? `<div class="empty-state"><p>No unbilled entries for this client.</p></div>`
          : `<div class="table-wrap"><table class="data-table"><thead><tr>
              <th class="center"></th><th>Date</th><th>Description</th><th class="num">Hours</th><th class="num">Rate</th><th class="num">Amount</th>
            </tr></thead><tbody>
              ${entries
                .map((e) => {
                  const checked = draft.entryIds.has(e.id);
                  return `<tr>
                    <td data-label="" class="center"><input type="checkbox" data-action="toggle-line" data-id="${e.id}" ${checked ? 'checked' : ''} /></td>
                    <td data-label="Date">${formatDate(e.date)}</td>
                    <td data-label="Description"><div class="editable" contenteditable="true" data-field="description" data-id="${e.id}">${escapeHTML(e.description)}</div></td>
                    <td data-label="Hours" class="num"><div class="editable" contenteditable="true" data-field="hours" data-id="${e.id}">${hoursFmt(e.hours)}</div></td>
                    <td data-label="Rate" class="num"><div class="editable" contenteditable="true" data-field="rate" data-id="${e.id}">${e.rate}</div></td>
                    <td data-label="Amount" class="num">${money(entryAmount(e), symbol)}</td>
                  </tr>`;
                })
                .join('')}
            </tbody></table></div>
            <div class="inv-totals" style="margin-top: 16px;">
              <div class="row balance-due"><span>Subtotal</span><span>${money(subtotal, symbol)}</span></div>
            </div>`
      }
      <div class="form-actions">
        <button class="btn btn-primary" id="generate-invoice-btn" type="button" ${entries.filter((e) => draft.entryIds.has(e.id)).length === 0 ? 'disabled' : ''}>Generate invoice</button>
      </div>
    </div>
  `;
}

// ---------- Invoice sheet (preview + print) ----------

function invoiceSheetHTML(invoice) {
  const b = invoice.businessSnapshot || {};
  const c = invoice.clientSnapshot || {};
  const symbol = b.currencySymbol || '$';

  return `
    <div class="inv-header">
      <div>
        ${b.logo ? `<img class="inv-logo" src="${b.logo}" alt="Logo" />` : ''}
        <div class="inv-business-name">${escapeHTML(b.businessName || '')}</div>
        <div class="inv-contact">
          ${escapeHTML(b.address || '')}<br />
          ${escapeHTML(b.email || '')}${b.email && b.phone ? ' · ' : ''}${escapeHTML(b.phone || '')}
        </div>
      </div>
      <div>
        <div class="inv-title">INVOICE</div>
        <div class="inv-meta">
          <b>Date:</b> ${formatDateShort(invoice.date)}<br />
          ${invoice.dueDate ? `<b>Due:</b> ${formatDateShort(invoice.dueDate)}<br />` : ''}
          <b>Invoice No.</b> ${escapeHTML(invoice.number)}
        </div>
      </div>
    </div>

    <div class="inv-billto">
      <div class="label">BILL TO</div>
      <div><strong>${escapeHTML(c.name || '')}</strong></div>
      <div>${escapeHTML(c.address || '')}</div>
      ${c.email ? `<div>${escapeHTML(c.email)}</div>` : ''}
    </div>

    <table class="inv-table">
      <thead><tr><th>Description</th><th class="num">Hours</th><th class="num">Rate</th><th class="num">Total</th></tr></thead>
      <tbody>
        ${invoice.lineItems
          .map(
            (li) => `<tr>
              <td>${formatDateShort(li.date)} - ${escapeHTML(li.description)}</td>
              <td class="num">${hoursFmt(li.hours)}</td>
              <td class="num">${money(li.rate, symbol)}</td>
              <td class="num">${money(li.amount, symbol)}</td>
            </tr>`
          )
          .join('')}
      </tbody>
    </table>

    <div class="inv-totals">
      <div class="row"><span>Subtotal</span><span>${money(invoice.subtotal, symbol)}</span></div>
      <div class="row balance-due"><span>Balance Due</span><span>${money(invoice.total, symbol)}</span></div>
    </div>

    <div class="inv-footer">
      ${escapeHTML(b.footerNote || '')}
      ${invoice.notes ? `<div class="notes">${escapeHTML(invoice.notes)}</div>` : ''}
    </div>
  `;
}

function initOverlay() {
  if (overlayInitialized) return;
  overlayInitialized = true;
  const overlay = document.getElementById('invoice-overlay');
  document.getElementById('invoice-close-btn').addEventListener('click', () => {
    overlay.classList.add('hidden');
    previewInvoiceId = null;
  });
  document.getElementById('invoice-print-btn').addEventListener('click', () => window.print());
  document.getElementById('invoice-csv-btn').addEventListener('click', () => {
    const invoice = getInvoice(previewInvoiceId);
    if (!invoice) return;
    const rows = [['Date', 'Description', 'Hours', 'Rate', 'Amount']];
    invoice.lineItems.forEach((li) => rows.push([li.date, li.description, li.hours, li.rate, li.amount]));
    rows.push([]);
    rows.push(['', '', '', 'Subtotal', invoice.subtotal]);
    rows.push(['', '', '', 'Balance Due', invoice.total]);
    downloadBlob(`${invoice.number}.csv`, toCSV(rows), 'text/csv');
  });
  document.getElementById('invoice-mark-paid-btn').addEventListener('click', () => {
    const invoice = getInvoice(previewInvoiceId);
    if (!invoice) return;
    updateInvoice(invoice.id, { status: invoice.status === 'paid' ? 'unpaid' : 'paid' });
    openInvoicePreview(invoice.id);
  });
}

function openInvoicePreview(invoiceId) {
  const invoice = getInvoice(invoiceId);
  if (!invoice) return;
  previewInvoiceId = invoiceId;
  document.getElementById('invoice-sheet').innerHTML = invoiceSheetHTML(invoice);
  const paidBtn = document.getElementById('invoice-mark-paid-btn');
  paidBtn.textContent = invoice.status === 'paid' ? 'Mark unpaid' : 'Mark as paid';
  document.getElementById('invoice-overlay').classList.remove('hidden');
}

// ---------- Client picker for "New invoice" ----------

function openClientPicker() {
  const state = getState();
  if (state.clients.length === 0) {
    openModal(`<h2>Add a client first</h2><p>You need at least one client before creating an invoice.</p>
      <div class="form-actions"><button class="btn btn-primary" id="picker-ok" type="button">Got it</button></div>`);
    document.getElementById('picker-ok').addEventListener('click', () => closeModal());
    return;
  }
  const options = state.clients
    .map((c) => {
      const n = unbilledEntriesForClient(c.id).length;
      return `<option value="${c.id}">${escapeHTML(c.name)} (${n} unbilled ${n === 1 ? 'entry' : 'entries'})</option>`;
    })
    .join('');
  openModal(`
    <h2>New invoice</h2>
    <form id="picker-form">
      <div class="field">
        <label for="picker-client">Client</label>
        <select id="picker-client" name="clientId">${options}</select>
      </div>
      <div class="form-actions">
        <button type="button" class="btn" data-action="cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">Continue</button>
      </div>
    </form>
  `);
  const form = document.getElementById('picker-form');
  form.querySelector('[data-action="cancel"]').addEventListener('click', () => closeModal());
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const clientId = document.getElementById('picker-client').value;
    closeModal();
    startInvoiceDraft(clientId, []);
  });
}

// ---------- Event handlers ----------

function onClick(e) {
  if (e.target.closest('#new-invoice-btn')) {
    openClientPicker();
    return;
  }
  if (e.target.closest('#cancel-draft-btn')) {
    mode = 'list';
    draft = null;
    render();
    return;
  }
  const viewBtn = e.target.closest('[data-action="view-invoice"]');
  if (viewBtn) {
    openInvoicePreview(viewBtn.dataset.id);
    return;
  }
  const delBtn = e.target.closest('[data-action="delete-invoice"]');
  if (delBtn) {
    if (confirm('Delete this invoice? Its entries will become unbilled again.')) {
      deleteInvoice(delBtn.dataset.id);
    }
    return;
  }
  if (e.target.closest('#generate-invoice-btn')) {
    const numberInput = document.getElementById('d-number');
    const dateInput = document.getElementById('d-date');
    const dueInput = document.getElementById('d-due');
    const notesInput = document.getElementById('d-notes');
    const invoice = createInvoice({
      clientId: draft.clientId,
      entryIds: [...draft.entryIds],
      number: numberInput.value.trim() || undefined,
      date: dateInput.value || todayISO(),
      dueDate: dueInput.value || '',
      notes: notesInput.value.trim(),
    });
    mode = 'list';
    draft = null;
    render();
    openInvoicePreview(invoice.id);
  }
}

function onChange(e) {
  if (e.target.matches('[data-action="toggle-line"]')) {
    const id = e.target.dataset.id;
    if (e.target.checked) draft.entryIds.add(id);
    else draft.entryIds.delete(id);
    render();
  }
}

function onFocusOut(e) {
  const el = e.target;
  if (!el.matches('.editable')) return;
  const { field, id } = el.dataset;
  const raw = el.textContent.trim();
  if (field === 'description') {
    updateEntry(id, { description: raw });
  } else if (field === 'hours') {
    const val = parseFloat(raw);
    updateEntry(id, { hours: isNaN(val) ? 0 : val });
  } else if (field === 'rate') {
    const val = parseFloat(raw);
    updateEntry(id, { rate: isNaN(val) ? 0 : round2(val) });
  }
}
