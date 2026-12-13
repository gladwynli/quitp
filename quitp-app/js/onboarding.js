'use strict';
/* Onboarding: welcome → quiz → about you → [sign up, for someone signed out] → score → symptoms → how it works →
   what you get → goals → commitment signature → plan → paywall (billing.js, once payments are on).
   The sign-up screen sits where the score would show ("Sign up to see your results"): the answers so far wait in
   sessionStorage (auth.js) and onboarding resumes at the score once the account exists. */

let OB = null;

function startOnboarding() {
  closeAll();
  OB = { i: 0, answers: [], name: S.name, age: S.age, cleanDays: 0, symptoms: new Set(S.symptoms), goals: new Set(S.goals), plan: validPlan(S.plan), signed: false, timers: [] };
  OB.el = openOverlay('', 'full ob');
  OB.el._onclose = () => OB && OB.timers.forEach(clearTimeout);
  obRender();
}

/* Signed out and the quiz part is done: keep the answers, ask for an account, and carry on from `resume` after it. */
function askSignUp(resume) {
  writePending({ ...obAnswers(), resume, quiz: OB.answers });
  OB.timers.forEach(clearTimeout); OB = null;
  showSignIn(resume === 'result' ? 'results' : undefined);
}

/* Back after sign-up (auth.js finishSignup): pick up onboarding where askSignUp left it. */
function resumeOnboarding(p) {
  startOnboarding();
  Object.assign(OB, { answers: p.quiz || [], name: p.name, age: p.age, cleanDays: p.cleanDays || 0, symptoms: new Set(p.symptoms), goals: new Set(p.goals), plan: validPlan(p.plan), firstRun: true });
  OB.i = OB.floor = Math.max(0, stepAt(p.resume));
  obRender();
}

/* The score from the answers given this time (see quizScore in logic.js), else the one already saved.
   Null when the quiz was skipped and nothing is saved. */
function obScore() {
  const sc = quizScore(OB.answers.map((ai, qi) => (QUIZ[qi].a[ai] || [])[1]).filter(w => typeof w === 'number'));
  return sc == null ? S.score : sc;
}

const obBtn = (label, cls = 'violet', act = 'ob-next') => `<button class="btn ${cls}" data-act="${act}">${label}</button>`;

/* Steps are found by id, so adding or removing one never shifts the others. */
const stepAt = id => OB_STEPS.findIndex(st => st.id === id);
const step = (id, html) => ({ id, html });

/* Phases shown in the desktop side stepper: [label, first step index]. */
function obPhases() {
  return [['Welcome', 'welcome'], ['The quiz', 'quiz'], ['Your results', 'calc'], ['How it works', 'edu'],
    ['Your toolkit', 'benefit'], ['Your commitment', 'goals'], ['Your plan', 'plan']].map(([n, id]) => [n, stepAt(id)]);
}

function obSide() {
  const ph = obPhases(), cur = ph.reduce((k, p, j) => (OB.i >= p[1] ? j : k), 0);
  const pct = Math.round(OB.i / (OB_STEPS.length - 1) * 100);
  return `<aside class="ob-side desk-only">
      <div class="logo">Untempted</div>
      <ol class="ob-steps">${ph.map(([n], j) => `<li class="${j < cur ? 'done' : j === cur ? 'now' : ''}"${j === cur ? ' aria-current="step"' : ''}><span class="dot">${j < cur ? icon('check', 13) : j + 1}</span>${n}</li>`).join('')}</ol>
      <div class="ob-prog">
        <div class="row between sm"><span class="muted">Setup</span><b>${pct}%</b></div>
        <div class="bar thin"><i style="width:${pct}%"></i></div>
        <p class="muted sm">Your answers are saved to your account when you sign in.</p>
      </div>
    </aside>`;
}

