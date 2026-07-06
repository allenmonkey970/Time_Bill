import { loadState, saveState, defaultState } from './storage.js';
import { generateId, round2, todayISO } from './utils.js';

let state = loadState();
const listeners = new Set();

function notify() {
  saveState(state);
  listeners.forEach((fn) => fn(state));
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getState() {
  return state;
}

// ---------- Settings ----------

export function updateSettings(patch) {
  state.settings = { ...state.settings, ...patch };
  notify();
}

// ---------- Clients ----------

export function addClient(client) {
  const c = {
    id: generateId(),
    name: '',
    email: '',
    phone: '',
    address: '',
    rate: state.settings.defaultRate,
    ...client,
  };
  state.clients.push(c);
  notify();
  return c;
}

export function updateClient(id, patch) {
  const c = state.clients.find((x) => x.id === id);
  if (!c) return;
  Object.assign(c, patch);
  notify();
}

export function deleteClient(id) {
  state.clients = state.clients.filter((x) => x.id !== id);
  state.entries = state.entries.filter((e) => e.clientId !== id);
  if (state.activeTimer && state.activeTimer.clientId === id) {
    state.activeTimer = null;
  }
  notify();
}

export function getClient(id) {
  return state.clients.find((x) => x.id === id) || null;
}

// ---------- Entries ----------

export function addEntry(entry) {
  const client = getClient(entry.clientId);
  const e = {
    id: generateId(),
    clientId: entry.clientId || null,
    date: entry.date || todayISO(),
    description: entry.description || '',
    hours: round2(entry.hours || 0),
    rate: entry.rate != null ? entry.rate : client ? client.rate : state.settings.defaultRate,
    start: entry.start || null,
    end: entry.end || null,
    invoiceId: null,
  };
  state.entries.push(e);
  notify();
  return e;
}

export function updateEntry(id, patch) {
  const e = state.entries.find((x) => x.id === id);
  if (!e) return;
  Object.assign(e, patch);
  if (patch.hours != null) e.hours = round2(patch.hours);
  notify();
}

export function deleteEntry(id) {
  state.entries = state.entries.filter((x) => x.id !== id);
  notify();
}

export function entryAmount(entry) {
  return round2((Number(entry.hours) || 0) * (Number(entry.rate) || 0));
}

// ---------- Timer ----------

export function startTimer({ clientId, description }) {
  state.activeTimer = {
    clientId: clientId || null,
    description: description || '',
    startedAt: Date.now(),
  };
  notify();
}

export function cancelTimer() {
  state.activeTimer = null;
  notify();
}

export function stopTimer({ description } = {}) {
  if (!state.activeTimer) return null;
  const { clientId, startedAt } = state.activeTimer;
  const endedAt = Date.now();
  const hours = round2((endedAt - startedAt) / 3_600_000);
  const startDate = new Date(startedAt);
  const entry = addEntry({
    clientId,
    date: startDate.toISOString().slice(0, 10),
    description: description != null ? description : state.activeTimer.description,
    hours,
    start: new Date(startedAt).toISOString(),
    end: new Date(endedAt).toISOString(),
  });
  state.activeTimer = null;
  notify();
  return entry;
}

// ---------- Invoices ----------

export function unbilledEntriesForClient(clientId) {
  return state.entries.filter((e) => e.clientId === clientId && !e.invoiceId);
}

export function nextInvoiceNumber() {
  const n = state.settings.nextInvoiceNumber || 1;
  return `${state.settings.invoicePrefix || ''}${String(n).padStart(4, '0')}`;
}

export function createInvoice({ clientId, entryIds, date, dueDate, notes, number }) {
  const client = getClient(clientId);
  const lineEntries = state.entries.filter((e) => entryIds.includes(e.id));
  const lineItems = lineEntries
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => ({
      description: e.description || '(no description)',
      date: e.date,
      hours: e.hours,
      rate: e.rate,
      amount: entryAmount(e),
    }));
  const subtotal = round2(lineItems.reduce((sum, li) => sum + li.amount, 0));
  const invoice = {
    id: generateId(),
    number: number || nextInvoiceNumber(),
    clientId,
    clientSnapshot: client
      ? { name: client.name, address: client.address, email: client.email, phone: client.phone }
      : { name: 'Client', address: '', email: '', phone: '' },
    businessSnapshot: { ...state.settings },
    date: date || todayISO(),
    dueDate: dueDate || '',
    lineItems,
    subtotal,
    total: subtotal,
    notes: notes || '',
    status: 'unpaid',
    createdAt: new Date().toISOString(),
  };
  state.invoices.push(invoice);
  lineEntries.forEach((e) => {
    e.invoiceId = invoice.id;
  });
  state.settings.nextInvoiceNumber = (state.settings.nextInvoiceNumber || 1) + 1;
  notify();
  return invoice;
}

export function updateInvoice(id, patch) {
  const inv = state.invoices.find((x) => x.id === id);
  if (!inv) return;
  Object.assign(inv, patch);
  notify();
}

export function deleteInvoice(id) {
  state.invoices = state.invoices.filter((x) => x.id !== id);
  state.entries.forEach((e) => {
    if (e.invoiceId === id) e.invoiceId = null;
  });
  notify();
}

export function getInvoice(id) {
  return state.invoices.find((x) => x.id === id) || null;
}

// ---------- Backup / restore ----------

export function exportData() {
  return JSON.stringify(state, null, 2);
}

export function importData(json) {
  const parsed = JSON.parse(json);
  const base = defaultState();
  state = {
    ...base,
    ...parsed,
    settings: { ...base.settings, ...(parsed.settings || {}) },
  };
  notify();
}

export function clearAllData() {
  state = defaultState();
  notify();
}
