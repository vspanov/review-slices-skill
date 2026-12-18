#!/usr/bin/env node

import { existsSync, unlinkSync } from 'node:fs';
import { basename, relative, resolve } from 'node:path';

const [reviewDirArg] = process.argv.slice(2);
if (!reviewDirArg) {
  console.error('Usage: cleanup-review.mjs <review-slices-directory>');
  process.exit(1);
}

const reviewDir = resolve(reviewDirArg);
if (!/^review-slices(?:-|$)/.test(basename(reviewDir))) {
  console.error(`review-slices: refusing to clean ${reviewDir}; expected a directory named review-slices or review-slices-*`);
  process.exit(1);
}

const generatedFiles = ['review-input.json', 'review.json'];
const removed = [];

for (const filename of generatedFiles) {
  const path = resolve(reviewDir, filename);
  if (relative(reviewDir, path) !== filename) {
    console.error(`review-slices: refusing suspicious cleanup path ${path}`);
    process.exit(1);
  }
  if (existsSync(path)) {
    unlinkSync(path);
    removed.push(filename);
  }
}

console.log(removed.length ? `Removed generated JSON: ${removed.join(', ')}` : 'No generated JSON files found.');
