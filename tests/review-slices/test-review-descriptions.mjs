#!/usr/bin/env node

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const validator = new URL('../../skills/review-slices/scripts/validate-review.mjs', import.meta.url).pathname;
const renderer = new URL('../../skills/review-slices/scripts/render-review.mjs', import.meta.url).pathname;

function writeJson(path, value) {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

function run(command, args) {
  try {
    return { ok: true, stdout: execFileSync(command, args, { encoding: 'utf8', stdio: 'pipe' }), stderr: '' };
  } catch (error) {
    return { ok: false, stdout: error.stdout?.toString() || '', stderr: error.stderr?.toString() || '' };
  }
}

const dir = mkdtempSync(join(tmpdir(), 'review-slices-descriptions-'));
const inputPath = join(dir, 'review-input.json');
const reviewPath = join(dir, 'review.json');
const badImportReviewPath = join(dir, 'bad-import-review.json');
const badSentenceReviewPath = join(dir, 'bad-sentence-review.json');
const htmlPath = join(dir, 'review.html');

const input = {
  version: 1,
  source: { type: 'local' },
  files: [],
  hunks: [
    { id: 'H001', file: 'src/User.ts', kind: 'source', oldStart: 1, oldCount: 0, newStart: 1, newCount: 1, heading: '', lines: ["+import { Age } from './Age';"] },
    { id: 'H002', file: 'src/User.ts', kind: 'source', oldStart: 10, oldCount: 0, newStart: 11, newCount: 1, heading: 'class User', lines: ['+age: Age;'] }
  ]
};

const goodReview = {
  title: 'User age',
  summary: 'Stores user age.',
  slices: [
    {
      id: 'store-user-age',
      title: 'Store user age',
      summary: 'Adds an age value to users.',
      entryPoints: ['User'],
      confidence: 'high',
      items: [
        { hunkId: 'H001', symbol: 'Age import', role: 'import' },
        { hunkId: 'H002', symbol: 'User::age', role: 'property', why: "Stores the user's age." }
      ]
    }
  ],
  orphans: []
};

writeJson(inputPath, input);
writeJson(reviewPath, goodReview);
writeJson(badImportReviewPath, {
  ...goodReview,
  slices: [{ ...goodReview.slices[0], items: [{ hunkId: 'H001', symbol: 'Age import', role: 'import', why: 'Imports Age.' }, goodReview.slices[0].items[1]] }]
});
writeJson(badSentenceReviewPath, {
  ...goodReview,
  slices: [{ ...goodReview.slices[0], items: [goodReview.slices[0].items[0], { hunkId: 'H002', symbol: 'User::age', role: 'property', why: "Stores the user's age. It is shown later." }] }]
});

const valid = run('node', [validator, inputPath, reviewPath]);
if (!valid.ok) throw new Error(`Expected valid descriptions to pass, got: ${valid.stderr}`);

const rendered = run('node', [renderer, inputPath, reviewPath, htmlPath]);
if (!rendered.ok) throw new Error(`Expected render to pass, got: ${rendered.stderr}`);
const html = readFileSync(htmlPath, 'utf8');
if (html.includes('Imports Age.') || !html.includes("Stores the user&#39;s age.")) {
  throw new Error('Expected import description to be omitted and property description to render.');
}

const badImport = run('node', [validator, inputPath, badImportReviewPath]);
if (badImport.ok || !badImport.stderr.includes('omit why')) {
  throw new Error(`Expected import description to fail, got: ${badImport.stderr}`);
}

const badSentence = run('node', [validator, inputPath, badSentenceReviewPath]);
if (badSentence.ok || !badSentence.stderr.includes('why must be one sentence')) {
  throw new Error(`Expected multi-sentence why to fail, got: ${badSentence.stderr}`);
}

console.log('Review description validation passed.');
