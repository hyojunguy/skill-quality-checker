# Skill Quality Checker

**Is your `SKILL.md` actually good?** Paste a skill (or load one by URL / drag-drop
/ from skills.sh) and a free, 100% client-side static analyzer scores its
**authoring quality** on five axes — **Discoverability · Scope · Actionability ·
Guardrails · Structure** — and shows exactly what to add. A SKILL.md linter.

**Live:** https://hyojunguy.github.io/skill-quality-checker/

> This scores **skill quality** (how well a SKILL.md is authored). To score
> whether a system prompt + tools form a robust **agent harness** (loop /
> verification / tracing / memory / safety), use the sibling tool
> [harness-quality-checker](https://hyojunguy.github.io/harness-quality-checker/).
> They share the same engine; only the rubric (`data/rules.json`) differs.

- **No key, no login, no server, no data egress.** Everything runs in your browser.
- **Bilingual.** EN/KO toggle (Korean by default) for the whole UI, the axis explanations, and the generated checklist.
- **Load without copy-paste.** Paste a GitHub raw/blob URL, drop a file, or pick from a snapshot of popular skills.sh skills — each fetched from GitHub raw (CORS-open) and scored locally.
- **Transparent.** The rubric is `data/rules.json`; an independent Python audit re-derives every score and must reach byte-parity with the shipped JS in CI.

## The five authoring axes

| Axis | Question it asks |
|---|---|
| **Discoverability** | Does the frontmatter `name` + `description` carry "Use when …" triggers and "Do NOT use …" anti-triggers, so the router finds and correctly fires it? |
| **Scope & Boundaries** | One job, with explicit inputs, outputs, and non-goals — or a sprawling catch-all? |
| **Actionability** | Concrete numbered steps, runnable commands, worked examples, and an explicit output format — or an essay? |
| **Guardrails & Gotchas** | Failure modes, anti-patterns, hard constraints, and a fallback path — the highest-density part of a skill? |
| **Structure & Economy** | Headings, progressive disclosure (heavy detail split into REFERENCE.md), tables/lists, and concision? |

Each axis scores `0–20`; total `0–100` maps to `A–F`.

## Generate an authoring checklist

Give it a thin skill and the **Generate** button lists the exact clause to add
for each missing axis — a to-do list to fix the SKILL.md (not a finished file).
Deterministic, no model call.

## Run the gates locally

```bash
node test/compute.test.cjs                                   # unit gate
node audit/js_compute_dump.cjs > /tmp/js.json \
  && python3 audit/reference_audit.py /tmp/js.json           # independent audit (JS<->Python parity)
python3 -m http.server 8080                                  # preview at http://localhost:8080
```

No dependencies. Refresh the skills.sh snapshot with `node tools/build_skills_catalog.cjs > data/skills.json`.

Built from the [agent-webtool-template](https://github.com/hyojunguy/agent-webtool-template)
pattern, sharing the [harness-quality-checker](https://github.com/hyojunguy/harness-quality-checker)
engine with a different rubric.

## License

MIT.
