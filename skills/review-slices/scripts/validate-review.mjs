#!/usr/bin/env node

import { readFileSync } from 'node:fs';

const [inputPath, reviewPath] = process.argv.slice(2);
if (!inputPath || !reviewPath) {
  console.error('Usage: validate-review.mjs <review-input.json> <review.json>');
  process.exit(1);
}

const input = JSON.parse(readFileSync(inputPath, 'utf8'));
const review = JSON.parse(readFileSync(reviewPath, 'utf8'));
const known = new Set(input.hunks.map(hunk => hunk.id));
const hunks = new Map(input.hunks.map(hunk => [hunk.id, hunk]));
const assignments = new Map();
const errors = [];

function classifyPath(filePath = '') {
  const path = filePath.replaceAll('\\', '/');
  const filename = path.split('/').pop() || '';
  if (/(^|\/)(__tests__|tests?|specs?|Feature|Unit|Browser)(\/|$)/i.test(path) || /\.(test|spec)\.[^.]+$/i.test(filename) || /Test\.[^.]+$/i.test(filename)) return 'test';
  if (/(^|\/)(fixtures?|factories|mocks?|snapshots?|stubs?)(\/|$)/i.test(path) || /(^|\/)(phpunit\.xml|pest\.php|jest\.config\.|vitest\.config\.)/i.test(path)) return 'test-support';
  if (/(^|\/)(docs?|documentation)(\/|$)/i.test(path) || /\.(md|mdx|rst|adoc)$/i.test(filename)) return 'docs';
  if (/(^|\/)(config|configs?)(\/|$)/i.test(path) || /\.(json|ya?ml|toml|ini|env|lock)$/i.test(filename)) return 'config';
  return 'source';
}

function hunkKind(hunk) {
  return hunk?.kind || classifyPath(hunk?.file || '');
}

function isTestLike(hunk) {
  return ['test', 'test-support'].includes(hunkKind(hunk));
}

function changedLines(hunk) {
  return (hunk?.lines || [])
    .filter(line => line.startsWith('+') || line.startsWith('-'))
    .map(line => line.slice(1).trim())
    .filter(line => line && !line.startsWith('//') && !line.startsWith('#') && !line.startsWith('*'));
}

function isImportLine(line) {
  return /^(import\s.+|export\s+\{.+\}\s+from\s+['"].+['"];?|from\s+\S+\s+import\s+.+|use\s+[^;]+;|using\s+[^;]+;|#include\s+[<"].+[>"])$/.test(line);
}

function isImportOnly(hunk) {
  const lines = changedLines(hunk);
  return lines.length > 0 && lines.every(isImportLine);
}

function hasDescription(item) {
  return Boolean(String(item.why || item.reason || '').trim());
}

function sentenceCount(text) {
  return (String(text || '').match(/[.!?]+(?:\s|$)/g) || []).length;
}

function allowsStandaloneTestSlice(slice) {
  const text = `${slice.id || ''} ${slice.title || ''} ${slice.summary || ''}`.toLowerCase();
  return /\b(test infrastructure|testing infrastructure|test helper|test support|shared test|fixture|factory|mock|snapshot|stub|tests-only|tests only|test-only|test only|coverage)\b/.test(text);
}

const hasNonTestHunks = input.hunks.some(hunk => !isTestLike(hunk));

function changeStats(hunksToCount) {
  const files = new Set();
  let additions = 0;
  let deletions = 0;
  for (const hunk of hunksToCount) {
    if (hunk.file) files.add(hunk.file);
    for (const line of hunk.lines || []) {
      if (line.startsWith('+')) additions += 1;
      if (line.startsWith('-')) deletions += 1;
    }
  }
  return { files: files.size, hunks: hunksToCount.length, additions, deletions };
}

function formatStats(stats) {
  return `${stats.hunks} hunks, ${stats.files} files, +${stats.additions}/-${stats.deletions}`;
}

function assign(id, location) {
  if (!known.has(id)) errors.push(`${location} references unknown hunk ${id}`);
  if (assignments.has(id)) errors.push(`${id} is assigned more than once: ${assignments.get(id)} and ${location}`);
  assignments.set(id, location);
}

for (const [sliceIndex, slice] of (review.slices || []).entries()) {
  if (!slice.id || !slice.title || !Array.isArray(slice.items)) errors.push(`slice ${sliceIndex + 1} is missing id, title, or items`);
  const sliceHunks = (slice.items || []).map(item => hunks.get(item.hunkId)).filter(Boolean);
  if (hasNonTestHunks && sliceHunks.length > 0 && sliceHunks.every(isTestLike) && !allowsStandaloneTestSlice(slice)) {
    errors.push(`slice:${slice.id || sliceIndex + 1} contains only test hunks while non-test hunks changed. Group related tests with the behavior slice they verify, or mark the slice as test infrastructure/tests-only if no implementation owns it.`);
  }
  for (const [itemIndex, item] of (slice.items || []).entries()) {
    const hunk = hunks.get(item.hunkId);
    const location = `${slice.id || `slice ${sliceIndex + 1}`} item ${itemIndex + 1}`;
    if (hunk && isImportOnly(hunk)) {
      if (!/^import\b/i.test(item.role || '')) errors.push(`${location} is an import-only hunk; set role to "import"`);
      if (hasDescription(item)) errors.push(`${location} is an import-only hunk; omit why`);
    } else if (!item.why) {
      errors.push(`${location} has no why`);
    }
    if (item.why && sentenceCount(item.why) > 1) errors.push(`${location} why must be one sentence`);
    if (hunk && isTestLike(hunk) && !/^test( support)?\b/i.test(item.role || '')) {
      errors.push(`${location} is a ${hunkKind(hunk)} hunk; set role to "test" or "test support" and describe the covered behavior`);
    }
    assign(item.hunkId, `slice:${slice.id || sliceIndex + 1}`);
  }
}
for (const [orphanIndex, orphan] of (review.orphans || []).entries()) {
  const hunk = hunks.get(orphan.hunkId);
  const location = `orphans item ${orphanIndex + 1}`;
  if (hunk && isImportOnly(hunk) && hasDescription(orphan)) errors.push(`${location} is an import-only hunk; omit reason`);
  if (orphan.reason && sentenceCount(orphan.reason) > 1) errors.push(`${location} reason must be one sentence`);
  assign(orphan.hunkId, 'orphans');
}
for (const id of known) if (!assignments.has(id)) errors.push(`${id} is unassigned`);

const assignedKnownIds = [...assignments.keys()].filter(id => known.has(id));
const assignedKnownHunks = assignedKnownIds.map(id => hunks.get(id));
const diffStats = changeStats(input.hunks);
const reviewStats = changeStats(assignedKnownHunks);
if (diffStats.hunks !== reviewStats.hunks || diffStats.files !== reviewStats.files || diffStats.additions !== reviewStats.additions || diffStats.deletions !== reviewStats.deletions) {
  errors.push(`coverage mismatch: diff has ${formatStats(diffStats)} but review assigns ${formatStats(reviewStats)}`);
}

if (errors.length) {
  console.error(errors.map(error => `- ${error}`).join('\n'));
  process.exit(1);
}
console.log(`Valid review: ${known.size} hunks assigned exactly once across ${(review.slices || []).length} slices and ${(review.orphans || []).length} orphans.`);
console.log(`Coverage checked: diff ${formatStats(diffStats)}; review ${formatStats(reviewStats)}.`);
