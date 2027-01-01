// The GG Mini: extras shared by every puzzle page (owner, 11 Dec 2026). Loaded at the end of each page, after the
// page's own script, so it can use the page's state, SOLUTION, render(), saveProgress() and so on.
//   1. "‹ Archive" button: on the date line, left of the Keyboard button (older pages: left of the timer). No extra height.
//   2. Hint button: always shown while solving; pressed before every square is filled (or with no hints left) it
//      shows a short note explaining the rules. Once the grid is full but wrong, it draws a thick red box around ONE
//      wrong word for 5 s (picked at random when several are wrong, so the player can't tell which letter is off).
//      Pressing again shows the same word until it is fixed; then the next hint can show another. 3 words per puzzle
//      (a replay gets its own 3). Free: no time added.
//   3. Re-Play: 6 months after the first solve on this device (or after the last Re-Play), a "▶ Re-Play" button
//      on the solved grid (and the archive's Re-Play button, via #replay) clears it and starts a fresh timer. The
//      win-animation button is relabelled "↻ Animation" so the two aren't confused. A replay never posts a score; its win screen says where
//      the time would sit on the leaderboard and whether it beat the first time.
//   4. The timer stays paused while the player is away in the archive, including when they come back with the
//      browser's Back button (the page can come back from the browser's memory with its old clock running).
//   5. Add score: on a solved puzzle whose score was never saved from this device, an "Add score" button takes the
//      Hint button's place and opens the win screen, so initials can be entered days later (owner, 1 Jan 2027).
//   6. A link to The GG Wordle on the win screen (owner, 1 Jan 2027).
(function(){
  if(typeof state === 'undefined' || typeof SOLUTION === 'undefined') return;
  const app = document.querySelector('.app');
  const wrap = gridEl.closest('.grid-wrap') || gridEl.parentNode;
  const lsGet = k => { try{ return JSON.parse(localStorage.getItem(k)); }catch(e){ return null; } };
  const lsSet = (k, v) => { try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} };
  const fmt = ms => { const s = Math.max(0, Math.floor(ms/1000)); return Math.floor(s/60) + ':' + String(s%60).padStart(2,'0'); };
  const say = t => { const el = document.getElementById('sr-live'); if(el) el.textContent = t; };
  const HINT_MAX = 3, HINT_SHOW_MS = 5000;
  const HINT_KEY = 'gg-mini-hints::' + PUZZLE_ID;        // {used, cur:{dir,num}} for a normal solve
  const REPLAY_KEY = 'gg-mini-replay::' + PUZZLE_ID;     // {active, grid, elapsedMs, firstTimeMs, hints, lastDoneAt}
  const FIRST_KEY = 'gg-mini-firstsolve::' + PUZZLE_ID;  // ms: when this device first solved the puzzle

  const css = document.createElement('style');
  css.textContent = [
    '.gg-left,.gg-right{display:flex;align-items:center;gap:6px;grid-row:1;}',
    '.gg-left{grid-column:1;justify-self:start;}',
    '.gg-right{grid-column:3;justify-self:end;}',
    '.gg-pill{font-family:inherit;font-size:12px;font-weight:600;line-height:16px;color:#000;background:#fff;border:1px solid #000;',
    '  border-radius:20px;padding:2px 9px;margin:-4px 0;cursor:pointer;text-decoration:none;white-space:nowrap;}',
    '.gg-hint{display:none;color:#b0201c;border:2px solid #d0302b;padding:1px 8px;}',
    '.gg-hint.show{display:inline-block;}',
    '.gg-hint.spent{opacity:.55;}',
    '.gg-add{display:none;color:#fff;background:#000;}',
    '.gg-add.show{display:inline-block;}',
    '.gg-other{display:inline-flex;align-items:center;gap:10px;min-height:44px;margin-top:14px;font-size:15px;font-weight:600;color:#000;text-underline-offset:3px;}',
    '.gg-pop{position:fixed;z-index:20;width:230px;max-width:calc(100vw - 20px);background:#fff;border:2px solid #d0302b;border-radius:10px;',
    '  padding:10px 12px;font-size:13px;line-height:1.45;color:#000;text-align:left;box-shadow:0 4px 16px rgba(0,0,0,.18);}',
    '.gg-pop b{display:block;margin-bottom:3px;}',
    '.gg-pop p{margin:6px 0 0;}',
    '.meta-row .gg-archive{margin-right:auto;}',
    '.meta-row .gg-hint,.meta-row .gg-add{margin-right:8px;}',
    '.grid-wrap{position:relative;}',
    '.gg-hint-box{position:absolute;z-index:4;pointer-events:none;border:5px solid #e0201c;border-radius:4px;',
    '  box-shadow:0 0 0 1px #fff, inset 0 0 0 1px #fff;transition:opacity .35s;}',
    '.gg-play{display:none;position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:5;align-items:center;gap:6px;',
    '  font-family:inherit;font-size:15px;font-weight:700;padding:10px 18px;border:2px solid #000;border-radius:999px;background:#fff;',
    '  color:#000;cursor:pointer;box-shadow:0 2px 12px rgba(0,0,0,.3);white-space:nowrap;}',
    '.grid-wrap.gg-can-play .gg-play{display:inline-flex;}',
    '.grid-wrap.gg-has-replay:not(.can-replay) .gg-play{display:none;}',
    '.grid-wrap.gg-has-replay .gg-play{top:calc(50% + 28px);}',
    '.grid-wrap.gg-can-play.can-replay .replay-btn{top:calc(50% - 28px);}',
    '.gg-replay-msg{font-size:14px;color:#333;margin:-8px 0 18px;line-height:1.5;}',
    '.gg-replay-msg .gg-beat{display:inline-block;background:#e6f4e4;color:#1a6a1a;border-radius:6px;padding:4px 10px;margin-bottom:6px;font-weight:600;}',
    '.gg-replay-msg .gg-note{display:block;font-size:12px;color:#767676;margin-top:4px;}'
  ].join('\n');
  document.head.appendChild(css);

  // ---------- 1. Archive button + Hint button on the date line ----------
  const archive = document.createElement('a');
  archive.className = 'gg-pill gg-archive';
  archive.href = 'archive.html#' + PUZZLE_ID;
  archive.textContent = '‹ Archive';
  archive.title = 'All the puzzles and high scores';
  const hintBtn = document.createElement('button');
  hintBtn.type = 'button';
  hintBtn.className = 'gg-pill gg-hint';
  const addBtn = document.createElement('button');
  addBtn.type = 'button';
  addBtn.className = 'gg-pill gg-add';
  addBtn.textContent = 'Add score';
  addBtn.title = 'Put your initials and time on the leaderboard';
  const dateRow = document.querySelector('.date-row');
  const metaRow = document.querySelector('.meta-row');
  if(dateRow){
    const left = document.createElement('div'); left.className = 'gg-left';
    const right = document.createElement('div'); right.className = 'gg-right';
    const kb = document.getElementById('kbToggle');
    dateRow.insertBefore(left, dateRow.firstChild);
    left.appendChild(archive);
    if(kb) left.appendChild(kb);
    dateRow.appendChild(right);
    right.appendChild(hintBtn);
    right.appendChild(addBtn);
    right.appendChild(timerEl);
    // narrow phones: "Dec 16 · Puzzle 18" instead of "December 16, 2026 · Puzzle 18", so it all fits on one line
    const dateEl = dateRow.querySelector('.puzzle-date');
    const full = dateEl ? dateEl.textContent : '';
    const m = full.match(/^([A-Za-z]+) (\d+), \d{4}(.*)$/);
    const short = m ? m[1].slice(0,3) + ' ' + m[2] + m[3] : full;
    const fit = () => { if(dateEl) dateEl.textContent = dateRow.clientWidth < 430 ? short : full; };
    fit(); window.addEventListener('resize', fit);
  }else if(metaRow){
    metaRow.insertBefore(archive, metaRow.firstChild);
    metaRow.insertBefore(hintBtn, timerEl);
    metaRow.insertBefore(addBtn, timerEl);
  }

  // ---------- 2. Hints ----------
  const words = [];
  for(const n in acrossWords) words.push({dir:'across', num:+n, cells:acrossWords[n].cells});
  for(const n in downWords) words.push({dir:'down', num:+n, cells:downWords[n].cells});
  const wordOf = h => h && words.find(w => w.dir===h.dir && w.num===h.num);
  const isRight = w => w.cells.every(([r,c]) => state.grid[r][c] === SOLUTION[r][c]);
  const gridFull = () => SOLUTION.every((row,r) => row.every((ch,c) => ch==='#' || state.grid[r][c]));

  let replay = lsGet(REPLAY_KEY) || {};
  const inReplay = () => !!replay.active;
  const hints = () => inReplay() ? (replay.hints = replay.hints || {used:0, cur:null}) : (lsGet(HINT_KEY) || {used:0, cur:null});
  const saveHints = h => { if(inReplay()){ replay.hints = h; lsSet(REPLAY_KEY, replay); } else lsSet(HINT_KEY, h); };

  function updateHint(){
    const h = hints();
    const cur = wordOf(h.cur);
    const pending = cur && !isRight(cur);          // the word already shown is still wrong: showing it again is free
    // Always there while solving (owner, 11 Dec 2026); pressed before the grid is full, it explains itself in a note.
    hintBtn.classList.toggle('show', !!(RELEASED && !state.solved));
    const left = HINT_MAX - h.used;
    hintBtn.classList.toggle('spent', !pending && left <= 0);
    hintBtn.textContent = pending ? 'Hint' : 'Hint (' + left + ')';
    hintBtn.title = pending ? 'Show the word again' : left + ' hint' + (left===1 ? '' : 's') + ' left: each one outlines a word with a mistake';
  }
  let pop = null, popTimer = null;
  function closeNote(){ if(pop){ pop.remove(); pop = null; } clearTimeout(popTimer); }
  function note(html){
    closeNote();
    pop = document.createElement('div');
    pop.className = 'gg-pop';
    pop.setAttribute('role', 'status');
    pop.innerHTML = html;
    document.body.appendChild(pop);
    const b = hintBtn.getBoundingClientRect();
    const w = pop.offsetWidth;
    pop.style.top = (b.bottom + 8) + 'px';
    pop.style.left = Math.max(10, Math.min(window.innerWidth - w - 10, b.right - w + 20)) + 'px';
    say(pop.textContent);
    popTimer = setTimeout(closeNote, 8000);
  }
  // a tap anywhere (but on the Hint button itself) closes the note
  document.addEventListener('pointerdown', e => { if(pop && !hintBtn.contains(e.target)) closeNote(); }, true);
  window.addEventListener('resize', closeNote);
  const rulesHtml = left => '<p>You get ' + HINT_MAX + ' hints per puzzle' + (left < HINT_MAX ? ' (' + left + ' left)' : '') +
    '. Pressing again shows the same word until you fix it.</p>';
  let box = null, boxTimer = null;
  function outline(w){
    if(box) box.remove();
    clearTimeout(boxTimer);
    const first = gridEl.children[w.cells[0][0]*COLS + w.cells[0][1]];
    const last = gridEl.children[w.cells[w.cells.length-1][0]*COLS + w.cells[w.cells.length-1][1]];
    const wr = wrap.getBoundingClientRect(), a = first.getBoundingClientRect(), b = last.getBoundingClientRect();
    const ox = wr.left + wrap.clientLeft, oy = wr.top + wrap.clientTop, pad = 3;
    box = document.createElement('div');
    box.className = 'gg-hint-box';
    box.style.left = (a.left - ox - pad) + 'px';
    box.style.top = (a.top - oy - pad) + 'px';
    box.style.width = (b.right - a.left + 2*pad) + 'px';
    box.style.height = (b.bottom - a.top + 2*pad) + 'px';
    wrap.appendChild(box);
    const mine = box;
    boxTimer = setTimeout(() => { mine.style.opacity = '0'; setTimeout(() => mine.remove(), 400); if(box===mine) box = null; }, HINT_SHOW_MS);
  }
  hintBtn.addEventListener('click', () => {
    hintBtn.blur();
    if(state.solved) return;
    if(pop){ closeNote(); return; }                   // a second tap on the button closes its note
    const h = hints();
    if(!gridFull()){
      note('<b>Fill in every square first.</b>Then Hint puts a red box around one word that has a mistake, for 5 seconds.' + rulesHtml(HINT_MAX - h.used));
      return;
    }
    let w = wordOf(h.cur);
    if(!w || isRight(w)){
      if(h.used >= HINT_MAX){ note('<b>No hints left.</b>You’ve used all ' + HINT_MAX + ' hints for this puzzle. Keep going, you’re close!'); return; }
      const wrong = words.filter(x => !isRight(x));
      if(!wrong.length) return;
      w = wrong[Math.floor(Math.random() * wrong.length)];
      h.used++; h.cur = {dir:w.dir, num:w.num};
      saveHints(h);
    }
    outline(w);
    say('Hint: there is a mistake in ' + w.num + (w.dir==='across' ? ' Across' : ' Down'));
    updateHint();
  });

  // ---------- 3. Re-Play (6 months on) ----------
  const playBtn = document.createElement('button');
  playBtn.type = 'button';
  playBtn.className = 'gg-play';
  playBtn.innerHTML = '<span>▶</span>Re-Play';
  playBtn.setAttribute('aria-label', 'Re-Play this puzzle (a personal challenge, not for the high scores)');
  wrap.appendChild(playBtn);
  const animBtn = wrap.querySelector('.replay-btn');
  if(animBtn){
    wrap.classList.add('gg-has-replay');
    animBtn.innerHTML = '<span class="ic">↻</span>Animation';   // so it isn't mixed up with Re-Play (owner, 11 Dec 2026)
  }
  // The archive's Re-Play button opens the page with #replay: start the Re-Play as soon as it's allowed.
  let wantReplay = location.hash === '#replay';
  if(wantReplay) try{ history.replaceState(null, '', location.pathname + location.search); }catch(e){}

  const addMonths = (ms, n) => { const d = new Date(ms); d.setMonth(d.getMonth() + n); return d.getTime(); };
  let fsFirst;   // undefined = not asked yet; a promise once asked
  function firstSolveFromFirestore(){
    if(fsFirst) return fsFirst;
    fsFirst = (async () => {
      try{
        const token = getDeviceToken();
        if(!token) return null;
        const { db, fs } = await getFirebase();
        const id = PUZZLE_ID + '::' + token;
        const times = [];
        for(const col of ['solves', 'deviceLocks']){
          try{
            const s = await fs.getDoc(fs.doc(db, col, id));
            if(s.exists() && s.data().createdAt) times.push(s.data().createdAt.toMillis());
          }catch(e){}
        }
        return times.length ? Math.min(...times) : null;
      }catch(e){ return null; }
    })();
    return fsFirst;
  }
  async function updatePlayAgain(){
    let ok = false;
    if(RELEASED && state.solved && !inReplay()){
      const local = typeof lsGet(FIRST_KEY) === 'number' ? lsGet(FIRST_KEY) : null;
      const remote = await firstSolveFromFirestore();
      const known = [local, remote].filter(x => typeof x === 'number');
      if(known.length){
        const first = Math.min(...known);
        if(local === null || first < local) lsSet(FIRST_KEY, first);
        const since = Math.max(first, replay.lastDoneAt || 0);
        ok = Date.now() >= addMonths(since, 6);
      }
    }
    if(ok && wantReplay){ wantReplay = false; startReplay(); return; }
    wrap.classList.toggle('gg-can-play', ok && state.solved && !inReplay());
  }
  // Same check without Firestore, for the moment the page opens (before the solved animation starts playing)
  function replayAllowedNow(){
    const first = lsGet(FIRST_KEY);
    return RELEASED && state.solved && !inReplay() && typeof first === 'number' &&
      Date.now() >= addMonths(Math.max(first, replay.lastDoneAt || 0), 6);
  }
  // The solved grid catches taps (to replay the animation) before they reach a button inside it, so listen first.
  window.addEventListener('click', e => {
    if(e.target.closest && e.target.closest('.gg-play')){ e.stopPropagation(); e.preventDefault(); startReplay(); }
  }, true);

  function runReplayState(){
    state.solved = false;
    state.grid = Array.isArray(replay.grid) ? replay.grid : SOLUTION.map(row => row.map(() => ''));
    state.startTime = Date.now() - (replay.elapsedMs || 0);
    clearInterval(state.timerInterval);
    state.timerInterval = setInterval(tick, 1000);
    tick();
    wrap.classList.remove('can-replay', 'gg-can-play');
    render();
  }
  function startReplay(){
    if(!state.solved || inReplay()) return;
    playBtn.blur();
    replay = { active:true, grid: SOLUTION.map(row => row.map(() => '')), elapsedMs:0,
               firstTimeMs: state.solvedTimeMs, hints:{used:0, cur:null}, lastDoneAt: replay.lastDoneAt || null };
    lsSet(REPLAY_KEY, replay);
    outer: for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++) if(SOLUTION[r][c]!=='#'){ state.selR=r; state.selC=c; state.dir='across'; break outer; }
    runReplayState();
    say('Playing again: the grid is cleared and the timer has started.');
  }

  async function finishReplay(){
    const ms = Date.now() - state.startTime;
    const firstMs = replay.firstTimeMs;
    clearInterval(state.timerInterval);
    state.solved = true;
    tick();                                         // the timer shows the replay time until the page is reopened
    state.solvedTimeMs = typeof firstMs === 'number' ? firstMs : ms;   // the page keeps the first time as its solve
    replay = { active:false, lastDoneAt: Date.now(), lastTimeMs: ms, firstTimeMs: firstMs };
    lsSet(REPLAY_KEY, replay);
    origSave();
    updateHint();
    if(box){ box.remove(); box = null; }

    const overlay = document.getElementById('winOverlay');
    const title = document.getElementById('winTitle');
    const timeEl = document.getElementById('winTime');
    let msg = document.getElementById('ggReplayMsg');
    if(!msg){ msg = document.createElement('div'); msg.id = 'ggReplayMsg'; msg.className = 'gg-replay-msg'; timeEl.after(msg); }
    const oldTitle = title.textContent;
    title.textContent = 'You solved it again!';
    timeEl.textContent = 'Replay time: ' + fmt(ms);
    let html = '';
    if(typeof firstMs === 'number'){
      const d = Math.round(ms/1000) - Math.round(firstMs/1000);
      html += d < 0 ? '<span class="gg-beat">You beat your first time (' + fmt(firstMs) + ') by ' + fmt(-d*1000) + '!</span><br>'
            : d === 0 ? '<span class="gg-beat">Exactly your first time (' + fmt(firstMs) + ')!</span><br>'
            : 'Your first time (' + fmt(firstMs) + ') was ' + fmt(d*1000) + ' faster.<br>';
    }
    html += '<span id="ggRank">Checking the leaderboard…</span><span class="gg-note">Re-Plays aren’t added to the high scores.</span>';
    msg.innerHTML = html;
    msg.style.display = '';
    ['scoreForm', 'alreadyLoggedMsg', 'miniBoard'].forEach(id => { const el = document.getElementById(id); if(el) el.style.display = 'none'; });
    const restore = () => { title.textContent = oldTitle; msg.style.display = 'none'; document.getElementById('closeWin').removeEventListener('click', restore); updatePlayAgain(); };
    document.getElementById('closeWin').addEventListener('click', restore);
    const show = () => overlay.classList.add('show');
    if(typeof playWinArt === 'function' && typeof WIN_ART !== 'undefined') playWinArt(gridEl, WIN_ART, show); else show();
    say('You solved it again in ' + fmt(ms) + '.');
    try{
      const rows = await loadTopScores(100000);
      const rank = 1 + rows.filter(r => (r.timeMs || 0) < ms).length;
      document.getElementById('ggRank').innerHTML = 'On the leaderboard this would be <b>#' + rank + ' of ' + (rows.length + 1) + '</b>.';
    }catch(e){
      document.getElementById('ggRank').textContent = 'Couldn’t reach the leaderboard to compare.';
    }
  }

  // ---------- 5. Add a score after the fact ----------
  const overlayEl = document.getElementById('winOverlay');
  let lockAsked = false;
  function updateAddScore(){
    const can = RELEASED && state.solved && !inReplay() && !hasScored() && state.solvedTimeMs > 0;
    // Once per visit, ask Firestore whether this device already has a score here (its own note of it can be lost).
    if(can && !lockAsked){
      lockAsked = true;
      (async () => {
        try{
          const token = getDeviceToken();
          if(!token) return;
          const { db, fs } = await getFirebase();
          const lock = await fs.getDoc(fs.doc(db, 'deviceLocks', PUZZLE_ID + '::' + token));
          if(lock.exists()){ markScored(); updateAddScore(); }
        }catch(e){ /* offline: the button stays, and saving says if it can't */ }
      })();
    }
    addBtn.classList.toggle('show', can && !overlayEl.classList.contains('show'));
  }
  addBtn.addEventListener('click', () => {
    document.getElementById('winTime').textContent = MSG.winTime(fmt(state.solvedTimeMs));
    resetScoreForm();
    overlayEl.classList.add('show');
    if(!hasScored()) document.getElementById('initialsInput').focus();
  });
  // The button goes while the win screen is open, and comes back if it's closed without saving.
  new MutationObserver(updateAddScore).observe(overlayEl, { attributes:true, attributeFilter:['class'] });

  // ---------- 6. The other game ----------
  const other = document.createElement('a');
  other.className = 'gg-other';
  other.href = 'https://baxterjamie-source.github.io/GGWordle/#archive';
  other.innerHTML = '<img src="ggwordle.svg" alt="" width="28" height="28">Play The GG Wordle';
  document.getElementById('closeWin').after(other);

  // ---------- Hooks into the page's own functions ----------
  const origSave = saveProgress;
  saveProgress = function(){
    if(inReplay()){ replay.grid = state.grid; replay.elapsedMs = Date.now() - state.startTime; lsSet(REPLAY_KEY, replay); return; }
    origSave();
  };
  window.removeEventListener('beforeunload', origSave);          // the page passed the original itself
  window.addEventListener('beforeunload', () => saveProgress());

  const origCheck = checkAutoComplete;
  checkAutoComplete = function(){
    if(inReplay()){
      if(!state.solved && gridFull() && SOLUTION.every((row,r) => row.every((ch,c) => ch==='#' || state.grid[r][c]===ch))) finishReplay();
      return;
    }
    const was = state.solved;
    origCheck();
    if(state.solved && !was && typeof lsGet(FIRST_KEY) !== 'number') lsSet(FIRST_KEY, Date.now());
  };

  const origApply = applySolveTime;
  applySolveTime = function(ms){
    if(inReplay()){                                  // keep the replay going; just note the real first time
      if(typeof ms === 'number' && ms > 0){ replay.firstTimeMs = ms; lsSet(REPLAY_KEY, replay); }
      return;
    }
    origApply(ms);
    updatePlayAgain();
    updateAddScore();
  };

  const origRender = render;
  render = function(){ origRender(); updateHint(); updateAddScore(); };

  // ---------- 4. Timer paused while away (Back button / browser memory) ----------
  let hiddenAt = null;
  window.addEventListener('pagehide', () => { hiddenAt = Date.now(); });
  window.addEventListener('pageshow', e => {
    if(e.persisted && hiddenAt && !state.solved && RELEASED){ state.startTime += Date.now() - hiddenAt; tick(); }
    hiddenAt = null;
  });

  // ---------- Start ----------
  if(inReplay() && RELEASED){ runReplayState(); wantReplay = false; }
  else if(wantReplay && replayAllowedNow()){ wantReplay = false; startReplay(); }
  updateHint();
  updatePlayAgain();
  updateAddScore();
})();
