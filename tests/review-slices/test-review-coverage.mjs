#!/usr/bin/env node

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const renderer = new URL('../../skills/review-slices/scripts/render-review.mjs', import.meta.url).pathname;
const validator = new URL('../../skills/review-slices/scripts/validate-review.mjs', import.meta.url).pathname;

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

const dir = mkdtempSync(join(tmpdir(), 'review-slices-coverage-'));
const inputPath = join(dir, 'review-input.json');
const validReviewPath = join(dir, 'review.json');
const partialReviewPath = join(dir, 'partial-review.json');
const outputPath = join(dir, 'review.html');

const input = {
  version: 1,
  source: { type: 'local' },
  files: [],
  hunks: [
    { id: 'H001', file: 'src/order.ts', kind: 'source', oldStart: 1, oldCount: 1, newStart: 1, newCount: 2, heading: 'createOrder', lines: ['-return oldOrder', '+const order = createOrder()', '+return order'] },
    { id: 'H002', file: 'src/order.test.ts', kind: 'test', oldStart: 1, oldCount: 1, newStart: 1, newCount: 1, heading: 'createOrder test', lines: ['-expect(oldOrder)', '+expect(createOrder())'] }
  ]
};

const validReview = {
  title: 'Order changes',
  summary: 'Creates orders.',
  slices: [
    {
      id: 'create-order',
      title: 'Create order',
      summary: 'Creates and verifies orders.',
      entryPoints: ['createOrder'],
      confidence: 'high',
      items: [
        { hunkId: 'H001', symbol: 'createOrder', role: 'domain logic', why: 'Creates the order before returning it.' },
        { hunkId: 'H002', symbol: 'createOrder test', role: 'test', why: 'Covers the create order behavior.' }
      ]
    }
  ],
  orphans: []
};

const partialReview = {
  ...validReview,
  slices: [
    {
      ...validReview.slices[0],
      items: [validReview.slices[0].items[0]]
    }
  ]
};

writeJson(inputPath, input);
writeJson(validReviewPath, validReview);
writeJson(partialReviewPath, partialReview);

const valid = run('node', [validator, inputPath, validReviewPath]);
if (!valid.ok || !valid.stdout.includes('Coverage checked: diff 2 hunks, 2 files, +3/-2; review 2 hunks, 2 files, +3/-2.')) {
  throw new Error(`Expected validator coverage line, got stdout=${valid.stdout} stderr=${valid.stderr}`);
}

const rendered = run('node', [renderer, inputPath, validReviewPath, outputPath]);
if (!rendered.ok || !rendered.stdout.includes('Coverage checked: diff 2 hunks, 2 files, +3/-2; review 2 hunks, 2 files, +3/-2.')) {
  throw new Error(`Expected renderer coverage line, got stdout=${rendered.stdout} stderr=${rendered.stderr}`);
}

const html = readFileSync(outputPath, 'utf8');
if (!html.includes('Coverage checked') || !html.includes('+3') || !html.includes('-2')) {
  throw new Error('Expected rendered HTML to include coverage stats.');
}
if (!html.includes('data-comment-line') || !html.includes('data-comment-key="H001:after:1"') || !html.includes('Save comment')) {
  throw new Error('Expected rendered HTML to include per-line comment controls.');
}
if (!html.includes('data-theme-toggle') || !html.includes('Light theme')) {
  throw new Error('Expected rendered HTML to include a theme toggle.');
}
if (!html.includes('token-dark') || !html.includes('token-light')) {
  throw new Error('Expected rendered HTML to include dark and light syntax token colors.');
}

const partial = run('node', [renderer, inputPath, partialReviewPath, join(dir, 'partial.html')]);
if (partial.ok || !partial.stderr.includes('review is missing hunks: H002')) {
  throw new Error(`Expected renderer to reject partial coverage, got stdout=${partial.stdout} stderr=${partial.stderr}`);
}

console.log('Review coverage validation passed.');
