#!/usr/bin/env node

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scriptPath } from './helpers.mjs';

const cleanup = scriptPath('cleanup-review.mjs');

function run(args) {
  try {
    return { ok: true, stdout: execFileSync('node', [cleanup, ...args], { encoding: 'utf8', stdio: 'pipe' }), stderr: '' };
  } catch (error) {
    return { ok: false, stdout: error.stdout?.toString() || '', stderr: error.stderr?.toString() || '' };
  }
}

const parent = mkdtempSync(join(tmpdir(), 'review-slices-cleanup-'));
const reviewDir = mkdtempSync(join(parent, 'review-slices-отчёт '));

const inputPath = join(reviewDir, 'review-input.json');
const reviewPath = join(reviewDir, 'review.json');
const htmlPath = join(reviewDir, 'review.html');
writeFileSync(inputPath, '{}\n');
writeFileSync(reviewPath, '{}\n');
writeFileSync(htmlPath, '<!doctype html>\n');

const otherPath = join(reviewDir, 'notes.json');
writeFileSync(otherPath, '{}\n');

const cleaned = run([reviewDir]);
if (!cleaned.ok || !cleaned.stdout.includes('Removed generated JSON')) {
  throw new Error(`Expected cleanup to succeed, got stdout=${cleaned.stdout} stderr=${cleaned.stderr}`);
}
if (existsSync(inputPath) || existsSync(reviewPath)) throw new Error('Generated JSON files were not removed.');
if (!existsSync(htmlPath)) throw new Error('review.html should not be removed.');

if (!existsSync(otherPath)) throw new Error('Unrelated JSON should not be removed.');

const unsafeDir = join(parent, 'not-review-slices');
mkdirSync(unsafeDir);
const unsafe = run([unsafeDir]);
if (unsafe.ok || !unsafe.stderr.includes('refusing to clean')) {
  throw new Error(`Expected cleanup to refuse unsafe dir, got stdout=${unsafe.stdout} stderr=${unsafe.stderr}`);
}

console.log('Review cleanup validation passed.');
