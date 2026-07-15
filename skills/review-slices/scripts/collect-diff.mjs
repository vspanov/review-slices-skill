#!/usr/bin/env node

import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const defaultIgnoredPathPatterns = [
  /(^|\/)composer\.lock$/i,
  /(^|\/)package-lock\.json$/i,
  /(^|\/)pnpm-lock\.yaml$/i,
  /(^|\/)yarn\.lock$/i,
  /(^|\/)bun\.lockb$/i,
  /(^|\/)bun\.lock$/i,
  /(^|\/)Pipfile\.lock$/i,
  /(^|\/)poetry\.lock$/i,
  /(^|\/)Cargo\.lock$/i,
  /(^|\/)Gemfile\.lock$/i
];

function fail(message) {
  console.error(`review-slices: ${message}`);
  process.exit(1);
}

function command(name, args) {
  try {
    return execFileSync(name, args, { encoding: 'utf8', maxBuffer: 100 * 1024 * 1024 });
  } catch (error) {
    fail(error.stderr?.trim() || error.message);
  }
}

function argumentsFrom(argv) {
  const result = {};
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (!argument.startsWith('--')) fail(`unexpected argument: ${argument}`);
    const value = argv[index + 1];
    if (!value || value.startsWith('--')) fail(`missing value for ${argument}`);
    result[argument.slice(2)] = value;
    index += 1;
  }
  return result;
}

function classifyPath(filePath = '') {
  const path = filePath.replaceAll('\\', '/');
  const filename = path.split('/').pop() || '';
  if (/(^|\/)(__tests__|tests?|specs?|Feature|Unit|Browser)(\/|$)/i.test(path) || /\.(test|spec)\.[^.]+$/i.test(filename) || /Test\.[^.]+$/i.test(filename)) return 'test';
  if (/(^|\/)(fixtures?|factories|mocks?|snapshots?|stubs?)(\/|$)/i.test(path) || /(^|\/)(phpunit\.xml|pest\.php|jest\.config\.|vitest\.config\.)/i.test(path)) return 'test-support';
  if (/(^|\/)(docs?|documentation)(\/|$)/i.test(path) || /\.(md|mdx|rst|adoc)$/i.test(filename)) return 'docs';
  if (/(^|\/)(config|configs?)(\/|$)/i.test(path) || /\.(json|ya?ml|toml|ini|env|lock)$/i.test(filename)) return 'config';
  return 'source';
}

function normalizedPath(filePath = '') {
  return filePath.replaceAll('\\', '/');
}

function isIgnoredPath(filePath = '') {
  const path = normalizedPath(filePath);
  return defaultIgnoredPathPatterns.some(pattern => pattern.test(path));
}

