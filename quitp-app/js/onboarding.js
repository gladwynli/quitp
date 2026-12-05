'use strict';
/* Onboarding: welcome → quiz → analysis → symptoms → education → goals →
   commitment signature → plan → paywall (demo; nothing is charged). */

let OB = null;

function startOnboarding() {
  closeAll();
  OB = { i: 0, answers: [], name: S.name, age: S.age, cleanDays: 0, symptoms: new Set(S.symptoms), goals: new Set(S.goals), plan: S.plan, signed: false, timers: [] };
  OB.el = openOverlay('', 'full ob');
  OB.el._onclose = () => OB && OB.timers.forEach(clearTimeout);
  obRender();
}

function obScore() {
  const scored = OB.answers.map((ai, qi) => (QUIZ[qi].a[ai] || [])[1]).filter(w => typeof w === 'number');
  if (!scored.length) return S.score;
  return Math.round(28 + scored.reduce((a, b) => a + b, 0) / scored.length * 64);
}

const obBtn = (label, cls = 'violet', act = 'ob-next') => `<button class="btn ${cls}" data-act="${act}">${label}</button>`;

/* Phases shown in the desktop side stepper: [label, first step index]. */
function obPhases() {
  const edu = QUIZ_END + 4, n = OB_STEPS.length;
  return [['Welcome', 0], ['The quiz', QUIZ_START], ['Your results', QUIZ_END + 1], ['How it works', edu],
    ['Your toolkit', edu + EDU.length], ['Your commitment', n - 4], ['Your plan', n - 2]];
}

function obSide() {
  const ph = obPhases(), cur = ph.reduce((k, p, j) => (OB.i >= p[1] ? j : k), 0);
  const pct = Math.round(OB.i / (OB_STEPS.length - 1) * 100);
  return `<aside class="ob-side desk-only">
      <div class="logo">QUITP</div>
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
      ${OB.i > 0 ? `<button class="iconbtn mob-only" data-act="ob-back" aria-label="Back">${icon('back')}</button>` : '<span class="iconbtn ghosted mob-only"></span>'}
      ${bar != null ? `<div class="bar thin ob-bar"><i style="width:${bar}%"></i></div>` : '<span class="logo sm mob-only">QUITP</span>'}
      ${skip ? `<button class="link" data-act="${skip}">Skip</button>` : '<span class="iconbtn ghosted mob-only"></span>'}
    </header>
    <div class="ob-body"><div class="ob-in">${inner}</div></div>
    <footer class="ob-foot ${foot ? '' : 'empty'}">
      <button class="btn ghost ob-backbtn desk-only" data-act="ob-back"${OB.i > 0 ? '' : ' disabled'}>Back</button>
      <div class="ob-acts">${foot}</div>
    </footer>
  </div>`;
}

const QUIZ_START = 2, QUIZ_END = QUIZ_START + QUIZ.length;       // steps [2, 12)

