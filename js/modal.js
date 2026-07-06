const backdrop = document.getElementById('modal-backdrop');
const content = document.getElementById('modal-content');

export function openModal(html) {
  content.innerHTML = html;
  backdrop.classList.remove('hidden');
  const firstInput = content.querySelector('input, select, textarea');
  if (firstInput) firstInput.focus();
}

export function closeModal() {
  backdrop.classList.add('hidden');
  content.innerHTML = '';
}

export function modalRoot() {
  return content;
}

backdrop.addEventListener('click', (e) => {
  if (e.target === backdrop) closeModal();
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !backdrop.classList.contains('hidden')) closeModal();
});
