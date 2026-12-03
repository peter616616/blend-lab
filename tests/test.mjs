// Logic tests for Blend Lab — run with `node tests/test.mjs`.
// They import the same pure modules the browser game runs; no DOM needed.
import {
  createGame, typeLetter, eraseLetter, submitGuess, useHint, tick, nextRound,
  rankFor, ROUND_COUNT, ROUND_SECONDS,
} from '../game/src/game.js';
import { WORDS } from '../game/src/words.js';
import { mulberry32, shuffle, pickIndexes } from '../game/src/rng.js';

let passed = 0;
let failed = 0;

function check(name, cond, extra = '') {
  if (cond) {
    passed += 1;
    console.log(`  ok   ${name}`);
  } else {
    failed += 1;
    console.log(`  FAIL ${name} ${extra}`);
  }
}

function eq(name, actual, expected) {
  check(name, actual === expected, `(expected ${expected}, got ${actual})`);
}

function solveRound(state) {
  const blend = state.rounds[state.roundIndex].blend;
  for (const ch of blend) typeLetter(state, ch);
  return submitGuess(state);
}

console.log('word bank');
check('bank has 40 pairs', WORDS.length === 40);
check(
  'every pair has a, b, blend and fact',
  WORDS.every((w) => w.a && w.b && w.blend && w.fact),
);
check(
  'every blend is lowercase letters only',
  WORDS.every((w) => /^[a-z]+$/.test(w.blend)),
);
check(
  'no duplicate blends',
  new Set(WORDS.map((w) => w.blend)).size === WORDS.length,
);

console.log('rounds and seeding');
{
  const g = createGame(WORDS, { seed: 1 });
  eq('game has 10 rounds', g.rounds.length, ROUND_COUNT);
  check(
    'rounds are distinct',
    new Set(g.rounds.map((r) => r.blend)).size === ROUND_COUNT,
  );
  const g2 = createGame(WORDS, { seed: 1 });
  check(
    'same seed gives the same order',
    g.rounds.map((r) => r.blend).join() === g2.rounds.map((r) => r.blend).join(),
  );
  const g3 = createGame(WORDS, { seed: 2 });
  check(
    'a different seed gives a different order',
    g.rounds.map((r) => r.blend).join() !== g3.rounds.map((r) => r.blend).join(),
  );
  const tiny = createGame([{ a: 'x', b: 'y', blend: 'xy', fact: 'f' }], { rounds: 5 });
  eq('fewer words than rounds clamps to the bank', tiny.rounds.length, 1);
}

console.log('scoring');
{
  const one = [{ a: 'smoke', b: 'fog', blend: 'smog', fact: 'f' }];
  const g = createGame(one, { rounds: 1 });
  const res = solveRound(g);
  eq('first correct solve scores 100 + 30s time bonus', res.points, 160);
  eq('score after one solve', g.score, 160);
  eq('phase is reveal after a solve', g.phase, 'reveal');
  eq('correct count is 1', g.correctCount, 1);
  eq('streak is 1', g.streak, 1);
}
{
  const g = createGame(WORDS, { seed: 7 });
  let total = 0;
  for (let i = 0; i < 3; i++) {
    total += solveRound(g).points;
    if (i < 2) nextRound(g);
  }
  eq('three straight solves: 160 + 170 + 180', total, 510);
  eq('best streak after three straight solves', g.bestStreak, 3);
}

console.log('wrong guesses and hints');
{
  const one = [{ a: 'smoke', b: 'fog', blend: 'smog', fact: 'f' }];
  const g = createGame(one, { rounds: 1 });
  for (const ch of 'slag') typeLetter(g, ch);
  const res = submitGuess(g);
  eq('wrong guess is judged wrong', res.correct, false);
  eq('wrong guess costs 5', res.points, -5);
  eq('score cannot go below 0', g.score, 0);
  eq('guess is cleared after a wrong guess', g.guess, '');
  eq('still playing after a wrong guess', g.phase, 'playing');
  eq('wrong guess counter', g.wrongGuesses, 1);

  const g2 = createGame(one, { rounds: 1 });
  typeLetter(g2, 's');
  typeLetter(g2, 'm');
  const short = submitGuess(g2);
  eq('a short guess is not judged', short.ok, false);
  eq('short guess reason is length', short.reason, 'length');
  eq('phase unchanged by a short guess', g2.phase, 'playing');

  const g3 = createGame(one, { rounds: 1 });
  g3.score = 100;
  const hint = useHint(g3);
  eq('hint succeeds', hint.ok, true);
  eq('hint reveals a letter of the blend', 'smog'.includes(hint.letter), true);
  eq('hint costs 25', g3.score, 75);
  eq('hint counter', g3.hintsUsed, 1);
  check('revealed set holds the hint index', g3.revealed.has(hint.index));
  for (let i = 0; i < 10; i++) useHint(g3);
  const done = useHint(g3);
  eq('no hint left once every letter is revealed', done.ok, false);
}
{
  const one = [{ a: 'smoke', b: 'fog', blend: 'smog', fact: 'f' }];
  const g = createGame(one, { rounds: 1 });
  for (const ch of 'SMOG') typeLetter(g, ch);
  eq('typing is case-insensitive', submitGuess(g).correct, true);
}

