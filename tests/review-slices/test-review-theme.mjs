import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const runtime = readFileSync(new URL('../../skills/review-slices/assets/review-runtime.js', import.meta.url), 'utf8');

function classList(classes) {
  return {
    contains(name) {
      return classes.has(name);
    },
    toggle(name, enabled) {
      if (enabled) classes.add(name);
      else classes.delete(name);
    }
  };
}

function runThemeRuntime(initialStorage = []) {
  const bodyClasses = new Set();
  const storage = new Map(initialStorage);
  const listeners = new Map();
  const toggleAttributes = new Map();
  const toggle = {
    textContent: '',
    setAttribute(name, value) { toggleAttributes.set(name, value); },
    addEventListener(name, callback) { listeners.set(name, callback); }
  };

  const context = {
    document: {
      body: {
        dataset: { reviewId: 'review-a' },
        classList: classList(bodyClasses)
      },
      querySelector(selector) {
        if (selector === '[data-theme-toggle]') return toggle;
        return null;
      },
      querySelectorAll() {
        return [];
      }
    },
    localStorage: {
      getItem(key) { return storage.get(key) ?? null; },
      setItem(key, value) { storage.set(key, value); }
    }
  };

  vm.runInNewContext(runtime, context);
  return { bodyClasses, listeners, storage, toggle, toggleAttributes };
}

const restored = runThemeRuntime([['review-slices:review-a:theme', 'light']]);

if (!restored.bodyClasses.has('theme-light')) throw new Error('saved light theme was not restored');
if (restored.toggle.textContent !== 'Dark theme') throw new Error('theme toggle did not offer dark mode after restoring light mode');
if (restored.toggleAttributes.get('aria-pressed') !== 'true') throw new Error('light theme aria state was not restored');

restored.listeners.get('click')();

if (restored.bodyClasses.has('theme-light')) throw new Error('theme toggle did not return to dark mode');
if (restored.storage.get('review-slices:review-a:theme') !== 'dark') throw new Error('dark theme was not persisted');
if (restored.toggle.textContent !== 'Light theme') throw new Error('theme toggle did not offer light mode after switching to dark mode');
if (restored.toggleAttributes.get('aria-pressed') !== 'false') throw new Error('dark theme aria state was not applied');

const defaults = runThemeRuntime();
if (defaults.bodyClasses.has('theme-light')) throw new Error('default theme should stay dark');
if (defaults.toggle.textContent !== 'Light theme') throw new Error('default toggle should offer light mode');

console.log('Review theme toggle validation passed.');
