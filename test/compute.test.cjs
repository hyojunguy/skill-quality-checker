/* Objective gate for the skill-quality analysis core. Run: node test/compute.test.cjs
   Loads the SHIPPED compute.js + rules + fixtures, asserts defensible properties. */
const fs = require("fs");
const path = require("path");
const { analyze, harden, normalizeSourceUrl, isCheckable, extractHarness } = require("../assets/compute.js");

const root = path.join(__dirname, "..");
const rules = JSON.parse(fs.readFileSync(path.join(root, "data/rules.json")));
const cases = JSON.parse(fs.readFileSync(path.join(root, "data/examples.json"))).cases;
const C = (id) => cases.find((c) => c.id === id);
const run = (c) => analyze(c.prompt, c.tool || "", rules);

let pass = 0, fail = 0;
function ok(name, cond) { cond ? (pass++, console.log("  PASS " + name)) : (fail++, console.log("  FAIL " + name)); }

console.log("compute.js gate:");

// 1. Fixtures land in their hand-defensible bands
for (const c of cases) {
  const r = run(c), e = c.expect;
  ok(`${c.id}: total ${r.total} in [${e.totalMin},${e.totalMax}]`, r.total >= e.totalMin && r.total <= e.totalMax);
  ok(`${c.id}: grade ${r.grade.label} in ${JSON.stringify(e.gradeIn)}`, e.gradeIn.includes(r.grade.label));
}

// 2. Structural invariants
const good = run(C("good"));
ok("total == sum of axis scores", good.total === good.axes.reduce((s, a) => s + a.score, 0));
ok("no axis exceeds its max", good.axes.every((a) => a.score <= a.max && a.score >= 0));
ok("total never exceeds 100", good.total <= 100 && good.maxTotal === 100);
ok("good beats weak", good.total > run(C("weak")).total);
ok("five axes present", good.axes.length === 5 && good.axes.map((a) => a.id).join(",") === "discoverability,scoping,actionability,guardrails,structure");

// 3. Determinism + empty safety
ok("deterministic", run(C("good")).total === analyze(C("good").prompt, "", rules).total);
const empty = analyze("", "", rules);
ok("empty -> total 0 / F", empty.total === 0 && empty.grade.label === "F");
ok("undefined input safe (no throw)", analyze(undefined, undefined, rules).total === 0);

// 4. Bilingual copy present
ok("axes carry EN+KO names & summaries", good.axes.every((a) => a.name.en && a.name.ko && a.summary.en && a.summary.ko));
ok("grade blurb bilingual", !!(good.grade.blurb.en && good.grade.blurb.ko));
let gapsOk = true;
for (const a of run(C("weak")).axes) for (const s of a.signals)
  if (!s.matched && !(s.gap && s.gap.en && s.gap.ko)) gapsOk = false;
ok("unmatched signals carry a bilingual gap", gapsOk);

// 5. Authoring-checklist generator (advisory — lists what to add for each gap)
const chk = harden(C("weak").prompt, "", rules, { mode: "gaps", lang: "en" });
ok("generator returns a non-empty checklist", typeof chk === "string" && chk.length > 40);
ok("generator includes the checklist header", /Authoring checklist/.test(chk));
ok("generator lists gap clauses (frontmatter)", /frontmatter/i.test(chk));
ok("generator deterministic", harden(C("weak").prompt, "", rules, { mode: "gaps", lang: "en" }) === chk);
ok("KO generator emits Korean header", harden(C("weak").prompt, "", rules, { mode: "all", lang: "ko" }).indexOf("저작 체크리스트") !== -1);
ok("generator keeps the pasted skill as context", harden(C("good").prompt, "", rules, { mode: "gaps", lang: "en" }).indexOf("report-to-slack") !== -1);

// 6. Source loaders (pure) — unchanged engine, still correct
ok("blob URL -> raw URL", normalizeSourceUrl("https://github.com/o/r/blob/main/skills/x/SKILL.md").rawUrl === "https://raw.githubusercontent.com/o/r/main/skills/x/SKILL.md");
ok("raw URL passes through", normalizeSourceUrl("https://raw.githubusercontent.com/o/r/main/SKILL.md").rawUrl.indexOf("raw.githubusercontent.com") !== -1);
ok("repo root -> error", !!normalizeSourceUrl("https://github.com/o/r").error);
ok("HTML content not checkable", isCheckable("<!DOCTYPE html><html></html>").ok === false);
ok("short content not checkable", isCheckable("hi").ok === false);
ok("real SKILL.md checkable", isCheckable(C("good").prompt).ok === true);
const ex = extractHarness(C("good").prompt);
ok("extract: frontmatter name", ex.meta.name === "report-to-slack");
ok("extract: analyze on extracted scores A", analyze(ex.prompt, ex.tools, rules).grade.label === "A");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
