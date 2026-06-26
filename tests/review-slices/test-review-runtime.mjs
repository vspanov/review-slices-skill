import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const runtime = readFileSync(new URL('../../skills/review-slices/assets/review-runtime.js', import.meta.url), 'utf8');

function runRuntime(initialStorage) {
  const itemClasses = new Set();
  const navClasses = new Set();
  const state = { textContent: '' };
  const itemAttributes = new Map();
  const navAttributes = new Map();
  const listeners = new Map();
  const storage = new Map(initialStorage);

  function classList(classes) {
    return {
      toggle(name, enabled) {
        if (enabled) classes.add(name);
        else classes.delete(name);
      }
    };
  }

  const nav = {
    dataset: { sliceTarget: 'slice-main' },
    textContent: 'Main slice1',
    classList: classList(navClasses),
    setAttribute(name, value) { navAttributes.set(name, value); }
  };

  const item = {
    classList: classList(itemClasses),
    querySelector() { return state; },
    setAttribute(name, value) { itemAttributes.set(name, value); }
  };

  const slice = {
    id: 'slice-main',
    querySelectorAll(selector) {
      if (selector === '[data-review]') return [checkbox];
      return [];
    }
  };

  const checkbox = {
    checked: false,
    dataset: { review: 'H001' },
    closest(selector) {
      if (selector === '.item') return item;
      if (selector === '.slice') return slice;
      return null;
    },
    addEventListener(name, callback) { listeners.set(name, callback); }
  };

  const context = {
    document: {
      body: { dataset: { reviewId: 'review-a' } },
      querySelectorAll(selector) {
        if (selector === '[data-slice-target]') return [nav];
        if (selector === '[data-review]') return [checkbox];
        if (selector === '.slice') return [slice];
        return [];
      }
    },
    localStorage: {
      getItem(key) { return storage.get(key) ?? null; },
      setItem(key, value) { storage.set(key, value); }
    }
  };

  vm.runInNewContext(runtime, context);
  return { checkbox, itemAttributes, itemClasses, listeners, navAttributes, navClasses, state, storage };
}

const unrelated = runRuntime([
  ['review-slices:H001', '1'],
  ['review-slices:review-b:H001', '1']
]);

if (unrelated.checkbox.checked) throw new Error('another review marked this hunk as reviewed');
if (unrelated.itemClasses.has('reviewed')) throw new Error('another review collapsed this hunk');
if (unrelated.navClasses.has('complete')) throw new Error('another review completed this slice');

const current = runRuntime([['review-slices:review-a:H001', '1']]);

if (!current.itemClasses.has('reviewed')) throw new Error('current review state was not restored');
if (current.itemAttributes.get('aria-expanded') !== 'false') throw new Error('collapsed item has wrong aria state');
if (current.state.textContent !== 'Reviewed') throw new Error('reviewed label did not update');
if (!current.navClasses.has('complete')) throw new Error('completed slice nav was not marked green');
if (!current.navAttributes.get('aria-label')?.includes('complete')) throw new Error('completed slice nav aria label was not updated');

current.checkbox.checked = false;
current.listeners.get('change')();

if (current.itemClasses.has('reviewed')) throw new Error('unchecked item stayed collapsed');
if (current.itemAttributes.get('aria-expanded') !== 'true') throw new Error('expanded item has wrong aria state');
if (current.navClasses.has('complete')) throw new Error('incomplete slice nav stayed green');
if (current.storage.get('review-slices:review-a:H001') !== '0') throw new Error('expanded state was not persisted for the current review');

console.log('Review state isolation passed.');
