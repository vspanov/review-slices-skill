---
name: review-slices
description: Build a slice map for a local Git diff, GitHub pull request, or fetched review ref. Use when the user wants to review changes by feature, behavior, execution flow, or dependency instead of file order, especially for large or AI-generated diffs.
---

# Review Slices

Build a slice map. Do not perform the code review unless the user asks.

Group change blocks by behavior, not by file. Keep every change block visible.

## Workflow

1. Locate this skill directory and store it as `SKILL_DIR`.
2. Store review artifacts in a temporary review folder outside the repository being reviewed:
   - Set `REVIEW_DIR` with `mktemp -d "${TMPDIR:-/tmp}/review-slices-XXXXXX"`.
   - Use `$REVIEW_DIR/review-input.json`, `$REVIEW_DIR/review.json`, and `$REVIEW_DIR/review.html`.
3. Collect the change:
   - Local working tree: run `node "$SKILL_DIR/scripts/collect-diff.mjs" --base <ref> --output "$REVIEW_DIR/review-input.json"`.
   - GitHub pull request: run `node "$SKILL_DIR/scripts/collect-diff.mjs" --pr <number-or-url> --output "$REVIEW_DIR/review-input.json"`.
   - Fetched review ref, such as a GitLab MR head: run `node "$SKILL_DIR/scripts/collect-diff.mjs" --base <ref> --head <review-ref> --output "$REVIEW_DIR/review-input.json"`.
4. Read `$REVIEW_DIR/review-input.json` and inspect the changed symbols in their full codebase context. Treat `ignoredFiles` as intentionally excluded generated/binary noise; mention it only if the user needs full diff accounting.
5. Build the slice map: each item has a concrete relationship to its slice, or it is isolated in `orphans`.
6. Write `$REVIEW_DIR/review.json` using [references/review-schema.md](references/review-schema.md); the schema owns item wording rules.
7. Run `node "$SKILL_DIR/scripts/validate-review.mjs" "$REVIEW_DIR/review-input.json" "$REVIEW_DIR/review.json"` and check the printed coverage line.
8. If Shiki is unavailable, run `npm install --prefix "$SKILL_DIR" --ignore-scripts` after obtaining any required approval.
9. Render with `node "$SKILL_DIR/scripts/render-review.mjs" "$REVIEW_DIR/review-input.json" "$REVIEW_DIR/review.json" "$REVIEW_DIR/review.html"`; the renderer must refuse partial coverage.
10. Clean up generated JSON with `node "$SKILL_DIR/scripts/cleanup-review.mjs" "$REVIEW_DIR"` after the HTML has rendered successfully.
11. Return `$REVIEW_DIR/review.html`. Done means the HTML exists in temp storage, coverage matched, generated JSON is gone, and the response summarizes slice names, uncertain connections, orphan count, ignored generated/binary file count, and coverage totals.

The returned HTML supports local reviewer state: reviewed checkboxes and per-line comments are stored in browser `localStorage` under the rendered diff's review id.

For GitLab merge requests, first fetch the MR head to a local ref, then use the fetched-ref branch above. Example ref shape: `refs/remotes/origin/merge-requests/<id>/head`.

## Grouping Rules

Prefer concrete relationships:

1. Direct calls and returned values
2. Routes, commands, handlers, jobs, events, and listeners
3. Shared domain objects, DTOs, schemas, and persistence state
4. Interface implementations and dependency injection
5. Tests exercising the same behavior
6. Naming or proximity only as weak supporting evidence

For every slice:

- Identify the behavior.
- Identify entry points.
- Order change blocks in a useful reading sequence.
- Explain why each change block belongs.
- Use repository evidence to decide the grouping.
- Write only the concise grouping result. Do not serialize the relationship graph.

Never hide a change block because it appears generated, trivial, or unrelated. Isolate it instead.

## Coverage Check

After grouping, compare the diff against the rendered review:

- The number of assigned change blocks must equal the number of hunks in `review-input.json`.
- The assigned additions and deletions must equal the additions and deletions in `review-input.json`.
- The assigned file count must equal the changed file count represented by the collected change blocks.
- Files listed in `ignoredFiles` are outside the coverage total by design.
- Treat a mismatch as a failed slice map. Fix `review.json` before rendering or handing back the HTML.

## Review Order

Prefer:

1. Public entry point
2. Orchestration
3. Domain logic
4. Persistence and external effects
5. Tests
6. Configuration and generated artifacts

## Boundaries

- Do not claim semantic equivalence from syntax alone.
- Do not invent call edges.
- Do not treat shared imports as proof of one behavior.
- Do not let the model emit or rewrite HTML, CSS, or browser JavaScript. Always use the bundled renderer and assets.
- Do not omit uncertain or disconnected changes.
- Do not modify the branch while collecting a review.
- Do not write generated review artifacts into the repository being reviewed unless the user explicitly asks for a repo-local artifact.
- Do not return or leave `review-input.json` or `review.json` for the user after successful rendering; remove them with the cleanup script.
