# Review JSON Schema

Write one JSON object. The collector splits nearby Git hunks into reviewable change blocks; reference those `H001`-style IDs exactly.

```json
{
  "title": "User age changes",
  "summary": "Stores user age and verifies profile rendering.",
  "slices": [
    {
      "id": "store-user-age",
      "title": "Store user age",
      "summary": "Adds an age value to users and covers profile display.",
      "entryPoints": ["UserProfile::render"],
      "confidence": "high",
      "items": [
        {
          "hunkId": "H001",
          "symbol": "Age",
          "role": "import"
        },
        {
          "hunkId": "H002",
          "symbol": "User::$age",
          "role": "property",
          "why": "Stores the user's age."
        },
        {
          "hunkId": "H003",
          "symbol": "UserProfileTest::shows_age",
          "role": "test",
          "why": "Covers profile rendering with age."
        }
      ]
    }
  ],
  "orphans": [
    {
      "hunkId": "H009",
      "symbol": "Formatter::normalize",
      "reason": "No relationship with another changed symbol was found."
    }
  ]
}
```

## Constraints

- Use `high`, `medium`, or `low` for confidence.
- Reference change-block IDs from `review-input.json` exactly. The collector splits nearby Git hunks at unchanged lines so separate methods can be grouped independently.
- Assign every hunk exactly once across `slices[].items` and `orphans`.
- The validator and renderer compare assigned hunks, changed files, additions, and deletions against `review-input.json`; fix any mismatch before returning HTML.
- Give each slice a unique lowercase hyphenated ID.
- Keep items in review order.
- Keep related tests inside the behavior slice they verify, after the implementation hunks.
- Use a standalone test slice only for test infrastructure, shared test helpers, or tests-only diffs where no changed implementation owns the behavior.
- Do not create generic slices named `Tests`, `Endpoint tests`, or `Regression tests` when the tested behavior also appears in the diff.
- Keep `why` to one short sentence.
- For import-only hunks, set `role` to `import` and omit `why`.
- For properties, fields, constants, and variables, make `why` explain the value's purpose, not just which class or method processes it.
- For test hunks, make `role` start with `test` or `test support` and make `why` name the behavior under test.
- Do not emit `connections`, relationship graphs, or evidence lists.
- Lower the slice confidence when framework magic, reflection, runtime registration, or database state makes the grouping uncertain.