function obShell(inner, { bar = null, skip = false, cls = '', foot = '' } = {}) {
  return `<div class="ob-wrap ${cls}">
    ${obSide()}
    <header class="ob-head">
      ${OB.i > (OB.floor || 0) ? `<button class="iconbtn mob-only" data-act="ob-back" aria-label="Back">${icon('back')}</button>` : '<span class="iconbtn ghosted mob-only"></span>'}
      ${bar != null ? `<div class="bar thin ob-bar"><i style="width:${bar}%"></i></div>` : '<span class="logo sm mob-only">Untempted</span>'}
      ${skip ? `<button class="link" data-act="${skip}">Skip</button>` : '<span class="iconbtn ghosted mob-only"></span>'}
    </header>
    <div class="ob-body"><div class="ob-in">${inner}</div></div>
    <footer class="ob-foot ${foot ? '' : 'empty'}">
      <button class="btn ghost ob-backbtn desk-only" data-act="ob-back"${OB.i > (OB.floor || 0) ? '' : ' disabled'}>Back</button>
      <div class="ob-acts">${foot}</div>
    </footer>
  </div>`;
}

const HABIT_QUESTIONS = QUIZ.filter(q => !q.source).length;
const SCORE_LINES = {
  light: 'Your answers point to a light pull. A habit is easiest to stop before it grows.',
  moderate: 'Your answers point to a moderate pull: a real habit, though not one that runs your days.',
  strong: 'Your answers point to a strong pull. That’s common, and it’s what this plan is for.',
};

