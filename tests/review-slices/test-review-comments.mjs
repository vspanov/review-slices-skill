import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const runtime = readFileSync(new URL('../../skills/review-slices/assets/review-runtime.js', import.meta.url), 'utf8');

function classList(classes) {
  return {
    toggle(name, enabled) {
      if (enabled) classes.add(name);
      else classes.delete(name);
    },
    add(name) { classes.add(name); },
    remove(name) { classes.delete(name); }
  };
}

function runCommentRuntime(initialStorage = []) {
  const storage = new Map(initialStorage);
  const lineClasses = new Set();
  const listeners = new Map();
  const triggerAttributes = new Map();
  const panel = { hidden: true };
  const input = { value: '' };
  const preview = { hidden: true, textContent: '' };
  const trigger = {
    textContent: '+',
    setAttribute(name, value) { triggerAttributes.set(name, value); },
    addEventListener(name, callback) { listeners.set(`trigger:${name}`, callback); }
  };
  const save = {
    addEventListener(name, callback) { listeners.set(`save:${name}`, callback); }
  };
  const remove = {
    addEventListener(name, callback) { listeners.set(`delete:${name}`, callback); }
  };
  const line = {
    dataset: { commentKey: 'H001:after:42' },
    classList: classList(lineClasses),
    querySelector(selector) {
      if (selector === '[data-comment-trigger]') return trigger;
      if (selector === '[data-comment-panel]') return panel;
      if (selector === '[data-comment-input]') return input;
      if (selector === '[data-comment-preview]') return preview;
      if (selector === '[data-comment-save]') return save;
      if (selector === '[data-comment-delete]') return remove;
      return null;
    }
  };

  const context = {
    document: {
      body: { dataset: { reviewId: 'review-a' } },
      querySelectorAll(selector) {
        if (selector === '[data-comment-line]') return [line];
        return [];
      }
    },
    localStorage: {
      getItem(key) { return storage.get(key) ?? null; },
      setItem(key, value) { storage.set(key, value); },
      removeItem(key) { storage.delete(key); }
    }
  };

  vm.runInNewContext(runtime, context);
  return { input, lineClasses, listeners, panel, preview, storage, triggerAttributes };
}

const saved = runCommentRuntime([['review-slices:review-a:comment:H001:after:42', 'check the fallback branch']]);

if (!saved.lineClasses.has('has-comment')) throw new Error('saved comment did not mark the line');
if (saved.preview.hidden) throw new Error('saved comment preview stayed hidden');
if (saved.preview.textContent !== 'check the fallback branch') throw new Error('saved comment preview was not restored');
if (saved.input.value !== 'check the fallback branch') throw new Error('saved comment input was not restored');
if (saved.triggerAttributes.get('aria-expanded') !== 'false') throw new Error('closed comment panel aria state was wrong');

saved.listeners.get('trigger:click')();
if (saved.panel.hidden) throw new Error('comment trigger did not open the panel');
if (saved.triggerAttributes.get('aria-expanded') !== 'true') throw new Error('open comment panel aria state was wrong');

saved.input.value = 'confirm null case';
saved.listeners.get('save:click')();

if (saved.storage.get('review-slices:review-a:comment:H001:after:42') !== 'confirm null case') throw new Error('comment was not saved');
if (saved.preview.textContent !== 'confirm null case') throw new Error('comment preview did not update after save');
if (!saved.panel.hidden) throw new Error('comment panel did not close after save');

saved.listeners.get('delete:click')();

if (saved.storage.has('review-slices:review-a:comment:H001:after:42')) throw new Error('comment was not deleted');
if (saved.lineClasses.has('has-comment')) throw new Error('deleted comment still marks the line');
if (!saved.preview.hidden) throw new Error('deleted comment preview stayed visible');
if (saved.input.value !== '') throw new Error('deleted comment input was not cleared');

console.log('Review comments validation passed.');
