import { getState, subscribe, getClient, addEntry, updateEntry, deleteEntry, entryAmount } from '../state.js';
import { escapeHTML, money, hoursFmt, formatDate, todayISO, toCSV, downloadBlob, round2 } from '../utils.js';
import { openModal, closeModal } from '../modal.js';
import { startInvoiceDraft } from './invoices.js';
import { goToView } from '../router.js';

let rootEl = null;
let filters = { clientId: '', status: 'all', from: '', to: '' };
let selectedClientId = null;
let selected = new Set();

export function mount(root) {
  rootEl = root;
  root.addEventListener('click', onClick);
  root.addEventListener('change', onChange);
  root.addEventListener('focusout', onFocusOut);
  subscribe(() => render());
  render();
}

function matchesFilters(e) {
  if (filters.clientId && e.clientId !== filters.clientId) return false;
  if (filters.status === 'unbilled' && e.invoiceId) return false;
  if (filters.status === 'invoiced' && !e.invoiceId) return false;
  if (filters.from && e.date < filters.from) return false;
  if (filters.to && e.date > filters.to) return false;
  return true;
}

function render() {
  if (!rootEl) return;
  const state = getState();
  const symbol = state.settings.currencySymbol;
  const entries = state.entries.slice().filter(matchesFilters).sort((a, b) => b.date.localeCompare(a.date));

  // drop stale selections (deleted / invoiced / filtered out entries)
  for (const id of [...selected]) {
    if (!entries.some((e) => e.id === id && !e.invoiceId)) selected.delete(id);
  }
  if (selected.size === 0) selectedClientId = null;

  const selectedEntries = entries.filter((e) => selected.has(e.id));
  const selectedTotal = selectedEntries.reduce((s, e) => s + entryAmount(e), 0);

  rootEl.innerHTML = `
    <div class="page-header">
      <div>
        <h1>Time Entries</h1>
        <p>Review, edit, and bill your logged hours.</p>
      </div>
      <button class="btn btn-primary" id="add-entry-btn" type="button">+ Add entry</button>
    </div>

    <div class="card">
      <div class="toolbar">
        <div class="toolbar-filters">
          <select id="f-client">
            <option value="">All clients</option>
            ${state.clients.map((c) => `<option value="${c.id}" ${filters.clientId === c.id ? 'selected' : ''}>${escapeHTML(c.name)}</option>`).join('')}
          </select>
          <select id="f-status">
            <option value="all" ${filters.status === 'all' ? 'selected' : ''}>All statuses</option>
            <option value="unbilled" ${filters.status === 'unbilled' ? 'selected' : ''}>Unbilled</option>
            <option value="invoiced" ${filters.status === 'invoiced' ? 'selected' : ''}>Invoiced</option>
          </select>
          <input type="date" id="f-from" value="${filters.from}" title="From date" />
          <input type="date" id="f-to" value="${filters.to}" title="To date" />
        </div>
        <button class="btn btn-sm" id="export-csv-btn" type="button">Export CSV</button>
      </div>
    </div>

    ${
      selected.size > 0
        ? `<div class="card" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
            <div><strong>${selected.size}</strong> entr${selected.size === 1 ? 'y' : 'ies'} selected · ${money(selectedTotal, symbol)}</div>
            <div class="entity-actions">
              <button class="btn btn-sm" id="clear-selection-btn" type="button">Clear</button>
              <button class="btn btn-sm btn-primary" id="create-invoice-btn" type="button">Create invoice</button>
            </div>
          </div>`
        : ''
    }

    <div class="card">
      ${
        entries.length === 0
          ? `<div class="empty-state"><div class="empty-icon">📋</div><p><strong>No entries match these filters</strong></p><p>Try widening your filters or add a new entry.</p></div>`
          : `<div class="table-wrap"><table class="data-table"><thead><tr>
              <th class="center"></th><th>Date</th><th>Client</th><th>Description</th><th class="num">Hours</th><th class="num">Rate</th><th class="num">Amount</th><th class="center">Status</th><th></th>
            </tr></thead><tbody>
              ${entries
                .map((e) => {
                  const client = e.clientId ? getClient(e.clientId) : null;
                  const billed = !!e.invoiceId;
                  const checkDisabled = billed || (selectedClientId && e.clientId !== selectedClientId && !selected.has(e.id));
                  return `<tr>
                    <td data-label="" class="center">
                      <input type="checkbox" data-action="toggle-select" data-id="${e.id}" data-client="${e.clientId || ''}"
                        ${selected.has(e.id) ? 'checked' : ''} ${checkDisabled ? 'disabled' : ''} />
                    </td>
                    <td data-label="Date">${formatDate(e.date)}</td>
                    <td data-label="Client">${escapeHTML(client ? client.name : '—')}</td>
                    <td data-label="Description">${
                      billed
                        ? escapeHTML(e.description || '—')
                        : `<div class="editable" contenteditable="true" data-field="description" data-id="${e.id}">${escapeHTML(e.description)}</div>`
                    }</td>
                    <td data-label="Hours" class="num">${
                      billed
                        ? hoursFmt(e.hours)
                        : `<div class="editable" contenteditable="true" data-field="hours" data-id="${e.id}">${hoursFmt(e.hours)}</div>`
                    }</td>
                    <td data-label="Rate" class="num">${
                      billed
                        ? money(e.rate, symbol)
                        : `<div class="editable" contenteditable="true" data-field="rate" data-id="${e.id}">${e.rate}</div>`
                    }</td>
                    <td data-label="Amount" class="num">${money(entryAmount(e), symbol)}</td>
                    <td data-label="Status" class="center"><span class="badge ${billed ? 'badge-invoiced' : 'badge-unbilled'}">${billed ? 'Invoiced' : 'Unbilled'}</span></td>
                    <td data-label="">${billed ? '' : `<button class="btn btn-sm btn-danger" data-action="delete-entry" data-id="${e.id}" type="button">Delete</button>`}</td>
                  </tr>`;
                })
                .join('')}
            </tbody></table></div>`
      }
    </div>
  `;
}

