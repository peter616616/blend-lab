// Blend Lab game logic — pure functions, no DOM. The browser renders this state;
// the Node tests in tests/test.mjs exercise the same functions.
//
// One game is ROUND_COUNT rounds. Each round shows two words; the player types the
// single word they blend into. Correct answers score a base plus a time bonus plus
// a streak bonus; wrong guesses and hints cost points; the clock can run out.
import { mulberry32, pickIndexes } from './rng.js';

export const ROUND_COUNT = 10;
export const ROUND_SECONDS = 30;
export const BASE_POINTS = 100;
export const TIME_BONUS_PER_SECOND = 2;
export const STREAK_BONUS = 10;
export const WRONG_PENALTY = 5;
export const HINT_COST = 25;

// A fresh game. `words` is the bank; `seed` makes the round order repeatable.
export function createGame(words, options = {}) {
  const rounds = options.rounds ?? ROUND_COUNT;
  const rng = options.seed === undefined ? Math.random : mulberry32(options.seed);
  const chosen = pickIndexes(words.length, rounds, rng).map((i) => words[i]);
  return {
    rounds: chosen,
    roundIndex: 0,
    phase: 'playing', // 'playing' | 'reveal' | 'done'
    guess: '',
    revealed: new Set(),
    score: 0,
    streak: 0,
    bestStreak: 0,
    correctCount: 0,
    wrongGuesses: 0,
    hintsUsed: 0,
    timeLeft: ROUND_SECONDS,
    lastResult: null, // { correct, points, answer } once a round is resolved
    rng,
  };
}

export function currentPair(state) {
  return state.rounds[state.roundIndex];
}

export function blendOf(state) {
  return currentPair(state).blend;
}

// Letters the player can see: their typed guess plus any hint letters.
export function visibleLetters(state) {
  const blend = blendOf(state);
  const shown = blend.split('').map(() => '');
  for (const i of state.revealed) shown[i] = blend[i];
  const guess = state.guess.toLowerCase();
  for (let i = 0; i < Math.min(guess.length, blend.length); i++) {
    if (shown[i] === '') shown[i] = guess[i];
  }
  return shown;
}

// Type one letter into the guess. Returns false when the guess is already full.
export function typeLetter(state, letter) {
  if (state.phase !== 'playing') return false;
  if (state.guess.length >= blendOf(state).length) return false;
  if (!/^[a-z]$/i.test(letter)) return false;
  state.guess += letter.toLowerCase();
  return true;
}

export function eraseLetter(state) {
  if (state.phase !== 'playing') return false;
  if (state.guess.length === 0) return false;
  state.guess = state.guess.slice(0, -1);
  return true;
}

// Submit the current guess. A guess shorter than the blend is not judged.
export function submitGuess(state) {
  if (state.phase !== 'playing') return { ok: false, reason: 'not-playing' };
  const guess = state.guess.trim().toLowerCase();
  const blend = blendOf(state);
  if (guess.length !== blend.length) return { ok: false, reason: 'length' };
  if (guess === blend) {
    const newStreak = state.streak + 1;
    const timeBonus = Math.round(state.timeLeft * TIME_BONUS_PER_SECOND);
    const streakBonus = (newStreak - 1) * STREAK_BONUS;
    const points = BASE_POINTS + timeBonus + streakBonus;
    state.score += points;
    state.streak = newStreak;
    state.bestStreak = Math.max(state.bestStreak, newStreak);
    state.correctCount += 1;
    state.phase = 'reveal';
    state.lastResult = { correct: true, points, answer: blend };
    return { ok: true, correct: true, points };
  }
  state.score = Math.max(0, state.score - WRONG_PENALTY);
  state.wrongGuesses += 1;
  state.guess = '';
  return { ok: true, correct: false, points: -WRONG_PENALTY };
}

// Reveal one unrevealed letter of the blend, for a price.
export function useHint(state) {
  if (state.phase !== 'playing') return { ok: false, reason: 'not-playing' };
  const blend = blendOf(state);
  const hidden = [];
  for (let i = 0; i < blend.length; i++) {
    if (!state.revealed.has(i)) hidden.push(i);
  }
  if (hidden.length === 0) return { ok: false, reason: 'all-revealed' };
  const pick = hidden[Math.floor(state.rng() * hidden.length)];
  state.revealed.add(pick);
  state.score = Math.max(0, state.score - HINT_COST);
  state.hintsUsed += 1;
  return { ok: true, index: pick, letter: blend[pick] };
}

// Advance the clock by dt seconds. On timeout the round is lost and revealed.
export function tick(state, dt) {
  if (state.phase !== 'playing') return { ok: false, reason: 'not-playing' };
  state.timeLeft = Math.max(0, state.timeLeft - dt);
  if (state.timeLeft <= 0) {
    state.streak = 0;
    state.phase = 'reveal';
    state.lastResult = { correct: false, points: 0, answer: blendOf(state), timedOut: true };
    return { ok: true, timedOut: true };
  }
  return { ok: true, timedOut: false };
}

// Move on after a reveal: next round, or the end screen after the last one.
export function nextRound(state) {
  if (state.phase !== 'reveal') return { ok: false, reason: 'not-reveal' };
  if (state.roundIndex + 1 >= state.rounds.length) {
    state.phase = 'done';
    return { ok: true, done: true };
  }
  state.roundIndex += 1;
  state.phase = 'playing';
  state.guess = '';
  state.revealed = new Set();
  state.timeLeft = ROUND_SECONDS;
  state.lastResult = null;
  return { ok: true, done: false };
}

// A title for the end screen, from how many rounds were solved.
export function rankFor(correct, total) {
  if (correct >= total) return 'Grand Blendmaster';
  if (correct >= 8) return 'Word Wizard';
  if (correct >= 6) return 'Flask Master';
  if (correct >= 4) return 'Lab Assistant';
  if (correct >= 2) return 'Apprentice Brewer';
  return 'Curious Intern';
}
