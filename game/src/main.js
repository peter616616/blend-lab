// Blend Lab bootstrap: wires the state machine in game.js to the screens in
// render.js, plus keyboard/mouse input, the round clock, the best score, and
// the ?shot= states the screenshots are taken from.
import { WORDS } from './words.js';
import {
  createGame, typeLetter, eraseLetter, submitGuess, useHint, tick, nextRound, blendOf,
} from './game.js';
import { buildKeyboard, renderStart, renderPlay, renderEnd, updateTimer } from './render.js';

const params = new URLSearchParams(location.search);
const BEST_KEY = 'blend-lab-best';

let state = null;
let notice = null; // { text, kind } or null

function readBest() {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

function writeBest(value) {
  try {
    localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Private mode or no storage: the best score just does not persist.
  }
}

function refresh() {
  if (!state) return;
  if (state.phase === 'done') {
    if (state.score > readBest()) writeBest(state.score);
    renderEnd(state);
    return;
  }
  renderPlay(state, notice);
}

function startGame(seed) {
  const effectiveSeed = seed === undefined ? urlSeed : seed;
  state = createGame(WORDS, effectiveSeed === undefined ? {} : { seed: effectiveSeed });
  notice = null;
  refresh();
}

function doSubmit() {
  if (!state || state.phase !== 'playing') return;
  const res = submitGuess(state);
  if (!res.ok) {
    if (res.reason === 'length') {
      notice = { text: 'Keep typing — the blend is longer than that.', kind: 'bad' };
      refresh();
    }
    return;
  }
  notice = res.correct
    ? { text: `Correct! +${res.points} points`, kind: 'good' }
    : { text: 'Not quite — try again! (−5 points)', kind: 'bad' };
  refresh();
}

function doHint() {
  if (!state || state.phase !== 'playing') return;
  const res = useHint(state);
  if (!res.ok) return;
  notice = { text: `Hint: the blend has a "${res.letter.toUpperCase()}" in it. (−25 points)`, kind: 'bad' };
  refresh();
}

function doNext() {
  if (!state || state.phase !== 'reveal') return;
  const res = nextRound(state);
  if (!res.ok) return;
  notice = null;
  refresh();
}

function doType(letter) {
  if (!state || state.phase !== 'playing') return;
  if (typeLetter(state, letter)) refresh();
}

function doErase() {
  if (!state || state.phase !== 'playing') return;
  if (eraseLetter(state)) refresh();
}

// Buttons on the three screens.
document.getElementById('btn-start').addEventListener('click', () => startGame());
document.getElementById('btn-again').addEventListener('click', () => startGame());
document.getElementById('btn-submit').addEventListener('click', doSubmit);
document.getElementById('btn-hint').addEventListener('click', doHint);
document.getElementById('btn-next').addEventListener('click', doNext);
buildKeyboard((key) => {
  if (key === 'backspace') doErase();
  else if (key === 'enter') {
    if (state && state.phase === 'reveal') doNext();
    else doSubmit();
  } else doType(key);
});

window.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const key = event.key;
  if (state === null || document.getElementById('screen-start').hidden === false) {
    if (key === 'Enter') startGame();
    return;
  }
  if (state.phase === 'done') {
    if (key === 'Enter') startGame();
    return;
  }
  if (state.phase === 'reveal') {
    if (key === 'Enter' || key === 'n' || key === 'N') doNext();
    return;
  }
  if (/^[a-zA-Z]$/.test(key) && key !== 'h' && key !== 'H') doType(key.toLowerCase());
  else if (key === 'Backspace') { event.preventDefault(); doErase(); }
  else if (key === 'Enter') doSubmit();
  else if (key === 'h' || key === 'H') doHint();
});

// The round clock: 10 ticks a second while a round is running.
setInterval(() => {
  if (state && state.phase === 'playing') {
    const res = tick(state, 0.1);
    updateTimer(state);
    if (res.timedOut) {
      notice = null;
      refresh();
    }
  }
}, 100);

// Screenshot states: ?shot=start shows the title screen, ?shot=play a round in
// progress, ?shot=end the final screen — each deterministic with ?seed=.
const shot = params.get('shot');
const seedParam = params.get('seed');
const seed = seedParam === null ? undefined : Number(seedParam);
// In normal play a ?seed= in the URL also fixes the round order, so a game
// can be replayed exactly; without it the rounds are shuffled at random.
const urlSeed = seed;
if (shot === 'play') {
  state = createGame(WORDS, seed === undefined ? { seed: 1 } : { seed });
  const blend = blendOf(state);
  typeLetter(state, blend[0]);
  typeLetter(state, blend[1]);
  state.timeLeft = 24;
  state.score = 150;
  state.streak = 1;
  refresh();
} else if (shot === 'end') {
  state = createGame(WORDS, seed === undefined ? { seed: 1 } : { seed });
  state.phase = 'done';
  state.score = 1240;
  state.correctCount = 8;
  state.bestStreak = 5;
  state.wrongGuesses = 3;
  state.hintsUsed = 2;
  refresh();
} else {
  renderStart(readBest());
}
