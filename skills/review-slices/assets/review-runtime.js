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

const themeToggle = document.querySelector?.('[data-theme-toggle]');
const themeKey = `review-slices:${reviewId}:theme`;

function applyTheme(theme) {
  const light = theme === 'light';
  document.body.classList?.toggle('theme-light', light);

  if (themeToggle) {
    themeToggle.textContent = light ? 'Dark theme' : 'Light theme';
    themeToggle.setAttribute('aria-pressed', light ? 'true' : 'false');
  }
}

applyTheme(localStorage.getItem(themeKey) === 'light' ? 'light' : 'dark');

if (themeToggle) {
  themeToggle.addEventListener('click', () => {
    const nextTheme = document.body.classList.contains?.('theme-light') ? 'dark' : 'light';
    localStorage.setItem(themeKey, nextTheme);
    applyTheme(nextTheme);
  });
}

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

function commentStorageKey(commentKey) {
  return `review-slices:${reviewId}:comment:${commentKey}`;
}

function applyCommentState(line, comment) {
  const hasComment = comment.trim().length > 0;
  const trigger = line.querySelector('[data-comment-trigger]');
  const preview = line.querySelector('[data-comment-preview]');
  const input = line.querySelector('[data-comment-input]');
  const panel = line.querySelector('[data-comment-panel]');

  line.classList.toggle('has-comment', hasComment);

  if (trigger) {
    trigger.textContent = hasComment ? '💬' : '+';
    trigger.setAttribute('aria-label', hasComment ? 'Edit comment' : 'Add comment');
  }

  if (preview) {
    preview.textContent = comment;
    preview.hidden = !hasComment;
  }

  if (input) input.value = comment;
  if (panel) panel.hidden = true;
  if (trigger) trigger.setAttribute('aria-expanded', 'false');
}

for (const line of document.querySelectorAll('[data-comment-line]')) {
  const commentKey = line.dataset.commentKey;
  if (!commentKey) continue;

  const key = commentStorageKey(commentKey);
  const trigger = line.querySelector('[data-comment-trigger]');
  const panel = line.querySelector('[data-comment-panel]');
  const input = line.querySelector('[data-comment-input]');
  const save = line.querySelector('[data-comment-save]');
  const remove = line.querySelector('[data-comment-delete]');
  const storedComment = localStorage.getItem(key) || '';

  applyCommentState(line, storedComment);

  if (trigger && panel) {
    trigger.addEventListener('click', () => {
      panel.hidden = !panel.hidden;
      trigger.setAttribute('aria-expanded', panel.hidden ? 'false' : 'true');
      if (!panel.hidden && input) input.focus?.();
    });
  }

  if (save && input) {
    save.addEventListener('click', () => {
      const comment = input.value.trim();
      if (comment) localStorage.setItem(key, comment);
      else localStorage.removeItem(key);
      applyCommentState(line, comment);
    });
  }

  if (remove && input) {
    remove.addEventListener('click', () => {
      localStorage.removeItem(key);
      input.value = '';
      applyCommentState(line, '');
    });
  }
}
