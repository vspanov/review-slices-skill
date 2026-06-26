function applyReviewedState(checkbox) {
  const item = checkbox.closest('.item');
  if (!item) return;

  item.classList.toggle('reviewed', checkbox.checked);
  item.setAttribute('aria-expanded', checkbox.checked ? 'false' : 'true');
  const state = item.querySelector('[data-review-state]');
  if (state) state.textContent = checkbox.checked ? 'Reviewed' : 'Mark reviewed';
}

const navBySliceId = new Map(
  Array.from(document.querySelectorAll('[data-slice-target]')).map(nav => [nav.dataset.sliceTarget, nav])
);

function updateSliceNavigation(slice) {
  if (!slice) return;
  const nav = navBySliceId.get(slice.id);
  if (!nav) return;

  const checkboxes = Array.from(slice.querySelectorAll('[data-review]'));
  const complete = checkboxes.length > 0 && checkboxes.every(checkbox => checkbox.checked);
  nav.classList.toggle('complete', complete);
  nav.setAttribute('aria-label', complete ? `${nav.textContent.trim()} complete` : nav.textContent.trim());
}

function updateAllSliceNavigation() {
  for (const slice of document.querySelectorAll('.slice')) updateSliceNavigation(slice);
}

const reviewId = document.body.dataset.reviewId;

for (const checkbox of document.querySelectorAll('[data-review]')) {
  const key = `review-slices:${reviewId}:${checkbox.dataset.review}`;
  checkbox.checked = localStorage.getItem(key) === '1';
  applyReviewedState(checkbox);

  checkbox.addEventListener('change', () => {
    localStorage.setItem(key, checkbox.checked ? '1' : '0');
    applyReviewedState(checkbox);
    updateSliceNavigation(checkbox.closest('.slice'));
  });
}

updateAllSliceNavigation();
