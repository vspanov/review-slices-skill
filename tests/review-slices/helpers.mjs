import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export function scriptPath(filename) {
  return fileURLToPath(new URL(`../../skills/review-slices/scripts/${filename}`, import.meta.url));
}

export function initTestRepo(repo) {
  // The collector inherits the same isolated Git config as the fixture commands.
  process.env.GIT_CONFIG_NOSYSTEM = '1';
  process.env.GIT_CONFIG_GLOBAL = join(repo, '.gitconfig');
  execFileSync('git', ['init', '--initial-branch=main', repo], { stdio: 'pipe' });
  execFileSync('git', ['config', 'user.email', 'review-slices@example.test'], { cwd: repo });
  execFileSync('git', ['config', 'user.name', 'Review Slices'], { cwd: repo });
}
