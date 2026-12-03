// Blend Lab rendering — turns a game state into the three screens in index.html.
// All game rules live in game.js; this file only paints what the state says.
import { blendOf, currentPair, visibleLetters, rankFor, ROUND_SECONDS } from './game.js';

const $ = (id) => document.getElementById(id);

const KEY_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

export function buildKeyboard(onKey) {
  const kb = $('keyboard');
  kb.innerHTML = '';
  for (const row of KEY_ROWS) {
    const div = document.createElement('div');
    div.className = 'kb-row';
    for (const ch of row) {
      const b = document.createElement('button');
      b.className = 'key';
      b.textContent = ch.toUpperCase();
      b.type = 'button';
      b.addEventListener('click', () => onKey(ch));
      div.appendChild(b);
    }
    kb.appendChild(div);
  }
  const div = document.createElement('div');
  div.className = 'kb-row';
  const back = document.createElement('button');
  back.className = 'key wide';
  back.type = 'button';
  back.textContent = '⌫ Erase';
  back.addEventListener('click', () => onKey('backspace'));
  const enter = document.createElement('button');
  enter.className = 'key wide';
  enter.type = 'button';
  enter.textContent = '⏎ Mix it!';
  enter.addEventListener('click', () => onKey('enter'));
  div.append(back, enter);
  kb.appendChild(div);
}

export function showScreen(name) {
  for (const s of ['start', 'play', 'end']) {
    $(`screen-${s}`).hidden = s !== name;
  }
}

export function renderStart(best) {
  showScreen('start');
  $('best-line').textContent = best > 0
    ? `Best brew so far: ${best} points. Can you beat it?`
    : 'No blends brewed yet — be the first.';
}

export function updateTimer(state) {
  const fill = $('timer-fill');
  const frac = state.timeLeft / ROUND_SECONDS;
  fill.style.width = `${Math.max(0, frac * 100)}%`;
  fill.classList.toggle('warn', frac <= 0.5 && frac > 0.25);
  fill.classList.toggle('low', frac <= 0.25);
  $('timer-text').textContent = String(Math.ceil(state.timeLeft));
}

// Paint the play screen from the state. `notice` is a one-off message
// ({ text, kind: 'good' | 'bad' }) or null; the reveal line is shown instead
// once a round is resolved.
export function renderPlay(state, notice) {
  showScreen('play');
  $('hud-round').textContent = `${state.roundIndex + 1}/${state.rounds.length}`;
  $('hud-score').textContent = String(state.score);
  $('hud-streak').textContent = String(state.streak);
  updateTimer(state);

  const pair = currentPair(state);
  $('word-a').textContent = pair.a;
  $('word-b').textContent = pair.b;

  const blend = blendOf(state);
  const shown = visibleLetters(state);
  const slots = $('slots');
  slots.innerHTML = '';
  const inReveal = state.phase === 'reveal';
  shown.forEach((letter, i) => {
    const d = document.createElement('div');
    d.className = 'slot';
    if (inReveal) {
      d.textContent = blend[i];
      d.classList.add(state.lastResult && state.lastResult.correct ? 'correct' : 'wrong');
    } else {
      d.textContent = letter;
      if (state.revealed.has(i)) d.classList.add('hinted');
      else if (letter !== '') d.classList.add('filled');
    }
    slots.appendChild(d);
  });
  $('blend-hint').textContent = inReveal
    ? `The blend was ${blend.toUpperCase()}`
    : `The blend has ${blend.length} letters — type it!`;

  const msg = $('message');
  msg.className = 'message';
  if (inReveal && state.lastResult) {
    const r = state.lastResult;
    if (r.correct) {
      msg.classList.add('good');
      msg.innerHTML = `Correct! +${r.points} points<span class="fact">${pair.a} + ${pair.b} = ${blend} — ${pair.fact}</span>`;
    } else if (r.timedOut) {
      msg.classList.add('bad');
      msg.innerHTML = `Time's up! No points this round.<span class="fact">${pair.a} + ${pair.b} = ${blend} — ${pair.fact}</span>`;
    } else {
      msg.classList.add('bad');
      msg.innerHTML = `Round over.<span class="fact">${pair.a} + ${pair.b} = ${blend} — ${pair.fact}</span>`;
    }
  } else if (notice) {
    msg.textContent = notice.text;
    msg.classList.add(notice.kind);
  } else {
    msg.textContent = '';
  }

  $('btn-hint').disabled = state.phase !== 'playing';
  $('btn-submit').disabled = state.phase !== 'playing';
  $('btn-next').hidden = state.phase !== 'reveal';
}

export function renderEnd(state) {
  showScreen('end');
  $('end-rank').textContent = rankFor(state.correctCount, state.rounds.length);
  $('end-score').textContent = String(state.score);
  $('stat-correct').textContent = `${state.correctCount}/${state.rounds.length}`;
  $('stat-streak').textContent = String(state.bestStreak);
  $('stat-wrong').textContent = String(state.wrongGuesses);
  $('stat-hints').textContent = String(state.hintsUsed);
}
