#!/usr/bin/env node

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { codeToTokens } from 'shiki';

const [inputPath, reviewPath, outputPathArg] = process.argv.slice(2);
if (!inputPath || !reviewPath) {
  console.error('Usage: render-review.mjs <review-input.json> <review.json> [review.html]');
  process.exit(1);
}
const outputPath = outputPathArg || resolve(dirname(reviewPath), 'review.html');

const input = JSON.parse(readFileSync(inputPath, 'utf8'));
const review = JSON.parse(readFileSync(reviewPath, 'utf8'));
const skillDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(resolve(skillDir, 'assets/review-theme.css'), 'utf8');
const shell = readFileSync(resolve(skillDir, 'assets/review-shell.html'), 'utf8');
const runtime = readFileSync(resolve(skillDir, 'assets/review-runtime.js'), 'utf8');
const hunks = new Map(input.hunks.map(hunk => [hunk.id, hunk]));
const reviewId = createHash('sha256').update(JSON.stringify(input)).digest('hex').slice(0, 16);

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[character]);
const sliceAccents = ['#58a6ff', '#d2a8ff', '#3fb950', '#f0883e', '#f778ba', '#a5d6ff'];
const languageFor = file => ({
  js:'javascript', jsx:'jsx', ts:'typescript', tsx:'tsx', php:'php', py:'python', rb:'ruby', rs:'rust', go:'go', java:'java', kt:'kotlin', cs:'csharp', css:'css', html:'html', vue:'vue', json:'json', yaml:'yaml', yml:'yaml', md:'markdown', sh:'bash'
}[file.split('.').pop()?.toLowerCase()] || 'text');

function fail(message) {
  console.error(`review-slices: ${message}`);
  process.exit(1);
}

function assignedHunkIds() {
  const ids = [];
  for (const slice of review.slices || []) for (const item of slice.items || []) ids.push(item.hunkId);
  for (const orphan of review.orphans || []) ids.push(orphan.hunkId);
  return ids;
}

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

function coverage() {
  const ids = assignedHunkIds();
  const seen = new Set();
  const duplicates = new Set();
  const unknown = [];
  for (const id of ids) {
    if (!hunks.has(id)) unknown.push(id);
    if (seen.has(id)) duplicates.add(id);
    seen.add(id);
  }
  const missing = input.hunks.map(hunk => hunk.id).filter(id => !seen.has(id));
  const assignedKnownHunks = ids.filter(id => hunks.has(id)).map(id => hunks.get(id));
  const diffStats = changeStats(input.hunks);
  const reviewStats = changeStats(assignedKnownHunks);
  const mismatch = diffStats.hunks !== reviewStats.hunks || diffStats.files !== reviewStats.files || diffStats.additions !== reviewStats.additions || diffStats.deletions !== reviewStats.deletions;
  return { diffStats, reviewStats, missing, unknown, duplicates: [...duplicates], mismatch };
}

const coverageResult = coverage();
if (coverageResult.unknown.length) fail(`review references unknown hunks: ${coverageResult.unknown.join(', ')}`);
if (coverageResult.duplicates.length) fail(`review assigns hunks more than once: ${coverageResult.duplicates.join(', ')}`);
if (coverageResult.missing.length) fail(`review is missing hunks: ${coverageResult.missing.join(', ')}`);
if (coverageResult.mismatch) fail(`coverage mismatch: diff has ${formatStats(coverageResult.diffStats)} but review renders ${formatStats(coverageResult.reviewStats)}`);

function splitHunk(hunk) {
  const old = [];
  const newer = [];
  let oldLine = hunk.oldStart;
  let newLine = hunk.newStart;
  for (const raw of hunk.lines) {
    if (raw.startsWith('\\')) continue;
    const prefix = raw[0];
    const content = raw.slice(1);
    if (prefix === ' ') {
      old.push({ number: oldLine++, content, kind: 'context' });
      newer.push({ number: newLine++, content, kind: 'context' });
    } else if (prefix === '-') {
      old.push({ number: oldLine++, content, kind: 'del' });
    } else if (prefix === '+') {
      newer.push({ number: newLine++, content, kind: 'add' });
    }
  }
  return { old, newer };
}

async function tokenizedLines(code, language, theme) {
  try {
    return await codeToTokens(code, { lang: language, theme });
  } catch {
    return await codeToTokens(code, { lang: 'text', theme });
  }
}

function renderTokens(tokens, className) {
  return tokens.map(token => `<span class="${className}" style="color:${escapeHtml(token.color || 'inherit')}">${escapeHtml(token.content)}</span>`).join('');
}

async function renderLines(lines, language, context) {
  const code = lines.map(line => line.content).join('\n') || ' ';
  const darkResult = await tokenizedLines(code, language, 'github-dark');
  const lightResult = await tokenizedLines(code, language, 'github-light');
  return lines.map((line, index) => {
    const darkSource = renderTokens(darkResult.tokens[index] || [], 'token-dark');
    const lightSource = renderTokens(lightResult.tokens[index] || [], 'token-light');
    const source = `${darkSource}${lightSource}`;
    const commentKey = `${context.hunkId}:${context.side}:${line.number}`;
    const commentLocation = `${context.file}:${line.number} ${context.side}`;
    return `<div class="code-line ${line.kind}" data-comment-line data-comment-key="${escapeHtml(commentKey)}">
      <span class="comment-cell"><button type="button" class="comment-button" data-comment-trigger aria-expanded="false" aria-label="Add comment to ${escapeHtml(commentLocation)}">+</button></span>
      <span class="ln">${line.number}</span><span class="src">${source || ' '}</span>
      <div class="comment-preview" data-comment-preview hidden></div>
      <div class="comment-panel" data-comment-panel hidden><textarea data-comment-input aria-label="Comment for ${escapeHtml(commentLocation)}"></textarea><div class="comment-actions"><button type="button" data-comment-save>Save comment</button><button type="button" data-comment-delete>Delete</button></div></div>
    </div>`;
  }).join('');
}

