// 성운 방어선 (방치형) - 게임 규칙. 화면과 분리되어 있어 자동 테스트와 밸런스 봇에서도 그대로 돌아가요.
(function (root) {
'use strict';

// ================= 설정 =================
const N = 8;                 // 8x8 칸. 바깥 한 줄이 궤도, 안쪽 6x6이 포탑 자리
const LOOP = 28;             // 궤도 한 바퀴 길이(칸)
const WAVE_TIME = 30, BOSS_TIME = 45, PREP_TIME = 1.5;
const MAX_DT = 0.25;
const FINAL_WAVE = 100;      // 100웨이브 최종 보스를 잡으면 엔딩         // 한 번에 진행하는 최대 시간. 오래 멈췄다 돌아와도 밀린 시간을 몰아서 계산하지 않음
let HP_GROWTH = 1.227, GOLD_GROWTH = 1.11, ATK_MUL = 1.15, GEM_BASE = 0.3;   // 밸런스 봇으로 맞춘 값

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
  heal: { count: 20, hp: 0.9, spd: 1.0, r: 0.21, armor: 0 },                 // 떼 중 4마리마다 1마리가 수리선, 나머지는 일반 적
  split: { count: 12, hp: 0.95, spd: 1.0, r: 0.25, armor: 0, gold: 1.1 },     // 터지면 작은 조각 둘로 나뉨
  bit: { count: 0, hp: 0.3, spd: 1.6, r: 0.13, armor: 0, gold: 0.3 },
  shield: { count: 16, hp: 0.95, spd: 1.05, r: 0.22, armor: 0, guard: 4, gold: 1.2 },   // 보호막이 공격 4번을 막음
  escort: { count: 0, hp: 0.35, spd: 0.55, r: 0.15, armor: 0, gold: 0.3 },    // 보스 호위기
  boss: { count: 1, hp: 4.5, spd: 0.55, r: 0.42, armor: 0.3 },
};
const HEAL_EVERY = 2, HEAL_RANGE = 1.3, HEAL_AMT = 0.08;

// 보스 기술: 예고(CAST_TIME) 뒤에 발동. gap = 다음 기술까지 쉬는 시간
const CAST_TIME = 1;
const SKILLS = {
  dash: { name: '돌격', desc: '갑자기 빨라져 포탑을 따돌려요' },
  call: { name: '호위기 호출', desc: '호위기가 살아 있으면 보스가 받는 피해가 절반이에요' },
  wall: { name: '방어막', desc: '3초 동안 피해를 거의 막아요' },
  emp: { name: '전자 폭풍', desc: '포탑 몇 대가 3초 동안 멈춰요' },
  fix: { name: '긴급 수리', desc: '체력을 조금 회복해요' },
};
// 10웨이브마다 다른 보스. 110웨이브부터는 다시 처음 보스부터 돌아와요
const BOSSES = [
  { name: '돌격함', look: 'dash', skills: ['dash'], gap: 5, hp: 1 },
  { name: '벌떼 모함', look: 'call', skills: ['call'], gap: 8, hp: 0.85 },
  { name: '방패 전함', look: 'wall', skills: ['wall'], gap: 6, hp: 0.8 },
  { name: '교란함', look: 'emp', skills: ['emp'], gap: 5, hp: 0.9 },
  { name: '수리 요새', look: 'fix', skills: ['fix'], gap: 7, hp: 0.85 },
  { name: '돌격 모함', look: 'dash', elite: true, skills: ['call', 'dash'], gap: 4.5, hp: 0.85 },
  { name: '침묵의 전함', look: 'wall', elite: true, skills: ['emp', 'wall'], gap: 4.5, hp: 0.8 },
  { name: '불멸 모함', look: 'call', elite: true, skills: ['call', 'fix'], gap: 5, hp: 0.8 },
  { name: '폭풍 교란함', look: 'emp', elite: true, skills: ['emp', 'dash'], gap: 4.5, hp: 0.85 },
  { name: '성운 포식자', look: 'final', skills: ['call', 'emp', 'wall', 'dash'], gap: 4, hp: 0.48 },
];
function bossInfo(w) { return BOSSES[(Math.floor(w / 10) - 1 + BOSSES.length) % BOSSES.length]; }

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
  S.ults = ULTS.map(() => ({ lv: 0, cd: 0 })); S.hole = null; S.chronoT = 0; S.goldT = 0; S.goldMul = 1;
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
  const i = (w % 10) - 1;
  if (w < 10) return ['normal', 'fast', 'armor', 'normal', 'swarm', 'fast', 'armor', 'normal', 'swarm'][i];
  if (w < 20) return ['normal', 'fast', 'armor', 'heal', 'swarm', 'fast', 'armor', 'heal', 'swarm'][i];
  if (w < 30) return ['normal', 'fast', 'split', 'heal', 'swarm', 'armor', 'split', 'heal', 'swarm'][i];
  return ['normal', 'shield', 'fast', 'split', 'heal', 'armor', 'shield', 'swarm', 'split'][i];
}
function killGold(S, w) { return Math.ceil(2 * Math.pow(GOLD_GROWTH, w - 1)) * (1 + 0.1 * S.res.gold) * (S.goldT > 0 ? S.goldMul : 1); }
function spawnEnemy(S, kind, at) {
  const k = KIND[kind], w = S.wave, boss = kind === 'boss';
  const fin = boss && w === FINAL_WAVE, info = boss ? bossInfo(w) : null;
  const hp = baseHp(w) * k.hp * (boss ? (1 + w / 90) * info.hp : 1) * (fin ? 1.6 : 1);
  const e = { id: S.nextId++, kind, s: at || 0, hp, max: hp, spd: fin ? k.spd * 0.8 : k.spd, r: fin ? k.r * 1.25 : k.r,
    armor: k.armor, slowT: 0, slowF: 0, boss, final: fin, hit: 0 };
  if (k.guard) e.guard = k.guard;
  if (kind === 'heal') e.healT = HEAL_EVERY;
  if (boss) Object.assign(e, { name: info.name, look: info.look, elite: !!info.elite, skills: info.skills, gap: info.gap,
    skillI: 0, nextT: 3, cast: null, castT: 0, dashT: 0, wallT: 0 });
  S.enemies.push(e);
  return e;
}
function startWave(S) {
  const kind = waveKind(S.wave);
  for (const u of S.units) u.stunT = 0;
  S.hole = null; S.chronoT = 0;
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
  if (e.guard > 0) {   // 보호막: 세기와 상관없이 한 번에 하나씩 깎임
    e.guard--; e.hit = 0.08;
    if (!e.guard) { const [x, y] = pathPos(e.s); ev(S, { t: 'guardBreak', x, y }); }
    return;
  }
  if (e.boss) {
    if (e.wallT > 0) amt *= 0.15;
    if (guarded(S, e)) amt *= 0.5;
  }
  const d = ignoreArmor ? amt : amt * (1 - e.armor);   // 장갑: 피해를 비율로 줄임 (레일건은 무시)
  e.hp -= d; e.hit = 0.08;
  if (e.hp <= 0) kill(S, e);
}
function guarded(S, e) { return e.boss && S.enemies.some(o => o.kind === 'escort' && o.hp > 0); }
// 보스 기술 진행: 쉬기 → 예고 → 발동
function stepBoss(S, e, dt) {
  if (e.dashT > 0) e.dashT -= dt;
  if (e.wallT > 0) e.wallT -= dt;
  if (e.cast) {
    e.castT -= dt;
    if (e.castT <= 0) { const k = e.cast; e.cast = null; e.nextT = e.gap; useSkill(S, e, k); }
    return;
  }
  e.nextT -= dt;
  if (e.nextT <= 0) {
    e.cast = e.skills[e.skillI++ % e.skills.length]; e.castT = CAST_TIME;
    ev(S, { t: 'bossCast', k: e.cast });
  }
}
function useSkill(S, e, k) {
  const [x, y] = pathPos(e.s), out = { t: 'bossSkill', k, x, y };
  if (k === 'dash') e.dashT = 1.4;
  else if (k === 'wall') e.wallT = 3;
  else if (k === 'fix') { const h = Math.min(e.max * 0.05, e.max - e.hp); e.hp += h; out.heal = h; }
  else if (k === 'call') {
    const have = S.enemies.filter(o => o.kind === 'escort' && o.hp > 0).length;
    for (let i = have; i < 4; i++) spawnEnemy(S, 'escort', e.s + [-0.7, 0.7, -1.2, 1.2][i] + LOOP);
  } else if (k === 'emp') {
    const pool = S.units.slice(), n = Math.min(6, Math.ceil(pool.length * 0.3));
    out.hits = [];
    for (let i = 0; i < n; i++) {
      const u = pool.splice(Math.floor(rng() * pool.length), 1)[0];
      u.stunT = 3; out.hits.push([u.c + 0.5, u.r + 0.5]);
    }
  }
  ev(S, out);
}
function stepHealer(S, e, dt) {
  e.healT -= dt;
  if (e.healT > 0) return;
  e.healT = HEAL_EVERY;
  const [x, y] = pathPos(e.s); let any = false;
  for (const o of S.enemies) {
    if (o === e || o.hp <= 0 || o.hp >= o.max || o.kind === 'heal') continue;
    const [ox, oy] = pathPos(o.s);
    if (Math.hypot(ox - x, oy - y) <= HEAL_RANGE) { o.hp = Math.min(o.max, o.hp + o.max * HEAL_AMT); any = true; }
  }
  if (any) ev(S, { t: 'heal', x, y, rad: HEAL_RANGE });
}
function kill(S, e) {
  S.kills++;
  const g = killGold(S, S.wave) * (e.boss ? 30 : KIND[e.kind].gold || 1);
  S.gold += g;
  const [x, y] = pathPos(e.s);
  ev(S, { t: 'kill', x, y, boss: e.boss, gold: g });
  if (e.kind === 'split') for (const d of [-0.18, 0.18]) spawnEnemy(S, 'bit', Math.max(0, e.s + d));
  if (e.boss) {
    // 보스가 터지면 호위기도 함께 터져요
    for (const o of S.enemies) if (o.kind === 'escort' && o.hp > 0) { o.hp = 0; const [ox, oy] = pathPos(o.s); ev(S, { t: 'kill', x: ox, y: oy, boss: false, gold: 0 }); }
    bossReward(S, S.wave);
  }
}
function bossReward(S, w) {
  if (!S.bossFirst[w]) {
    S.bossFirst[w] = true;
    const g = 15 + w;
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
  // 보스 먼저. 단, 호위기가 보스를 지키는 동안은 호위기부터
  const prio = e => e.kind === 'escort' ? 2 : e.boss ? 1 : 0;
  list.sort((a, b) => (prio(b[0]) - prio(a[0])) || (a[1] - b[1]));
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
      spawnEnemy(S, S.spawnKind === 'heal' && S.spawnLeft % 4 !== 2 ? 'normal' : S.spawnKind); S.spawnLeft--;
      S.spawnT = S.spawnKind === 'swarm' ? 0.32 : 0.6;
    }
  }
  // 적 이동 (궤도를 계속 돎)
  for (const e of S.enemies) {
    if (e.hp <= 0) continue;
    let sp = e.spd;
    if (e.slowT > 0) { e.slowT -= dt; if (!(e.dashT > 0)) sp *= 1 - e.slowF; }
    if (e.dashT > 0) sp *= 4;
    if (S.chronoT > 0) sp *= e.boss ? 0.65 : 0.3;
    if (S.hole && !e.boss && Math.abs(loopDiff(S.hole.s, e.s)) <= HOLE_RANGE) sp *= 0.1;
    if (e.boss) stepBoss(S, e, dt); else if (e.kind === 'heal') stepHealer(S, e, dt);
    e.s += sp * dt;
    if (e.hit > 0) e.hit -= dt;
  }
  stepUlts(S, dt);
  // 포탑 공격
  for (const u of S.units) {
    if (u.flash > 0) u.flash -= dt;
    if (u.stunT > 0) { u.stunT -= dt; continue; }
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
        for (const e of S.enemies.slice()) {   // 맞아서 새로 갈라진 조각은 이번 폭발에 안 맞게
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

// ================= 자동 궁극 무기 =================
// 보석으로 열면 충전(cd초)될 때마다 저절로 발동. 피해는 전체 포탑의 초당 피해(전투력)에 비례해서 끝까지 쓸모 있어요
const ULTS = [
  { id: 'bolt', name: '연쇄 번개', desc: '적 여럿에게 번개가 이어져요', cd: 10 },
  { id: 'hole', name: '블랙홀', desc: '모여 있는 적을 한곳으로 빨아들여요', cd: 24 },
  { id: 'strike', name: '위성 포격', desc: '가장 튼튼한 적을 내리쳐요. 보호막도 부숴요', cd: 18 },
  { id: 'chrono', name: '시간 정지장', desc: '모든 적이 아주 느려져요. 보스는 절반만', cd: 30 },
  { id: 'gold', name: '황금 폭풍', desc: '잠시 동안 골드를 더 많이 얻어요', cd: 40 },
];
const ULT_MAX = 10, ULT_UNLOCK = [20, 40, 60, 90, 120];
const HOLE_TIME = 3, HOLE_RANGE = 2.2;
function ultOwned(S) { return S.ults.filter(u => u.lv > 0).length; }
function ultCost(S, i) {
  const lv = S.ults[i].lv;
  return lv >= ULT_MAX ? Infinity : lv ? 10 + 8 * lv : ULT_UNLOCK[ultOwned(S)];
}
function buyUlt(S, i) {
  const u = S.ults[i]; if (!u) return false;
  const c = ultCost(S, i);
  if (!(S.gems >= c)) return false;
  S.gems -= c; u.lv++;
  if (u.lv === 1) u.cd = 2;
  ev(S, { t: 'ultUp', i, lv: u.lv });
  return true;
}
// 레벨별 수치 (화면 설명에도 그대로 씀)
function ultStats(i, lv) {
  const m = 1 + 0.15 * (lv - 1);
  switch (ULTS[i].id) {
    case 'bolt': return { mul: 0.25 * m, targets: 5 + Math.floor(lv / 2) };
    case 'hole': return { mul: 0.25 * m };
    case 'strike': return { mul: 2 * m };
    case 'chrono': return { dur: 3 + 0.3 * (lv - 1), slow: 70 };
    default: return { dur: 8 + 0.8 * (lv - 1), gold: 2 + 0.1 * (lv - 1) };
  }
}
function totalDps(S) { let p = 0; for (const u of S.units) p += unitStats(S, u).dps; return p; }
function loopDiff(a, b) { return ((a - b) % LOOP + LOOP * 1.5) % LOOP - LOOP / 2; }   // 궤도에서 b→a 가까운 쪽 거리
function fireUlt(S, i) {
  const live = S.enemies.filter(e => e.hp > 0), st = ultStats(i, S.ults[i].lv), id = ULTS[i].id;
  if (!live.length) return false;
  const out = { t: 'ult', id };
  if (id === 'bolt') {
    const P = totalDps(S) * st.mul, pts = [];
    let cur = live[Math.floor(rng() * live.length)]; const hit = new Set();
    while (cur && hit.size < st.targets) {
      hit.add(cur); pts.push(pathPos(cur.s));
      const [cx, cy] = pathPos(cur.s); let best = null, bd = 1e9;
      for (const o of live) { if (hit.has(o)) continue; const [ox, oy] = pathPos(o.s), d = Math.hypot(ox - cx, oy - cy); if (d < bd) { bd = d; best = o; } }
      cur = best;
    }
    for (const e of hit) damage(S, e, P);
    out.pts = pts;
  } else if (id === 'hole') {
    let best = null, bn = 0;
    for (const e of live) { const n = live.filter(o => Math.abs(loopDiff(o.s, e.s)) <= HOLE_RANGE).length + (e.boss ? 3 : 0); if (n > bn) { bn = n; best = e; } }
    if (bn < 3) return false;   // 모인 적이 없으면 기다림
    S.hole = { s: best.s, t: HOLE_TIME, tick: 0, mul: st.mul };
  } else if (id === 'strike') {
    const e = live.reduce((a, b) => b.hp > a.hp ? b : a), P = totalDps(S) * st.mul, [x, y] = pathPos(e.s);
    for (const o of live) {
      const [ox, oy] = pathPos(o.s);
      if (o !== e && Math.hypot(ox - x, oy - y) > 1) continue;
      if (o.guard) o.guard = 0;
      damage(S, o, o === e ? P : P * 0.5, true);
    }
    out.x = x; out.y = y;
  } else if (id === 'chrono') S.chronoT = st.dur;
  else { S.goldT = st.dur; S.goldMul = st.gold; }
  ev(S, out);
  return true;
}
function stepUlts(S, dt) {
  if (S.chronoT > 0) S.chronoT -= dt;
  if (S.goldT > 0) S.goldT -= dt;
  S.ults.forEach((u, i) => {
    if (!u.lv) return;
    if (u.cd > 0) u.cd -= dt;
    if (u.cd <= 0) { if (fireUlt(S, i)) u.cd = ULTS[i].cd; else u.cd = 0.5; }
  });
  const h = S.hole;
  if (!h) return;
  h.t -= dt; h.tick -= dt;
  const boom = h.tick <= 0; if (boom) h.tick = 0.25;
  const P = boom ? totalDps(S) * h.mul * 0.25 : 0;
  for (const e of S.enemies.slice()) {
    if (e.hp <= 0) continue;
    const d = loopDiff(h.s, e.s);
    if (Math.abs(d) > HOLE_RANGE) continue;
    if (!e.boss) e.s += Math.sign(d) * Math.min(Math.abs(d), 1.6 * dt);
    if (boom) damage(S, e, P);
  }
  if (h.t <= 0) S.hole = null;
}

// ================= 저장 =================
function serialize(S) {
  return JSON.stringify({
    v: 1, wave: S.wave, best: S.best, gold: S.gold, gems: S.gems, kills: S.kills,
    units: S.units.map(u => ({ type: u.type, tier: u.tier, c: u.c, r: u.r })),
    ups: S.ups, res: S.res, bossFirst: S.bossFirst, pity: S.pity, ended: S.ended, playT: S.playT, nTypes: TYPES.length,
    ults: S.ults.map(u => u.lv),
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
    if (Array.isArray(o.ults)) S.ults.forEach((u, i) => { u.lv = Math.min(ULT_MAX, num(o.ults[i], 0) | 0); u.cd = u.lv ? ULTS[i].cd / 2 : 0; });
    S.bossFirst = {};
    if (o.bossFirst && typeof o.bossFirst === 'object') for (const k in o.bossFirst) if (o.bossFirst[k] === true) S.bossFirst[k] = true;
    // 궁극 무기가 생기기 전 저장: 이미 잡은 보스의 늘어난 보석(차액)을 한 번 채워 줘요
    if (!Array.isArray(o.ults)) for (const k in S.bossFirst) S.gems += 5 + Math.ceil(+k / 2) || 0;
    return S;
  } catch (e) { return newState(); }
}

const API = {
  serialize, loadSave,
  N, LOOP, FINAL_WAVE, PITY, WAVE_TIME, BOSS_TIME, PREP_TIME, MAX_DT, TIERS, DMG_MUL, TYPES, KIND,
  ULTS, ULT_MAX, ultCost, buyUlt, ultStats, ultOwned, fireUlt, totalDps, HOLE_TIME, HOLE_RANGE,
  SKILLS, BOSSES, CAST_TIME, bossInfo, guarded, spawnEnemy,
  newState, pathPos, baseHp, isBoss, waveKind, killGold, startWave, step,
  unitStats, freeCells, SPD_MAX, RES_MAX, upCost, upgrade, resCost, research, maxSpeed, damageEnemy: damage,
  setAtkCost(b, g) { ATK_BASE = b; ATK_GROW = g; }, addUnit, autoMerge, SUMMON_COST, SUMMON10_COST, ODDS, rollTier, summon,
  gemChance,
  setRng(f) { rng = f; }, tune(o) { if (o.hp) HP_GROWTH = o.hp; if (o.gold) GOLD_GROWTH = o.gold; if (o.atk) ATK_MUL = o.atk; if (o.gem != null) GEM_BASE = o.gem; if (o.cost) ATK_GROW = o.cost; },
};
root.IDLE = API;
if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