console.log('typing and erasing');
{
  const one = [{ a: 'smoke', b: 'fog', blend: 'smog', fact: 'f' }];
  const g = createGame(one, { rounds: 1 });
  typeLetter(g, 's');
  typeLetter(g, 'm');
  typeLetter(g, 'o');
  eraseLetter(g);
  eq('erase removes the last letter', g.guess, 'sm');
  typeLetter(g, 'o');
  typeLetter(g, 'g');
  eq('cannot type past the blend length', typeLetter(g, 'x'), false);
  eq('guess is the full blend', g.guess, 'smog');
  const g2 = createGame(one, { rounds: 1 });
  eq('erase on an empty guess is false', eraseLetter(g2), false);
  eq('a digit is not a letter', typeLetter(g2, '5'), false);
}

console.log('timer and rounds');
{
  const g = createGame(WORDS, { seed: 3 });
  const half = tick(g, 5);
  eq('5s tick leaves 25s', g.timeLeft, ROUND_SECONDS - 5);
  eq('no timeout after 5s', half.timedOut, false);
  const out = tick(g, 25);
  eq('clock running out times out', out.timedOut, true);
  eq('timeout reveals the round', g.phase, 'reveal');
  eq('timeout resets the streak', g.streak, 0);
  eq('timeout scores 0', g.lastResult.points, 0);
  eq('timeout counts as not correct', g.lastResult.correct, false);
  const adv = nextRound(g);
  eq('next round after a timeout', adv.done, false);
  eq('round index advanced', g.roundIndex, 1);
  eq('clock reset for the new round', g.timeLeft, ROUND_SECONDS);
  eq('guess cleared for the new round', g.guess, '');
}
{
  const one = [{ a: 'smoke', b: 'fog', blend: 'smog', fact: 'f' }];
  const g = createGame(one, { rounds: 1 });
  solveRound(g);
  const end = nextRound(g);
  eq('last round ends the game', end.done, true);
  eq('phase is done', g.phase, 'done');
  eq('submit after done is refused', submitGuess(g).ok, false);
  eq('hint after done is refused', useHint(g).ok, false);
}

console.log('ranks');
eq('10/10 is Grand Blendmaster', rankFor(10, 10), 'Grand Blendmaster');
eq('8/10 is Word Wizard', rankFor(8, 10), 'Word Wizard');
eq('6/10 is Flask Master', rankFor(6, 10), 'Flask Master');
eq('4/10 is Lab Assistant', rankFor(4, 10), 'Lab Assistant');
eq('2/10 is Apprentice Brewer', rankFor(2, 10), 'Apprentice Brewer');
eq('0/10 is Curious Intern', rankFor(0, 10), 'Curious Intern');

console.log('rng helpers');
{
  const a = mulberry32(42);
  const b = mulberry32(42);
  check(
    'mulberry32 is deterministic',
    [a(), a(), a()].join() === [b(), b(), b()].join(),
  );
  const src = [1, 2, 3, 4, 5];
  const shuffled = shuffle(src, mulberry32(9));
  check('shuffle keeps every item', shuffled.slice().sort().join() === '1,2,3,4,5');
  check('shuffle does not mutate the input', src.join() === '1,2,3,4,5');
  const picks = pickIndexes(40, 10, mulberry32(5));
  eq('pickIndexes returns 10 indexes', picks.length, 10);
  check('pickIndexes are distinct and in range', new Set(picks).size === 10 && picks.every((i) => i >= 0 && i < 40));
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
