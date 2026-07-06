const KEY = 'timebill_v1';

export function defaultState() {
  return {
    settings: {
      businessName: 'Your Business Name',
      address: '',
      email: '',
      phone: '',
      logo: null,
      currencySymbol: '$',
      defaultRate: 25,
      invoicePrefix: 'INV-',
      nextInvoiceNumber: 1,
      paymentTermsDays: 15,
      footerNote: 'Thank you for your business!',
    },
    clients: [],
    entries: [],
    invoices: [],
    activeTimer: null,
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    // merge with defaults so new fields introduced later don't break old data
    const base = defaultState();
    return {
      ...base,
      ...parsed,
      settings: { ...base.settings, ...(parsed.settings || {}) },
    };
  } catch (err) {
    console.error('Failed to load TimeBill data, starting fresh.', err);
    return defaultState();
  }
}

export function saveState(state) {
  localStorage.setItem(KEY, JSON.stringify(state));
}