const OB_STEPS = [
  step('welcome', () => obShell(`<div class="center-col grow ob-split">
      <div class="ob-art">${orbHTML(ORBS[4], 170)}</div>
      <div class="ob-copy">
        <h1 class="display xl">Welcome.</h1>
        <p class="lead">Untempted is a private 30-day plan to quit porn: a streak you can watch grow, a button for the worst minute, and short lessons on what’s going on in your head.</p>
        <p class="muted">It starts with a short quiz about your habit.</p>
      </div>
    </div>`, { foot: obBtn('Start the quiz') + (ME ? '' : `<button class="link" data-act="have-account">I already have an account</button>`) })),

  ...QUIZ.map((q, qi) => step('quiz', () => obShell(`
      <p class="q-num">${q.source ? 'One last thing' : `Question ${qi + 1} of ${HABIT_QUESTIONS}`}</p>
      <h2 class="q-title">${q.q}</h2>
      <div class="q-opts">${q.a.map((a, ai) => `<button class="q-opt ${OB.answers[qi] === ai ? 'on' : ''}" data-act="ob-answer" data-q="${qi}" data-a="${ai}"><span>${ai + 1}</span>${a[0]}</button>`).join('')}</div>
      <p class="muted sm kbd-hint desk-only">Tip: press <kbd>1</kbd>–<kbd>${q.a.length}</kbd> to answer</p>`,
    { bar: (qi + 1) / QUIZ.length * 100, skip: 'ob-skip-quiz', cls: 'quiz' }))),

  step('about', () => obShell(`
      <h2 class="q-title">Finally, a little about you</h2>
      <div class="fields">
        <div class="field"><label class="label" for="obName">Name</label><input id="obName" maxlength="24" value="${esc(OB.name)}" autocomplete="off"></div>
        <div class="field"><label class="label" for="obAge">Age</label><input id="obAge" type="number" inputmode="numeric" min="18" max="99" value="${esc(OB.age || '')}"></div>
        ${ME && ME.startSet ? '' : `<div class="field"><label class="label" for="obClean">Days already clean</label><input id="obClean" type="number" inputmode="numeric" min="0" max="365" value="${esc(OB.cleanDays)}"></div>`}
      </div>
      <p class="muted sm">Untempted is for adults 18 and over.${ME && ME.startSet ? '' : ' Put 0 if you’re starting today.'}</p>`,
    { cls: 'quiz form', foot: obBtn(obScore() == null ? 'Continue' : 'See my result', 'violet', 'ob-save-name') })),

  step('calc', () => obShell(`<div class="center-col grow">
      <div class="calc-ring">${ringSVG(0, 180, 12)}<b id="calcPct">0%</b></div>
      <h2 class="display">Calculating</h2>
      <p class="muted" id="calcMsg">Adding up your answers</p>
    </div>`)),

  step('result', () => {
    const sc = obScore(), band = scoreBand(sc);
    return obShell(`<div class="center-col ob-split res">
      <div class="ob-copy">
        <h1 class="display">Your result</h1>
        <p class="lead">${SCORE_LINES[band.id]}</p>
      </div>
      <div class="ob-art panel">
        <div class="score b-${band.id}">
          <div class="score-num"><b>${sc}</b><span>out of 100</span></div>
          <div class="score-scale" role="img" aria-label="Your score is ${sc} out of 100, in the ${band.name.toLowerCase()} band">
            <div class="score-track">${SCORE_BANDS.map(b => `<i class="${b.id === band.id ? 'on' : ''}"></i>`).join('')}<span class="score-pin" style="left:${Math.min(98, Math.max(2, sc))}%"></span></div>
            <div class="score-names">${SCORE_BANDS.map(b => `<span class="${b.id === band.id ? 'on' : ''}">${b.name}</span>`).join('')}</div>
          </div>
        </div>
      </div>
      <div class="ob-copy two">
        <p class="muted sm">The score adds up your answers about how often you watch, how that has changed and how hard it has been to stop. It’s a self-reflection quiz, not a medical diagnosis.</p>
      </div>
    </div>`, { foot: obBtn('Check my symptoms') });
  }),

  step('symptoms', () => obShell(`
      <h2 class="q-title">Symptoms</h2>
      <p class="muted">Heavy use can sit behind a lot of everyday problems. Tick anything you recognise.</p>
      <div class="sym-cols">${Object.entries(SYMPTOMS).map(([g, list]) => `<section class="sym-group"><h4 class="sect">${g}</h4>${list.map(sym => `<button class="check-opt ${OB.symptoms.has(sym) ? 'on' : ''}" data-act="ob-symptom" data-v="${esc(sym)}" aria-pressed="${OB.symptoms.has(sym)}"><span class="tick">${icon('check', 14)}</span>${sym}</button>`).join('')}</section>`).join('')}</div>`,
    { cls: 'quiz', foot: obBtn('Start my reset', 'red') })),

  /* how it works */
  ...EDU.map((sl, i) => step('edu', () => obShell(`<div class="center-col grow ob-split">
      <div class="ob-art"><span class="edu-ic">${icon(sl.icon, 64)}</span></div>
      <div class="ob-copy">
        <h1 class="display">${sl.t}</h1>
        <p class="lead">${sl.b}</p>
        <div class="pips">${EDU.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('')}</div>
      </div>
    </div>`, { cls: i === EDU.length - 1 ? 'edu hope' : 'edu', foot: obBtn('Next', 'white') }))),

  /* what you get */
  ...BENEFITS.map((sl, i) => step('benefit', () => obShell(`<div class="center-col grow ob-split">
      <div class="ob-art"><span class="edu-ic violet">${icon(sl.icon, 64)}</span></div>
      <div class="ob-copy">
        <h1 class="display">${sl.t}</h1>
        <p class="lead">${sl.b}</p>
        <div class="pips">${BENEFITS.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('')}</div>
      </div>
    </div>`, { foot: obBtn('Next') }))),

  step('goals', () => obShell(`
      <h2 class="q-title">Choose your goals</h2>
      <p class="muted">What do you want back? Pick as many as you like.</p>
      <div class="opt-grid">${GOALS.map(([g, col], i) => `<button class="check-opt goal ${OB.goals.has(i) ? 'on' : ''}" data-act="ob-goal" data-v="${i}" style="--gc:${col}" aria-pressed="${OB.goals.has(i)}"><span class="tick">${icon('check', 14)}</span>${g}</button>`).join('')}</div>`,
    { cls: 'quiz', foot: obBtn('Track these goals') })),

  step('sign', () => obShell(`<div class="ob-split">
      <div class="ob-copy">
        <h1 class="display">Sign your commitment</h1>
        <p class="lead">Promise yourself that from today you’re done.</p>
      </div>
      <div class="ob-art stretch">
        <canvas id="sig" width="640" height="360" aria-label="Signature pad"></canvas>
        <div class="row between"><span class="muted sm">Draw with your finger or mouse</span><button class="link" data-act="ob-sig-clear">Clear</button></div>
      </div>
    </div>`,
    { foot: obBtn('Sign and continue', 'violet', 'ob-sign') })),

  step('plan', () => {
    /* Someone who is signed in already has a start date; a new account starts today, less any days they say they've done. */
    const left = ME ? Math.max(0, quitDate() - Date.now()) : Math.max(0, GOAL_DAYS - OB.cleanDays) * DAY;
    const goals = [...OB.goals].map(i => GOALS[i]).filter(Boolean);
    return obShell(`<div class="center-col ob-split">
      <div class="ob-copy">
      <h1 class="display">${OB.name ? esc(OB.name) + ', your' : 'Your'} 30-day plan is ready.</h1>
      ${left ? `<p class="lead">You could be free by</p><div class="plan-date">${fmtDate(Date.now() + left)}</div>` : '<p class="lead">You’re already past 30 days. This keeps it going.</p>'}
      <div class="chips center">${(goals.length ? goals : GOALS.slice(0, 3)).map(([g, col]) => `<span class="pillchip" style="--gc:${col}">${g}</span>`).join('')}</div>
      </div>
      <div class="ob-art stretch"><div class="list plan-list">
        ${[['target', 'The 30-day challenge, one stage at a time'], ['hand', 'A pledge every morning'], ['alert', 'The Panic Button for the hard minutes'], ['leaf', 'One breathing session a day']].map(([ic, t]) => `<div class="item"><span class="item-ic violet">${icon(ic)}</span><span class="item-tx"><b>${t}</b></span></div>`).join('')}
      </div></div>
    </div>`, { foot: obBtn(ME ? 'Save my plan' : 'Start my 30 days', 'violet', 'ob-finish') });
  }),

];

