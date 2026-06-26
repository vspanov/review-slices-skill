#!/usr/bin/env node

import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const validator = new URL('../../skills/review-slices/scripts/validate-review.mjs', import.meta.url).pathname;

function runCase(name, input, review) {
  const dir = mkdtempSync(join(tmpdir(), `review-slices-${name}-`));
  const inputPath = join(dir, 'review-input.json');
  const reviewPath = join(dir, 'review.json');
  writeFileSync(inputPath, `${JSON.stringify(input, null, 2)}\n`);
  writeFileSync(reviewPath, `${JSON.stringify(review, null, 2)}\n`);
  try {
    execFileSync('node', [validator, inputPath, reviewPath], { encoding: 'utf8', stdio: 'pipe' });
    return { ok: true, stderr: '' };
  } catch (error) {
    return { ok: false, stderr: error.stderr.toString() };
  }
}

const input = {
  version: 1,
  source: { type: 'local' },
  files: [],
  hunks: [
    { id: 'H001', file: 'src/checkout.ts', kind: 'source', oldStart: 1, oldCount: 1, newStart: 1, newCount: 1, heading: 'checkout', lines: ['-old', '+new'] },
    { id: 'H002', file: 'src/checkout.test.ts', kind: 'test', oldStart: 1, oldCount: 1, newStart: 1, newCount: 1, heading: 'checkout tests', lines: ['-old', '+new'] }
  ]
};

const separatedTests = runCase('separated-tests', input, {
  title: 'Checkout',
  summary: 'Checkout change',
  slices: [
    {
      id: 'checkout-flow',
      title: 'Checkout flow',
      summary: 'Changes checkout behavior.',
      entryPoints: ['checkout'],
      confidence: 'high',
      items: [{ hunkId: 'H001', symbol: 'checkout', role: 'domain logic', why: 'Updates checkout behavior.' }]
    },
    {
      id: 'checkout-tests',
      title: 'Checkout tests',
      summary: 'Tests checkout behavior.',
      entryPoints: [],
      confidence: 'high',
      items: [{ hunkId: 'H002', symbol: 'checkout.test', role: 'test', why: 'Covers the checkout flow.' }]
    }
  ],
  orphans: []
});

if (separatedTests.ok || !separatedTests.stderr.includes('contains only test hunks')) {
  throw new Error(`Expected separated test slice to fail, got: ${separatedTests.stderr}`);
}

const groupedTests = runCase('grouped-tests', input, {
  title: 'Checkout',
  summary: 'Checkout change',
  slices: [
    {
      id: 'checkout-flow',
      title: 'Checkout flow',
      summary: 'Changes checkout behavior.',
      entryPoints: ['checkout'],
      confidence: 'high',
      items: [
        { hunkId: 'H001', symbol: 'checkout', role: 'domain logic', why: 'Updates checkout behavior.' },
        { hunkId: 'H002', symbol: 'checkout.test', role: 'test', why: 'Covers the checkout flow.' }
      ]
    }
  ],
  orphans: []
});

if (!groupedTests.ok) {
  throw new Error(`Expected grouped test slice to pass, got: ${groupedTests.stderr}`);
}

const testInfrastructure = runCase('test-infrastructure', input, {
  title: 'Checkout',
  summary: 'Checkout change',
  slices: [
    {
      id: 'checkout-flow',
      title: 'Checkout flow',
      summary: 'Changes checkout behavior.',
      entryPoints: ['checkout'],
      confidence: 'high',
      items: [{ hunkId: 'H001', symbol: 'checkout', role: 'domain logic', why: 'Updates checkout behavior.' }]
    },
    {
      id: 'test-infrastructure',
      title: 'Test infrastructure',
      summary: 'Updates shared test support.',
      entryPoints: [],
      confidence: 'high',
      items: [{ hunkId: 'H002', symbol: 'checkout.test', role: 'test', why: 'Covers shared test support behavior.' }]
    }
  ],
  orphans: []
});

if (!testInfrastructure.ok) {
  throw new Error(`Expected explicit test infrastructure slice to pass, got: ${testInfrastructure.stderr}`);
}

console.log('Test grouping validation passed.');