async function renderHunk(item, sectionId) {
  const hunk = hunks.get(item.hunkId);
  if (!hunk) fail(`review references unknown hunk ${item.hunkId}`);
  const sides = splitHunk(hunk);
  const language = languageFor(hunk.file);
  const kind = hunk.kind ? ` · ${hunk.kind}` : '';
  const why = String(item.why || item.reason || '').trim();
  const whyHtml = why ? `<div class="why">${escapeHtml(why)}</div>` : '';
  return `<article class="item" id="${escapeHtml(sectionId)}-${escapeHtml(item.hunkId)}" aria-expanded="true">
    <div class="item-head"><div class="item-title"><strong>${escapeHtml(item.symbol || hunk.heading || item.hunkId)}</strong><div class="meta">${escapeHtml(hunk.file)} · ${escapeHtml(item.role || 'change')} · ${escapeHtml(item.hunkId)}${escapeHtml(kind)}</div></div><label class="review-toggle"><input type="checkbox" data-review="${escapeHtml(item.hunkId)}"><span data-review-state>Mark reviewed</span></label></div>
    ${whyHtml}
    <div class="diff"><div class="pane"><div class="pane-title">Before</div>${await renderLines(sides.old, language, { hunkId: item.hunkId, file: hunk.file, side: 'before' })}</div><div class="pane"><div class="pane-title">After</div>${await renderLines(sides.newer, language, { hunkId: item.hunkId, file: hunk.file, side: 'after' })}</div></div>
  </article>`;
}

const sections = [];
for (const [sliceIndex, slice] of (review.slices || []).entries()) {
  const items = [];
  for (const item of slice.items || []) items.push(await renderHunk(item, slice.id));
  const accent = sliceAccents[sliceIndex % sliceAccents.length];
  sections.push(`<section class="slice" id="slice-${escapeHtml(slice.id)}" style="--slice-accent:${accent}"><header class="slice-header"><div class="slice-kicker">Slice ${sliceIndex + 1} · ${items.length} changes</div><h2>${escapeHtml(slice.title)}</h2><p>${escapeHtml(slice.summary || '')}</p><div class="meta">Entry points: ${escapeHtml((slice.entryPoints || []).join(', ') || 'unknown')} · Confidence: ${escapeHtml(slice.confidence || 'unknown')}</div></header><div class="slice-body">${items.join('')}</div></section>`);
}

if ((review.orphans || []).length) {
  const orphanItems = [];
  for (const orphan of review.orphans) orphanItems.push(await renderHunk({ ...orphan, why: orphan.reason, role: 'disconnected change' }, 'orphans'));
  sections.push(`<section class="slice" id="slice-orphans" style="--slice-accent:#8b949e"><header class="slice-header"><div class="slice-kicker">Unclassified · ${orphanItems.length} changes</div><h2>Disconnected changes</h2><p>These hunks were kept visible because no reliable functional relationship was found.</p></header><div class="slice-body">${orphanItems.join('')}</div></section>`);
}

const navigation = (review.slices || []).map((slice, index) => `<a class="nav" href="#slice-${escapeHtml(slice.id)}" data-slice-target="slice-${escapeHtml(slice.id)}" style="--slice-accent:${sliceAccents[index % sliceAccents.length]}"><span class="nav-dot"></span><span>${escapeHtml(slice.title)}</span><span class="nav-count">${slice.items?.length || 0}</span></a>`).join('') + ((review.orphans || []).length ? `<a class="nav" href="#slice-orphans" data-slice-target="slice-orphans" style="--slice-accent:#8b949e"><span class="nav-dot"></span><span>Disconnected changes</span><span class="nav-count">${review.orphans.length}</span></a>` : '');
const title = escapeHtml(review.title || 'Review slices');
const coverageHtml = `<div class="coverage"><div class="coverage-title">Coverage checked</div><div class="coverage-grid"><div class="coverage-stat"><strong>${coverageResult.diffStats.hunks}</strong><span>hunks rendered</span></div><div class="coverage-stat"><strong>${coverageResult.diffStats.files}</strong><span>files touched</span></div><div class="coverage-stat"><strong>+${coverageResult.diffStats.additions}</strong><span>additions</span></div><div class="coverage-stat"><strong>-${coverageResult.diffStats.deletions}</strong><span>deletions</span></div></div><p class="coverage-note">Matches collected diff: ${escapeHtml(formatStats(coverageResult.diffStats))}.</p></div>`;
const html = shell
  .replaceAll('%%DOCUMENT_TITLE%%', title)
  .replaceAll('%%REVIEW_ID%%', reviewId)
  .replaceAll('%%STYLES%%', css)
  .replaceAll('%%PAGE_TITLE%%', title)
  .replaceAll('%%PAGE_SUMMARY%%', escapeHtml(review.summary || ''))
  .replaceAll('%%COVERAGE%%', coverageHtml)
  .replaceAll('%%NAVIGATION%%', navigation)
  .replaceAll('%%SECTIONS%%', sections.join(''))
  .replaceAll('%%RUNTIME%%', runtime);
mkdirSync(dirname(outputPath), { recursive: true });
writeFileSync(outputPath, html);
console.log(`Coverage checked: diff ${formatStats(coverageResult.diffStats)}; review ${formatStats(coverageResult.reviewStats)}.`);
console.log(`Rendered ${outputPath}`);