function obRender() {
  OB.timers.forEach(clearTimeout); OB.timers = []; OB.busy = false;
  const st = OB_STEPS[OB.i];
  OB.el.innerHTML = st.html();
  const body = $('.ob-body', OB.el); if (body) body.scrollTop = 0;
  if (st.id === 'calc') runCalc();
  if (st.id === 'sign') initSig();
}

/* A short pause while the ring fills, then the result. */
function runCalc() {
  const msgs = ['Adding up your answers', 'Working out your score'];
  const ring = $('.calc-ring circle:nth-of-type(2)', OB.el), pct = $('#calcPct', OB.el), msg = $('#calcMsg', OB.el);
  const c = +ring.getAttribute('stroke-dasharray');
  let p = 0;
  const fill = () => {
    p = Math.min(100, p + 5 + Math.random() * 8);
    ring.setAttribute('stroke-dashoffset', c * (1 - p / 100));
    pct.textContent = Math.round(p) + '%';
    msg.textContent = msgs[p < 55 ? 0 : 1];
    OB.timers.push(setTimeout(p >= 100 ? () => { if (!ME) return askSignUp('result'); OB.i++; obRender(); } : fill, p >= 100 ? 450 : 100));
  };
  fill();
}

function initSig() {
  const c = $('#sig', OB.el), x = c.getContext('2d');
  x.lineWidth = 5; x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#fff';
  OB.signed = false;
  let down = false;
  const pos = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; };
  c.addEventListener('pointerdown', e => { down = true; c.setPointerCapture(e.pointerId); x.beginPath(); x.moveTo(...pos(e)); });
  c.addEventListener('pointermove', e => { if (!down) return; x.lineTo(...pos(e)); x.stroke(); OB.signed = true; });
  ['pointerup', 'pointercancel'].forEach(ev => c.addEventListener(ev, () => { down = false; }));
}

