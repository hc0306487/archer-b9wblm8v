// 성운 방어선 (방치형) - 게임 규칙. 화면과 분리되어 있어 자동 테스트와 밸런스 봇에서도 그대로 돌아가요.
(function (root) {
'use strict';

// ================= 설정 =================
const N = 8;                 // 8x8 칸. 바깥 한 줄이 궤도, 안쪽 6x6이 포탑 자리
const LOOP = 28;             // 궤도 한 바퀴 길이(칸)
const WAVE_TIME = 30, BOSS_TIME = 45, PREP_TIME = 1.5;
const MAX_DT = 0.25;
const FINAL_WAVE = 100;      // 100웨이브 최종 보스를 잡으면 엔딩         // 한 번에 진행하는 최대 시간. 오래 멈췄다 돌아와도 밀린 시간을 몰아서 계산하지 않음
let HP_GROWTH = 1.19, GOLD_GROWTH = 1.11, ATK_MUL = 1.15, GEM_BASE = 0.3;   // 밸런스 봇으로 맞춘 값

const TIERS = [
  { name: '일반', col: '#cfd8e3' },
  { name: '고급', col: '#59e38a' },
  { name: '희귀', col: '#4aa8ff' },
  { name: '영웅', col: '#b46bff' },
  { name: '전설', col: '#ffb43a' },
  { name: '신화', col: '#ff4f6a' },
];
const DMG_MUL = [1, 2.5, 6.5, 17, 45, 120];
const TYPES = [
  { id: 'pulse', name: '펄스 소총', desc: '빠르게 연사하는 기본 포탑', dmg: 5, cd: 0.5, range: 2.5 },
  { id: 'mortar', name: '플라즈마 박격포', desc: '떨어진 자리 주변 적 모두에게 피해', dmg: 10, cd: 1.4, range: 3.0, splash: 0.85 },
  { id: 'cryo', name: '냉각 방사기', desc: '맞은 적을 느리게 만들어요', dmg: 3.2, cd: 0.8, range: 2.3 },
  { id: 'rail', name: '레일건', desc: '사거리가 길고 한 방이 세요. 장갑 무시', dmg: 30, cd: 2.2, range: 4.2 },
];
const KIND = {
  normal: { count: 20, hp: 1, spd: 1.15, r: 0.2, armor: 0 },
  fast: { count: 20, hp: 0.65, spd: 1.9, r: 0.17, armor: 0 },
  armor: { count: 18, hp: 0.8, spd: 0.9, r: 0.24, armor: 0.4 },
  swarm: { count: 36, hp: 0.42, spd: 1.3, r: 0.13, armor: 0 },
  boss: { count: 1, hp: 4.5, spd: 0.55, r: 0.42, armor: 0.3 },
};

let rng = Math.random;

// ================= 상태 =================
function newState() {
  const S = {
    v: 1, wave: 1, best: 1, phase: 'prep', t: PREP_TIME,
    spawnLeft: 0, spawnT: 0, spawnKind: 'normal',
    gold: 0, gems: 20, units: [], enemies: [], shots: [],
    ups: TYPES.map(() => ({ atk: 0, spd: 0 })),
    res: { gold: 0, gem: 0, speed: 0 },
    bossFirst: {}, kills: 0, nextId: 1, events: [], pity: 0, ended: false, playT: 0,
  };
  for (let i = 0; i < 3; i++) addUnit(S, (rng() * TYPES.length) | 0, 0);
  return S;
}
function ev(S, e) { S.events.push(e); }

// ================= 궤도 =================
function pathPos(s) {
  s = ((s % LOOP) + LOOP) % LOOP;
  const side = Math.floor(s / 7), t = s - side * 7;
  if (side === 0) return [0.5 + t, 0.5];
  if (side === 1) return [7.5, 0.5 + t];
  if (side === 2) return [7.5 - t, 7.5];
  return [0.5, 7.5 - t];
}

// ================= 적 =================
function baseHp(w) { return 10 * (1 + 0.35 * (w - 1)) * Math.pow(HP_GROWTH, w - 1); }
function isBoss(w) { return w % 10 === 0; }
function waveKind(w) {
  if (isBoss(w)) return 'boss';
  return ['normal', 'fast', 'armor', 'normal', 'swarm', 'fast', 'armor', 'normal', 'swarm'][(w % 10) - 1];
}
function killGold(S, w) { return Math.ceil(2 * Math.pow(GOLD_GROWTH, w - 1)) * (1 + 0.1 * S.res.gold); }
function spawnEnemy(S, kind) {
  const k = KIND[kind], w = S.wave;
  const fin = kind === 'boss' && w === FINAL_WAVE;
  const hp = baseHp(w) * k.hp * (kind === 'boss' ? (1 + w / 40) : 1) * (fin ? 1.6 : 1);
  S.enemies.push({ id: S.nextId++, kind, s: 0, hp, max: hp, spd: fin ? k.spd * 0.8 : k.spd, r: fin ? k.r * 1.25 : k.r,
    armor: k.armor, slowT: 0, slowF: 0, boss: kind === 'boss', final: fin, hit: 0 });
}
function startWave(S) {
  const kind = waveKind(S.wave);
  S.spawnKind = kind; S.enemies = []; S.shots = [];
  if (kind === 'boss') {
    S.phase = 'boss'; S.t = BOSS_TIME; S.spawnLeft = 0;
    spawnEnemy(S, 'boss');
  } else {
    S.phase = 'wave'; S.t = WAVE_TIME; S.spawnLeft = KIND[kind].count; S.spawnT = 0;
  }
  ev(S, { t: 'wave', wave: S.wave, kind, final: S.wave === FINAL_WAVE });
}
function clearWave(S) {
  const w = S.wave;
  const bonus = killGold(S, w) * 5;
  S.gold += bonus;
  ev(S, { t: 'clear', wave: w, gold: bonus });
  if (rng() < gemChance(S)) { S.gems += 1; ev(S, { t: 'gem', n: 1 }); }
  if (w === FINAL_WAVE && !S.ended) { S.ended = true; ev(S, { t: 'ending' }); }
  S.wave = w + 1;
  if (S.wave > S.best) S.best = S.wave;
  S.phase = 'prep'; S.t = PREP_TIME; S.enemies = []; S.shots = [];
}
function gemChance(S) { return Math.min(1, GEM_BASE + 0.05 * S.res.gem); }
function failWave(S) {
  ev(S, { t: 'fail', wave: S.wave });
  S.wave = Math.max(1, S.wave - 1);
  S.phase = 'prep'; S.t = PREP_TIME; S.enemies = []; S.shots = []; S.spawnLeft = 0;
}

// ================= 포탑 =================
function unitStats(S, u) {
  const T = TYPES[u.type], up = S.ups[u.type];
  const dmg = T.dmg * DMG_MUL[u.tier] * Math.pow(ATK_MUL, up.atk);
  const cd = T.cd * Math.pow(0.95, u.tier) * Math.pow(0.97, up.spd);
  // 어느 칸에 놓여도 궤도의 한 구간(약 4~5칸)은 닿게: 궤도까지 거리 + 0.8 이상은 보장
  const range = Math.max(T.range + 0.15 * u.tier, pathDist(u.c, u.r) + 0.8);
  return { dmg, cd, range, dps: dmg / cd };
}
function pathDist(c, r) { const x = c + 0.5, y = r + 0.5; return Math.min(x - 0.5, 7.5 - x, y - 0.5, 7.5 - y); }
function cellFree(S, c, r) { return !S.units.some(u => u.c === c && u.r === r); }
function freeCells(S) {
  const out = [];
  for (let r = 1; r <= 6; r++) for (let c = 1; c <= 6; c++) if (cellFree(S, c, r)) out.push([c, r]);
  return out;
}
function addUnit(S, type, tier, c, r) {
  if (c == null) {
    const f = freeCells(S); if (!f.length) return null;
    [c, r] = f[Math.floor(rng() * f.length)];
  }
  const u = { id: S.nextId++, c, r, type, tier, cdT: rng() * 0.5, ang: -Math.PI / 2, flash: 0 };
  S.units.push(u);
  ev(S, { t: 'burst', x: c + 0.5, y: r + 0.5, col: TIERS[tier].col, n: 14, sp: 1.2 });
  return u;
}

// ================= 전투 =================
function damage(S, e, amt, ignoreArmor) {
  if (e.hp <= 0) return;
  const d = ignoreArmor ? amt : amt * (1 - e.armor);   // 장갑: 피해를 비율로 줄임 (레일건은 무시)
  e.hp -= d; e.hit = 0.08;
  if (e.hp <= 0) kill(S, e);
}
function kill(S, e) {
  S.kills++;
  const g = killGold(S, S.wave) * (e.boss ? 30 : 1);
  S.gold += g;
  const [x, y] = pathPos(e.s);
  ev(S, { t: 'kill', x, y, boss: e.boss, gold: g });
  if (e.boss) bossReward(S, S.wave);
}
function bossReward(S, w) {
  if (!S.bossFirst[w]) {
    S.bossFirst[w] = true;
    const g = Math.floor(10 + w / 2);
    S.gems += g; ev(S, { t: 'bossFirst', wave: w, gems: g });
    // 첫 보스 선물: 전설 포탑 하나 (자리가 없으면 보석 대신)
    if (w === 10) {
      const u = freeCells(S).length ? addUnit(S, (rng() * TYPES.length) | 0, 4) : null;
      if (u) ev(S, { t: 'gift', tier: 4, type: u.type, c: u.c, r: u.r }); else { S.gems += 40; ev(S, { t: 'gem', n: 40 }); }
    }
  } else { S.gems += 2; ev(S, { t: 'gem', n: 2 }); }
}

// ================= 강화와 연구 =================
const SPD_MAX = 20;
const RES_MAX = { gold: 50, gem: 10, speed: 1 };
let ATK_BASE = 20, ATK_GROW = 1.16;
function upCost(kind, L) { return kind === 'atk' ? Math.ceil(ATK_BASE * Math.pow(ATK_GROW, L)) : Math.ceil(50 * Math.pow(1.3, L)); }
function upgrade(S, type, kind) {
  const up = S.ups[type]; if (!up) return false;
  if (kind === 'spd' && up.spd >= SPD_MAX) return false;
  const c = upCost(kind, up[kind]);
  if (S.gold < c) return false;
  S.gold -= c; up[kind]++;
  ev(S, { t: 'upgrade', type, kind });
  return true;
}
function resCost(key, L) {
  if (key === 'gold') return Math.ceil(200 * Math.pow(1.5, L));
  if (key === 'gem') return Math.ceil(500 * Math.pow(1.8, L));
  return 5000;
}
function research(S, key) {
  if (!(key in RES_MAX) || S.res[key] >= RES_MAX[key]) return false;
  const c = resCost(key, S.res[key]);
  if (S.gold < c) return false;
  S.gold -= c; S.res[key]++;
  ev(S, { t: 'research', key });
  return true;
}
function maxSpeed(S) { return S.res.speed >= 1 ? 2 : 1; }
function inRange(S, u, st) {
  const ux = u.c + 0.5, uy = u.r + 0.5, out = [];
  for (const e of S.enemies) {
    if (e.hp <= 0) continue;
    const [x, y] = pathPos(e.s);
    const d = Math.hypot(x - ux, y - uy);
    if (d <= st.range) out.push([e, d, x, y]);
  }
  return out;
}
function unitFire(S, u, st) {
  const list = inRange(S, u, st);
  if (!list.length) return false;
  list.sort((a, b) => (b[0].boss - a[0].boss) || (a[1] - b[1]));
  const [e, , ex, ey] = list[0];
  const ux = u.c + 0.5, uy = u.r + 0.5;
  u.ang = Math.atan2(ey - uy, ex - ux);
  u.flash = 0.08;
  const T = TYPES[u.type], col = TIERS[u.tier].col;
  switch (T.id) {
    case 'pulse':
      S.shots.push({ kind: 'bullet', x: ux, y: uy, tgt: e, spd: 12, dmg: st.dmg, col });
      ev(S, { t: 'sfx', k: 'pulse' }); break;
    case 'mortar':
      S.shots.push({ kind: 'shell', x: ux, y: uy, sx: ux, sy: uy, tx: ex, ty: ey, t: 0, dur: 0.45, dmg: st.dmg, splash: T.splash + 0.05 * u.tier, col });
      ev(S, { t: 'sfx', k: 'mortar' }); break;
    case 'cryo': {
      damage(S, e, st.dmg);
      const f = Math.min(0.3 + 0.05 * u.tier, 0.6);
      if (f >= e.slowF || e.slowT < 0.3) { e.slowF = e.boss ? f * 0.5 : f; e.slowT = 1.6; }
      ev(S, { t: 'beam', x1: ux, y1: uy, x2: ex, y2: ey, col: '#8fe9ff', w: 0.07 + 0.015 * u.tier, life: 0.12 });
      ev(S, { t: 'sfx', k: 'cryo' }); break;
    }
    case 'rail':
      damage(S, e, st.dmg, true);
      ev(S, { t: 'beam', x1: ux, y1: uy, x2: ex, y2: ey, col, w: 0.06 + 0.02 * u.tier, life: 0.25, core: true });
      ev(S, { t: 'sfx', k: 'rail' }); break;
    case 'arc': {
      const chains = 2 + u.tier;
      let cur = e, px = ux, py = uy, dmg = st.dmg;
      const hit = new Set();
      for (let i = 0; i <= chains && cur; i++) {
        const [cx, cy] = pathPos(cur.s);
        ev(S, { t: 'bolt', x1: px, y1: py, x2: cx, y2: cy, col: '#c9a6ff' });
        hit.add(cur); damage(S, cur, dmg);
        px = cx; py = cy; dmg *= 0.85;
        let best = null, bd = 1.6;
        for (const o of S.enemies) {
          if (o.hp <= 0 || hit.has(o)) continue;
          const [ox, oy] = pathPos(o.s); const d = Math.hypot(ox - cx, oy - cy);
          if (d < bd) { bd = d; best = o; }
        }
        cur = best;
      }
      ev(S, { t: 'sfx', k: 'arc' }); break;
    }
  }
  return true;
}

// ================= 뽑기와 자동 합성 =================
const SUMMON_COST = 10, SUMMON10_COST = 90;
const ODDS = [48, 28, 15, 7, 1.7, 0.3];        // 퍼센트, 일반→신화
const PITY = 50;                               // 50번 안에 전설 이상 하나는 꼭 나와요
function rollTier() {
  let x = rng() * 100;
  for (let i = 0; i < ODDS.length; i++) { if (x < ODDS[i]) return i; x -= ODDS[i]; }
  return 0;
}
function summon(S, n) {
  const room = freeCells(S).length;
  if (!room) { ev(S, { t: 'full' }); return 0; }
  const k = Math.min(n, room);
  const cost = (n === 10 && k === 10) ? SUMMON10_COST : SUMMON_COST * k;
  if (S.gems < cost) { ev(S, { t: 'nogem' }); return 0; }
  S.gems -= cost;
  for (let i = 0; i < k; i++) {
    S.pity++;
    let tier = rollTier();
    if (S.pity >= PITY && tier < 4) tier = 4;
    if (tier >= 4) S.pity = 0;
    const u = addUnit(S, (rng() * TYPES.length) | 0, tier);
    ev(S, { t: 'summon', tier, type: u.type, c: u.c, r: u.r });
  }
  return k;
}
function autoMerge(S) {
  let merged = true;
  while (merged) {
    merged = false;
    for (let tier = 0; tier < TIERS.length - 1 && !merged; tier++) {
      for (let t = 0; t < TYPES.length && !merged; t++) {
        const list = S.units.filter(u => u.type === t && u.tier === tier);
        if (list.length >= 2) {
          const [a, b] = list;
          S.units = S.units.filter(o => o !== a && o !== b);
          const u = addUnit(S, (rng() * TYPES.length) | 0, tier + 1, a.c, a.r);
          ev(S, { t: 'merge', x: a.c + 0.5, y: a.r + 0.5, x2: b.c + 0.5, y2: b.r + 0.5, tier: u.tier, col: TIERS[u.tier].col });
          merged = true;
        }
      }
    }
  }
}

function step(S, dt) {
  if (!(dt > 0)) return;
  if (dt > MAX_DT) dt = MAX_DT;
  S.playT += dt;
  autoMerge(S);
  S.t -= dt;
  if (S.phase === 'prep') {
    if (S.t <= 0) startWave(S);
    return;
  }
  if (S.phase === 'wave' && S.spawnLeft > 0) {
    S.spawnT -= dt;
    if (S.spawnT <= 0) {
      spawnEnemy(S, S.spawnKind); S.spawnLeft--;
      S.spawnT = S.spawnKind === 'swarm' ? 0.32 : 0.6;
    }
  }
  // 적 이동 (궤도를 계속 돎)
  for (const e of S.enemies) {
    if (e.hp <= 0) continue;
    let sp = e.spd;
    if (e.slowT > 0) { e.slowT -= dt; sp *= 1 - e.slowF; }
    e.s += sp * dt;
    if (e.hit > 0) e.hit -= dt;
  }
  // 포탑 공격
  for (const u of S.units) {
    if (u.flash > 0) u.flash -= dt;
    u.cdT -= dt;
    if (u.cdT <= 0) {
      const st = unitStats(S, u);
      if (unitFire(S, u, st)) u.cdT = st.cd; else u.cdT = 0.05;
    }
  }
  // 탄
  for (const b of S.shots) {
    if (b.kind === 'bullet') {
      if (b.tgt.hp <= 0) { b.dead = true; continue; }
      const [tx, ty] = pathPos(b.tgt.s);
      const dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy), mv = b.spd * dt;
      if (d <= mv) { damage(S, b.tgt, b.dmg); b.dead = true; ev(S, { t: 'spark', x: tx, y: ty, col: b.col }); }
      else { b.x += dx / d * mv; b.y += dy / d * mv; }
    } else if (b.kind === 'shell') {
      b.t += dt;
      const k = Math.min(b.t / b.dur, 1);
      b.x = b.sx + (b.tx - b.sx) * k; b.y = b.sy + (b.ty - b.sy) * k;
      if (k >= 1) {
        b.dead = true;
        for (const e of S.enemies) {
          if (e.hp <= 0) continue;
          const [x, y] = pathPos(e.s);
          if (Math.hypot(x - b.tx, y - b.ty) <= b.splash) damage(S, e, b.dmg);
        }
        ev(S, { t: 'ring', x: b.tx, y: b.ty, col: '#ff9b4a', life: 0.3, rad: b.splash, fill: true });
      }
    }
  }
  S.shots = S.shots.filter(b => !b.dead);
  S.enemies = S.enemies.filter(e => e.hp > 0);
  // 웨이브 판정
  if (S.spawnLeft === 0 && S.enemies.length === 0) clearWave(S);
  else if (S.t <= 0) failWave(S);
}

// ================= 저장 =================
function serialize(S) {
  return JSON.stringify({
    v: 1, wave: S.wave, best: S.best, gold: S.gold, gems: S.gems, kills: S.kills,
    units: S.units.map(u => ({ type: u.type, tier: u.tier, c: u.c, r: u.r })),
    ups: S.ups, res: S.res, bossFirst: S.bossFirst, pity: S.pity, ended: S.ended, playT: S.playT, nTypes: TYPES.length,
  });
}
function num(x, d) { return typeof x === 'number' && isFinite(x) && x >= 0 ? x : d; }
function loadSave(str) {
  try {
    const o = JSON.parse(str);
    if (!o || o.v !== 1 || !Array.isArray(o.units) || !Array.isArray(o.ups)) return newState();
    const S = newState();
    S.wave = Math.max(1, num(o.wave, 1) | 0); S.best = Math.max(S.wave, num(o.best, 1) | 0);
    S.gold = num(o.gold, 0); S.gems = num(o.gems, 0); S.kills = num(o.kills, 0);
    S.units = []; S.events = [];
    S.pity = Math.min(PITY - 1, num(o.pity, 0) | 0); S.ended = o.ended === true; S.playT = num(o.playT, 0);
    for (const u of o.units) {
      // 예전 저장(포탑 5종)의 아크 코일은 남은 4종 중 하나로 바꿔 줘요
      if (u && u.type === 4 && !o.nTypes) u.type = (rng() * TYPES.length) | 0;
      if (!u || !(u.type >= 0 && u.type < TYPES.length) || !(u.tier >= 0 && u.tier < TIERS.length)) continue;
      if (!(u.c >= 1 && u.c <= 6 && u.r >= 1 && u.r <= 6) || !cellFree(S, u.c, u.r)) continue;
      S.units.push({ id: S.nextId++, c: u.c, r: u.r, type: u.type | 0, tier: u.tier | 0, cdT: rng() * 0.5, ang: -Math.PI / 2, flash: 0 });
    }
    S.ups = TYPES.map((_, i) => ({ atk: num(o.ups[i] && o.ups[i].atk, 0) | 0, spd: Math.min(SPD_MAX, num(o.ups[i] && o.ups[i].spd, 0) | 0) }));
    const r = o.res || {};
    for (const k in RES_MAX) S.res[k] = Math.min(RES_MAX[k], num(r[k], 0) | 0);
    S.bossFirst = {};
    if (o.bossFirst && typeof o.bossFirst === 'object') for (const k in o.bossFirst) if (o.bossFirst[k] === true) S.bossFirst[k] = true;
    return S;
  } catch (e) { return newState(); }
}

const API = {
  serialize, loadSave,
  N, LOOP, FINAL_WAVE, PITY, WAVE_TIME, BOSS_TIME, PREP_TIME, MAX_DT, TIERS, DMG_MUL, TYPES, KIND,
  newState, pathPos, baseHp, isBoss, waveKind, killGold, startWave, step,
  unitStats, freeCells, SPD_MAX, RES_MAX, upCost, upgrade, resCost, research, maxSpeed, damageEnemy: damage,
  setAtkCost(b, g) { ATK_BASE = b; ATK_GROW = g; }, addUnit, autoMerge, SUMMON_COST, SUMMON10_COST, ODDS, rollTier, summon,
  gemChance,
  setRng(f) { rng = f; }, tune(o) { if (o.hp) HP_GROWTH = o.hp; if (o.gold) GOLD_GROWTH = o.gold; if (o.atk) ATK_MUL = o.atk; if (o.gem != null) GEM_BASE = o.gem; if (o.cost) ATK_GROW = o.cost; },
};
root.IDLE = API;
if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
