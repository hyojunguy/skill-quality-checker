/* ─────────────────────────────────────────────────────────────────────────
   skill-quality-checker — DOM wiring (EN/KO) + source loaders.
   Scoring, the authoring-checklist generator, URL-normalization, the
   checkable-gate, and markdown extraction all live in compute.js (pure). This
   file fetches the rubric + skill catalog, wires the SKILL.md textarea / URL /
   drag-drop / skills.sh picker, runs the pre-flight gate before scoring, and
   renders in the selected language. User strings are escaped before insertion.
   ───────────────────────────────────────────────────────────────────────── */
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const promptEl = $("prompt"), out = $("out"), badge = $("gradeBadge"), genOut = $("genOut");
  const srcUrl = $("srcUrl"), skillSelect = $("skillSelect"), dropZone = $("dropZone"), fileInput = $("fileInput"),
    loadStatus = $("loadStatus");
  let rules = null, examples = null, skills = null, lang = "ko";
  const mode = () => (document.querySelector('input[name="genmode"]:checked') || {}).value || "gaps";

  const I18N = {
    en: {
      sub: 'Paste a <b>SKILL.md</b> — or <b>load one by URL / file / from skills.sh</b>. A rule-based static analyzer scores its authoring quality on five axes — <b>Discoverability · Scope · Actionability · Guardrails · Structure</b> — and shows exactly what to add. This checks <b>skill quality</b>; for an agent loop\'s <b>harness</b>, use <a href="https://hyojunguy.github.io/harness-quality-checker/">harness-quality-checker</a>. <b>No key · no server · no data leaves your browser.</b>',
      inHead: "Input", loadFrom: "Load from a URL, file, or skills.sh", fetch: "Fetch", check: "Check",
      dropText: "Drop a SKILL.md here, or ", browse: "browse", skillPlaceholder: "Browse popular skills (skills.sh)…",
      harnessXlink: 'Checking an agent <b>harness</b> (system prompt + tools), not a skill? → <a href="https://hyojunguy.github.io/harness-quality-checker/">harness-quality-checker</a>',
      lblPrompt: "SKILL.md", hintPrompt: "frontmatter + body of the skill",
      exStrong: "Good example (reference)", exWeak: "Load weak example", clear: "Clear",
      scoreHead: "Score", placeholder: "Paste a SKILL.md, load a file, or pick a skill to see the five-axis breakdown.",
      genHead: "Generate an authoring checklist", modeGaps: "Only the gaps", modeAll: "Full checklist",
      genSub: "Lists the exact clause to add for each axis you're missing — a to-do list to fix the skill, not a finished SKILL.md. No model call; runs in your browser.",
      gen: "Generate", copy: "Copy", copied: "Copied ✓", genPlaceholder: "The authoring checklist appears here…",
      signalsPresent: (n) => n + " signal(s) present",
      busy: "Fetching…", loadedOk: (n) => "Loaded ✓ " + (n ? "(" + n + ")" : ""),
      fetchFail: (m) => "Couldn't fetch (" + m + "). If it's a private repo or a non-CORS host, download the file and drop it here.",
      howAxesSummary: "What the five axes mean",
      howAxesBody: "<ul><li><b>Discoverability</b> — frontmatter <code>name</code> + <code>description</code> with 'Use when …' triggers and 'Do NOT use …' anti-triggers, so the router finds it and fires it on the right requests.</li><li><b>Scope &amp; Boundaries</b> — one job, explicit inputs and outputs, and non-goals — so it stays reusable and doesn't overlap its neighbors.</li><li><b>Actionability</b> — concrete numbered steps, runnable commands, worked examples, and an explicit output format — executable, not an essay.</li><li><b>Guardrails &amp; Gotchas</b> — failure modes, anti-patterns, hard constraints, and a fallback path. The highest-density part of a skill.</li><li><b>Structure &amp; Economy</b> — headings, progressive disclosure (split heavy detail into REFERENCE.md), tables/lists, and concision — a skill is a per-session token tax.</li></ul><p class='dim'>This is about how well a SKILL.md is <em>authored</em> — not whether it drives a robust agent loop (that's <a href='https://hyojunguy.github.io/harness-quality-checker/'>harness-quality-checker</a>).</p>",
      howScoreSummary: "How the score works (and its limits)",
      howScoreBody: "<ul><li>Each axis has weighted <b>signals</b> — regex phrase patterns matched against the SKILL.md text. A signal counts if its phrasing appears.</li><li>Axis score = <code>min(20, sum of matched signal weights)</code>. Total = sum of the five axes = <code>0–100</code>, mapped to a letter grade.</li><li>The <b>Generate</b> button lists the canonical clause for each missing signal — an authoring checklist, not a finished file.</li><li>Loading a URL/file fetches only the raw text (GitHub raw is CORS-open); skills.sh is snapshotted into <code>data/skills.json</code> because it sends no CORS header. Everything is analyzed locally.</li><li><b>Limits:</b> a <em>lint</em>, not a proof. It reads phrasing, so it can miss an idea worded unusually, or credit a phrase that's present but shallow. A low score means \"make these things explicit,\" not \"this skill is useless.\"</li></ul>",
      footer: '100% client-side · <a href="https://github.com/hyojunguy/skill-quality-checker">GitHub</a> · MIT · a vendor-neutral SKILL.md linter. Scores are heuristic estimates, not a guarantee.',
      loadErr: (m) => 'Could not load the rubric (' + esc(m) + "). Serve over http (e.g. <code>python3 -m http.server</code>), not file://."
    },
    ko: {
      sub: '<b>SKILL.md</b>를 붙여넣거나 — <b>URL·파일·skills.sh에서 불러오세요</b>. 규칙 기반 정적 분석기가 저작 품질을 5축 — <b>발견성 · 범위 · 실행가능성 · 가드레일 · 구조</b> — 으로 채점하고 무엇을 더할지 정확히 알려줍니다. 이건 <b>스킬 품질</b> 검사예요; 에이전트 루프의 <b>하네스</b>는 <a href="https://hyojunguy.github.io/harness-quality-checker/">harness-quality-checker</a>를 쓰세요. <b>키 없음 · 서버 없음 · 데이터가 브라우저를 벗어나지 않음.</b>',
      inHead: "입력", loadFrom: "URL·파일·skills.sh에서 불러오기", fetch: "가져오기", check: "검사",
      dropText: "SKILL.md 파일을 여기에 놓거나, ", browse: "찾아보기", skillPlaceholder: "인기 스킬 둘러보기 (skills.sh)…",
      harnessXlink: '스킬이 아니라 에이전트 <b>하네스</b>(시스템 프롬프트 + 툴)를 검사하나요? → <a href="https://hyojunguy.github.io/harness-quality-checker/">harness-quality-checker</a>',
      lblPrompt: "SKILL.md", hintPrompt: "스킬의 frontmatter + 본문",
      exStrong: "좋은 예시 (참고)", exWeak: "약한 예시 불러오기", clear: "지우기",
      scoreHead: "점수", placeholder: "SKILL.md를 붙여넣거나, 파일을 불러오거나, 스킬을 고르면 5축 분석이 표시됩니다.",
      genHead: "저작 체크리스트 생성", modeGaps: "빈틈만", modeAll: "전체 체크리스트",
      genSub: "빠진 축마다 추가할 정본 조항을 나열합니다 — 완성된 SKILL.md가 아니라 스킬을 고치기 위한 할 일 목록입니다. 모델 호출 없이 브라우저에서 실행됩니다.",
      gen: "생성", copy: "복사", copied: "복사됨 ✓", genPlaceholder: "여기에 저작 체크리스트가 나타납니다…",
      signalsPresent: (n) => "충족된 신호 " + n + "개",
      busy: "가져오는 중…", loadedOk: (n) => "불러옴 ✓ " + (n ? "(" + n + ")" : ""),
      fetchFail: (m) => "가져오지 못했습니다 (" + m + "). 비공개 저장소이거나 CORS 미허용 호스트면, 파일을 내려받아 여기에 끌어다 놓으세요.",
      howAxesSummary: "다섯 축의 의미",
      howAxesBody: "<ul><li><b>발견성(Discoverability)</b> — frontmatter <code>name</code> + <code>description</code>에 'Use when …' 트리거와 'Do NOT use …' 안티트리거가 있어 라우터가 찾아 올바른 요청에 발동한다.</li><li><b>범위·경계(Scope)</b> — 한 직무, 명시적 입력·출력, 비목표 — 재사용성을 유지하고 이웃 스킬과 겹치지 않는다.</li><li><b>실행가능성(Actionability)</b> — 구체적 번호 단계, 실행 명령, 완성 예시, 명시적 출력 포맷 — 에세이가 아니라 실행 가능.</li><li><b>가드레일·함정(Guardrails)</b> — 실패 모드, 안티패턴, 강한 제약, 폴백 경로. 스킬에서 밀도가 가장 높은 부분.</li><li><b>구조·경제성(Structure)</b> — 헤딩, 점진적 공개(무거운 세부는 REFERENCE.md로), 표/리스트, 간결함 — 스킬은 매 세션 토큰 세금이다.</li></ul><p class='dim'>이건 SKILL.md가 얼마나 잘 <em>저작</em>됐는지에 대한 것이지, 견고한 에이전트 루프를 구동하는지가 아닙니다(그건 <a href='https://hyojunguy.github.io/harness-quality-checker/'>harness-quality-checker</a>).</p>",
      howScoreSummary: "채점 방식 (그리고 한계)",
      howScoreBody: "<ul><li>각 축은 가중 <b>신호</b>(SKILL.md 텍스트에 매칭되는 정규식 문구 패턴)를 가집니다. 해당 문구가 나타나면 카운트됩니다.</li><li>축 점수 = <code>min(20, 매칭 신호 가중치 합)</code>. 총점 = 5축 합 = <code>0–100</code>, 등급으로 매핑.</li><li><b>생성</b> 버튼은 빠진 신호마다 정본 조항을 나열합니다 — 완성 파일이 아니라 저작 체크리스트.</li><li>URL/파일 불러오기는 원문 텍스트만 가져옵니다(GitHub raw는 CORS 열림). skills.sh는 CORS 헤더를 안 줘서 <code>data/skills.json</code>에 스냅샷했습니다. 분석은 전부 로컬.</li><li><b>한계:</b> <em>린트</em>이지 증명이 아닙니다. 문구를 읽으므로 특이 표현을 놓치거나 얕은 문구에 점수를 줄 수 있습니다. 낮은 점수는 \"이것들을 명시하라\"는 뜻이지 \"쓸모없다\"가 아닙니다.</li></ul>",
      footer: '100% 클라이언트 사이드 · <a href="https://github.com/hyojunguy/skill-quality-checker">GitHub</a> · MIT · 벤더 중립 SKILL.md 린터. 점수는 휴리스틱 추정치이며 보장이 아닙니다.',
      loadErr: (m) => '루브릭을 불러오지 못했습니다 (' + esc(m) + "). file:// 이 아니라 http로 서빙하세요 (예: <code>python3 -m http.server</code>)."
    }
  };

  function applyChrome() {
    const t = I18N[lang];
    document.documentElement.lang = lang;
    $("sub").innerHTML = t.sub;
    $("inHead").firstChild.nodeValue = t.inHead + " ";
    $("loadFromLbl").textContent = t.loadFrom;
    $("btnFetch").textContent = t.fetch;
    $("btnCheckSkill").textContent = t.check;
    $("dropText").textContent = t.dropText;
    $("browseLbl").textContent = t.browse;
    if (skillSelect.options[0]) skillSelect.options[0].textContent = t.skillPlaceholder;
    $("harnessXlink").innerHTML = t.harnessXlink;
    $("lblPrompt").childNodes[0].nodeValue = t.lblPrompt + " ";
    $("hintPrompt").textContent = t.hintPrompt;
    $("exStrong").textContent = t.exStrong;
    $("exWeak").textContent = t.exWeak;
    $("btnClear").textContent = t.clear;
    $("scoreHead").textContent = t.scoreHead;
    $("genHead").textContent = t.genHead;
    $("modeGaps").textContent = t.modeGaps;
    $("modeAll").textContent = t.modeAll;
    $("genSub").textContent = t.genSub;
    $("btnGen").textContent = t.gen;
    $("btnCopy").textContent = t.copy;
    genOut.setAttribute("placeholder", t.genPlaceholder);
    $("howAxesSummary").textContent = t.howAxesSummary;
    $("howAxesBody").innerHTML = t.howAxesBody;
    $("howScoreSummary").textContent = t.howScoreSummary;
    $("howScoreBody").innerHTML = t.howScoreBody;
    $("footer").innerHTML = t.footer;
    const ph = $("placeholder"); if (ph) ph.textContent = t.placeholder;
  }

  function setStatus(kind, msg) { loadStatus.className = "load-status " + (kind || ""); loadStatus.innerHTML = msg || ""; }

  function render() {
    if (!rules) return;
    const t = I18N[lang];
    if (!promptEl.value.trim()) { badge.textContent = ""; out.innerHTML = '<p class="dim" id="placeholder">' + esc(t.placeholder) + "</p>"; return; }
    let r;
    try { r = HarnessCheck.analyze(promptEl.value, "", rules); }
    catch (e) { out.innerHTML = '<div class="err">Analysis error: <code>' + esc(e && e.message) + "</code></div>"; return; }

    badge.innerHTML = '<span class="badge ' + (r.total >= 70 ? "ok" : r.total >= 55 ? "warn" : "no") + '">' + r.total + " / 100</span>";
    let html = '<div class="grade-hero"><span class="grade-letter g-' + esc(String(r.grade.label).toLowerCase()) + '">' + esc(r.grade.label) +
      '</span><span class="grade-total">' + r.total + " / 100</span></div>" +
      '<p class="grade-blurb">' + esc(r.grade.blurb[lang]) + "</p>";

    r.axes.forEach(function (a) {
      const pct = Math.round((a.score / a.max) * 100);
      html += '<div class="axis"><div class="axis-head"><span class="axis-name">' + esc(a.name[lang]) +
        '</span><span class="axis-score"><b>' + a.score + "</b> / " + a.max + "</span></div>" +
        '<div class="bar"><div class="fill" style="width:' + pct + '%"></div></div>' +
        '<p class="axis-summary">' + esc(a.summary[lang]) + "</p>";
      const oks = a.signals.filter(function (s) { return s.matched; });
      a.signals.filter(function (s) { return !s.matched; })
        .forEach(function (s) { html += '<div class="sig gap"><span class="mk">→</span><span>' + esc(s.gap[lang]) + "</span></div>"; });
      if (oks.length) {
        html += '<details class="axis-sigs"><summary>' + esc(t.signalsPresent(oks.length)) + "</summary>";
        oks.forEach(function (s) { html += '<div class="sig ok"><span class="mk">✓</span><span>' + esc(s.present[lang]) + "</span></div>"; });
        html += "</details>";
      }
      html += "</div>";
    });
    out.innerHTML = html;
  }

  function generate() {
    if (!rules) return;
    try { genOut.value = HarnessCheck.harden(promptEl.value, "", rules, { lang: lang, mode: mode() }); }
    catch (e) { genOut.value = "error: " + (e && e.message); }
    $("btnCopy").disabled = !genOut.value;
  }

  function copyGen() {
    if (!genOut.value) return;
    const done = function () { const b = $("btnCopy"); b.textContent = I18N[lang].copied; setTimeout(function () { b.textContent = I18N[lang].copy; }, 1400); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(genOut.value).then(done, done);
    else { genOut.select(); try { document.execCommand("copy"); } catch (e) {} done(); }
  }

  function ingestText(text, label) {
    const chk = HarnessCheck.isCheckable(text);
    if (!chk.ok) { setStatus("err", esc(chk.reason)); return false; }
    const ex = HarnessCheck.extractHarness(text);
    promptEl.value = ex.prompt;
    setStatus("ok", esc(I18N[lang].loadedOk(ex.meta.name || label || "")));
    render();
    return true;
  }

  function fetchAndLoad(rawUrl) {
    setStatus("busy", esc(I18N[lang].busy));
    fetch(rawUrl).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); })
      .then(function (txt) { ingestText(txt, rawUrl.split("/").pop()); })
      .catch(function (e) { setStatus("err", I18N[lang].fetchFail(esc(e && e.message))); });
  }

  function fetchFromInput() {
    const norm = HarnessCheck.normalizeSourceUrl(srcUrl.value);
    if (norm.error) { setStatus("err", esc(norm.error)); return; }
    fetchAndLoad(norm.rawUrl);
  }

  function loadExample(id) {
    if (id === "clear") { promptEl.value = ""; genOut.value = ""; $("btnCopy").disabled = true; setStatus("", ""); render(); return; }
    if (!examples) return;
    const c = examples.cases.find(function (x) { return x.id === id; });
    if (!c) return;
    promptEl.value = c.prompt; setStatus("", ""); render();
  }

  function populateSkills() {
    if (!skills || !skills.skills) return;
    const ph = document.createElement("option"); ph.value = ""; ph.textContent = I18N[lang].skillPlaceholder;
    skillSelect.appendChild(ph);
    skills.skills.forEach(function (s) {
      const o = document.createElement("option");
      o.value = s.rawUrl;
      const k = s.installs >= 1000 ? Math.round(s.installs / 1000) + "k" : String(s.installs);
      o.textContent = s.name + " · " + s.source + " · " + k;
      skillSelect.appendChild(o);
    });
  }

  promptEl.addEventListener("input", render);
  $("btnGen").addEventListener("click", generate);
  $("btnCopy").addEventListener("click", copyGen);
  $("btnFetch").addEventListener("click", fetchFromInput);
  srcUrl.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); fetchFromInput(); } });
  $("btnCheckSkill").addEventListener("click", function () { if (skillSelect.value) fetchAndLoad(skillSelect.value); });
  skillSelect.addEventListener("change", function () { if (skillSelect.value) fetchAndLoad(skillSelect.value); });
  fileInput.addEventListener("change", function () {
    const f = fileInput.files && fileInput.files[0]; if (!f) return;
    const rd = new FileReader(); rd.onload = function () { ingestText(String(rd.result), f.name); }; rd.readAsText(f);
  });
  ["dragenter", "dragover"].forEach(function (ev) { dropZone.addEventListener(ev, function (e) { e.preventDefault(); dropZone.classList.add("drag"); }); });
  ["dragleave", "drop"].forEach(function (ev) { dropZone.addEventListener(ev, function (e) { e.preventDefault(); dropZone.classList.remove("drag"); }); });
  dropZone.addEventListener("drop", function (e) {
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (!f) return;
    const rd = new FileReader(); rd.onload = function () { ingestText(String(rd.result), f.name); }; rd.readAsText(f);
  });
  document.querySelectorAll("[data-ex]").forEach(function (b) { b.addEventListener("click", function () { loadExample(b.getAttribute("data-ex")); }); });
  document.querySelectorAll('#langToggle input[name="lang"]').forEach(function (r) {
    r.addEventListener("change", function () { lang = r.value; applyChrome(); render(); if (genOut.value) generate(); });
  });
  document.querySelectorAll('#genMode input[name="genmode"]').forEach(function (r) {
    r.addEventListener("change", function () { if (genOut.value) generate(); });
  });

  applyChrome();
  Promise.all([
    fetch("data/rules.json").then(function (r) { return r.json(); }),
    fetch("data/examples.json").then(function (r) { return r.json(); }),
    fetch("data/skills.json").then(function (r) { return r.json(); }).catch(function () { return { skills: [] }; })
  ]).then(function (res) { rules = res[0]; examples = res[1]; skills = res[2]; populateSkills(); render(); })
    .catch(function (e) { out.innerHTML = '<div class="err">' + I18N[lang].loadErr(e && e.message) + "</div>"; });
})();
