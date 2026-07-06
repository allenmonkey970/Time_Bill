import { getState, subscribe, updateSettings, exportData, importData, clearAllData } from '../state.js';
import { escapeHTML, readFileAsDataURL, downloadBlob, todayISO } from '../utils.js';

export function mount(root) {
  root.addEventListener('submit', onSubmit);
  root.addEventListener('click', (e) => onClick(e, root));
  root.addEventListener('change', (e) => onChange(e, root));
  subscribe(() => render(root));
  render(root);
}

function render(root) {
  const s = getState().settings;
  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1>Settings</h1>
        <p>Your business profile appears on every invoice you generate.</p>
      </div>
    </div>

    <div class="card">
      <h2>Business profile</h2>
      <form id="settings-form">
        <div class="form-grid">
          <div class="field" style="grid-column: 1 / -1;">
            <label for="s-name">Business / your name</label>
            <input id="s-name" name="businessName" value="${escapeHTML(s.businessName)}" required />
          </div>
          <div class="field">
            <label for="s-email">Email</label>
            <input id="s-email" name="email" type="email" value="${escapeHTML(s.email)}" />
          </div>
          <div class="field">
            <label for="s-phone">Phone</label>
            <input id="s-phone" name="phone" value="${escapeHTML(s.phone)}" />
          </div>
          <div class="field" style="grid-column: 1 / -1;">
            <label for="s-address">Address</label>
            <textarea id="s-address" name="address">${escapeHTML(s.address)}</textarea>
          </div>
          <div class="field">
            <label for="s-currency">Currency symbol</label>
            <input id="s-currency" name="currencySymbol" value="${escapeHTML(s.currencySymbol)}" maxlength="3" />
          </div>
          <div class="field">
            <label for="s-rate">Default hourly rate</label>
            <input id="s-rate" name="defaultRate" type="number" step="0.01" min="0" value="${s.defaultRate}" />
          </div>
          <div class="field">
            <label for="s-prefix">Invoice number prefix</label>
            <input id="s-prefix" name="invoicePrefix" value="${escapeHTML(s.invoicePrefix)}" />
          </div>
          <div class="field">
            <label for="s-next">Next invoice number</label>
            <input id="s-next" name="nextInvoiceNumber" type="number" min="1" value="${s.nextInvoiceNumber}" />
          </div>
          <div class="field">
            <label for="s-terms">Default payment terms (days)</label>
            <input id="s-terms" name="paymentTermsDays" type="number" min="0" value="${s.paymentTermsDays}" />
          </div>
          <div class="field" style="grid-column: 1 / -1;">
            <label for="s-footer">Invoice footer note</label>
            <textarea id="s-footer" name="footerNote">${escapeHTML(s.footerNote)}</textarea>
          </div>
          <div class="field" style="grid-column: 1 / -1;">
            <label for="s-logo">Logo (optional, shown on invoices)</label>
            <input id="s-logo" name="logo" type="file" accept="image/*" />
            ${s.logo ? `<div style="margin-top:8px;"><img src="${s.logo}" alt="Logo preview" style="max-height:50px;max-width:180px;" /> <button type="button" class="btn btn-sm" id="remove-logo-btn">Remove</button></div>` : ''}
          </div>
        </div>
        <div class="form-actions">
          <button type="submit" class="btn btn-primary">Save settings</button>
        </div>
      </form>
    </div>

    <div class="card">
      <h2>Your data</h2>
      <p style="color:var(--text-muted); font-size:13px; margin-bottom:14px;">
        TimeBill stores everything locally in this browser. Export a backup regularly, especially before clearing browser data.
      </p>
      <div class="entity-actions">
        <button class="btn" id="export-data-btn" type="button">Download backup (JSON)</button>
        <button class="btn" id="import-data-btn" type="button">Restore from backup</button>
        <input type="file" id="import-file-input" accept="application/json" class="hidden" />
        <button class="btn btn-danger" id="clear-data-btn" type="button">Clear all data</button>
      </div>
    </div>
  `;
}

function onSubmit(e) {
  if (e.target.id !== 'settings-form') return;
  e.preventDefault();
  const data = new FormData(e.target);
  updateSettings({
    businessName: data.get('businessName').trim(),
    email: data.get('email').trim(),
    phone: data.get('phone').trim(),
    address: data.get('address').trim(),
    currencySymbol: data.get('currencySymbol').trim() || '$',
    defaultRate: parseFloat(data.get('defaultRate')) || 0,
    invoicePrefix: data.get('invoicePrefix').trim(),
    nextInvoiceNumber: parseInt(data.get('nextInvoiceNumber'), 10) || 1,
    paymentTermsDays: parseInt(data.get('paymentTermsDays'), 10) || 0,
    footerNote: data.get('footerNote').trim(),
  });
}

async function onChange(e, root) {
  if (e.target.id === 's-logo' && e.target.files[0]) {
    const dataUrl = await readFileAsDataURL(e.target.files[0]);
    updateSettings({ logo: dataUrl });
  }
  if (e.target.id === 'import-file-input' && e.target.files[0]) {
    const file = e.target.files[0];
    const text = await file.text();
    try {
      importData(text);
      alert('Backup restored successfully.');
    } catch (err) {
      alert('That file could not be read as a TimeBill backup.');
    }
    e.target.value = '';
  }
}

function onClick(e, root) {
  if (e.target.closest('#remove-logo-btn')) {
    updateSettings({ logo: null });
    return;
  }
  if (e.target.closest('#export-data-btn')) {
    downloadBlob(`timebill-backup-${todayISO()}.json`, exportData(), 'application/json');
    return;
  }
  if (e.target.closest('#import-data-btn')) {
    if (confirm('Restoring a backup will replace all current data. Continue?')) {
      root.querySelector('#import-file-input').click();
    }
    return;
  }
  if (e.target.closest('#clear-data-btn')) {
    if (confirm('This will permanently delete all clients, entries, invoices and settings. Continue?')) {
      clearAllData();
    }
  }
}