function parsePatch(patch) {
  const files = [];
  const ignoredFiles = [];
  const rawHunks = [];
  let file = null;
  let hunk = null;

  for (const line of patch.split('\n')) {
    if (line.startsWith('diff --git ')) {
      if (file) files.push(file);
      file = { oldPath: null, newPath: null, status: 'modified', hunkIds: [] };
      hunk = null;
      continue;
    }
    if (!file) continue;
    if (line.startsWith('Binary files ') || line.startsWith('GIT binary patch')) {
      file.binary = true;
      continue;
    }
    if (line.startsWith('rename from ')) {
      file.oldPath = line.slice(12);
      file.status = 'renamed';
      continue;
    }
    if (line.startsWith('rename to ')) {
      file.newPath = line.slice(10);
      continue;
    }
    if (line.startsWith('deleted file mode ')) file.status = 'deleted';
    if (line.startsWith('new file mode ')) file.status = 'added';
    if (line.startsWith('--- ')) {
      const path = line.slice(4);
      file.oldPath = path === '/dev/null' ? null : path.replace(/^a\//, '');
      continue;
    }
    if (line.startsWith('+++ ')) {
      const path = line.slice(4);
      file.newPath = path === '/dev/null' ? null : path.replace(/^b\//, '');
      continue;
    }
    const match = line.match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(.*)$/);
    if (match) {
      const hunkFile = file.newPath || file.oldPath;
      if (isIgnoredPath(hunkFile)) {
        file.ignored = true;
        hunk = null;
        continue;
      }
      hunk = {
        file: hunkFile,
        oldStart: Number(match[1]),
        oldCount: Number(match[2] || 1),
        newStart: Number(match[3]),
        newCount: Number(match[4] || 1),
        heading: match[5].trim(),
        lines: []
      };
      rawHunks.push(hunk);
      continue;
    }
    if (hunk && (/^[ +\\-]/).test(line)) hunk.lines.push(line);
  }
  if (file) files.push(file);

  for (const changedFile of files) {
    const filePath = changedFile.newPath || changedFile.oldPath;
    if (!filePath) continue;
    if (changedFile.binary || isIgnoredPath(filePath)) {
      ignoredFiles.push({
        path: filePath,
        reason: changedFile.binary ? 'binary diff' : 'generated dependency lockfile'
      });
    }
  }

  // Git may merge unrelated nearby edits into one hunk. Split each hunk into
  // contiguous change blocks so the reviewer can group methods independently.
  const hunks = [];
  for (const rawHunk of rawHunks) {
    let oldLine = rawHunk.oldStart;
    let newLine = rawHunk.newStart;
    let block = null;
    const flush = () => {
      if (!block) return;
      block.id = `H${String(hunks.length + 1).padStart(3, '0')}`;
      hunks.push(block);
      block = null;
    };
    for (const line of rawHunk.lines) {
      if (line.startsWith('\\')) continue;
      const prefix = line[0];
      if (prefix === ' ') {
        flush();
        oldLine += 1;
        newLine += 1;
        continue;
      }
      if (!block) {
        block = { id: null, file: rawHunk.file, kind: classifyPath(rawHunk.file), oldStart: oldLine, oldCount: 0, newStart: newLine, newCount: 0, heading: rawHunk.heading, lines: [] };
      }
      block.lines.push(line);
      if (prefix === '-') {
        block.oldCount += 1;
        oldLine += 1;
      }
      if (prefix === '+') {
        block.newCount += 1;
        newLine += 1;
      }
    }
    flush();
  }
  const filteredFiles = files.filter(item => (item.oldPath || item.newPath) && !item.binary && !isIgnoredPath(item.newPath || item.oldPath));
  for (const changedFile of filteredFiles) changedFile.hunkIds = hunks.filter(hunkItem => hunkItem.file === (changedFile.newPath || changedFile.oldPath)).map(hunkItem => hunkItem.id);
  return { files: filteredFiles, hunks, ignoredFiles };
}

const args = argumentsFrom(process.argv.slice(2));
if (args.pr && (args.base || args.head)) fail('use --pr by itself, or use --base with optional --head');
if (args.head && !args.base) fail('use --head with --base');
const output = args.output || 'review-input.json';
let patch;
let source;

if (args.pr) {
  const metadata = JSON.parse(command('gh', ['pr', 'view', args.pr, '--json', 'number,title,url,baseRefName,baseRefOid,headRefName,headRefOid']));
  patch = command('gh', ['pr', 'diff', args.pr, '--patch']);
  source = { type: 'pull-request', ...metadata };
} else {
  const base = args.base || 'main';
  command('git', ['rev-parse', '--verify', base]);
  const headRef = args.head || 'HEAD';
  command('git', ['rev-parse', '--verify', headRef]);
  const head = command('git', ['rev-parse', headRef]).trim();
  const mergeBase = command('git', ['merge-base', base, headRef]).trim();
  if (args.head) {
    patch = command('git', ['diff', '--find-renames', '--no-ext-diff', '--no-color', '--unified=3', mergeBase, headRef]);
    source = { type: 'local-ref', base, headRef, mergeBase, head };
  } else {
    // Compare the merge base with the working tree so committed, staged, and
    // unstaged branch changes are reviewed together.
    patch = command('git', ['diff', '--find-renames', '--no-ext-diff', '--no-color', '--unified=3', mergeBase]);
    source = { type: 'local', base, mergeBase, head };
  }
}

const parsed = parsePatch(patch);
if (parsed.hunks.length === 0) fail('no textual diff hunks found');
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, `${JSON.stringify({ version: 1, source, ...parsed }, null, 2)}\n`);
const ignoredMessage = parsed.ignoredFiles.length ? `; ignored ${parsed.ignoredFiles.length} generated/binary files` : '';
console.log(`Collected ${parsed.hunks.length} hunks across ${parsed.files.length} files into ${output}${ignoredMessage}`);
