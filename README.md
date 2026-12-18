# Review Slices Agent Skill

[Русская версия](README.ru.md)

`review-slices` builds a syntax-highlighted HTML review map from a local Git diff, GitHub pull request, or fetched review ref. It groups change blocks by behavior instead of file order, keeps related tests with the behavior they verify, validates coverage, and renders a self-contained `review.html`.

The generated HTML is interactive: reviewed items collapse, completed slices turn green, reviewer comments can be attached to individual diff lines, and a top-right toggle switches between dark and GitHub-style light themes. That local state is stored by the browser for the rendered review.

## Example output

![Review Slices example](docs/assets/review-slices-example.png)

The generated review groups PR changes by behavior instead of file order. The sidebar shows slice counts and coverage totals; each change block can be marked reviewed, collapsed, and commented on locally.

## Workflow

```text
Git diff / PR
   ↓
collect-diff.mjs
   ↓
review-input.json        ← raw changed hunks/change blocks, excluding generated/binary noise
   ↓
AI agent reads this + codebase context
   ↓
review.json              ← AI-made grouping into slices
   ↓
validate-review.mjs      ← checks every hunk is included exactly once
   ↓
render-review.mjs
   ↓
review.html              ← self-contained HTML with CSS + JS + rendered code inline
   ↓
cleanup-review.mjs       ← removes review-input.json + review.json
```

AI is only used for the judgment-heavy step: reading the PR or diff with the relevant codebase context and writing the `review.json` slice map. Collection, generated lockfile/binary filtering, validation, syntax highlighting, HTML rendering, local review state, comments, and cleanup are handled by scripts, so repeated renders and UI interactions are token-efficient.

## Install

This fork of [Marcel-Wil/review-slices-skill](https://github.com/Marcel-Wil/review-slices-skill) includes a marketplace for Codex and Claude Code. Choose one installation method per client. Git, Node.js and npm are required.

### Codex plugin

```sh
codex plugin marketplace add vspanov/review-slices-skill
codex plugin add review-slices@vspanov-review-slices
```

### Claude Code plugin

Run these commands in Claude Code.

```text
/plugin marketplace add vspanov/review-slices-skill
/plugin install review-slices@vspanov-review-slices
```

Start a new session and ask the agent to use Review Slices on your diff. The first render may require approval to install Shiki in the installed skill directory.

### Standalone skill

This is an agent skill, not a Codex-only skill. Any AI agent/runtime that can read the `SKILL.md` instructions and run the bundled Node scripts can use it.

For Codex, copy the skill folder into your local skills directory:

```bash
cp -R skills/review-slices ~/.codex/skills/review-slices
npm install --prefix ~/.codex/skills/review-slices --ignore-scripts
```

Then invoke it from your agent. In Codex, for example:

```text
Use $review-slices to group this diff into functional review slices and render the review.
```

## Repository layout

```text
skills/review-slices/
  SKILL.md
  agents/openai.yaml
  assets/
  references/
  scripts/
  package.json
  package-lock.json
tests/review-slices/
```

The installable skill lives entirely in `skills/review-slices/`. Tests and repo documentation stay outside the skill folder so the agent only loads the skill payload.

## Runtime behavior

The skill writes temporary artifacts to a `review-slices-*` directory under the system temp directory, outside the repository being reviewed:

- `review-input.json`
- `review.json`
- `review.html`

After successful rendering, the cleanup script removes the JSON files and leaves only `review.html`. This keeps the reviewed repository clean without requiring a `.gitignore` entry. Generated dependency lockfiles such as `composer.lock` and binary diffs are ignored by default so they do not dominate the slice map.

## Development

Install the skill dependencies before running tests:

```bash
npm install --prefix skills/review-slices --ignore-scripts
npm test
```
