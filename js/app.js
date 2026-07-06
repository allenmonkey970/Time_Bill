import { goToView } from './router.js';
import { mount as mountDashboard } from './views/dashboard.js';
import { mount as mountEntries } from './views/entries.js';
import { mount as mountClients } from './views/clients.js';
import { mount as mountInvoices } from './views/invoices.js';
import { mount as mountSettings } from './views/settings.js';

mountDashboard(document.getElementById('dashboard-root'));
mountEntries(document.getElementById('entries-root'));
mountClients(document.getElementById('clients-root'));
mountInvoices(document.getElementById('invoices-root'));
mountSettings(document.getElementById('settings-root'));

document.querySelectorAll('.nav-item').forEach((btn) => {
  btn.addEventListener('click', () => goToView(btn.dataset.view));
});

// Pressing Enter in an inline-editable cell saves and blurs instead of inserting a newline.
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.matches && e.target.matches('.editable')) {
    e.preventDefault();
    e.target.blur();
  }
});
