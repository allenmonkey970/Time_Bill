import { getState, subscribe, addClient, updateClient, deleteClient, unbilledEntriesForClient, entryAmount } from '../state.js';
import { escapeHTML, money, hoursFmt } from '../utils.js';
import { openModal, closeModal } from '../modal.js';

export function mount(root) {
  root.addEventListener('click', (e) => onClick(e, root));
  subscribe(() => render(root));
  render(root);
}

function render(root) {
  const state = getState();
  const symbol = state.settings.currencySymbol;

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1>Clients</h1>
        <p>Keep client contact details and billing rates in one place.</p>
      </div>
      <button class="btn btn-primary" id="add-client-btn" type="button">+ Add client</button>
    </div>

    <div class="card">
      ${
        state.clients.length === 0
          ? `<div class="empty-state"><div class="empty-icon">👥</div><p><strong>No clients yet</strong></p><p>Add a client to start tracking billable hours against them.</p></div>`
          : `<div class="entity-list">
              ${state.clients
                .map((c) => {
                  const unbilled = unbilledEntriesForClient(c.id);
                  const unbilledHours = unbilled.reduce((a, e) => a + e.hours, 0);
                  const unbilledAmount = unbilled.reduce((a, e) => a + entryAmount(e), 0);
                  return `<div class="entity-row">
                    <div class="entity-main">
                      <strong>${escapeHTML(c.name || 'Unnamed client')}</strong>
                      <span>${escapeHTML(c.email || '')}${c.email && c.phone ? ' · ' : ''}${escapeHTML(c.phone || '')}</span>
                      <span>${money(c.rate, symbol)}/hr${unbilled.length ? ` · ${hoursFmt(unbilledHours)}h unbilled (${money(unbilledAmount, symbol)})` : ' · fully invoiced'}</span>
                    </div>
                    <div class="entity-actions">
                      <button class="btn btn-sm" data-action="edit" data-id="${c.id}" type="button">Edit</button>
                      <button class="btn btn-sm btn-danger" data-action="delete" data-id="${c.id}" type="button">Delete</button>
                    </div>
                  </div>`;
                })
                .join('')}
            </div>`
      }
    </div>
  `;
}

function clientFormHTML(client) {
  const c = client || { name: '', email: '', phone: '', address: '', rate: getState().settings.defaultRate };
  return `
    <h2>${client ? 'Edit client' : 'Add client'}</h2>
    <form id="client-form">
      <div class="form-grid">
        <div class="field" style="grid-column: 1 / -1;">
          <label for="c-name">Client name</label>
          <input id="c-name" name="name" value="${escapeHTML(c.name)}" placeholder="Acme Inc." required />
        </div>
        <div class="field">
          <label for="c-email">Email</label>
          <input id="c-email" name="email" type="email" value="${escapeHTML(c.email)}" placeholder="billing@acme.com" />
        </div>
        <div class="field">
          <label for="c-phone">Phone</label>
          <input id="c-phone" name="phone" value="${escapeHTML(c.phone)}" placeholder="(555) 555-1234" />
        </div>
        <div class="field" style="grid-column: 1 / -1;">
          <label for="c-address">Billing address</label>
          <textarea id="c-address" name="address" placeholder="300 Main St, Suite 1, City, ST 00000">${escapeHTML(c.address)}</textarea>
        </div>
        <div class="field">
          <label for="c-rate">Hourly rate</label>
          <input id="c-rate" name="rate" type="number" step="0.01" min="0" value="${c.rate}" required />
        </div>
      </div>
      <div class="form-actions">
        <button type="button" class="btn" data-action="cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">${client ? 'Save changes' : 'Add client'}</button>
      </div>
    </form>
  `;
}

function openClientForm(client) {
  openModal(clientFormHTML(client));
  const form = document.getElementById('client-form');
  form.querySelector('[data-action="cancel"]').addEventListener('click', () => closeModal());
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const payload = {
      name: data.get('name').trim(),
      email: data.get('email').trim(),
      phone: data.get('phone').trim(),
      address: data.get('address').trim(),
      rate: parseFloat(data.get('rate')) || 0,
    };
    if (client) {
      updateClient(client.id, payload);
    } else {
      addClient(payload);
    }
    closeModal();
  });
}

function onClick(e, root) {
  if (e.target.closest('#add-client-btn')) {
    openClientForm(null);
    return;
  }
  const editBtn = e.target.closest('[data-action="edit"]');
  if (editBtn) {
    const client = getState().clients.find((c) => c.id === editBtn.dataset.id);
    if (client) openClientForm(client);
    return;
  }
  const delBtn = e.target.closest('[data-action="delete"]');
  if (delBtn) {
    if (confirm('Delete this client? Their time entries will also be removed.')) {
      deleteClient(delBtn.dataset.id);
    }
  }
}
