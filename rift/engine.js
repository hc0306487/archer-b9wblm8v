// 차원 균열 수비대 - 게임 규칙 (화면과 분리되어 있어 자동 테스트에서도 그대로 돌아가요)
(function (root) {
'use strict';
// ---------- 판 크기 (논리 좌표 360 x 400) ----------
const BW = 360, BH = 400;
const PX0 = 18, PY0 = 18, PX1 = 342, PY1 = 382;          // 적이 도는 길 (사각형 중심선)
const PW = PX1 - PX0, PH = PY1 - PY0, PL = 2 * (PW + PH);
const COLS = 4, ROWS = 5, GX0 = 46, GY0 = 46, GX1 = 314, GY1 = 354;
const GW = (GX1 - GX0) / COLS, GH = (GY1 - GY0) / ROWS;
const LIMIT = 100;          // 살아 있는 적이 이만큼이면 패배
const MAX_WAVE = 40;
const WAVE_TIME = 20, BOSS_TIME = 60;
const SUMMON_COST = 20;
const SELL = [10, 25, 60, 150, 300];
const DIFF = [{ name: '쉬움', hp: 0.32 }, { name: '보통', hp: 1 }, { name: '어려움', hp: 1.7 }];

const GRADES = [
  { name: '일반', col: '#c3ccd8' },
  { name: '희귀', col: '#4aa8ff' },
  { name: '영웅', col: '#bb6dff' },
  { name: '전설', col: '#ffb43a' },
  { name: '신화', col: '#ff4d7a' },
];
const GMUL = [1, 2.8, 8, 24];
const FACTIONS = [{ name: '우주', col: '#4fe3ff' }, { name: '판타지', col: '#7dffa0' }];

// 기본 유닛 8종 (우주 4, 판타지 4). 등급마다 이름이 달라요.
const KINDS = [
  { id: 'rifle', fac: 0, names: ['신병 보병', '강습 보병', '중장 보병', '은하 근위대장'], dmg: 6, cd: 0.5, range: 115, desc: '빠르게 연사해요' },
  { id: 'sniper', fac: 0, names: ['정찰 저격수', '레일건 저격수', '유령 저격수', '별똥 저격 대가'], dmg: 30, cd: 1.6, range: 180, crit: 0.25, desc: '아주 멀리 쏘고, 가끔 치명타' },
  { id: 'flame', fac: 0, names: ['화염 방사병', '열기 돌격병', '플라스마 화염병', '태양로 파괴자'], dmg: 3.2, cd: 0.3, range: 92, splash: 30, burn: 1, desc: '가까이 넓게 태우고 화상' },
  { id: 'drone', fac: 0, names: ['수리 드론', '번개 드론', '폭풍 드론 편대', '천둥 모함'], dmg: 8, cd: 0.9, range: 135, chain: 2, desc: '번개가 여러 적에게 튀어요' },
  { id: 'sword', fac: 1, names: ['견습 검사', '숙련 검사', '기사단 검사', '검성'], dmg: 13, cd: 0.7, range: 92, splash: 30, desc: '가까이 크게 베어요' },
  { id: 'archer', fac: 1, names: ['숲 궁수', '명사수 궁수', '바람 궁수', '달빛 궁수 여왕'], dmg: 6.5, cd: 0.55, range: 145, multi: 1, desc: '등급마다 화살이 늘어요' },
  { id: 'mage', fac: 1, names: ['견습 마법사', '서리 마법사', '눈보라 마법사', '대마법사'], dmg: 10, cd: 1.1, range: 135, splash: 40, slow: 0.3, desc: '얼음 폭발, 적이 느려져요' },
  { id: 'rogue', fac: 1, names: ['좀도둑', '암살자', '그림자 도적', '도적 길드장'], dmg: 8, cd: 0.6, range: 100, weaken: 0.2, gold: 0.15, desc: '약점을 찔러 받는 피해 증가, 처치 시 금화' },
];
// 신화 유닛: 정해진 재료를 모아 만들어요. need = [[종류, 등급], ...]
const MYTHS = [
  { id: 'starknight', name: '별검 기사', fac: 2, need: [['sword', 2], ['rifle', 2], ['drone', 1]], dmg: 420, cd: 0.8, range: 115, splash: 48, stun: 0.25, desc: '우주 갑옷을 입은 검사. 넓게 베고 가끔 기절시켜요' },
  { id: 'chrono', name: '시간술사', fac: 2, need: [['mage', 2], ['drone', 2], ['archer', 1]], dmg: 250, cd: 1.0, range: 165, splash: 62, slow: 0.5, desc: '시간을 늦추는 마법. 넓은 범위가 크게 느려져요' },
  { id: 'orbital', name: '궤도 포격수', fac: 2, need: [['sniper', 2], ['flame', 2], ['rogue', 1]], dmg: 1100, cd: 2.4, range: 999, splash: 72, desc: '판 어디든 하늘에서 포격해요' },
  { id: 'shadow', name: '그림자 사냥꾼', fac: 2, need: [['rogue', 2], ['archer', 2], ['sniper', 1]], dmg: 230, cd: 0.35, range: 155, weaken: 0.3, crit: 0.3, multi: 2, desc: '빠른 연속 공격, 약점 노출과 치명타' },
];
const KIDX = {}; KINDS.forEach((k, i) => KIDX[k.id] = i);
const UP_MAX = 30;
const LUCK_MAX = 5;
function upCost(L) { return 30 + 20 * L; }
function luckCost(L) { return 1 + L; }     // 행운석
function odds(L) {
  const rare = 0.17 + 0.02 * L, hero = 0.03 + 0.01 * L, legend = 0.002 * L;
  return [1 - rare - hero - legend, rare, hero, legend];
}
const GAMBLES = [
  { cost: 1, p: 0.6, grade: 1 },
  { cost: 2, p: 0.25, grade: 2 },
  { cost: 4, p: 0.1, grade: 3 },
];

let rng = Math.random;

function newState(diff) {
  return {
    diff, wave: 0, phase: 'wave', waveT: 3, spawnLeft: 0, spawnT: 0, spawnKind: 'normal',
    gold: 100, stones: 2, up: [0, 0], luck: 0, slots: new Array(COLS * ROWS).fill(null),
    enemies: [], nextId: 1, over: false, won: false, why: '', time: 0, kills: 0, summons: 0, best: 0,
    bossT: 0, events: [],
  };
}

// ---------- 위치 ----------
function pathPos(s) {
  let d = ((s % PL) + PL) % PL;
  if (d < PW) return [PX0 + d, PY0];
  d -= PW; if (d < PH) return [PX1, PY0 + d];
  d -= PH; if (d < PW) return [PX1 - d, PY1];
  d -= PW; return [PX0, PY1 - d];
}
function slotXY(i) { const c = i % COLS, r = (i / COLS) | 0; return [GX0 + GW * (c + 0.5), GY0 + GH * (r + 0.5)]; }
function slotAt(x, y) {
  if (x < GX0 || x >= GX1 || y < GY0 || y >= GY1) return -1;
  return ((y - GY0) / GH | 0) * COLS + ((x - GX0) / GW | 0);
}
function isInner(i) { const c = i % COLS, r = (i / COLS) | 0; return c >= 1 && c <= 2 && r >= 1 && r <= 3; }

// ---------- 유닛 ----------
function isMyth(k) { return k >= 100; }
function def(k) { return isMyth(k) ? MYTHS[k - 100] : KINDS[k]; }
function unitName(k, g) { return isMyth(k) ? MYTHS[k - 100].name : KINDS[k].names[g]; }
function stats(S, k, g) {
  const D = def(k);
  let dmg;
  if (isMyth(k)) dmg = D.dmg * (1 + 0.06 * (S.up[0] + S.up[1]));
  else dmg = D.dmg * GMUL[g] * (1 + 0.1 * S.up[D.fac]);
  return {
    dmg, cd: D.cd, range: D.range, splash: D.splash || 0, crit: D.crit || 0, burn: D.burn || 0,
    chain: D.chain ? D.chain + g : 0, multi: D.multi ? D.multi + (isMyth(k) ? 0 : g) : 1,
    slow: D.slow || 0, weaken: D.weaken || 0, gold: D.gold || 0, stun: D.stun || 0,
  };
}
function unitCount(S) { return S.slots.reduce((a, s) => a + (s ? s.n : 0), 0); }
function place(S, k, g) {
  if (!isMyth(k)) {
    const i = S.slots.findIndex(s => s && s.k === k && s.g === g && s.n < 3);
    if (i >= 0) { S.slots[i].n++; S.slots[i].cd.push(rng() * 0.3); return i; }
  }
  const empties = [];
  S.slots.forEach((s, i) => { if (!s) empties.push(i); });
  if (!empties.length) return -1;
  const wantInner = def(k).range >= 140;
  empties.sort((a, b) => (isInner(b) === wantInner) - (isInner(a) === wantInner) || a - b);
  const i = empties[0];
  S.slots[i] = { k, g, n: 1, cd: [rng() * 0.3], fl: 0 };
  return i;
}
function canPlace(S, k, g) {
  if (S.slots.some(s => !s)) return true;
  return !isMyth(k) && S.slots.some(s => s && s.k === k && s.g === g && s.n < 3);
}
function rollGrade(S) {
  const o = odds(S.luck); let r = rng();
  for (let g = 0; g < 4; g++) { if (r < o[g]) return g; r -= o[g]; }
  return 0;
}
function randKind() { return (rng() * KINDS.length) | 0; }
function summon(S) {
  if (S.over) return { err: '게임이 끝났어요' };
  if (S.gold < SUMMON_COST) return { err: '금화가 부족해요' };
  const g = rollGrade(S), k = randKind();
  if (!canPlace(S, k, g)) return { err: '빈 자리가 없어요. 합성하거나 팔아 주세요' };
  S.gold -= SUMMON_COST; S.summons++;
  const i = place(S, k, g);
  S.events.push({ t: 'summon', i, k, g });
  return { k, g, i };
}
function gamble(S, lvl) {
  const G = GAMBLES[lvl];
  if (S.stones < G.cost) return { err: '행운석이 부족해요' };
  if (!S.slots.some(s => !s)) return { err: '빈 자리가 있어야 도전할 수 있어요' };
  S.stones -= G.cost;
  if (rng() >= G.p) { S.events.push({ t: 'fail' }); return { fail: true }; }
  const k = randKind(), i = place(S, k, G.grade);
  S.events.push({ t: 'summon', i, k, g: G.grade, lucky: true });
  return { k, g: G.grade, i };
}
// 같은 유닛 3개 → 한 등급 위의 무작위 유닛
function merge(S, i) {
  const s = S.slots[i];
  if (!s || isMyth(s.k) || s.n < 3 || s.g >= 3) return null;
  S.slots[i] = null;
  const k = randKind(), g = s.g + 1;
  const j = place(S, k, g);
  S.events.push({ t: 'merge', i: j, k, g });
  return { k, g, i: j };
}
// 3개 모인 칸을 모두 합성 (새로 3개가 되면 그것도 계속)
function mergeAll(S) {
  const out = [];
  for (let guard = 0; guard < 60; guard++) {
    const i = S.slots.findIndex(s => s && !isMyth(s.k) && s.n === 3 && s.g < 3);
    if (i < 0) break;
    const r = merge(S, i); if (!r) break; out.push(r);
  }
  return out;
}
function sell(S, i) {
  const s = S.slots[i]; if (!s) return 0;
  const v = SELL[isMyth(s.k) ? 4 : s.g];
  s.n--; s.cd.pop();
  if (s.n <= 0) S.slots[i] = null;
  S.gold += v;
  return v;
}
function swap(S, a, b) { if (a === b || a < 0 || b < 0) return; const t = S.slots[a]; S.slots[a] = S.slots[b]; S.slots[b] = t; }
function mythReady(S, m) {
  const M = MYTHS[m];
  return M.need.every(([id, g]) => S.slots.some(s => s && s.k === KIDX[id] && s.g === g));
}
function craftMyth(S, m) {
  if (!mythReady(S, m)) return { err: '재료가 모자라요' };
  const M = MYTHS[m];
  const idx = M.need.map(([id, g]) => S.slots.findIndex(s => s && s.k === KIDX[id] && s.g === g));
  const frees = idx.some(i => S.slots[i].n === 1) || S.slots.some(s => !s);
  if (!frees) return { err: '빈 자리가 없어요' };
  let freed = -1;
  for (const i of idx) {
    const s = S.slots[i]; s.n--; s.cd.pop();
    if (s.n <= 0) { S.slots[i] = null; if (freed < 0) freed = i; }
  }
  if (freed < 0) freed = S.slots.findIndex(s => !s);
  S.slots[freed] = { k: 100 + m, g: 4, n: 1, cd: [0], fl: 0 };
  S.events.push({ t: 'myth', i: freed, k: 100 + m });
  return { i: freed };
}
function upgrade(S, f) {
  if (f === 2) {
    if (S.luck >= LUCK_MAX) return { err: '최대예요' };
    const c = luckCost(S.luck); if (S.stones < c) return { err: '행운석이 부족해요' };
    S.stones -= c; S.luck++; return { ok: 1 };
  }
  if (S.up[f] >= UP_MAX) return { err: '최대예요' };
  const c = upCost(S.up[f]); if (S.gold < c) return { err: '금화가 부족해요' };
  S.gold -= c; S.up[f]++; return { ok: 1 };
}

// ---------- 적 ----------
let HP_BASE = 11, HP_GROWTH = 1.165;
function baseHp(S, w) { return HP_BASE * Math.pow(HP_GROWTH, w - 1) * (1 + 0.04 * (w - 1)) * DIFF[S.diff].hp; }
function isBoss(w) { return w % 10 === 0; }
function waveKind(w) { return isBoss(w) ? 'boss' : w % 10 === 5 ? 'swarm' : w % 10 === 8 ? 'tank' : 'normal'; }
const EKIND = {
  normal: { n: 20, hp: 1, spd: 48, r: 7, gold: 1 },
  swarm: { n: 32, hp: 0.55, spd: 66, r: 5.5, gold: 1 },
  tank: { n: 12, hp: 2.6, spd: 36, r: 9, gold: 2 },
  boss: { n: 1, hp: 30, spd: 30, r: 13, gold: 0 },
};
function spawnEnemy(S, kind) {
  const K = EKIND[kind], hp = baseHp(S, S.wave) * K.hp * (kind === 'boss' && S.wave >= MAX_WAVE ? 1.25 : 1);
  S.enemies.push({ id: S.nextId++, kind, hp, max: hp, s: 0, spd: K.spd, r: K.r, slowT: 0, slowF: 0, stunT: 0, burnT: 0, burnD: 0, weakT: 0, weakF: 0, hit: 0, boss: kind === 'boss', w: S.wave });
}
function startWave(S) {
  if (S.wave >= MAX_WAVE) return;
  S.wave++;
  const kind = waveKind(S.wave), K = EKIND[kind];
  S.spawnKind = kind; S.spawnLeft = K.n; S.spawnT = 0;
  if (kind === 'boss') { S.phase = 'boss'; S.waveT = BOSS_TIME; }
  else { S.phase = 'wave'; S.waveT = WAVE_TIME; }
  S.events.push({ t: 'wave', w: S.wave, kind });
}
function bossAlive(S) { return S.enemies.some(e => e.boss); }
function kill(S, e, src) {
  if (e.dead) return;
  e.dead = true; S.kills++;
  if (e.boss) {
    const bonus = 100 + 15 * e.w;
    S.gold += bonus; S.stones += 3;
    S.events.push({ t: 'bossdown', w: e.w, gold: bonus });
  } else {
    S.gold += EKIND[e.kind].gold;
    if (src && src.gold && rng() < src.gold) S.gold += 1;
  }
  S.events.push({ t: 'kill', e });
}
function hurt(S, e, amt, src) {
  if (e.dead) return 0;
  if (e.weakT > 0) amt *= 1 + e.weakF;
  e.hp -= amt; e.hit = 0.08;
  if (e.hp <= 0) kill(S, e, src);
  return amt;
}

// ---------- 공격 ----------
function fire(S, slot, i, st, x, y) {
  const r2 = st.range * st.range;
  const cand = [];
  for (const e of S.enemies) {
    if (e.dead) continue;
    const [ex, ey] = pathPos(e.s);
    const dx = ex - x, dy = ey - y;
    if (dx * dx + dy * dy <= r2) cand.push(e);
  }
  if (!cand.length) return false;
  cand.sort((a, b) => (b.boss - a.boss) || (b.s - a.s));
  const D = def(slot.k);
  const targets = cand.slice(0, st.multi);
  const [ax, ay] = pathPos(targets[0].s); slot.tx = ax; slot.ty = ay;
  for (const t of targets) {
    let dmg = st.dmg;
    let crit = false;
    if (st.crit && rng() < st.crit) { dmg *= 2.5; crit = true; }
    const [tx, ty] = pathPos(t.s);
    S.events.push({ t: 'shot', k: slot.k, g: slot.g, x, y, tx, ty, crit, splash: st.splash });
    if (st.splash) {
      const s2 = st.splash * st.splash;
      for (const e of S.enemies) {
        if (e.dead) continue;
        const [ex, ey] = pathPos(e.s);
        if ((ex - tx) ** 2 + (ey - ty) ** 2 <= s2) applyHit(S, e, e === t ? dmg : dmg * 0.7, st, D);
      }
    } else applyHit(S, t, dmg, st, D);
    if (st.chain) {
      let cur = t; const hitSet = new Set([t]);
      for (let c = 0; c < st.chain; c++) {
        const [cx, cy] = pathPos(cur.s);
        let best = null, bd = 70 * 70;
        for (const e of S.enemies) {
          if (e.dead || hitSet.has(e)) continue;
          const [ex, ey] = pathPos(e.s), d = (ex - cx) ** 2 + (ey - cy) ** 2;
          if (d < bd) { bd = d; best = e; }
        }
        if (!best) break;
        hitSet.add(best);
        const [bx, by] = pathPos(best.s);
        S.events.push({ t: 'chain', x: cx, y: cy, tx: bx, ty: by });
        applyHit(S, best, dmg * 0.8, st, D);
        cur = best;
      }
    }
  }
  return true;
}
function applyHit(S, e, dmg, st, D) {
  if (e.dead) return;
  if (st.slow) { const f = e.boss ? st.slow * 0.5 : st.slow; if (f >= e.slowF || e.slowT <= 0) { e.slowF = f; e.slowT = 1.6; } }
  if (st.weaken) { e.weakF = Math.max(e.weakT > 0 ? e.weakF : 0, st.weaken); e.weakT = 3; }
  if (st.stun && !e.boss && rng() < st.stun) e.stunT = 0.5;
  if (st.burn) { e.burnD = Math.max(e.burnT > 0 ? e.burnD : 0, dmg * 0.8); e.burnT = 2; }
  hurt(S, e, dmg, st);
}

// ---------- 한 프레임 ----------
function step(S, dt) {
  if (S.over) return;
  S.time += dt;
  // 웨이브 진행
  S.waveT -= dt;
  if (S.spawnLeft > 0) {
    S.spawnT -= dt;
    if (S.spawnT <= 0) { spawnEnemy(S, S.spawnKind); S.spawnLeft--; S.spawnT = S.spawnKind === 'swarm' ? 0.3 : 0.5; }
  }
  if (S.phase === 'boss') {
    if (S.spawnLeft === 0 && !bossAlive(S)) {
      S.stones += 1;
      if (S.wave >= MAX_WAVE) { end(S, true, ''); return; }
      startWave(S);
    } else if (S.waveT <= 0) { end(S, false, '보스를 제한 시간 안에 쓰러뜨리지 못했어요'); return; }
  } else if (S.waveT <= 0) {
    S.stones += S.wave % 2 === 0 ? 1 : 0;
    S.gold += 10 + S.wave;
    startWave(S);
  }
  // 적 이동, 상태
  for (const e of S.enemies) {
    if (e.dead) continue;
    if (e.hit > 0) e.hit -= dt;
    if (e.burnT > 0) { e.burnT -= dt; hurt(S, e, e.burnD * dt, null); if (e.dead) continue; }
    if (e.weakT > 0) e.weakT -= dt;
    if (e.slowT > 0) e.slowT -= dt;
    if (e.stunT > 0) { e.stunT -= dt; continue; }
    e.s += e.spd * (e.slowT > 0 ? 1 - e.slowF : 1) * dt;
  }
  // 유닛 공격
  for (let i = 0; i < S.slots.length; i++) {
    const sl = S.slots[i]; if (!sl) continue;
    if (sl.fl > 0) sl.fl -= dt;
    const st = stats(S, sl.k, sl.g);
    const [x, y] = slotXY(i);
    if (!sl.af) sl.af = [];
    for (let u = 0; u < 3; u++) if (sl.af[u] > 0) sl.af[u] -= dt;
    for (let u = 0; u < sl.n; u++) {
      sl.cd[u] -= dt;
      if (sl.cd[u] <= 0) {
        if (fire(S, sl, i, st, x, y)) { sl.cd[u] = st.cd; sl.fl = 0.1; sl.af[u] = 0.16; }
        else sl.cd[u] = 0.05;
      }
    }
  }
  S.enemies = S.enemies.filter(e => !e.dead);
  const alive = S.enemies.length;
  if (alive >= LIMIT) end(S, false, `적이 ${LIMIT}마리나 쌓였어요`);
}
function end(S, won, why) {
  S.over = true; S.won = won; S.why = why;
  S.events.push({ t: 'end', won });
}

const API = {
  BW, BH, PX0, PY0, PX1, PY1, PL, COLS, ROWS, GX0, GY0, GX1, GY1, GW, GH, LIMIT, MAX_WAVE, WAVE_TIME, BOSS_TIME,
  SUMMON_COST, SELL, DIFF, GRADES, FACTIONS, KINDS, MYTHS, KIDX, UP_MAX, LUCK_MAX, GAMBLES, EKIND,
  upCost, luckCost, odds, newState, pathPos, slotXY, slotAt, isMyth, def, unitName, stats, unitCount,
  summon, gamble, merge, mergeAll, sell, swap, mythReady, craftMyth, upgrade, startWave, step, waveKind, baseHp, bossAlive,
  setRng(f) { rng = f; }, setHp(b, g) { HP_BASE = b; HP_GROWTH = g; },
};
root.RIFT = API;
if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
