import {
  getState,
  subscribe,
  startTimer,
  stopTimer,
  addEntry,
  deleteEntry,
  getClient,
  entryAmount,
} from '../state.js';
import {
  formatElapsed,
  formatDate,
  todayISO,
  startOfWeekISO,
  money,
  escapeHTML,
  hoursFmt,
} from '../utils.js';
import { goToView } from '../router.js';

export function mount(root) {
  root.addEventListener('submit', (e) => onSubmit(e, root));
  root.addEventListener('click', (e) => onClick(e, root));
  subscribe(() => render(root));
  render(root);
  setInterval(() => tick(root), 1000);
}

function tick(root) {
  const state = getState();
  const el = root.querySelector('#timer-display');
  if (!el || !state.activeTimer) return;
  el.textContent = formatElapsed(Date.now() - state.activeTimer.startedAt);
}

function clientOptions(state, selectedId) {
  if (state.clients.length === 0) {
    return '<option value="">No clients yet</option>';
  }
  return (
    '<option value="">No client</option>' +
    state.clients
      .map((c) => `<option value="${c.id}" ${c.id === selectedId ? 'selected' : ''}>${escapeHTML(c.name)}</option>`)
      .join('')
  );
}

function render(root) {
  const state = getState();
  const symbol = state.settings.currencySymbol;
  const timer = state.activeTimer;
  const today = todayISO();
  const weekStart = startOfWeekISO();

  const todayHours = sum(state.entries.filter((e) => e.date === today).map((e) => e.hours));
  const weekHours = sum(state.entries.filter((e) => e.date >= weekStart).map((e) => e.hours));
  const unbilled = state.entries.filter((e) => !e.invoiceId);
  const unbilledHours = sum(unbilled.map((e) => e.hours));
  const unbilledAmount = sum(unbilled.map((e) => entryAmount(e)));

  const recent = state.entries
    .slice()
    .sort((a, b) => (b.date + (b.end || '')).localeCompare(a.date + (a.end || '')))
    .slice(0, 5);

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1>Dashboard</h1>
        <p>Clock in, track today's work, and keep an eye on what's unbilled.</p>
      </div>
    </div>

    <div class="card clock-card">
      ${
        timer
          ? `<div class="timer-running-label">● Timer running${timer.clientId ? ' — ' + escapeHTML(getClient(timer.clientId)?.name || '') : ''}</div>`
          : `<div class="timer-running-label" style="color:var(--text-faint)">Not clocked in</div>`
      }
      <div id="timer-display" class="timer-display ${timer ? '' : 'idle'}">${timer ? formatElapsed(Date.now() - timer.startedAt) : '00:00:00'}</div>

      <form id="clock-form" class="clock-form">
        <div class="field">
          <label for="clock-client">Client</label>
          <select id="clock-client" name="clientId" ${timer ? 'disabled' : ''}>
            ${clientOptions(state, timer ? timer.clientId : '')}
          </select>
        </div>
        <div class="field">
          <label for="clock-desc">What are you working on?</label>
          <input id="clock-desc" name="description" placeholder="e.g. Homepage redesign" value="${escapeHTML(timer ? timer.description : '')}" />
        </div>
      </form>

      <button id="clock-toggle-btn" type="button" class="clock-btn ${timer ? 'stop' : 'start'}">
        ${timer ? '■ Clock Out' : '▶ Clock In'}
      </button>
    </div>

    <div class="stat-grid">
      <div class="stat-card">
        <div class="stat-label">Today</div>
        <div class="stat-value">${hoursFmt(todayHours)}h</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">This week</div>
        <div class="stat-value">${hoursFmt(weekHours)}h</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Unbilled hours</div>
        <div class="stat-value">${hoursFmt(unbilledHours)}h</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Unbilled amount</div>
        <div class="stat-value">${money(unbilledAmount, symbol)}</div>
        <div class="stat-sub">${unbilled.length} ${unbilled.length === 1 ? 'entry' : 'entries'} ready to invoice</div>
      </div>
    </div>

    <div class="card">
      <h2>Log a manual entry</h2>
      <form id="manual-form" class="form-grid">
        <div class="field">
          <label for="m-date">Date</label>
          <input id="m-date" name="date" type="date" value="${today}" required />
        </div>
        <div class="field">
          <label for="m-client">Client</label>
          <select id="m-client" name="clientId">${clientOptions(state, '')}</select>
        </div>
        <div class="field">
          <label for="m-hours">Hours</label>
          <input id="m-hours" name="hours" type="number" step="0.25" min="0" placeholder="1.5" required />
        </div>
        <div class="field" style="grid-column: 1 / -1;">
          <label for="m-desc">Description</label>
          <input id="m-desc" name="description" placeholder="What did you work on?" />
        </div>
        <div class="form-actions" style="grid-column: 1 / -1; margin-top: 0;">
          <button type="submit" class="btn btn-primary">Add entry</button>
        </div>
      </form>
    </div>

    <div class="card">
      <div class="card-header">
        <h2>Recent activity</h2>
        <button class="link-btn" id="view-all-entries" type="button">View all →</button>
      </div>
      ${
        recent.length === 0
          ? emptyState('No time logged yet', 'Clock in above or add a manual entry to get started.')
          : `<div class="table-wrap"><table class="data-table"><thead><tr>
              <th>Date</th><th>Client</th><th>Description</th><th class="num">Hours</th><th class="num">Amount</th><th></th>
            </tr></thead><tbody>
              ${recent
                .map((e) => {
                  const client = e.clientId ? getClient(e.clientId) : null;
                  return `<tr>
                    <td data-label="Date">${formatDate(e.date)}</td>
                    <td data-label="Client">${escapeHTML(client ? client.name : '—')}</td>
                    <td data-label="Description">${escapeHTML(e.description || '—')}</td>
                    <td data-label="Hours" class="num">${hoursFmt(e.hours)}</td>
                    <td data-label="Amount" class="num">${money(entryAmount(e), symbol)}</td>
                    <td data-label=""><button class="btn btn-sm btn-danger" data-action="delete-entry" data-id="${e.id}" type="button">Delete</button></td>
                  </tr>`;
                })
                .join('')}
            </tbody></table></div>`
      }
    </div>
  `;
}

function sum(arr) {
  return arr.reduce((a, b) => a + (Number(b) || 0), 0);
}

function emptyState(title, sub) {
  return `<div class="empty-state"><div class="empty-icon">🕒</div><p><strong>${title}</strong></p><p>${sub}</p></div>`;
}

function onSubmit(e, root) {
  if (e.target.id === 'manual-form') {
    e.preventDefault();
    const form = e.target;
    const data = new FormData(form);
    const hours = parseFloat(data.get('hours'));
    if (!hours || hours <= 0) return;
    addEntry({
      date: data.get('date') || todayISO(),
      clientId: data.get('clientId') || null,
      description: data.get('description') || '',
      hours,
    });
    form.reset();
    root.querySelector('#m-date').value = todayISO();
  }
}

function onClick(e, root) {
  const toggleBtn = e.target.closest('#clock-toggle-btn');
  if (toggleBtn) {
    const state = getState();
    if (state.activeTimer) {
      const description = root.querySelector('#clock-desc')?.value ?? '';
      stopTimer({ description });
    } else {
      const clientId = root.querySelector('#clock-client')?.value || null;
      const description = root.querySelector('#clock-desc')?.value ?? '';
      startTimer({ clientId, description });
    }
    return;
  }

  const delBtn = e.target.closest('[data-action="delete-entry"]');
  if (delBtn) {
    if (confirm('Delete this time entry?')) {
      deleteEntry(delBtn.dataset.id);
    }
    return;
  }

  if (e.target.closest('#view-all-entries')) {
    goToView('entries');
  }
}
