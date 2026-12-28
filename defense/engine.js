// 성운 방어선 (방치형) - 게임 규칙. 화면과 분리되어 있어 자동 테스트와 밸런스 봇에서도 그대로 돌아가요.
(function (root) {
'use strict';

// ================= 설정 =================
const N = 8;                 // 8x8 칸. 바깥 한 줄이 궤도, 안쪽 6x6이 포탑 자리
const LOOP = 28;             // 궤도 한 바퀴 길이(칸)
const WAVE_TIME = 30, BOSS_TIME = 45, PREP_TIME = 1.5;
const MAX_DT = 0.25;
const FINAL_WAVE = 100;      // 100웨이브 최종 보스를 잡으면 엔딩         // 한 번에 진행하는 최대 시간. 오래 멈췄다 돌아와도 밀린 시간을 몰아서 계산하지 않음
let HP_GROWTH = 1.247, GOLD_GROWTH = 1.11, ATK_MUL = 1.15, GEM_BASE = 0.3;   // 밸런스 봇으로 맞춘 값

const TIERS = [
  { name: '일반', col: '#cfd8e3' },
  { name: '고급', col: '#59e38a' },
  { name: '희귀', col: '#4aa8ff' },
  { name: '영웅', col: '#b46bff' },
  { name: '전설', col: '#ffb43a' },
  { name: '신화', col: '#ff4f6a' },
  { name: '초월', col: '#6ff5e6' },   // 뽑기로는 안 나오고 조합으로만 만들어요
];
const MYTH = 5, EXALT = 6;
const DMG_MUL = [1, 2.5, 6.5, 17, 45, 120, 420];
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
  bounty: { count: 0, hp: 1, spd: 0.8, r: 0.34, armor: 0, gold: 150 },          // 구간마다 한 마리씩 돌아다니는 현상금 몬스터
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
  { name: '성운 포식자', look: 'final', skills: ['call', 'emp', 'wall', 'dash'], gap: 4, hp: 0.42 },
];
function bossInfo(w) { return BOSSES[(Math.floor(w / 10) - 1 + BOSSES.length) % BOSSES.length]; }

// 난이도: 앞 난이도의 100웨이브를 깨면 다음이 열려요. hp = 적 체력, gap = 보스 기술 사이 쉬는 시간, box = 유물 상자 배수
// grow = growTo웨이브까지 웨이브마다 체력에 더 곱하는 값(없으면 1), awake = 보스를 처음 잡을 때마다 각성석을 줌
const DIFFS = [
  { name: '보통', col: '#7fd4ff', hp: 1, gap: 1, box: 1 },
  { name: '어려움', col: '#ffd36b', hp: 4, gap: 1, box: 2 },
  { name: '악몽', col: '#ff8a5c', hp: 18, gap: 0.85, box: 3 },
  { name: '심연', col: '#c78bff', hp: 60, gap: 0.7, box: 4 },
  { name: '특이점', col: '#ff5a3c', hp: 150, grow: 1.066, growTo: 60, gap: 0.55, box: 5, awake: true },
];

// 유물: 난이도를 바꿔도 남아요. 같은 유물이 또 나오면 레벨이 올라가요
const RELICS = [
  { id: 'atk', name: '별의 심장', per: 5, desc: '모든 포탑 공격력' },
  { id: 'gold', name: '황금 나침반', per: 5, desc: '골드 획득' },
  { id: 'spd', name: '시간의 모래', per: 1, desc: '모든 포탑 공격 속도' },
  { id: 'boss', name: '사냥꾼의 휘장', per: 6, desc: '보스와 현상금 몬스터에게 주는 피해' },
  { id: 'ult', name: '검은 상자', per: 6, desc: '궁극 무기 피해' },
  { id: 'gem', name: '보석 씨앗', per: 1, desc: '웨이브 보석 확률' },
  { id: 'dice', name: '행운의 주사위', per: 0.5, desc: '도박 성공 확률' },
  { id: 'exalt', name: '초월의 파편', per: 8, desc: '초월 포탑 공격력' },
];
const RELIC_MAX = 50;
const RI = {}; RELICS.forEach((r, i) => { RI[r.id] = i; });
function relic(S, id) { const i = RI[id]; return S.relics[i] * RELICS[i].per / 100; }   // 0.05 = 5%

// 포탑 각성: 각성석으로 포탑 종류를 깨워요. 단계마다 포탑이 직접 주는 피해가 AWAKE_MUL배, 1단계에서 새 능력.
// 궁극 무기 피해는 각성 전 전투력으로 계산해서, 후반에 포탑이 다시 주역이 돼요
const AWAKE_MAX = 3;
let AWAKE_MUL = 2;
const AWAKES = [
  { name: '쌍열 사격', desc: '쏠 때마다 다른 적에게 한 발 더 쏴요. 적이 하나뿐이면 같은 적을 쏴요' },
  { name: '여진', desc: '폭발한 자리가 잠시 뒤 한 번 더 터져요' },
  { name: '균열 냉기', desc: '맞은 적은 2초 동안 모든 피해를 25% 더 받아요' },
  { name: '처형탄', desc: '체력이 절반 아래인 적에게 피해가 1.6배예요' },
];
const TWIN = 0.5, AFTER = 0.5, AFTER_T = 0.6, CRACK = 0.25, CRACK_T = 2, EXEC = 1.6;

let rng = Math.random;

// ================= 상태 =================
function newState() {
  const S = {
    v: 1, wave: 1, best: 1, phase: 'prep', t: PREP_TIME,
    spawnLeft: 0, spawnT: 0, spawnKind: 'normal',
    gold: 0, gems: 20, units: [], enemies: [], shots: [],
    ups: TYPES.map(() => ({ atk: 0, spd: 0 })),
    res: { gold: 0, gem: 0, luck: 0 },
    bossFirst: {}, kills: 0, nextId: 1, events: [], pity: 0, ended: false, playT: 0,
    cores: 0, awake: TYPES.map(() => 0),                  // 각성석, 포탑 종류마다 각성 단계
    goal: -1, picks: [], pickCd: 0, hunt: {},             // 초월 목표, 고르지 않은 보상 카드
    diff: 0, open: 0, runs: {},                           // 지금 난이도, 열린 난이도, 멈춰 둔 다른 난이도의 진행
    relics: RELICS.map(() => 0), stones: 0, luckFail: GAMBLES.map(() => 0),   // 난이도와 상관없이 함께 쓰는 것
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
function diffHp(S, w) { const D = DIFFS[S.diff]; return D.hp * Math.pow(D.grow || 1, Math.min(w, D.growTo || Infinity) - 1); }
function isBoss(w) { return w % 10 === 0; }
function waveKind(w) {
  if (isBoss(w)) return 'boss';
  const i = (w % 10) - 1;
  if (w < 10) return ['normal', 'fast', 'armor', 'normal', 'swarm', 'fast', 'armor', 'normal', 'swarm'][i];
  if (w < 20) return ['normal', 'fast', 'armor', 'heal', 'swarm', 'fast', 'armor', 'heal', 'swarm'][i];
  if (w < 30) return ['normal', 'fast', 'split', 'heal', 'swarm', 'armor', 'split', 'heal', 'swarm'][i];
  return ['normal', 'shield', 'fast', 'split', 'heal', 'armor', 'shield', 'swarm', 'split'][i];
}
function killGold(S, w) { return Math.ceil(2 * Math.pow(GOLD_GROWTH, w - 1)) * (1 + 0.1 * S.res.gold) * (1 + relic(S, 'gold')) * (S.goldT > 0 ? S.goldMul : 1); }
function spawnEnemy(S, kind, at) {
  const k = KIND[kind], w = S.wave, boss = kind === 'boss';
  const fin = boss && w === FINAL_WAVE, info = boss ? bossInfo(w) : null;
  const hp = baseHp(w) * diffHp(S, w) * k.hp * (boss ? (1 + w / 90) * info.hp : 1) * (fin ? 1.6 : 1);
  const e = { id: S.nextId++, kind, s: at || 0, hp, max: hp, spd: fin ? k.spd * 0.8 : k.spd, r: fin ? k.r * 1.25 : k.r,
    armor: k.armor, slowT: 0, slowF: 0, boss, final: fin, hit: 0 };
  if (k.guard) e.guard = k.guard;
  if (kind === 'heal') e.healT = HEAL_EVERY;
  if (boss) Object.assign(e, { name: info.name, look: info.look, elite: !!info.elite, skills: info.skills, gap: info.gap * DIFFS[S.diff].gap,
    skillI: 0, nextT: 3, cast: null, castT: 0, dashT: 0, wallT: 0 });
  S.enemies.push(e);
  return e;
}
function startWave(S) {
  const kind = waveKind(S.wave);
  for (const u of S.units) u.stunT = 0;
  S.hole = null; S.chronoT = 0;
  S.spawnKind = kind; S.enemies = S.enemies.filter(e => e.kind === 'bounty'); S.shots = [];
  if (kind === 'boss') {
    S.phase = 'boss'; S.t = BOSS_TIME; S.spawnLeft = 0;
    spawnEnemy(S, 'boss');
  } else {
    S.phase = 'wave'; S.t = WAVE_TIME; S.spawnLeft = KIND[kind].count; S.spawnT = 0;
  }
  ev(S, { t: 'wave', wave: S.wave, kind, final: S.wave === FINAL_WAVE });
  syncBounty(S);
}
function clearWave(S) {
  const w = S.wave;
  const bonus = killGold(S, w) * 5;
  S.gold += bonus;
  ev(S, { t: 'clear', wave: w, gold: bonus });
  const gc = GEM_BASE + 0.05 * S.res.gem + relic(S, 'gem'), gn = Math.floor(gc) + (rng() < gc % 1 ? 1 : 0);   // 100%를 넘으면 넘은 만큼 하나 더
  if (gn) { S.gems += gn; ev(S, { t: 'gem', n: gn }); }
  if (isBoss(w) && S.hunt[w / 10] === LOST) delete S.hunt[w / 10];   // 보스를 다시 깨고 올라가면 놓친 현상금 몬스터가 다시 나와요
  if (w === FINAL_WAVE && !S.ended) {
    S.ended = true;
    const opened = S.diff + 1 < DIFFS.length && S.open <= S.diff;
    if (opened) S.open = S.diff + 1;
    openBoxes(S, FINAL_BOX * DIFFS[S.diff].box);
    ev(S, { t: 'ending', opened });
  }
  S.wave = w + 1;
  if (S.wave > S.best) S.best = S.wave;
  S.phase = 'prep'; S.t = PREP_TIME; S.enemies = S.enemies.filter(e => e.kind === 'bounty'); S.shots = [];
}
function gemChance(S) { return GEM_BASE + 0.05 * S.res.gem + relic(S, 'gem'); }
function failWave(S) {
  ev(S, { t: 'fail', wave: S.wave });
  S.wave = Math.max(1, S.wave - 1);
  S.phase = 'prep'; S.t = PREP_TIME; S.enemies = S.enemies.filter(e => e.kind === 'bounty'); S.shots = []; S.spawnLeft = 0;
}

// ================= 포탑 =================
function unitStats(S, u) {
  const T = TYPES[u.type], up = S.ups[u.type];
  let dmg = T.dmg * DMG_MUL[u.tier] * Math.pow(ATK_MUL, up.atk) * (1 + relic(S, 'atk'));
  if (u.tier === EXALT) dmg *= (1 + STAR_UP * (u.star || 0)) * (1 + relic(S, 'exalt'));
  const cd = T.cd * Math.pow(0.95, u.tier) * Math.pow(0.97, up.spd) / (1 + relic(S, 'spd'));
  const aw = Math.pow(AWAKE_MUL, S.awake[u.type]);
  return { dmg: dmg * aw, cd, range: rangeOf(u.type, u.tier), dps: dmg * aw / cd, base: dmg / cd };   // base = 각성 전 초당 피해
}
// 사거리는 종류와 등급으로만 정해져요. 어디로 옮겨도 그대로예요
function rangeOf(type, tier) { return TYPES[type].range + 0.15 * tier; }
// 이 칸에서 궤도의 적을 쏠 수 있는지 (간신히 스치는 자리는 빼요)
function reaches(type, tier, c, r) { return rangeOf(type, tier) >= pathDist(c, r) + 0.29; }
function pathDist(c, r) { const x = c + 0.5, y = r + 0.5; return Math.min(x - 0.5, 7.5 - x, y - 0.5, 7.5 - y); }
const STACK = 2;             // 한 칸에 겹쳐 놓을 수 있는 포탑 수 (종류와 등급이 달라도 됨)
const MAX_UNITS = 36 * STACK;
function unitsAt(S, c, r) { return S.units.filter(u => u.c === c && u.r === r); }
function room(S) { return Math.max(0, MAX_UNITS - S.units.length); }
// 새 포탑이 놓일 칸: 사거리가 닿는 빈칸 → 닿는 칸에 겹치기 → (닿는 자리가 없으면) 아무 자리
function openCells(S, type, tier) {
  const by = [[], [], [], []];
  for (let r = 1; r <= 6; r++) for (let c = 1; c <= 6; c++) { const n = unitsAt(S, c, r).length; if (n < STACK) by[n + (reaches(type, tier, c, r) ? 0 : 2)].push([c, r]); }
  return by.find(l => l.length) || [];
}
// 끌어서 옮기기. 자리가 있으면 옮기고(겹치기 포함), 꽉 찬 칸이면 swapId 포탑(없으면 위에 놓인 포탑)과 자리를 바꿔요
function moveUnit(S, id, c, r, swapId) {
  const u = S.units.find(o => o.id === id);
  if (!u || !(c >= 1 && c <= 6 && r >= 1 && r <= 6) || (u.c === c && u.r === r)) return null;
  const there = unitsAt(S, c, r);
  let how = 'move';
  if (there.length >= STACK) { const o = there.find(x => x.id === swapId) || there[there.length - 1]; o.c = u.c; o.r = u.r; how = 'swap'; }
  else if (there.length) how = 'stack';
  u.c = c; u.r = r;
  ev(S, { t: 'move', how, x: c + 0.5, y: r + 0.5 });
  return how;
}
function addUnit(S, type, tier, c, r) {
  if (c == null || !reaches(type, tier, c, r)) {   // 합성으로 종류가 바뀌어 그 자리에서 안 닿으면 닿는 칸으로
    const f = openCells(S, type, tier); if (!f.length) return null;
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
  if (e.boss || e.kind === 'bounty') amt *= 1 + relic(S, 'boss');
  if (e.crackT > 0) amt *= 1 + CRACK;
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
    if (o === e || o.hp <= 0 || o.hp >= o.max || o.kind === 'heal' || o.kind === 'bounty') continue;   // 현상금 몬스터의 깎인 체력은 되돌리지 않아요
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
  if (e.kind === 'bounty') bountyWon(S, e);
  if (e.kind === 'split') for (const d of [-0.18, 0.18]) spawnEnemy(S, 'bit', Math.max(0, e.s + d));
  if (e.boss) {
    // 보스가 터지면 호위기도 함께 터져요
    for (const o of S.enemies) if (o.kind === 'escort' && o.hp > 0) { o.hp = 0; const [ox, oy] = pathPos(o.s); ev(S, { t: 'kill', x: ox, y: oy, boss: false, gold: 0 }); }
    bossReward(S, S.wave);
  }
}
function bossReward(S, w) {
  const first = !S.bossFirst[w];
  if (first || (S.pickCd <= 0 && S.picks.length < 3)) { S.picks.push(rollCards(S, w)); S.pickCd = PICK_GAP; ev(S, { t: 'pick' }); }
  S.stones += first ? 3 : 1;
  if (first) {
    S.bossFirst[w] = true;
    const g = 15 + w;
    S.gems += g; ev(S, { t: 'bossFirst', wave: w, gems: g, stones: 3 });
    const cn = coresOf(S, w); if (cn) { S.cores += cn; ev(S, { t: 'core', n: cn }); }
    openBoxes(S, DIFFS[S.diff].box);
    // 첫 보스 선물: 전설 포탑 하나 (자리가 없으면 보석 대신)
    if (w === 10) {
      const u = room(S) ? addUnit(S, (rng() * TYPES.length) | 0, 4) : null;
      if (u) ev(S, { t: 'gift', tier: 4, type: u.type, c: u.c, r: u.r }); else { S.gems += 40; ev(S, { t: 'gem', n: 40 }); }
    }
  } else { S.gems += 2; ev(S, { t: 'gem', n: 2 }); }
}

// ================= 강화와 연구 =================
const SPD_MAX = 20;
const RES_MAX = { gold: 50, gem: 10, luck: 10 };
const MAX_SPEED = 3;   // 배속은 처음부터 1~3배 중 자유롭게 골라요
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
  if (key === 'luck') return Math.ceil(2000 * Math.pow(2.6, L));
  return Math.ceil(500 * Math.pow(1.8, L));
}
function research(S, key) {
  if (!(key in RES_MAX) || S.res[key] >= RES_MAX[key]) return false;
  const c = resCost(key, S.res[key]);
  if (S.gold < c) return false;
  S.gold -= c; S.res[key]++;
  ev(S, { t: 'research', key });
  return true;
}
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
function unitFire(S, u, st, atBounty) {
  const list = inRange(S, u, st).filter(x => (x[0].kind === 'bounty') === !!atBounty);
  if (!list.length) return false;
  // 보스 먼저. 단, 호위기가 보스를 지키는 동안은 호위기부터
  const prio = e => e.kind === 'escort' ? 2 : e.boss ? 1 : 0;
  list.sort((a, b) => (prio(b[0]) - prio(a[0])) || (a[1] - b[1]));
  const [e, , ex, ey] = list[0];
  const ux = u.c + 0.5 + (u.dx || 0), uy = u.r + 0.5 + (u.dx || 0);   // dx: 겹친 포탑을 비껴 그린 만큼 (화면이 정함)
  u.ang = Math.atan2(ey - uy, ex - ux);
  u.flash = 0.08;
  const T = TYPES[u.type], col = TIERS[u.tier].col, aw = S.awake[u.type] > 0;
  if (aw && T.id === 'pulse') { const [o] = list[1] || list[0]; S.shots.push({ kind: 'bullet', x: ux, y: uy, tgt: o, spd: 12, dmg: st.dmg * TWIN, col }); }
  if (u.tier === EXALT) { exaltFire(S, u, st, list, T.id, col); return true; }
  switch (T.id) {
    case 'pulse':
      S.shots.push({ kind: 'bullet', x: ux, y: uy, tgt: e, spd: 12, dmg: st.dmg, col });
      ev(S, { t: 'sfx', k: 'pulse' }); break;
    case 'mortar':
      S.shots.push({ kind: 'shell', x: ux, y: uy, sx: ux, sy: uy, tx: ex, ty: ey, t: 0, dur: 0.45, dmg: st.dmg, splash: T.splash + 0.05 * u.tier, col, after: aw });
      ev(S, { t: 'sfx', k: 'mortar' }); break;
    case 'cryo': {
      damage(S, e, st.dmg); if (aw) e.crackT = CRACK_T;
      const f = Math.min(0.3 + 0.05 * u.tier, 0.6);
      if (f >= e.slowF || e.slowT < 0.3) { e.slowF = e.boss ? f * 0.5 : f; e.slowT = 1.6; }
      ev(S, { t: 'beam', x1: ux, y1: uy, x2: ex, y2: ey, col: '#8fe9ff', w: 0.07 + 0.015 * u.tier, life: 0.12 });
      ev(S, { t: 'sfx', k: 'cryo' }); break;
    }
    case 'rail':
      damage(S, e, execDmg(S, e, st.dmg), true);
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

function execDmg(S, e, d) { return S.awake[3] > 0 && e.hp < e.max / 2 ? d * EXEC : d; }   // 레일건 각성

// 초월 포탑의 전용 공격
function exaltFire(S, u, st, list, id, col) {
  const ux = u.c + 0.5 + (u.dx || 0), uy = u.r + 0.5 + (u.dx || 0), [e, , ex, ey] = list[0];
  if (id === 'pulse') {          // 폭풍 개틀링: 적 셋을 한꺼번에
    for (const [o] of list.slice(0, 3)) S.shots.push({ kind: 'bullet', x: ux, y: uy, tgt: o, spd: 14, dmg: st.dmg, col });
  } else if (id === 'mortar') {  // 초신성 박격포: 아주 넓게 터짐
    S.shots.push({ kind: 'shell', x: ux, y: uy, sx: ux, sy: uy, tx: ex, ty: ey, t: 0, dur: 0.45, dmg: st.dmg, splash: 2.2, col, nova: true, after: S.awake[1] > 0 });
  } else if (id === 'cryo') {    // 절대 영도: 사거리 안의 모든 적을 때리고 얼림
    for (const [o, , x, y] of list) {
      damage(S, o, st.dmg); if (S.awake[2] > 0) o.crackT = CRACK_T;
      const f = o.boss ? 0.35 : 0.7;
      if (f >= o.slowF || o.slowT < 0.3) { o.slowF = f; o.slowT = 1.6; }
      ev(S, { t: 'beam', x1: ux, y1: uy, x2: x, y2: y, col: '#8fe9ff', w: 0.08, life: 0.12 });
    }
  } else {                       // 성운 관통포: 한 줄로 선 적을 모두 꿰뚫음
    const dx = Math.cos(u.ang), dy = Math.sin(u.ang);
    for (const o of S.enemies.slice()) {
      if (o.hp <= 0) continue;
      const [x, y] = pathPos(o.s), px = x - ux, py = y - uy;
      if (o === e || (px * dx + py * dy > 0 && Math.abs(px * dy - py * dx) < 0.5)) damage(S, o, execDmg(S, o, st.dmg), true);
    }
    ev(S, { t: 'beam', x1: ux, y1: uy, x2: ux + dx * 9, y2: uy + dy * 9, col, w: 0.2, life: 0.3, core: true });
  }
  ev(S, { t: 'sfx', k: id });
}

// ================= 뽑기와 자동 합성 =================
const SUMMON_COST = 10, SUMMON10_COST = 90;
const ODDS = [48, 28, 15, 7, 1.7, 0.3];        // 퍼센트, 일반→신화
const PITY = 50;                               // 50번 안에 전설 이상 하나는 꼭 나와요
const LUCK_UP = [-1.1, 0, 0, 0.8, 0.25, 0.05];   // 행운 연구 한 단계마다 옮겨 가는 확률(%p)
function oddsOf(S) { const L = S ? S.res.luck : 0; return ODDS.map((o, i) => +(o + LUCK_UP[i] * L).toFixed(2)); }
function rollTier(S) {
  let x = rng() * 100; const odds = oddsOf(S);
  for (let i = 0; i < odds.length; i++) { if (x < odds[i]) return i; x -= odds[i]; }
  return 0;
}
function summon(S, n) {
  const left = room(S);
  if (!left) { ev(S, { t: 'full' }); return 0; }
  const k = Math.min(n, left);
  const cost = (n === 10 && k === 10) ? SUMMON10_COST : SUMMON_COST * k;
  if (S.gems < cost) { ev(S, { t: 'nogem' }); return 0; }
  S.gems -= cost;
  for (let i = 0; i < k; i++) {
    S.pity++;
    let tier = rollTier(S);
    if (S.pity >= PITY && tier < 4) tier = 4;
    if (tier >= 4) S.pity = 0;
    const u = addUnit(S, (rng() * TYPES.length) | 0, tier);
    ev(S, { t: 'summon', tier, type: u.type, c: u.c, r: u.r });
  }
  return k;
}
// 초월 목표로 정한 재료는 필요한 개수만큼 합치지 않고 남겨 둬요
function keepCount(S, type, tier) {
  if (S.goal < 0) return 0;
  return RECIPES[S.goal].filter(m => m.type === type && m.tier === tier).length;
}
function autoMerge(S) {
  let merged = true;
  while (merged) {
    merged = false;
    for (let tier = 0; tier < MYTH && !merged; tier++) {
      for (let t = 0; t < TYPES.length && !merged; t++) {
        const list = S.units.filter(u => u.type === t && u.tier === tier);
        if (list.length - keepCount(S, t, tier) >= 2) {
          const [a, b] = list;
          S.units = S.units.filter(o => o !== a && o !== b);
          const u = addUnit(S, (rng() * TYPES.length) | 0, tier + 1, a.c, a.r);
          ev(S, { t: 'merge', x: u.c + 0.5, y: u.r + 0.5, x2: b.c + 0.5, y2: b.r + 0.5, tier: u.tier, col: TIERS[u.tier].col });
          merged = true;
        }
      }
    }
  }
}

// ================= 초월 조합 =================
// 종류마다 하나씩. 재료가 다 모이면 만들 수 있어요
const EXALTS = [
  { name: '폭풍 개틀링', desc: '적 셋을 한꺼번에 연사해요' },
  { name: '초신성 박격포', desc: '아주 넓은 폭발로 무리를 쓸어요' },
  { name: '절대 영도', desc: '사거리 안의 모든 적을 때리고 크게 느리게 해요' },
  { name: '성운 관통포', desc: '한 줄로 선 적을 모두 꿰뚫어요. 장갑 무시' },
];
const M = (type, tier) => ({ type, tier });
const RECIPES = [
  [M(0, 5), M(3, 5), M(1, 4)],
  [M(1, 5), M(0, 5), M(2, 4)],
  [M(2, 5), M(1, 5), M(3, 4)],
  [M(3, 5), M(2, 5), M(0, 4)],
];
const STAR_MAX = 10, STAR_UP = 0.2;
function exaltOf(S, i) { return S.units.find(u => u.type === i && u.tier === EXALT); }
function setGoal(S, i) { S.goal = S.goal === i || exaltOf(S, i) ? -1 : i; return S.goal; }
// 재료마다 가지고 있는 포탑(없으면 null)
function materials(S, i) {
  const used = new Set();
  return RECIPES[i].map(m => { const u = S.units.find(o => o.type === m.type && o.tier === m.tier && !used.has(o)) || null; if (u) used.add(u); return u; });
}
function canExalt(S, i) { return !exaltOf(S, i) && materials(S, i).every(Boolean); }
function exalt(S, i) {
  if (!canExalt(S, i)) return false;
  const mats = materials(S, i), at = mats[0];
  S.units = S.units.filter(u => !mats.includes(u));
  const u = addUnit(S, i, EXALT, at.c, at.r); u.star = 0;
  if (S.goal === i) S.goal = -1;
  ev(S, { t: 'exalt', i, x: u.c + 0.5, y: u.r + 0.5 });
  return true;
}
// 초월 강화: 같은 종류 신화 하나를 바치면 별 하나
function canStar(S, i) { const u = exaltOf(S, i); return !!u && u.star < STAR_MAX && S.units.some(o => o.type === i && o.tier === MYTH); }
function addStar(S, i) {
  if (!canStar(S, i)) return false;
  const m = S.units.find(o => o.type === i && o.tier === MYTH), u = exaltOf(S, i);
  S.units = S.units.filter(o => o !== m); u.star++;
  ev(S, { t: 'star', i, star: u.star, x: u.c + 0.5, y: u.r + 0.5 });
  return true;
}

// ================= 포탑 각성 =================
// 보스마다 주는 각성석: 10~60웨이브 1개, 70~90웨이브 2개. 모두 12개라 네 종류를 끝까지 깨울 수 있어요
function coresOf(S, w) { return !DIFFS[S.diff].awake || !isBoss(w) || w >= FINAL_WAVE ? 0 : w >= 70 ? 2 : 1; }
function canAwaken(S, i) { return S.cores > 0 && S.awake[i] < AWAKE_MAX; }
function awaken(S, i) {
  if (!canAwaken(S, i)) return false;
  S.cores--; S.awake[i]++;
  ev(S, { t: 'awake', i, lv: S.awake[i] });
  return true;
}

// ================= 유물 상자 =================
const FINAL_BOX = 5;
function openBoxes(S, n) {
  const got = [];
  for (let k = 0; k < n; k++) {
    const pool = RELICS.map((_, i) => i).filter(i => S.relics[i] < RELIC_MAX);
    if (!pool.length) { S.stones += 2; continue; }
    const i = pool[Math.floor(rng() * pool.length)];
    S.relics[i]++; got.push({ i, lv: S.relics[i] });
  }
  if (got.length) ev(S, { t: 'relic', got });
  return got;
}

// ================= 행운석 도박 =================
const GAMBLES = [
  { name: '희귀 도박', tier: 2, cost: 1, p: 60 },
  { name: '영웅 도박', tier: 3, cost: 2, p: 30 },
  { name: '전설 도박', tier: 4, cost: 3, p: 12 },
];
const FAIL_UP = 5;   // 꽝이면 다음 확률 +5%p, 성공하면 처음으로
function gambleOdds(S, i) { return Math.min(100, GAMBLES[i].p + FAIL_UP * S.luckFail[i] + relic(S, 'dice') * 100); }
function gamble(S, i) {
  const G = GAMBLES[i]; if (!G) return null;
  if (S.stones < G.cost) return null;
  if (!room(S)) { ev(S, { t: 'full' }); return null; }
  S.stones -= G.cost;
  if (rng() * 100 >= gambleOdds(S, i)) { S.luckFail[i]++; return { win: false }; }
  S.luckFail[i] = 0;
  const u = addUnit(S, (rng() * TYPES.length) | 0, G.tier);
  return { win: true, tier: u.tier, type: u.type };
}

// ================= 현상금 몬스터 =================
// 보스와 보스 사이 구간(1~9, 11~19, …)마다 한 마리. 웨이브가 바뀌어도 깎인 체력 그대로 돌아다니고, 다음 보스가 나오면 보상 없이 사라져요
const DONE = 0, LOST = -1, BOUNTY_STONES = 5;
let BOUNTY_HP = 9;
const section = w => Math.floor(w / 10);
function bountyOf(S) { return S.enemies.find(e => e.kind === 'bounty' && e.hp > 0); }
// S.hunt[구간]: 남은 체력 비율(0~1). 없으면 아직 안 나옴, DONE = 잡음, LOST = 놓침
function noteBounty(S) { const b = bountyOf(S); if (b) S.hunt[b.sec] = b.hp / b.max; }
function bountyState(S) {
  const b = bountyOf(S); if (b) return { on: true, hp: b.hp / b.max, e: b };
  const h = S.hunt[section(S.wave)]; return { on: false, done: h === DONE, lost: h === LOST };
}
function syncBounty(S) {
  noteBounty(S);
  const sec = section(S.wave), b = bountyOf(S), boss = isBoss(S.wave);
  if (b && !boss && b.sec === sec) return;
  if (b) S.enemies = S.enemies.filter(e => e !== b);
  if (boss) {
    if (S.hunt[sec - 1] > 0) { S.hunt[sec - 1] = LOST; ev(S, { t: 'bountyLost' }); }
    return;
  }
  const h = S.hunt[sec];
  if (h === DONE || h === LOST) return;
  const e = spawnEnemy(S, 'bounty', 0);
  e.name = '현상금 몬스터'; e.sec = sec;
  e.max = baseHp(sec * 10 + 5) * diffHp(S, sec * 10 + 5) * BOUNTY_HP; e.hp = e.max * (h || 1);
  if (h == null) { S.hunt[sec] = 1; ev(S, { t: 'bounty', sec }); }
}
function bountyWon(S, e) {
  S.hunt[e.sec] = DONE;
  S.stones += BOUNTY_STONES; ev(S, { t: 'bountyWin', stones: BOUNTY_STONES });
  openBoxes(S, DIFFS[S.diff].box);
}

// ================= 보스 보상 카드 =================
const PICK_GAP = 1800;   // 이미 잡았던 보스는 게임 시간 30분에 한 번만 카드를 줘요
function rollCards(S, w) {
  const take = (a, n) => { const out = []; while (out.length < n) out.push(a.splice(Math.floor(rng() * a.length), 1)[0]); return out; };
  const gem = 8 + Math.floor(w / 5);
  const sure = [{ k: 'gem', n: gem }, { k: 'stone', n: 2 }, { k: 'gold', n: Math.ceil(killGold(S, w) * 200) }, { k: 'box', n: 1 }];
  const luck = [{ k: 'unit', tier: 4, p: 25 }, { k: 'unit', tier: 5, p: 10 }, { k: 'gem', n: gem * 5, p: 25 }, { k: 'box', n: 3, p: 35 }, { k: 'stone', n: 8, p: 30 }];
  const cards = [...take(sure, 2), ...take(luck, 1)];
  return take(cards, 3);
}
// 가장 먼저 받은 카드 묶음에서 하나를 골라요
function pickCard(S, i) {
  const c = S.picks[0] && S.picks[0][i]; if (!c) return null;
  S.picks.shift();
  const out = { card: c, win: c.p == null || rng() * 100 < c.p };
  if (!out.win) return out;
  if (c.k === 'gem') S.gems += c.n;
  else if (c.k === 'stone') S.stones += c.n;
  else if (c.k === 'gold') S.gold += c.n;
  else if (c.k === 'box') out.got = openBoxes(S, c.n);
  else if (room(S)) { const u = addUnit(S, (rng() * TYPES.length) | 0, c.tier); out.tier = u.tier; out.type = u.type; }
  else { out.gems = c.tier === MYTH ? 120 : 40; S.gems += out.gems; }   // 자리가 없으면 보석으로
  return out;
}

function blast(S, b) {
  for (const e of S.enemies.slice()) {   // 맞아서 새로 갈라진 조각은 이번 폭발에 안 맞게
    if (e.hp <= 0) continue;
    const [x, y] = pathPos(e.s);
    if (Math.hypot(x - b.tx, y - b.ty) <= b.splash) damage(S, e, b.dmg);
  }
}
function step(S, dt) {
  if (!(dt > 0)) return;
  if (dt > MAX_DT) dt = MAX_DT;
  S.playT += dt;
  autoMerge(S);
  if (S.pickCd > 0) S.pickCd -= dt;
  const bounty = bountyOf(S);
  S.t -= dt;
  if (S.phase === 'prep') {
    if (S.t <= 0) { startWave(S); return; }
    if (!bountyOf(S)) return;   // 현상금 몬스터가 있으면 쉬는 동안에도 계속 쏴요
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
    if (e.crackT > 0) e.crackT -= dt;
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
      // 현상금 몬스터는 쉬는 포탑만, 따로 재는 시간으로 쏴요. 그래서 웨이브를 막는 힘은 조금도 줄지 않아요
      if (u.cdT === 0.05 && bounty && !(S.playT < u.bT) && unitFire(S, u, st, true)) u.bT = S.playT + st.cd;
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
        blast(S, b);
        if (b.after) S.shots.push({ kind: 'after', x: b.tx, y: b.ty, tx: b.tx, ty: b.ty, t: 0, dmg: b.dmg * AFTER, splash: b.splash, col: b.col });
        ev(S, { t: 'ring', x: b.tx, y: b.ty, col: b.nova ? b.col : '#ff9b4a', life: b.nova ? 0.45 : 0.3, rad: b.splash, fill: true });
      }
    } else if (b.kind === 'after') {   // 박격포 각성: 폭발한 자리가 한 번 더 터짐
      b.t += dt;
      if (b.t >= AFTER_T) { b.dead = true; blast(S, b); ev(S, { t: 'ring', x: b.tx, y: b.ty, col: '#ff6a3a', life: 0.35, rad: b.splash, fill: true }); }
    }
  }
  S.shots = S.shots.filter(b => !b.dead);
  S.enemies = S.enemies.filter(e => e.hp > 0);
  // 웨이브 판정
  if (S.phase === 'prep') return;
  if (S.spawnLeft === 0 && !S.enemies.some(e => e.kind !== 'bounty')) clearWave(S);
  else if (S.t <= 0) failWave(S);
}

// ================= 자동 궁극 무기 =================
// 보석으로 열면 충전(cd초)될 때마다 저절로 발동. 피해는 전체 포탑의 각성 전 초당 피해에 비례해서 끝까지 쓸모 있어요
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
function totalDps(S) { let p = 0; for (const u of S.units) p += unitStats(S, u).base; return p; }
function loopDiff(a, b) { return ((a - b) % LOOP + LOOP * 1.5) % LOOP - LOOP / 2; }   // 궤도에서 b→a 가까운 쪽 거리
function fireUlt(S, i) {
  // 현상금 몬스터는 다른 적이 없을 때만 겨눠요
  const all = S.enemies.filter(e => e.hp > 0), foes = all.filter(e => e.kind !== 'bounty'), live = foes.length ? foes : all;
  const boost = 1 + relic(S, 'ult'), st = ultStats(i, S.ults[i].lv), id = ULTS[i].id;
  if (!live.length) return false;
  const out = { t: 'ult', id };
  if (id === 'bolt') {
    const P = totalDps(S) * st.mul * boost, pts = [];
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
    const e = live.reduce((a, b) => b.hp > a.hp ? b : a), P = totalDps(S) * st.mul * boost, [x, y] = pathPos(e.s);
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
  const P = boom ? totalDps(S) * h.mul * 0.25 * (1 + relic(S, 'ult')) : 0;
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
// 한 난이도 안에서만 쓰는 진행
function runData(S) {
  noteBounty(S);
  return {
    wave: S.wave, best: S.best, gold: S.gold, gems: S.gems, kills: S.kills,
    units: S.units.map(u => u.star ? { type: u.type, tier: u.tier, c: u.c, r: u.r, star: u.star } : { type: u.type, tier: u.tier, c: u.c, r: u.r }),
    ups: S.ups, res: S.res, bossFirst: S.bossFirst, pity: S.pity, ended: S.ended, playT: S.playT, nTypes: TYPES.length,
    goal: S.goal, picks: S.picks, pickCd: S.pickCd, hunt: S.hunt, fixedRange: true,
    cores: S.cores, awake: S.awake,
  };
}
// 모든 난이도가 함께 쓰는 것: 유물, 행운석, 궁극 무기
function sharedData(S) {
  return { diff: S.diff, open: S.open, runs: S.runs, relics: S.relics, stones: S.stones, luckFail: S.luckFail, ults: S.ults.map(u => u.lv) };
}
function serialize(S) { return JSON.stringify({ v: 1, ...runData(S), ...sharedData(S) }); }
function num(x, d) { return typeof x === 'number' && isFinite(x) && x >= 0 ? x : d; }
function int(x, max) { return Math.min(max, Math.floor(num(x, 0))); }
function isObj(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
function goodCard(c) {
  if (!isObj(c) || (c.p != null && !(c.p > 0))) return false;
  return c.k === 'unit' ? c.tier === 4 || c.tier === 5 : ['gem', 'stone', 'gold', 'box'].includes(c.k) && num(c.n, 0) > 0;
}
function loadRun(S, o) {
  S.wave = Math.max(1, num(o.wave, 1) | 0); S.best = Math.max(S.wave, num(o.best, 1) | 0);
  S.gold = num(o.gold, 0); S.gems = num(o.gems, 0); S.kills = num(o.kills, 0);
  S.units = [];
  S.pity = Math.min(PITY - 1, num(o.pity, 0) | 0); S.ended = o.ended === true; S.playT = num(o.playT, 0);
  for (const u of o.units) {
    // 예전 저장(포탑 5종)의 아크 코일은 남은 4종 중 하나로 바꿔 줘요
    if (u && u.type === 4 && !o.nTypes) u.type = (rng() * TYPES.length) | 0;
    if (!u || !(u.type >= 0 && u.type < TYPES.length) || !(u.tier >= 0 && u.tier < TIERS.length)) continue;
    if (!(u.c >= 1 && u.c <= 6 && u.r >= 1 && u.r <= 6) || unitsAt(S, u.c, u.r).length >= STACK) continue;
    if (u.tier === EXALT && exaltOf(S, u.type)) continue;
    const n = { id: S.nextId++, c: u.c, r: u.r, type: u.type | 0, tier: u.tier | 0, cdT: rng() * 0.5, ang: -Math.PI / 2, flash: 0 };
    if (n.tier === EXALT) n.star = int(u.star, STAR_MAX);
    S.units.push(n);
  }
  // 사거리가 자리마다 늘어나던 때의 저장: 이제 닿지 않는 포탑은 닿는 칸으로 한 번 옮겨 줘요
  if (!o.fixedRange) for (const u of S.units) if (!reaches(u.type, u.tier, u.c, u.r)) {
    const to = openCells(S, u.type, u.tier)[0]; if (to && reaches(u.type, u.tier, to[0], to[1])) { u.c = to[0]; u.r = to[1]; }
  }
  S.ups = TYPES.map((_, i) => ({ atk: num(o.ups[i] && o.ups[i].atk, 0) | 0, spd: Math.min(SPD_MAX, num(o.ups[i] && o.ups[i].spd, 0) | 0) }));
  const r = o.res || {};
  for (const k in RES_MAX) S.res[k] = Math.min(RES_MAX[k], num(r[k], 0) | 0);
  S.bossFirst = {};
  if (isObj(o.bossFirst)) for (const k in o.bossFirst) if (o.bossFirst[k] === true) S.bossFirst[k] = true;
  S.awake = TYPES.map((_, i) => int(Array.isArray(o.awake) ? o.awake[i] : 0, AWAKE_MAX));
  S.cores = int(o.cores, 99);
  S.goal = RECIPES[o.goal] && !exaltOf(S, o.goal) ? o.goal : -1;
  S.picks = Array.isArray(o.picks) ? o.picks.filter(p => Array.isArray(p) && p.length === 3 && p.every(goodCard)) : [];
  S.pickCd = Math.min(PICK_GAP, num(o.pickCd, 0));
  S.hunt = {};
  if (isObj(o.hunt)) for (const k in o.hunt) { const h = o.hunt[k]; if (/^\d+$/.test(k) && (h === LOST || (typeof h === 'number' && h >= 0 && h <= 1))) S.hunt[k] = h; }
}
function goodRun(o) { return isObj(o) && Array.isArray(o.units) && Array.isArray(o.ups); }
function loadShared(S, o) {
  S.diff = int(o.diff, DIFFS.length - 1); S.open = Math.max(S.diff, int(o.open, DIFFS.length - 1));
  S.runs = {};
  if (isObj(o.runs)) DIFFS.forEach((_, d) => { if (d !== S.diff && d <= S.open && goodRun(o.runs[d])) S.runs[d] = o.runs[d]; });
  RELICS.forEach((_, i) => { S.relics[i] = int(Array.isArray(o.relics) ? o.relics[i] : 0, RELIC_MAX); });
  GAMBLES.forEach((_, i) => { S.luckFail[i] = int(Array.isArray(o.luckFail) ? o.luckFail[i] : 0, 100); });
  S.stones = int(o.stones, 1e9);
  if (Array.isArray(o.ults)) S.ults.forEach((u, i) => { u.lv = Math.min(ULT_MAX, num(o.ults[i], 0) | 0); u.cd = u.lv ? ULTS[i].cd / 2 : 0; });
}
function loadSave(str) {
  try {
    const o = JSON.parse(str);
    if (!o || o.v !== 1 || !goodRun(o)) return newState();
    const S = newState();
    loadShared(S, o); loadRun(S, o); S.events = [];
    // 이미 100웨이브를 깬 난이도의 다음 난이도는 열려 있어요 (나중에 난이도가 늘어난 경우)
    DIFFS.forEach((_, d) => { const run = d === S.diff ? S : S.runs[d]; if (run && run.ended === true) S.open = Math.max(S.open, Math.min(d + 1, DIFFS.length - 1)); });
    // 궁극 무기가 생기기 전 저장: 이미 잡은 보스의 늘어난 보석(차액)을 한 번 채워 줘요
    if (!Array.isArray(o.ults)) for (const k in S.bossFirst) S.gems += 5 + Math.ceil(+k / 2) || 0;
    // 유물이 생기기 전 저장: 이미 잡은 보스의 유물 상자와 행운석, 이미 본 엔딩의 다음 난이도를 채워 줘요
    if (!Array.isArray(o.relics)) {
      const n = Object.keys(S.bossFirst).length;
      if (S.ended) S.open = Math.max(S.open, 1);
      S.stones += n * 3;
      if (n) { openBoxes(S, n + (S.ended ? FINAL_BOX : 0)); S.events = [{ t: 'welcome', stones: n * 3, got: S.events.flatMap(e => e.got || []) }]; }
    }
    return S;
  } catch (e) { return newState(); }
}
// 난이도 바꾸기: 지금 진행은 그대로 멈춰 두고, 처음 가는 난이도는 1웨이브부터. 새 상태를 돌려줘요
function switchDiff(S, d) {
  if (!DIFFS[d] || d === S.diff || d > S.open) return S;
  const o = JSON.parse(serialize(S)), runs = { ...o.runs, [S.diff]: JSON.parse(JSON.stringify(runData(S))) }, next = runs[d];
  delete runs[d];
  const T = newState();
  loadShared(T, { ...o, diff: d, runs });
  if (next) loadRun(T, next);
  T.events = [];
  return T;
}

const API = {
  serialize, loadSave,
  N, LOOP, FINAL_WAVE, PITY, WAVE_TIME, BOSS_TIME, PREP_TIME, MAX_DT, TIERS, DMG_MUL, TYPES, KIND,
  ULTS, ULT_MAX, ultCost, buyUlt, ultStats, ultOwned, fireUlt, totalDps, HOLE_TIME, HOLE_RANGE,
  SKILLS, BOSSES, CAST_TIME, bossInfo, guarded, spawnEnemy,
  newState, pathPos, baseHp, isBoss, waveKind, killGold, startWave, step,
  unitStats, rangeOf, reaches, room, openCells, unitsAt, moveUnit, STACK, MAX_UNITS, SPD_MAX, RES_MAX, upCost, upgrade, resCost, research, MAX_SPEED, damageEnemy: damage,
  setAtkCost(b, g) { ATK_BASE = b; ATK_GROW = g; }, addUnit, autoMerge, SUMMON_COST, SUMMON10_COST, ODDS, rollTier, summon,
  gemChance, oddsOf, MYTH, EXALT, DIFFS, switchDiff, RELICS, RELIC_MAX, openBoxes, relic,
  AWAKES, AWAKE_MAX, get AWAKE_MUL() { return AWAKE_MUL; }, coresOf, canAwaken, awaken, diffHp,
  EXALTS, RECIPES, STAR_MAX, STAR_UP, exaltOf, setGoal, materials, canExalt, exalt, canStar, addStar,
  GAMBLES, FAIL_UP, gambleOdds, gamble, BOUNTY_STONES, bountyOf, bountyState, rollCards, pickCard,
  setRng(f) { rng = f; }, tune(o) { if (o.hp) HP_GROWTH = o.hp; if (o.gold) GOLD_GROWTH = o.gold; if (o.atk) ATK_MUL = o.atk; if (o.gem != null) GEM_BASE = o.gem; if (o.cost) ATK_GROW = o.cost; if (o.bhp) BOUNTY_HP = o.bhp; if (o.awk) AWAKE_MUL = o.awk; if (o.last) Object.assign(DIFFS[4], o.last); if (o.diff) o.diff.forEach((h, i) => { DIFFS[i].hp = h; }); },
};
root.IDLE = API;
if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