/* Everything onboarding has learned so far, in the shape auth.js saves. */
function obAnswers() {
  const habit = {};
  let source = S.source;
  QUIZ.forEach((q, qi) => {
    const ai = OB.answers[qi];
    if (ai == null) return;
    if (q.habit) habit[q.habit] = q.vals[ai];
    if (q.source) source = q.a[ai][0];
  });
  const answers = {
    habit: habit.perWeek && habit.minutes ? habit : null,
    name: OB.name, age: OB.age, cleanDays: OB.cleanDays,
    symptoms: [...OB.symptoms], goals: [...OB.goals], plan: OB.plan,
    score: obScore(), source,
  };
  return answers;
}

function finishOnboarding() {
  const answers = { ...obAnswers(), firstRun: !!OB.firstRun };
  OB.timers.forEach(clearTimeout); OB = null;
  afterOnboarding(answers);
}

Object.assign(ACT, {
  'ob-next': () => { if (OB.i < OB_STEPS.length - 1) { OB.i++; obRender(); } },
  'ob-back': () => {
    if (OB.i <= (OB.floor || 0)) return;                            // just signed up: the quiz before this is done
    const at = OB_STEPS[OB.i].id;
    if (at === 'result' || (at === 'symptoms' && obScore() == null)) OB.i = stepAt('about');   // don't replay the loading screen, or show a result that doesn't exist
    else OB.i = Math.max(0, OB.i - 1);
    obRender();
  },
  'ob-answer': el => {
    if (OB.busy) return;
    OB.busy = true;
    OB.answers[+el.dataset.q] = +el.dataset.a;
    el.classList.add('on');
    OB.timers.push(setTimeout(() => { OB.i++; obRender(); }, 220));
  },
  'ob-skip-quiz': () => { OB.i = stepAt('about'); obRender(); },
  'ob-save-name': () => {
    OB.name = $('#obName', OB.el).value.trim().slice(0, 24) || OB.name;
    const age = +$('#obAge', OB.el).value;
    if (!(age >= 18 && age <= 99)) return toast('Untempted is for adults 18 and over');
    const clean = $('#obClean', OB.el);
    OB.cleanDays = clean ? Math.max(0, Math.min(365, Math.floor(+clean.value) || 0)) : 0;
    OB.age = age;
    if (obScore() == null) {                                         // quiz skipped: there is no result to show
      if (!ME) return askSignUp('symptoms');
      OB.i = stepAt('symptoms');
    } else OB.i++;
    obRender();
  },
  'ob-symptom': el => { const v = el.dataset.v; OB.symptoms.has(v) ? OB.symptoms.delete(v) : OB.symptoms.add(v); el.setAttribute('aria-pressed', el.classList.toggle('on')); },
  'ob-goal': el => { const v = +el.dataset.v; OB.goals.has(v) ? OB.goals.delete(v) : OB.goals.add(v); el.setAttribute('aria-pressed', el.classList.toggle('on')); },
  'ob-sig-clear': () => { const c = $('#sig', OB.el); c.getContext('2d').clearRect(0, 0, c.width, c.height); OB.signed = false; },
  'ob-sign': () => { if (!OB.signed) return toast('Sign in the box to continue'); OB.i++; obRender(); },
  'ob-finish': () => finishOnboarding(),
});

/* Keyboard: number keys answer quiz questions, Enter continues. */
document.addEventListener('keydown', e => {
  if (!OB || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
  const tag = e.target.tagName;
  if (/^[1-9]$/.test(e.key) && tag !== 'INPUT' && tag !== 'TEXTAREA') {
    const opt = $$('.q-opt', OB.el)[+e.key - 1];
    if (opt) opt.click();
  } else if (e.key === 'Enter' && tag !== 'BUTTON' && tag !== 'TEXTAREA') {
    const next = $('.ob-acts .btn', OB.el);
    if (next) next.click();
  }
});

