#!/usr/bin/env node

import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const collect = new URL('../../skills/review-slices/scripts/collect-diff.mjs', import.meta.url).pathname;

function run(command, args, options = {}) {
  return execFileSync(command, args, { encoding: 'utf8', stdio: 'pipe', ...options });
}

const parent = mkdtempSync(join(tmpdir(), 'review-slices-ignore-'));
const repo = join(parent, 'repo');
const output = join(parent, 'review-slices', 'review-input.json');

run('git', ['init', repo]);
run('git', ['config', 'user.email', 'review-slices@example.test'], { cwd: repo });
run('git', ['config', 'user.name', 'Review Slices'], { cwd: repo });
run('git', ['config', 'commit.gpgsign', 'false'], { cwd: repo });

writeFileSync(join(repo, 'composer.lock'), '{"packages":[]}\n');
writeFileSync(join(repo, 'src.php'), "<?php\nreturn 'old';\n");
run('git', ['add', 'composer.lock', 'src.php'], { cwd: repo });
run('git', ['commit', '-m', 'initial'], { cwd: repo });
run('git', ['branch', '-M', 'main'], { cwd: repo });

writeFileSync(join(repo, 'composer.lock'), '{"packages":[{"name":"noise/package"}]}\n');
writeFileSync(join(repo, 'src.php'), "<?php\nreturn 'new';\n");

const collected = run('node', [collect, '--base', 'main', '--output', output], { cwd: repo });
if (!collected.includes('Collected 1 hunks across 1 files') || !collected.includes('ignored 1 generated/binary files')) {
  throw new Error(`Expected collect-diff to ignore composer.lock and collect source only, got: ${collected}`);
}
if (!existsSync(output)) throw new Error(`Expected ${output} to exist.`);

const input = JSON.parse(readFileSync(output, 'utf8'));
if (input.hunks.length !== 1 || input.hunks[0].file !== 'src.php') {
  throw new Error(`Expected only src.php hunk, got ${JSON.stringify(input.hunks)}`);
}
if (input.files.length !== 1 || input.files[0].newPath !== 'src.php') {
  throw new Error(`Expected only src.php file, got ${JSON.stringify(input.files)}`);
}
if (input.ignoredFiles.length !== 1 || input.ignoredFiles[0].path !== 'composer.lock' || input.ignoredFiles[0].reason !== 'generated dependency lockfile') {
  throw new Error(`Expected composer.lock ignored metadata, got ${JSON.stringify(input.ignoredFiles)}`);
}

console.log('Review generated-file ignore validation passed.');