const OB_STEPS = [
  /* 0 welcome */
  () => obShell(`<div class="center-col grow ob-split">
      <div class="ob-art">${orbHTML(ORBS[4], 170)}</div>
      <div class="ob-copy">
        <h1 class="display xl">Welcome.</h1>
        <p class="lead">Let’s start by finding out how much of a hold porn has on you.</p>
      </div>
    </div>`, { foot: obBtn('Start the quiz') + (ME ? '' : `<button class="link" data-act="have-account">I already have an account</button>`) }),

  /* 1 card */
  () => obShell(`<div class="center-col grow ob-split">
      <div class="ob-copy">
        <h1 class="display">Let’s go.</h1>
        <p class="lead">This is your card. Your streak lives on it from today.</p>
      </div>
      <div class="ob-art"><div class="tilt">${memberCard(0)}</div></div>
    </div>`, { foot: obBtn('Next') }),

  /* 2–11 quiz */
  ...QUIZ.map((q, qi) => () => obShell(`
      <p class="q-num">Question ${qi + 1} of ${QUIZ.length}</p>
      <h2 class="q-title">${q.q}</h2>
      <div class="q-opts">${q.a.map((a, ai) => `<button class="q-opt ${OB.answers[qi] === ai ? 'on' : ''}" data-act="ob-answer" data-q="${qi}" data-a="${ai}"><span>${ai + 1}</span>${a[0]}</button>`).join('')}</div>
      <p class="muted sm kbd-hint desk-only">Tip: press <kbd>1</kbd>–<kbd>${q.a.length}</kbd> to answer</p>`,
    { bar: (qi + 1) / QUIZ.length * 100, skip: 'ob-skip-quiz', cls: 'quiz' })),

  /* 12 name + age */
  () => obShell(`
      <h2 class="q-title">Finally, a little about you</h2>
      <div class="fields">
        <div class="field"><label class="label" for="obName">Name</label><input id="obName" maxlength="24" value="${esc(OB.name)}" autocomplete="off"></div>
        <div class="field"><label class="label" for="obAge">Age</label><input id="obAge" type="number" min="18" max="99" value="${esc(OB.age || '')}"></div>
        ${ME && ME.startSet ? '' : `<div class="field"><label class="label" for="obClean">Days already clean</label><input id="obClean" type="number" min="0" max="365" value="${esc(OB.cleanDays)}"></div>`}
      </div>
      <p class="muted sm">QUITP is for adults 18 and over. Put 0 if you’re starting today.</p>`,
    { cls: 'quiz form', foot: obBtn('See my results', 'violet', 'ob-save-name') }),

  /* 13 calculating */
  () => obShell(`<div class="center-col grow">
      <div class="calc-ring">${ringSVG(0, 180, 12)}<b id="calcPct">0%</b></div>
      <h2 class="display">Calculating</h2>
      <p class="muted" id="calcMsg">Reading your answers</p>
    </div>`),

  /* 14 result */
  () => {
    const sc = obScore(), diff = Math.round((sc - AVG_SCORE) / AVG_SCORE * 100);
    return obShell(`<div class="center-col ob-split res">
      <div class="ob-copy">
        <h1 class="display">Analysis complete ${icon('check', 26)}</h1>
        <p class="lead">Here’s what your answers point to.</p>
        <p class="result-line">Your answers suggest a <b class="redtx">${diff > 0 ? 'stronger' : 'weaker'} pull than average</b></p>
      </div>
      <div class="ob-art panel">
        <div class="bars2">
          <div><i class="red" style="height:${sc}%"><b>${sc}%</b></i><span>Your score</span></div>
          <div><i class="green" style="height:${AVG_SCORE}%"><b>${AVG_SCORE}%</b></i><span>Average</span></div>
        </div>
      </div>
      <div class="ob-copy two">
        <p class="result-line"><b class="redtx">${Math.abs(diff)}%</b> ${diff >= 0 ? 'higher' : 'lower'} than the average score</p>
        <p class="muted sm">A self-reflection quiz for this prototype, not a medical diagnosis.</p>
      </div>
    </div>`, { foot: obBtn('Check my symptoms') });
  },

  /* 15 symptoms */
  () => obShell(`
      <h2 class="q-title">Symptoms</h2>
      <p class="muted">Heavy use can sit behind a lot of everyday problems. Tick anything you recognise.</p>
      <div class="sym-cols">${Object.entries(SYMPTOMS).map(([g, list]) => `<section class="sym-group"><h4 class="sect">${g}</h4>${list.map(s => `<button class="check-opt ${OB.symptoms.has(s) ? 'on' : ''}" data-act="ob-symptom" data-v="${esc(s)}"><span class="tick">${icon('check', 14)}</span>${s}</button>`).join('')}</section>`).join('')}</div>`,
    { cls: 'quiz', foot: obBtn('Start my reset', 'red') }),

  /* 16–20 education */
  ...EDU.map((s, i) => () => obShell(`<div class="center-col grow ob-split">
      <div class="ob-art"><span class="edu-ic">${icon(s.icon, 64)}</span></div>
      <div class="ob-copy">
        <h1 class="display">${s.t}</h1>
        <p class="lead">${s.b}</p>
        <div class="pips">${EDU.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('')}</div>
      </div>
    </div>`, { cls: i === EDU.length - 1 ? 'edu hope' : 'edu', foot: obBtn('Next', 'white') })),

  /* 21–23 what you get */
  ...BENEFITS.map((s, i) => () => obShell(`<div class="center-col grow ob-split">
      <div class="ob-art"><span class="edu-ic violet">${icon(s.icon, 64)}</span></div>
      <div class="ob-copy">
        <h1 class="display">${s.t}</h1>
        <p class="lead">${s.b}</p>
        <div class="pips">${BENEFITS.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('')}</div>
      </div>
    </div>`, { foot: obBtn('Next') })),

  /* 24 reviews */
  () => obShell(`
      <h1 class="display">What it feels like</h1>
      <p class="muted sm">Sample reviews written for this prototype.</p>
      <div class="review-grid">${TESTIMONIALS.map(t => `<article class="card review"><div class="row between"><b>${t.n}</b><span class="stars">${icon('star', 14).repeat(5)}</span></div><p>“${t.t}”</p><small class="muted">${t.d} day streak</small></article>`).join('')}</div>`,
    { foot: obBtn('Next') }),

  /* 25 path chart */
  () => obShell(`<div class="center-col ob-split">
      <div class="ob-copy">
        <h1 class="display">Your path out</h1>
        <p class="lead">Willpower alone tends to spike and crash. A daily system climbs.</p>
      </div>
      <div class="ob-art panel">
      <svg class="pathchart" viewBox="0 0 320 200" role="img" aria-label="Illustration: steady progress with a system versus ups and downs with willpower alone">
        <path d="M10 180 H310" stroke="rgba(255,255,255,.15)"/>
        <path d="M10 170 C60 120 80 175 120 150 S170 178 200 140 S260 176 310 160" fill="none" stroke="#e8412f" stroke-width="3" stroke-linecap="round" stroke-dasharray="2 8"/>
        <path d="M10 170 C90 165 150 120 200 80 S280 30 310 22" fill="none" stroke="#3ddc97" stroke-width="4" stroke-linecap="round"/>
        <circle cx="310" cy="22" r="6" fill="#3ddc97"/>
        <text x="300" y="50" text-anchor="end" fill="#3ddc97">With a system</text>
        <text x="300" y="190" text-anchor="end" fill="#e8412f">Willpower alone</text>
      </svg>
      <p class="muted sm">Illustration only.</p>
      </div>
    </div>`, { foot: obBtn('Next') }),

  /* 26 goals */
  () => obShell(`
      <h2 class="q-title">Choose your goals</h2>
      <p class="muted">What do you want back? Pick as many as you like.</p>
      <div class="opt-grid">${GOALS.map(([g, col], i) => `<button class="check-opt goal ${OB.goals.has(i) ? 'on' : ''}" data-act="ob-goal" data-v="${i}" style="--gc:${col}"><span class="tick">${icon('check', 14)}</span>${g}</button>`).join('')}</div>`,
    { cls: 'quiz', foot: obBtn('Track these goals') }),

  /* 27 signature */
  () => obShell(`<div class="ob-split">
      <div class="ob-copy">
        <h1 class="display">Sign your commitment</h1>
        <p class="lead">Promise yourself that from today you’re done.</p>
      </div>
      <div class="ob-art stretch">
        <canvas id="sig" width="640" height="360" aria-label="Signature pad"></canvas>
        <div class="row between"><span class="muted sm">Draw with your finger or mouse</span><button class="link" data-act="ob-sig-clear">Clear</button></div>
      </div>
    </div>`,
    { foot: obBtn('Finish', 'violet', 'ob-sign') }),

  /* 28 plan */
  () => {
    const date = new Date(Date.now() + GOAL_DAYS * DAY);
    const goals = [...OB.goals].map(i => GOALS[i]).filter(Boolean);
    return obShell(`<div class="center-col ob-split">
      <div class="ob-copy">
      <span class="badge-ic green">${icon('check', 34)}</span>
      <h1 class="display">${esc(OB.name)}, your plan is ready.</h1>
      <p class="lead">You could be free by</p>
      <div class="plan-date">${fmtDate(date)}</div>
      <div class="chips center">${(goals.length ? goals : GOALS.slice(0, 3)).map(([g, col]) => `<span class="pillchip" style="--gc:${col}">${g}</span>`).join('')}</div>
      </div>
      <div class="ob-art stretch"><div class="list plan-list">
        ${[['hand', 'Pledge every morning'], ['alert', 'Panic Button for the hard minutes'], ['leaf', 'One breathing session a day'], ['users', 'Check in with the community']].map(([ic, t]) => `<div class="item"><span class="item-ic violet">${icon(ic)}</span><span class="item-tx"><b>${t}</b></span></div>`).join('')}
      </div></div>
    </div>`, { foot: obBtn('Become a member') });
  },

  /* 29 paywall (demo) */
  () => {
    const plans = [['year', 'Yearly', '$29.99', '$2.50 / month', 'Best value'], ['month', 'Monthly', '$9.99', 'Billed monthly', ''], ['life', 'Lifetime', '$49.99', 'Pay once', '']];
    return obShell(`<div class="ob-split">
      <div class="ob-art"><div class="tilt small">${memberCard(0)}</div></div>
      <div class="ob-copy">
      <h1 class="display center">Become a member</h1>
      <ul class="paylist">${['Live streak timer and orbs', 'Panic Button and breathing', 'Lessons, journal and Sage', 'Community and leaderboard'].map(t => `<li>${icon('check', 16)}${t}</li>`).join('')}</ul>
      <div class="plans">${plans.map(([id, n, price, sub, badge]) => `<button class="plan ${OB.plan === id ? 'on' : ''}" data-act="ob-plan" data-v="${id}">${badge ? `<em>${badge}</em>` : ''}<b>${n}</b><span class="price">${price}</span><small>${sub}</small></button>`).join('')}</div>
      </div>
    </div>`,
      { cls: 'pay', foot: obBtn('Continue', 'violet', 'ob-finish') + `<p class="muted sm center">Demo paywall. Nothing is charged and no payment details are collected.</p>` });
  },
];

