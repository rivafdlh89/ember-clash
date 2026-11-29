// rounds.js — best-of-3 rounds: timer, round wins, K.O. and match end.
// A round ends when a fighter's HP hits 0 (K.O.) or the timer hits 0
// (the fighter with more HP takes the round; a tie gives nobody a win).
import { FIELD, ROUND_TIME, ROUNDS_TO_WIN } from './config.js';
import { resetFighter } from './fighters.js';

export const PHASE = {
  TITLE: 'title',
  INTRO: 'intro', // "ROUND 1 / FIGHT!" banner
  FIGHT: 'fight',
  ROUND_END: 'roundEnd', // K.O. / TIME banner, loser down
  MATCH_END: 'matchEnd', // WINNER banner
};

export function createMatch() {
  return {
    phase: PHASE.TITLE,
    phaseT: 0,
    round: 1,
    timeLeft: ROUND_TIME,
    winner: null, // fighter index 0/1 of the round winner, or null on tie
    matchWinner: null,
    banner: '',
    bannerSub: '',
  };
}

export function startMatch(m, a, b, combat) {
  a.wins = 0; b.wins = 0;
  m.round = 1; m.matchWinner = null;
  startRound(m, a, b, combat);
}

export function startRound(m, a, b, combat) {
  // R1: a fresh round starts clean — drop any orb still flying when the
  // previous round ended, or it hits the reset fighter for free damage
  // on the first FIGHT step of the new round.
  if (combat) combat.projectiles = [];
  resetFighter(a, FIELD.width * 0.32, 1);
  resetFighter(b, FIELD.width * 0.68, -1);
  m.timeLeft = ROUND_TIME;
  m.winner = null;
  m.phase = PHASE.INTRO; m.phaseT = 0;
  m.banner = 'ROUND ' + m.round;
  m.bannerSub = a.def.name + '  VS  ' + b.def.name;
}

function endRound(m, a, b, reason) {
  const fighters = [a, b];
  if (reason === 'ko') {
    // Double K.O.: both fighters hit 0 HP in the same step — nobody wins
    // the round. Never crown a winner who is at 0 HP (E4).
    m.winner = (a.hp <= 0 && b.hp <= 0) ? null : (a.hp <= 0 ? 1 : 0);
  } else if (a.hp === b.hp) {
    m.winner = null;
  } else {
    m.winner = a.hp > b.hp ? 0 : 1;
  }
  if (m.winner !== null) {
    fighters[m.winner].wins += 1;
    fighters[m.winner].state = 'win'; fighters[m.winner].stateT = 0;
    fighters[m.winner].move = null;
  }
  const loser = m.winner === null ? null : fighters[1 - m.winner];
  if (loser && reason === 'ko') { loser.state = 'ko'; loser.koT = 0; }
  if (loser && reason === 'time') { loser.state = 'hurt'; loser.stateT = 0; }
  m.phase = PHASE.ROUND_END; m.phaseT = 0;
  m.banner = reason === 'ko' ? (m.winner === null ? 'DOUBLE K.O.!' : 'K.O.!') : 'TIME!';
  m.bannerSub = m.winner === null
    ? 'DRAW — NO WINNER'
    : fighters[m.winner].def.name + ' TAKES ROUND ' + m.round;
  if (m.winner !== null && fighters[m.winner].wins >= ROUNDS_TO_WIN) {
    m.matchWinner = m.winner;
  }
}

// Advance the round clock and detect round end. Returns 'ko' | 'time' | null.
export function stepRounds(m, a, b, dt) {
  if (m.phase !== PHASE.FIGHT) return null;
  m.timeLeft -= dt;
  if (a.hp <= 0 || b.hp <= 0) { endRound(m, a, b, 'ko'); return 'ko'; }
  if (m.timeLeft <= 0) {
    m.timeLeft = 0;
    endRound(m, a, b, 'time');
    return 'time';
  }
  return null;
}

// Called every frame by the loop: intro -> fight, round end -> next/match end.
export function stepPhase(m, a, b, dt, combat) {
  m.phaseT += dt;
  if (m.phase === PHASE.INTRO && m.phaseT >= 1.6) {
    m.phase = PHASE.FIGHT; m.phaseT = 0;
    m.banner = 'FIGHT!'; m.bannerSub = '';
  }
  if (m.phase === PHASE.ROUND_END && m.phaseT >= 2.6) {
    if (m.matchWinner !== null) {
      m.phase = PHASE.MATCH_END; m.phaseT = 0;
      m.banner = 'WINNER';
      m.bannerSub = [a, b][m.matchWinner].def.name + ' WINS THE MATCH  ' + a.wins + ' – ' + b.wins;
    } else {
      m.round += 1;
      startRound(m, a, b, combat);
    }
  }
}

export function roundScoreText(a, b) { return a.wins + ' – ' + b.wins; }