function entryFormHTML() {
  const state = getState();
  return `
    <h2>Add time entry</h2>
    <form id="entry-form">
      <div class="form-grid">
        <div class="field">
          <label for="e-date">Date</label>
          <input id="e-date" name="date" type="date" value="${todayISO()}" required />
        </div>
        <div class="field">
          <label for="e-client">Client</label>
          <select id="e-client" name="clientId">
            <option value="">No client</option>
            ${state.clients.map((c) => `<option value="${c.id}">${escapeHTML(c.name)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="e-hours">Hours</label>
          <input id="e-hours" name="hours" type="number" step="0.25" min="0" placeholder="1.5" required />
        </div>
        <div class="field" style="grid-column: 1 / -1;">
          <label for="e-desc">Description</label>
          <input id="e-desc" name="description" placeholder="What did you work on?" />
        </div>
      </div>
      <div class="form-actions">
        <button type="button" class="btn" data-action="cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">Add entry</button>
      </div>
    </form>
  `;
}

function openEntryForm() {
  openModal(entryFormHTML());
  const form = document.getElementById('entry-form');
  form.querySelector('[data-action="cancel"]').addEventListener('click', () => closeModal());
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const hours = parseFloat(data.get('hours'));
    if (!hours || hours <= 0) return;
    addEntry({
      date: data.get('date') || todayISO(),
      clientId: data.get('clientId') || null,
      description: data.get('description') || '',
      hours,
    });
    closeModal();
  });
}

function exportCSV() {
  const state = getState();
  const entries = state.entries.slice().filter(matchesFilters).sort((a, b) => a.date.localeCompare(b.date));
  const rows = [['Date', 'Client', 'Description', 'Hours', 'Rate', 'Amount', 'Status']];
  entries.forEach((e) => {
    const client = e.clientId ? getClient(e.clientId) : null;
    rows.push([e.date, client ? client.name : '', e.description, e.hours, e.rate, entryAmount(e), e.invoiceId ? 'Invoiced' : 'Unbilled']);
  });
  downloadBlob('time-entries.csv', toCSV(rows), 'text/csv');
}

function onClick(e) {
  if (e.target.closest('#add-entry-btn')) {
    openEntryForm();
    return;
  }
  if (e.target.closest('#export-csv-btn')) {
    exportCSV();
    return;
  }
  if (e.target.closest('#clear-selection-btn')) {
    selected.clear();
    selectedClientId = null;
    render();
    return;
  }
  if (e.target.closest('#create-invoice-btn')) {
    if (selected.size === 0) return;
    startInvoiceDraft(selectedClientId, [...selected]);
    selected.clear();
    selectedClientId = null;
    goToView('invoices');
    return;
  }
  const delBtn = e.target.closest('[data-action="delete-entry"]');
  if (delBtn) {
    if (confirm('Delete this time entry?')) {
      deleteEntry(delBtn.dataset.id);
    }
  }
}

function onChange(e) {
  if (e.target.id === 'f-client') {
    filters.clientId = e.target.value;
    render();
  } else if (e.target.id === 'f-status') {
    filters.status = e.target.value;
    render();
  } else if (e.target.id === 'f-from') {
    filters.from = e.target.value;
    render();
  } else if (e.target.id === 'f-to') {
    filters.to = e.target.value;
    render();
  } else if (e.target.matches('[data-action="toggle-select"]')) {
    const id = e.target.dataset.id;
    const clientId = e.target.dataset.client || null;
    if (e.target.checked) {
      selected.add(id);
      selectedClientId = clientId;
    } else {
      selected.delete(id);
    }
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