const STEP = { calc: QUIZ_END + 1, sig: OB_STEPS.length - 3 };

function obRender() {
  OB.timers.forEach(clearTimeout); OB.timers = []; OB.busy = false;
  OB.el.innerHTML = OB_STEPS[OB.i]();
  const body = $('.ob-body', OB.el); if (body) body.scrollTop = 0;
  if (OB.i === STEP.calc) runCalc();
  if (OB.i === STEP.sig) initSig();
}

function runCalc() {
  const msgs = ['Reading your answers', 'Comparing patterns', 'Mapping your triggers', 'Building your results'];
  const ring = $('.calc-ring circle:nth-of-type(2)', OB.el), pct = $('#calcPct', OB.el), msg = $('#calcMsg', OB.el);
  const c = +ring.getAttribute('stroke-dasharray');
  let p = 0;
  const step = () => {
    p = Math.min(100, p + 2 + Math.random() * 5);
    ring.setAttribute('stroke-dashoffset', c * (1 - p / 100));
    pct.textContent = Math.round(p) + '%';
    msg.textContent = msgs[Math.min(msgs.length - 1, Math.floor(p / 26))];
    OB.timers.push(setTimeout(p >= 100 ? () => { OB.i++; obRender(); } : step, p >= 100 ? 500 : 110));
  };
  step();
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

function finishOnboarding() {
  const answers = {
    name: OB.name, age: OB.age, cleanDays: OB.cleanDays,
    symptoms: [...OB.symptoms], goals: [...OB.goals], plan: OB.plan,
    score: OB.answers.length ? obScore() : S.score,
  };
  OB.timers.forEach(clearTimeout); OB = null;
  afterOnboarding(answers);
}

Object.assign(ACT, {
  'ob-next': () => { if (OB.i < OB_STEPS.length - 1) { OB.i++; obRender(); } },
  'ob-back': () => {
    if (OB.i === STEP.calc + 1) OB.i = STEP.calc - 1;       // don't replay the loading screen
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
  'ob-skip-quiz': () => { OB.i = QUIZ_END; obRender(); },
  'ob-save-name': () => {
    OB.name = $('#obName', OB.el).value.trim().slice(0, 24) || OB.name;
    const age = +$('#obAge', OB.el).value;
    if (!(age >= 18 && age <= 99)) return toast('QUITP is for adults 18 and over');
    const clean = $('#obClean', OB.el);
    OB.cleanDays = clean ? Math.max(0, Math.min(365, Math.floor(+clean.value) || 0)) : 0;
    OB.age = age; OB.i++; obRender();
  },
  'ob-symptom': el => { const v = el.dataset.v; OB.symptoms.has(v) ? OB.symptoms.delete(v) : OB.symptoms.add(v); el.classList.toggle('on'); },
  'ob-goal': el => { const v = +el.dataset.v; OB.goals.has(v) ? OB.goals.delete(v) : OB.goals.add(v); el.classList.toggle('on'); },
  'ob-sig-clear': () => { const c = $('#sig', OB.el); c.getContext('2d').clearRect(0, 0, c.width, c.height); OB.signed = false; },
  'ob-sign': () => { if (!OB.signed) return toast('Sign in the box to continue'); OB.i++; obRender(); },
  'ob-plan': el => { OB.plan = el.dataset.v; $$('.plan', OB.el).forEach(b => b.classList.toggle('on', b === el)); },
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

