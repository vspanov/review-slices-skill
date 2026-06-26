#!/usr/bin/env node

import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const collect = new URL('../../skills/review-slices/scripts/collect-diff.mjs', import.meta.url).pathname;

function run(command, args, options = {}) {
  return execFileSync(command, args, { encoding: 'utf8', stdio: 'pipe', ...options });
}

const repo = mkdtempSync(join(tmpdir(), 'review-slices-head-'));
run('git', ['init', repo]);
run('git', ['config', 'user.email', 'review-slices@example.test'], { cwd: repo });
run('git', ['config', 'user.name', 'Review Slices'], { cwd: repo });
run('git', ['config', 'commit.gpgsign', 'false'], { cwd: repo });
writeFileSync(join(repo, 'example.txt'), 'old\n');
run('git', ['add', 'example.txt'], { cwd: repo });
run('git', ['commit', '-m', 'initial'], { cwd: repo });
run('git', ['branch', '-M', 'main'], { cwd: repo });
run('git', ['switch', '-c', 'review/mr-1'], { cwd: repo });
writeFileSync(join(repo, 'example.txt'), 'new\n');
run('git', ['add', 'example.txt'], { cwd: repo });
run('git', ['commit', '-m', 'change example'], { cwd: repo });
run('git', ['switch', 'main'], { cwd: repo });

const output = join(repo, 'review-slices', 'review-input.json');
const stdout = run('node', [collect, '--base', 'main', '--head', 'review/mr-1', '--output', output], { cwd: repo });
if (!stdout.includes('Collected 1 hunks') || !existsSync(output)) {
  throw new Error(`Expected --head collection to create review input, got: ${stdout}`);
}

const input = JSON.parse(readFileSync(output, 'utf8'));
if (input.source.type !== 'local-ref' || input.source.headRef !== 'review/mr-1') {
  throw new Error(`Expected local-ref source metadata, got ${JSON.stringify(input.source)}`);
}
if (input.hunks.length !== 1 || !input.hunks[0].lines.includes('+new')) {
  throw new Error('Expected collected hunk from review ref.');
}

console.log('Review head ref collection passed.');
