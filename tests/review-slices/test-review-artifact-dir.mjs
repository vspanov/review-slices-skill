#!/usr/bin/env node

import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const collect = new URL('../../skills/review-slices/scripts/collect-diff.mjs', import.meta.url).pathname;
const render = new URL('../../skills/review-slices/scripts/render-review.mjs', import.meta.url).pathname;
const cleanup = new URL('../../skills/review-slices/scripts/cleanup-review.mjs', import.meta.url).pathname;

function run(command, args, options = {}) {
  return execFileSync(command, args, { encoding: 'utf8', stdio: 'pipe', ...options });
}

function writeJson(path, value) {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

const parent = mkdtempSync(join(tmpdir(), 'review-slices-artifacts-'));
const repo = join(parent, 'repo');
const reviewDir = mkdtempSync(join(parent, 'review-slices-'));
run('git', ['init', repo]);
run('git', ['config', 'user.email', 'review-slices@example.test'], { cwd: repo });
run('git', ['config', 'user.name', 'Review Slices'], { cwd: repo });
run('git', ['config', 'commit.gpgsign', 'false'], { cwd: repo });
writeFileSync(join(repo, 'example.txt'), 'old\n');
run('git', ['add', 'example.txt'], { cwd: repo });
run('git', ['commit', '-m', 'initial'], { cwd: repo });
run('git', ['branch', '-M', 'main'], { cwd: repo });
writeFileSync(join(repo, 'example.txt'), 'new\n');

const inputPath = join(reviewDir, 'review-input.json');
const collectOutput = run('node', [collect, '--base', 'main', '--output', inputPath], { cwd: repo });
if (!collectOutput.includes('Collected 1 hunks') || !existsSync(inputPath)) {
  throw new Error(`Expected collect-diff to create ${inputPath}, got: ${collectOutput}`);
}
if (existsSync(join(repo, 'review-slices'))) {
  throw new Error('Expected review artifacts to stay outside the reviewed repository.');
}

const input = JSON.parse(readFileSync(inputPath, 'utf8'));
const reviewPath = join(reviewDir, 'review.json');
writeJson(reviewPath, {
  title: 'Example change',
  summary: 'Changes example text.',
  slices: [
    {
      id: 'change-example-text',
      title: 'Change example text',
      summary: 'Updates the example text value.',
      entryPoints: ['example.txt'],
      confidence: 'high',
      items: [
        { hunkId: input.hunks[0].id, symbol: 'example.txt', role: 'text change', why: 'Updates the example text value.' }
      ]
    }
  ],
  orphans: []
});

const rendered = run('node', [render, inputPath, reviewPath], { cwd: repo });
const htmlPath = join(dirname(reviewPath), 'review.html');
if (!rendered.includes(`Rendered ${htmlPath}`) || !existsSync(htmlPath)) {
  throw new Error(`Expected render-review to write ${htmlPath}, got: ${rendered}`);
}

const cleaned = run('node', [cleanup, reviewDir], { cwd: repo });
if (!cleaned.includes('Removed generated JSON') || existsSync(inputPath) || existsSync(reviewPath) || !existsSync(htmlPath)) {
  throw new Error(`Expected cleanup to remove JSON and keep HTML, got: ${cleaned}`);
}

console.log('Review artifact directory validation passed.');
