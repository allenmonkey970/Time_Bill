export function goToView(name) {
  document.querySelectorAll('.view').forEach((s) => s.classList.toggle('active', s.dataset.view === name));
  document.querySelectorAll('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.view === name));
  window.scrollTo({ top: 0 });
}
