// 붓끝 요괴탑 - 게임 규칙 (화면과 분리되어 있어 자동 테스트에서도 그대로 돌아가요)
// 상태 S는 순수한 JSON이라 그대로 저장하고 불러올 수 있어요.
(function (root) {
'use strict';

// ---------- 오행 ----------
// 상생 순서: 목 → 화 → 토 → 금 → 수 → 목. 5번은 무엇과도 이어지는 '태극', 6번은 기운이 없는 카드.
const EL = [
  { id: 'wood', n: '목', h: '木' }, { id: 'fire', n: '화', h: '火' }, { id: 'earth', n: '토', h: '土' },
  { id: 'metal', n: '금', h: '金' }, { id: 'water', n: '수', h: '水' }, { id: 'tao', n: '태극', h: '太' }, { id: 'none', n: '없음', h: '' },
];
const LINK_BONUS = 0.5, CYCLE = 3, HAND_MAX = 10, POTION_MAX = 3, ROWS = 10, COLS = 4;

const DIFF = [
  { name: '수련', desc: '처음이라면 여기부터', hp: 0.8, atk: 0.75, maxhp: 80 },
  { name: '보통', desc: '덱을 잘 짜야 올라가요', hp: 1, atk: 1, maxhp: 72 },
  { name: '악몽', desc: '한 번의 실수가 끝이에요', hp: 1.1, atk: 1.1, maxhp: 66 },
];

// ---------- 카드 ----------
// fx: [동작, 기본값, 강화값, 횟수]. link: 상생으로 이었을 때만 더해지는 효과.
// t: a 공격, s 술법, p 진언(전투 내내 유지). tgt: e 적 하나, a 모두, s 나. r: 0 시작 1 보통 2 귀함 3 전설
const CARDS = {
  branch: { n: '가지치기', el: 0, t: 'a', r: 0, c: 1, tgt: 'e', fx: [['dmg', 6, 9]] },
  flame: { n: '불부적', el: 1, t: 'a', r: 0, c: 1, tgt: 'e', fx: [['dmg', 6, 9]] },
  wall: { n: '흙담', el: 2, t: 's', r: 0, c: 1, tgt: 's', fx: [['blk', 5, 8]] },
  bell: { n: '쇠방울', el: 3, t: 'a', r: 0, c: 1, tgt: 'e', fx: [['dmg', 5, 7], ['vuln', 1, 2]] },
  mist: { n: '물안개', el: 4, t: 's', r: 0, c: 1, tgt: 's', fx: [['blk', 5, 8]] },

  vine: { n: '덩굴 채찍', el: 0, t: 'a', r: 1, c: 1, tgt: 'e', fx: [['dmg', 7, 10], ['draw', 1, 1]] },
  sprout: { n: '새순', el: 0, t: 's', r: 1, c: 1, tgt: 's', fx: [['blk', 6, 9], ['draw', 1, 1]] },
  needle: { n: '솔잎 뿌리기', el: 0, t: 'a', r: 1, c: 1, tgt: 'a', fx: [['aoe', 6, 9]], link: [['draw', 1, 1]] },
  bamboo: { n: '대숲 바람', el: 0, t: 's', r: 2, c: 1, tgt: 's', fx: [['draw', 3, 4]] },
  bramble: { n: '가시덤불', el: 0, t: 's', r: 2, c: 1, tgt: 's', fx: [['blk', 6, 8], ['thorns', 3, 5]] },
  herb: { n: '약초 주머니', el: 0, t: 's', r: 2, c: 1, tgt: 's', ex: 1, fx: [['heal', 5, 8], ['draw', 1, 1]] },
  rootp: { n: '뿌리 내리기', el: 0, t: 'p', r: 2, c: 1, tgt: 's', fx: [['dex', 2, 3]] },
  storm: { n: '꽃보라', el: 0, t: 'a', r: 3, c: 2, tgt: 'e', fx: [['dmg', 4, 5, 5]] },
  oldtree: { n: '천년 고목', el: 0, t: 'p', r: 3, c: 2, tgt: 's', fx: [['pBlk', 5, 7]] },

  ember: { n: '불씨', el: 1, t: 'a', r: 1, c: 0, tgt: 'e', fx: [['dmg', 3, 5], ['burn', 2, 3]] },
  fanfire: { n: '화염 부채', el: 1, t: 'a', r: 1, c: 1, tgt: 'a', fx: [['aoe', 5, 7], ['burnAll', 2, 3]] },
  ash: { n: '재투성이 일격', el: 1, t: 'a', r: 1, c: 1, tgt: 'e', fx: [['dmg', 13, 18], ['stain', 1, 1]] },
  wildfire: { n: '들불', el: 1, t: 's', r: 2, c: 1, tgt: 'e', fx: [['burn', 7, 10]] },
  dance: { n: '불꽃 춤', el: 1, t: 'a', r: 2, c: 1, tgt: 'e', fx: [['dmg', 8, 11]], link: [['en', 1, 1]] },
  willo: { n: '도깨비불 부르기', el: 1, t: 'p', r: 2, c: 1, tgt: 's', fx: [['pBurn', 2, 3]] },
  karma: { n: '업화', el: 1, t: 's', r: 3, c: 1, tgt: 'e', ex: 1, fx: [['burn', 3, 5], ['burnMul', 2, 3]] },
  phoenix: { n: '불새', el: 1, t: 'a', r: 3, c: 2, tgt: 'a', fx: [['aoe', 14, 19], ['burnAll', 4, 5]] },

  stone: { n: '돌담', el: 2, t: 's', r: 1, c: 1, tgt: 's', fx: [['blk', 8, 11]] },
  doll: { n: '흙인형', el: 2, t: 's', r: 1, c: 0, tgt: 's', fx: [['blk', 4, 6]] },
  slide: { n: '산사태', el: 2, t: 'a', r: 1, c: 2, tgt: 'e', fx: [['dmg', 13, 17], ['blk', 7, 10]] },
  quake: { n: '땅울림', el: 2, t: 'a', r: 2, c: 1, tgt: 'a', fx: [['aoe', 7, 10], ['weakAll', 1, 1]] },
  boulder: { n: '바위 굴리기', el: 2, t: 'a', r: 2, c: 1, cu: 0, tgt: 'e', fx: [['dmgBlk', 1, 1]] },
  heart: { n: '굳은 마음', el: 2, t: 'p', r: 2, c: 1, tgt: 's', fx: [['pKeep', 10, 16]] },
  guard: { n: '산신의 가호', el: 2, t: 's', r: 3, c: 2, tgt: 's', fx: [['blk', 16, 22]], link: [['str', 1, 2]] },
  taesan: { n: '태산', el: 2, t: 's', r: 3, c: 3, tgt: 's', ex: 1, fx: [['blk', 32, 42]] },

  blade: { n: '칼바람', el: 3, t: 'a', r: 1, c: 1, tgt: 'e', fx: [['dmg', 9, 13]] },
  silver: { n: '은침', el: 3, t: 'a', r: 1, c: 0, tgt: 'e', fx: [['dmg', 3, 5], ['vuln', 1, 1]] },
  salpuri: { n: '살풀이', el: 3, t: 'a', r: 1, c: 1, tgt: 'e', fx: [['dmg', 7, 10], ['weak', 1, 2]] },
  kite: { n: '방패연', el: 3, t: 'a', r: 2, c: 1, tgt: 'e', fx: [['dmg', 6, 8], ['blk', 6, 8]] },
  gong: { n: '큰 징', el: 3, t: 'a', r: 2, c: 2, tgt: 'a', fx: [['aoe', 10, 14], ['vulnAll', 2, 2]] },
  whet: { n: '벼린 날', el: 3, t: 'p', r: 2, c: 1, tgt: 's', fx: [['str', 2, 3]] },
  jakdu: { n: '작두 타기', el: 3, t: 'a', r: 3, c: 2, tgt: 'e', fx: [['dmg', 22, 29]], link: [['vuln', 2, 3]] },
  swords: { n: '천 개의 검', el: 3, t: 'a', r: 3, c: -1, tgt: 'e', fx: [['xdmg', 8, 11]] },

  ice: { n: '살얼음', el: 4, t: 's', r: 1, c: 1, tgt: 'e', fx: [['blk', 6, 9], ['weak', 1, 1]] },
  skip: { n: '물수제비', el: 4, t: 'a', r: 1, c: 1, tgt: 'e', fx: [['dmg', 3, 4, 3]] },
  ripple: { n: '잔물결', el: 4, t: 's', r: 1, c: 0, tgt: 's', fx: [['draw', 1, 2]], link: [['blk', 3, 3]] },
  spring: { n: '샘물', el: 4, t: 's', r: 2, c: 0, tgt: 's', ex: 1, fx: [['en', 1, 2]], link: [['draw', 1, 1]] },
  pond: { n: '거울 연못', el: 4, t: 's', r: 2, c: 1, tgt: 's', fx: [['blk', 5, 8], ['draw', 2, 2]] },
  whirl: { n: '소용돌이', el: 4, t: 's', r: 2, c: 1, tgt: 'a', fx: [['blk', 6, 9], ['weakAll', 2, 2]] },
  deep: { n: '깊은 물', el: 4, t: 'p', r: 2, c: 1, tgt: 's', fx: [['pLinkBlk', 3, 4]] },
  dragon: { n: '용왕의 부름', el: 4, t: 'a', r: 3, c: 2, tgt: 'a', fx: [['aoe', 11, 15], ['blk', 11, 15]] },
  moon: { n: '달그림자', el: 4, t: 'p', r: 3, c: 2, cu: 1, tgt: 's', fx: [['pDraw', 1, 1]] },

  taoc: { n: '태극 부적', el: 5, t: 's', r: 2, c: 0, tgt: 's', fx: [['blk', 3, 5], ['draw', 1, 1]] },
  master: { n: '오행진', el: 5, t: 'p', r: 3, c: 2, cu: 1, tgt: 's', fx: [['pLink', 50, 50]] },

  stain: { n: '먹물 얼룩', el: 6, t: 'x', r: 9, c: -2, tgt: 's', fx: [], temp: 1 },
  curse: { n: '찜찜한 기분', el: 6, t: 'x', r: 9, c: -2, tgt: 's', fx: [] },
};
const START_DECK = ['branch', 'branch', 'flame', 'flame', 'wall', 'wall', 'wall', 'bell', 'mist', 'mist'];

// ---------- 보물 ----------
const RELICS = {
  brush: { n: '낡은 붓', r: 0, d: '전투 첫 차례에 카드를 1장 더 뽑아요.' },
  gourd: { n: '호리병', r: 1, d: '전투가 끝나면 체력을 5 회복해요.' },
  drum: { n: '작은 북', r: 1, d: '공격 카드를 8장 쓸 때마다 기운을 1 얻어요.' },
  jade: { n: '옥 노리개', r: 1, d: '최대 체력이 10 늘어요.' },
  tile: { n: '기와 조각', r: 1, d: '전투를 방어 10으로 시작해요.' },
  thorn: { n: '탱자 가시', r: 1, d: '전투를 가시 3으로 시작해요.' },
  amber: { n: '호박 구슬', r: 1, d: '차례마다 첫 상생 때 방어를 4 얻어요.' },
  fan: { n: '합죽선', r: 1, d: '오행 순환을 이룰 때마다 모든 적에게 피해 9를 줘요.' },
  coal: { n: '꺼지지 않는 숯', r: 1, d: '화상을 걸 때마다 1 더 걸어요.' },
  ink: { n: '벼루', r: 1, d: '전투를 힘 1로 시작해요.' },
  coin: { n: '엽전 꾸러미', r: 1, d: '전투에서 엽전을 30% 더 얻어요.' },
  mask: { n: '하회탈', r: 1, d: '전투가 시작되면 모든 적에게 약화 1을 걸어요.' },
  mirror: { n: '청동 거울', r: 1, d: '전투가 시작되면 모든 적에게 빈틈 1을 걸어요.' },
  lantern: { n: '청사초롱', r: 1, d: '전투 첫 차례에 기운을 1 더 얻어요.' },
  rice: { n: '찹쌀 주머니', r: 1, d: '쉼터에서 쉴 때 체력을 12 더 회복해요.' },
  sandal: { n: '짚신', r: 1, d: '전투 뒤 카드 보상이 1장 더 나와요.' },
  claw: { n: '호랑이 발톱', r: 1, d: '정예와 두목에게 주는 피해가 20% 늘어요.' },
  rooster: { n: '새벽닭', r: 1, d: '쓰러질 때 딱 한 번, 최대 체력의 30%로 다시 일어나요.' },
  seal: { n: '옥새', r: 1, d: '상생으로 커지는 피해와 방어가 25%p 늘어요.' },
  pearl: { n: '여의주', r: 5, d: '차례마다 기운을 1 더 얻어요. 쉼터의 회복량은 절반이 돼요.' },
  club: { n: '도깨비방망이', r: 5, d: '차례마다 기운을 1 더 얻어요. 전투마다 덱에 먹물 얼룩 2장이 섞여요.' },
  robe: { n: '선녀 날개옷', r: 5, d: '차례마다 카드를 1장 더 뽑아요.' },
  ginseng: { n: '천년 산삼', r: 5, d: '최대 체력이 20 늘고 체력을 모두 회복해요.' },
  scroll: { n: '오행 비급', r: 5, d: '오행 순환에 필요한 상생이 3번에서 2번으로 줄어요.' },
};

// ---------- 탕약 ----------
const POTIONS = {
  tea: { n: '쌍화탕', d: '체력을 16 회복해요. 전투 밖에서도 마실 수 있어요.', tgt: 's', fx: [['heal', 16]] },
  bomb: { n: '불씨 병', d: '모든 적에게 피해 14를 줘요.', tgt: 'a', fx: [['raw', 14]] },
  fog: { n: '안개 병', d: '방어를 15 얻어요.', tgt: 's', fx: [['rawBlk', 15]] },
  power: { n: '장사 탕약', d: '이번 전투 동안 힘이 2 늘어요.', tgt: 's', fx: [['str', 2]] },
  chi: { n: '기운 탕약', d: '기운을 2 얻어요.', tgt: 's', fx: [['en', 2]] },
  inkp: { n: '먹물 병', d: '카드를 3장 뽑아요.', tgt: 's', fx: [['draw', 3]] },
  poison: { n: '독초 즙', d: '적 하나에게 화상 9를 걸어요.', tgt: 'e', fx: [['burn', 9]] },
  frost: { n: '서리 병', d: '모든 적에게 약화 2와 빈틈 2를 걸어요.', tgt: 'a', fx: [['weakAll', 2], ['vulnAll', 2]] },
};

// ---------- 요괴 ----------
// mv: [이름, ...효과]. ai: seq 순서대로, rnd 무작위(같은 행동 세 번 연속 금지). open: 첫 행동
const FOES = {
  wisp: { n: '도깨비불', hp: [15, 19], ai: 'rnd', mv: [['불똥', ['atk', 6]], ['옮겨붙기', ['atk', 3], ['burn', 2]]] },
  imp: { n: '장난 도깨비', hp: [44, 50], ai: 'seq', mv: [['방망이질', ['atk', 11]], ['약 올리기', ['atk', 6], ['weak', 1]], ['힘자랑', ['str', 2], ['blk', 6]]] },
  toad: { n: '두꺼비 요괴', hp: [28, 33], ai: 'rnd', mv: [['혀 채찍', ['atk', 8]], ['몸 부풀리기', ['atk', 4], ['blk', 7]], ['끈끈이', ['weak', 1], ['stain', 1]]] },
  dog: { n: '그림자 들개', hp: [23, 27], ai: 'rnd', mv: [['물어뜯기', ['atk', 4, 2]], ['울부짖기', ['strAll', 1], ['blk', 4]], ['달려들기', ['atk', 9]]] },
  onefoot: { n: '외다리 도깨비', kind: 'elite', hp: [84, 90], ai: 'seq', mv: [['씨름 걸기', ['atk', 9], ['vuln', 2]], ['콩콩 뛰기', ['atk', 5, 3]], ['내려찍기', ['atk', 18]], ['숨 고르기', ['blk', 12], ['str', 2]]] },
  egg: { n: '달걀귀신', kind: 'elite', trait: 'hidden', hp: [72, 78], ai: 'rnd', mv: [['다가서기', ['atk', 13]], ['민얼굴', ['stain', 2], ['atk', 8]], ['스르륵', ['blk', 10], ['atk', 7]]] },
  fox: { n: '구미호', kind: 'boss', trait: 'rage', rage: 3, hp: [150, 150], ai: 'seq', mv: [['홀리기', ['weak', 2], ['vuln', 2]], ['아홉 꼬리', ['atk', 3, 5]], ['여우불', ['atk', 9], ['burn', 4]], ['간 빼먹기', ['atk', 17], ['heal', 8]]] },
  jangsan: { n: '장산범', kind: 'boss', hp: [160, 160], ai: 'seq', mv: [['목소리 흉내', ['stain', 2], ['weak', 2]], ['할퀴기', ['atk', 8, 2]], ['웅크리기', ['blk', 14], ['str', 2]], ['덮치기', ['atk', 22]]] },

  dark: { n: '어둑시니', trait: 'grow', hp: [50, 56], ai: 'seq', mv: [['노려보기', ['atk', 7]], ['그림자 손', ['atk', 4, 2]]] },
  drown: { n: '물귀신', hp: [48, 54], ai: 'rnd', mv: [['발목 잡기', ['atk', 8], ['weak', 2]], ['끌어당기기', ['atk', 14]], ['젖은 머리칼', ['blk', 10], ['stain', 1]]] },
  skel: { n: '해골 병사', trait: 'revive', hp: [30, 34], ai: 'rnd', mv: [['녹슨 칼', ['atk', 10]], ['방패 들기', ['blk', 9], ['atk', 5]]] },
  centi: { n: '왕지네', hp: [60, 66], ai: 'seq', mv: [['독니', ['atk', 9], ['burn', 3]], ['휘감기', ['atk', 7, 2]], ['껍질 세우기', ['blk', 14], ['str', 2]]] },
  duok: { n: '두억시니', kind: 'elite', hp: [138, 146], ai: 'seq', mv: [['머리치기', ['atk', 11], ['vuln', 2]], ['짓누르기', ['atk', 24]], ['날뛰기', ['atk', 7, 3]], ['분노', ['str', 3], ['blk', 10]]] },
  geuseun: { n: '그슨대', kind: 'elite', trait: 'cap', cap: 35, hp: [120, 126], ai: 'seq', mv: [['어둠 드리우기', ['atk', 10], ['stain', 2]], ['그림자 이빨', ['atk', 10, 2]], ['짙어지기', ['blk', 14], ['str', 2]]] },
  imugi: { n: '이무기', kind: 'boss', hp: [270, 270], ai: 'seq', mv: [['물벼락', ['atk', 14], ['weak', 2]], ['또아리', ['blk', 18], ['str', 2]], ['물어뜯기', ['atk', 10, 2]], ['꼬리치기', ['atk', 13], ['vuln', 2]], ['승천 준비', ['blk', 20]], ['승천', ['atk', 32]]] },
  general: { n: '백골 장군', kind: 'boss', hp: [180, 180], ai: 'seq', mv: [['진군 북', ['strAll', 2], ['blk', 10]], ['언월도', ['atk', 18]], ['돌격', ['atk', 7, 3]], ['방진', ['blkAll', 12], ['vuln', 1]]] },

  crow: { n: '까마귀 떼', hp: [40, 45], ai: 'rnd', mv: [['쪼아대기', ['atk', 4, 3]], ['눈 노리기', ['atk', 8], ['vuln', 1]], ['까악', ['strAll', 1], ['blk', 8]]] },
  talmask: { n: '탈 귀신', hp: [78, 86], ai: 'seq', mv: [['웃는 탈', ['atk', 9, 2]], ['우는 탈', ['blk', 14], ['weak', 2]], ['성난 탈', ['atk', 22]]] },
  haetae: { n: '금 간 해태', hp: [94, 102], ai: 'seq', mv: [['돌갑옷', ['blk', 18], ['str', 2]], ['들이받기', ['atk', 19]], ['불 뿜기', ['atk', 11], ['burn', 4]]] },
  jailer: { n: '저승 졸개', hp: [62, 70], ai: 'rnd', mv: [['쇠몽둥이', ['atk', 16]], ['포박', ['atk', 8], ['vuln', 2]], ['장부 찢기', ['stain', 2], ['blk', 12]]] },
  chasa: { n: '저승차사', kind: 'elite', hp: [196, 204], ai: 'seq', mv: [['이름 부르기', ['vuln', 2], ['weak', 2]], ['쇠사슬', ['atk', 11, 2]], ['갓 그늘', ['blk', 20], ['str', 2]], ['명줄 끊기', ['atk', 34]]] },
  bulga: { n: '불가사리', kind: 'elite', trait: 'metal', hp: [205, 215], ai: 'seq', mv: [['쇠 씹기', ['atk', 15], ['blk', 10]], ['불덩이 숨', ['atk', 13], ['burn', 5]], ['몸통 박치기', ['atk', 27]]] },
  inkking: { n: '먹임금', kind: 'boss', trait: 'rage', rage: 4, hp: [400, 400], ai: 'seq', mv: [['먹비', ['atk', 12], ['stain', 3]], ['큰 획', ['atk', 26]], ['덧칠', ['blk', 25], ['str', 2]], ['난필', ['atk', 7, 4]], ['번지기', ['weak', 2], ['vuln', 2], ['burn', 4]]] },
  samjok: { n: '먹물 삼족오', kind: 'boss', trait: 'rage', rage: 3, hp: [380, 380], ai: 'seq', mv: [['검은 해', ['burn', 6], ['blk', 15]], ['세 발톱', ['atk', 10, 3]], ['깃털 비', ['atk', 6, 4], ['stain', 1]], ['날개 접기', ['blk', 24], ['str', 3]], ['낙하', ['atk', 30]]] },
};
const TRAITS = {
  hidden: ['속내 감춤', '무엇을 하려는지 보이지 않아요.'],
  rage: ['두 얼굴', '체력이 절반 아래로 떨어지면 걸린 약화·빈틈·화상을 털어내고 힘이 크게 늘어요.'],
  grow: ['커지는 그림자', '차례가 끝날 때마다 힘이 1 늘어요. 빨리 쓰러뜨리세요.'],
  revive: ['뼈 맞추기', '처음 쓰러지면 체력 12로 한 번 다시 일어나요.'],
  cap: ['짙은 어둠', '한 차례에 피해를 35까지만 받아요.'],
  metal: ['쇠를 먹는 자', '금(金) 카드를 쓸 때마다 힘이 1 늘어요.'],
};
const ACTS = [
  { n: '안개 숲', hp: 1.05, atk: 1.15, easy: [['wisp', 'wisp'], ['imp'], ['toad', 'wisp'], ['dog', 'dog']],
    hard: [['wisp', 'wisp', 'wisp'], ['dog', 'toad'], ['imp', 'wisp'], ['toad', 'toad'], ['imp', 'dog']],
    elite: [['onefoot'], ['egg']], boss: [['fox'], ['jangsan']] },
  { n: '가라앉은 고을', hp: 1.15, atk: 1.2, easy: [['skel', 'skel'], ['centi'], ['drown', 'wisp']],
    hard: [['dark', 'skel'], ['drown', 'drown'], ['centi', 'skel'], ['dark', 'drown'], ['skel', 'skel', 'skel']],
    elite: [['duok'], ['geuseun']], boss: [['imugi'], ['skel', 'general', 'skel']] },
  { n: '저승 문턱', hp: 1.3, atk: 1.3, easy: [['crow', 'crow'], ['talmask'], ['jailer', 'crow']],
    hard: [['haetae', 'crow'], ['jailer', 'jailer'], ['crow', 'crow', 'crow'], ['talmask', 'jailer'], ['haetae', 'dark']],
    elite: [['chasa'], ['bulga']], boss: [['inkking'], ['samjok']] },
];

// ---------- 기연 ----------
// 선택지: [글, 효과들, 결과 글, 필요 엽전]
const EVENTS = {
  start: { n: '탑 아래의 노인', d: '흰 수염의 노인이 먹을 갈다 말고 고개를 듭니다. “맨손으로 올라갈 셈인가? 하나만 가져가게.”', start: 1, ch: [] },
  wrestle: { n: '씨름 거는 도깨비', d: '모래판 한가운데서 도깨비가 샅바를 흔듭니다. “한 판 붙자! 이기면 보물을 주마.”', ch: [
    ['씨름을 한다', [['hp', -9], ['relic']], '밤새 엎치락뒤치락한 끝에 이겼습니다. 온몸이 쑤시지만 손에는 보물이 들려 있습니다.'],
    ['메밀묵을 사 준다', [['gold', -40], ['pick', 'up']], '도깨비가 묵을 후루룩 삼키더니 카드 한 장에 숨을 불어넣어 줍니다.', 40],
    ['못 본 척 지나간다', [], '등 뒤에서 “겁쟁이!” 하는 소리가 들립니다.']] },
  shrine: { n: '버려진 서낭당', d: '색 바랜 천이 나무에 감겨 있고, 돌무더기 틈에서 엽전이 반짝입니다.', ch: [
    ['돌을 얹고 절한다', [['heal', 15]], '따뜻한 바람이 상처를 쓸고 지나갑니다.'],
    ['엽전을 챙긴다', [['gold', 90], ['card', 'curse']], '주머니는 무거워졌는데 뒷목이 서늘합니다.']] },
  well: { n: '우물 속의 달', d: '구름이 짙은 밤인데도 우물 속에는 보름달이 떠 있습니다.', ch: [
    ['카드 한 장을 빠뜨린다', [['pick', 'rm']], '카드가 달빛에 풀려 사라집니다. 몸이 가볍습니다.'],
    ['달을 떠 마신다', [['maxhp', 6]], '배 속에서 은은한 빛이 퍼집니다.']] },
  painter: { n: '떠돌이 화공', d: '“그림은 베낄수록 깊어지는 법이지.” 화공이 붓을 건넵니다.', ch: [
    ['카드 한 장을 베낀다', [['gold', -45], ['pick', 'dup']], '똑같은 그림이 한 장 더 생겼습니다.', 45],
    ['밤새 그림을 배운다', [['hp', -8], ['upRnd', 2]], '눈이 침침하지만 카드 두 장이 또렷해졌습니다.'],
    ['지나간다', [], '화공은 다시 빈 종이를 들여다봅니다.']] },
  lady: { n: '여우고개의 나그네', d: '고갯마루에서 누군가 손짓합니다. 달빛 아래 그림자가 조금 길어 보입니다.', ch: [
    ['따라간다', [['gamble', [['relic']], [['hp', -13]]]], ''],
    ['부적을 보여 준다', [['gold', 35]], '나그네가 화들짝 놀라 엽전 꾸러미를 떨어뜨리고 달아납니다.']] },
  ledger: { n: '저승 장부', d: '바닥에 떨어진 장부에 당신의 이름이 적혀 있습니다. 먹이 아직 마르지 않았습니다.', ch: [
    ['이름에 덧칠한다', [['maxhp', -7], ['rare']], '이름 대신 처음 보는 술법이 떠오릅니다.'],
    ['조용히 덮는다', [['heal', 6]], '아무 일도 없었던 것처럼 숨을 고릅니다.']] },
  gambler: { n: '노름꾼 까마귀', d: '까마귀 한 마리가 윷가락을 물고 앞을 막아섭니다. “오십 냥 걸어 볼래?”', ch: [
    ['오십 냥을 건다', [['gold', -50], ['gamble', [['gold', 140]], []]], '', 50],
    ['거절한다', [], '까마귀가 재미없다는 듯 깍 웁니다.']] },
  haetaeEv: { n: '잠든 해태', d: '커다란 해태가 길을 막고 코를 곱니다. 몸에서 온기가 흘러나옵니다.', ch: [
    ['기대어 눈을 붙인다', [['heal', 22]], '오랜만에 푹 잤습니다.'],
    ['비늘을 하나 뗀다', [['relic'], ['card', 'curse']], '해태가 뒤척입니다. 비늘은 얻었지만 내내 마음에 걸립니다.']] },
};
const BOONS = [
  ['몸이 튼튼해지는 약', [['maxhp', 10]], '최대 체력 +10'], ['이름 모를 보물', [['relic']], '무작위 보물 1개'],
  ['두둑한 노잣돈', [['gold', 120]], '엽전 +120'], ['덜어 내는 지혜', [['pick', 'rm2']], '카드 2장 버리기'],
  ['날카로운 눈', [['upRnd', 3]], '무작위 카드 3장 강화'], ['귀한 술법서', [['rare']], '전설 카드 3장 중 1장'],
];

// ---------- 도우미 ----------
let EV = [];                                                  // 화면이 차례로 보여 줄 사건들 (상태에는 저장하지 않음)
const ev = (t, o) => { EV.push(Object.assign({ t }, o)); };
function takeEvents() { const r = EV; EV = []; return r; }
function rnd(S) { let t = S.rng = (S.rng + 0x6D2B79F5) | 0; t = Math.imul(t ^ t >>> 15, 1 | t); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
const ri = (S, a, b) => a + Math.floor(rnd(S) * (b - a + 1));
const pick = (S, a) => a[Math.floor(rnd(S) * a.length)];
function shuffle(S, a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(S) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const has = (S, r) => S.relics.includes(r);
const mk = (S, id, up) => ({ k: ++S.uid, id, up: up ? 1 : 0 });
const cost = c => { const d = CARDS[c.id]; return c.up && d.cu !== undefined ? d.cu : d.c; };
const alive = S => S.b.foes.filter(f => f.hp > 0);
const val = (c, f) => c.up ? f[2] : f[1];

// ---------- 새 게임과 지도 ----------
function newRun(diff, seed) {
  const S = { v: 1, diff, seed: seed >>> 0, rng: seed | 0, uid: 0, act: 0, row: -1, col: -1, hp: DIFF[diff].maxhp, maxhp: DIFF[diff].maxhp,
    gold: 80, deck: [], relics: ['brush'], potions: [], phase: 'event', rmCost: 60, seen: [], lastEnc: '', fights: 0, kills: 0, floors: 0, links: 0, best: 0, revived: 0 };
  S.deck = START_DECK.map(id => mk(S, id));
  S.map = genMap(S);
  S.ev = { id: 'start', boons: shuffle(S, BOONS.map((_, i) => i)).slice(0, 3), done: null };
  return S;
}
function genMap(S) {
  const nodes = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  const at = (r, c) => nodes[r][c] || (nodes[r][c] = { t: '', to: [] });
  const starts = shuffle(S, [0, 1, 2, 3]).slice(0, 3); starts.push(pick(S, [0, 1, 2, 3]));
  for (const s of starts) {
    let c = s; at(0, c);
    for (let r = 0; r < ROWS - 2; r++) {
      let opts = [c - 1, c, c + 1].filter(x => x >= 0 && x < COLS);
      // 길이 서로 엇갈려 지나가지 않게
      opts = opts.filter(x => !(x > c && nodes[r][c + 1] && nodes[r][c + 1].to.includes(c)) && !(x < c && nodes[r][c - 1] && nodes[r][c - 1].to.includes(c)));
      const n = pick(S, opts); at(r + 1, n);
      if (!nodes[r][c].to.includes(n)) nodes[r][c].to.push(n);
      c = n;
    }
  }
  const from = (r, c) => r ? nodes[r - 1].filter(x => x && x.to.includes(c)) : [];
  for (let r = 0; r < ROWS - 1; r++) for (let c = 0; c < COLS; c++) {
    const nd = nodes[r][c]; if (!nd) continue;
    if (r === 0) nd.t = 'fight'; else if (r === 4) nd.t = 'chest'; else if (r === ROWS - 2) nd.t = 'rest';
    else {
      const prev = from(r, c).map(x => x.t), bag = [];
      const add = (t, w) => { if (t === 'fight' || t === 'event' || !prev.includes(t)) for (let i = 0; i < w; i++) bag.push(t); };
      add('fight', 42); add('event', 24); add('shop', 10);
      if (r >= 2) add('elite', 16);
      if (r >= 3 && r < ROWS - 3) add('rest', 12);
      nd.t = pick(S, bag);
    }
  }
  nodes[ROWS - 2].forEach(n => { if (n) n.to = [0]; });
  nodes[ROWS - 1] = [{ t: 'boss', to: [], enc: pick(S, ACTS[S.act].boss) }, null, null, null];
  return nodes;
}
function reachable(S) {
  if (S.phase !== 'map') return [];
  if (S.row < 0) return S.map[0].map((n, c) => n ? c : -1).filter(c => c >= 0);
  return S.map[S.row][S.col].to;
}
function go(S, col) {
  if (!reachable(S).includes(col)) return false;
  S.row++; S.col = col; S.floors++;
  const nd = S.map[S.row][col];
  if (nd.t === 'fight' || nd.t === 'elite' || nd.t === 'boss') {
    const A = ACTS[S.act]; let enc;
    if (nd.t === 'boss') enc = nd.enc;
    else {
      const pool = nd.t === 'elite' ? A.elite : S.row < 3 ? A.easy : A.hard;
      const fresh = pool.filter(e => e.join() !== S.lastEnc);
      enc = pick(S, fresh.length ? fresh : pool); S.lastEnc = enc.join();
    }
    startBattle(S, enc, nd.t);
  } else if (nd.t === 'rest') S.phase = 'rest';
  else if (nd.t === 'chest') { const r = gainRelic(S); const g = ri(S, 25, 45); S.gold += g; S.chest = { relic: r, gold: g }; S.phase = 'chest'; }
  else if (nd.t === 'shop') { S.shop = genShop(S); S.phase = 'shop'; }
  else {
    let pool = Object.keys(EVENTS).filter(e => !EVENTS[e].start && !S.seen.includes(e));
    if (!pool.length) { S.seen = []; pool = Object.keys(EVENTS).filter(e => !EVENTS[e].start); }
    const id = pick(S, pool); S.seen.push(id); S.ev = { id, done: null }; S.phase = 'event';
  }
  return true;
}
function toMap(S) { S.phase = 'map'; S.ev = S.shop = S.chest = S.reward = null; }

// ---------- 얻기 ----------
function gainRelic(S, id) {
  if (!id) { const pool = Object.keys(RELICS).filter(r => RELICS[r].r === 1 && !has(S, r)); if (!pool.length) { S.gold += 100; return null; } id = pick(S, pool); }
  S.relics.push(id);
  if (id === 'jade') { S.maxhp += 10; S.hp += 10; }
  if (id === 'ginseng') { S.maxhp += 20; S.hp = S.maxhp; }
  return id;
}
function rollCards(S, n, w, minR) {
  const out = [];
  while (out.length < n) {
    const x = rnd(S) * 100, r = minR || (x < w[0] ? 1 : x < w[0] + w[1] ? 2 : 3);
    const pool = Object.keys(CARDS).filter(id => CARDS[id].r === r && !out.some(o => o.id === id));
    if (pool.length) out.push({ id: pick(S, pool), up: r < 3 && rnd(S) < S.act * 0.12 ? 1 : 0 });
  }
  return out;
}
function genShop(S) {
  const price = { 1: 48, 2: 72, 3: 130 }, vary = p => Math.round(p * (0.9 + rnd(S) * 0.2));
  const cards = rollCards(S, 5, [50, 38, 12]).map(c => ({ ...c, p: vary(price[CARDS[c.id].r]) }));
  const pool = shuffle(S, Object.keys(RELICS).filter(r => RELICS[r].r === 1 && !has(S, r))).slice(0, 2);
  const pots = shuffle(S, Object.keys(POTIONS)).slice(0, 2);
  return { cards, relics: pool.map(id => ({ id, p: vary(145) })), potions: pots.map(id => ({ id, p: vary(45) })), rm: false };
}
function buy(S, kind, i) {
  const sh = S.shop; if (!sh || S.phase !== 'shop') return false;
  if (kind === 'rm') { if (sh.rm || S.gold < S.rmCost || S.deck.length <= 1) return false; S.pick = { kind: 'rm', n: 1, back: 'shop', price: S.rmCost }; S.phase = 'pick'; return true; }
  const it = sh[kind][i]; if (!it || it.sold || S.gold < it.p) return false;
  if (kind === 'potions' && S.potions.length >= POTION_MAX) return false;
  S.gold -= it.p; it.sold = 1;
  if (kind === 'cards') S.deck.push(mk(S, it.id, it.up)); else if (kind === 'relics') gainRelic(S, it.id); else S.potions.push(it.id);
  return true;
}

// ---------- 쉼터, 기연, 카드 고르기 ----------
function restAmount(S) { let h = Math.floor(S.maxhp * 0.3) + (has(S, 'rice') ? 12 : 0); if (has(S, 'pearl')) h = Math.floor(h / 2); return h; }
function rest(S, what) {
  if (S.phase !== 'rest') return false;
  if (what === 'heal') { S.hp = Math.min(S.maxhp, S.hp + restAmount(S)); toMap(S); }
  else { if (!S.deck.some(canUp)) return false; S.pick = { kind: 'up', n: 1, back: 'rest' }; S.phase = 'pick'; }
  return true;
}
const canUp = c => !c.up && CARDS[c.id].t !== 'x';
function choices(S) {
  const e = EVENTS[S.ev.id];
  if (e.start) return S.ev.boons.map(i => ({ t: BOONS[i][0], d: BOONS[i][2], fx: BOONS[i][1], res: '노인이 고개를 끄덕입니다. “살아서 내려오게.”', ok: true }));
  return e.ch.map(c => ({ t: c[0], d: fxHint(c[1]), fx: c[1], res: c[2], ok: !c[3] || S.gold >= c[3] }));
}
function fxHint(fx) {
  return fx.map(f => ({ hp: `체력 ${f[1]}`, heal: `체력 +${f[1]}`, maxhp: `최대 체력 ${f[1] > 0 ? '+' : ''}${f[1]}`, gold: `엽전 ${f[1] > 0 ? '+' : ''}${f[1]}`, relic: '보물 1개', rare: '전설 카드 고르기',
    card: '‘찜찜한 기분’ 카드가 덱에 들어와요', upRnd: `무작위 카드 ${f[1]}장 강화`, gamble: '결과는 반반',
    pick: { up: '카드 1장 강화', rm: '카드 1장 버리기', rm2: '카드 2장 버리기', dup: '카드 1장 복사' }[f[1]] }[f[0]])).join(' · ') || '아무 일도 없어요';
}
function choose(S, i) {
  if (S.phase !== 'event' || S.ev.done !== null) return false;
  const c = choices(S)[i]; if (!c || !c.ok) return false;
  S.ev.done = c.res; S.ev.got = [];
  runEv(S, c.fx); return true;
}
function runEv(S, fx) {
  for (const f of fx) {
    const v = f[1];
    if (f[0] === 'hp') S.hp = Math.max(1, S.hp + v);
    else if (f[0] === 'heal') S.hp = Math.min(S.maxhp, S.hp + v);
    else if (f[0] === 'maxhp') { S.maxhp += v; S.hp = v > 0 ? S.hp + v : Math.min(S.hp, S.maxhp); }
    else if (f[0] === 'gold') S.gold = Math.max(0, S.gold + v);
    else if (f[0] === 'relic') { const r = gainRelic(S); S.ev.got.push(r ? { relic: r } : { gold: 100 }); }
    else if (f[0] === 'card') { S.deck.push(mk(S, v)); S.ev.got.push({ card: { id: v, up: 0 } }); }
    else if (f[0] === 'upRnd') shuffle(S, S.deck.filter(canUp)).slice(0, v).forEach(c => { c.up = 1; S.ev.got.push({ card: { id: c.id, up: 1 } }); });
    else if (f[0] === 'rare') { S.reward = { cards: rollCards(S, 3, null, 3), back: 'event' }; S.phase = 'reward'; }
    else if (f[0] === 'pick') {
      const kind = v === 'rm2' ? 'rm' : v;
      if (kind === 'up' && !S.deck.some(canUp)) continue;
      S.pick = { kind, n: v === 'rm2' ? 2 : 1, back: 'event' }; S.phase = 'pick';
    }
    else if (f[0] === 'gamble') {
      const win = rnd(S) < 0.5;
      S.ev.done = S.ev.id === 'lady' ? (win ? '나그네는 여우였지만 은혜를 아는 여우였습니다. 보물을 물어다 줍니다.' : '눈을 떠 보니 덤불 속입니다. 온몸이 긁혀 있습니다.')
        : (win ? '모가 나왔습니다! 까마귀가 투덜대며 엽전을 내놓습니다.' : '도가 나왔습니다. 까마귀가 엽전을 물고 날아갑니다.');
      runEv(S, win ? f[1] : f[2]);
    }
  }
}
function pickCard(S, k) {
  if (S.phase !== 'pick') return false;
  const p = S.pick, i = S.deck.findIndex(c => c.k === k); if (i < 0) return false;
  const c = S.deck[i];
  if (p.kind === 'up') { if (!canUp(c)) return false; c.up = 1; }
  else if (p.kind === 'rm') S.deck.splice(i, 1);
  else S.deck.push(mk(S, c.id, c.up));
  if (p.price) { S.gold -= p.price; S.rmCost += 25; S.shop.rm = true; }
  if (--p.n <= 0) endPick(S);
  return true;
}
function endPick(S) { const b = S.pick.back; S.pick = null; if (b === 'rest') toMap(S); else S.phase = b; }
// 상점과 쉼터에서는 고르지 않고 돌아갈 수 있어요
function cancelPick(S) { if (S.phase !== 'pick' || S.pick.back === 'event') return false; S.phase = S.pick.back; S.pick = null; return true; }
function leave(S) {
  if (S.phase === 'shop' || S.phase === 'chest' || (S.phase === 'event' && S.ev.done !== null)) { toMap(S); return true; }
  return false;
}

// ---------- 전투 ----------
function mkFoe(S, id) {
  const d = FOES[id], hp = Math.round(ri(S, d.hp[0], d.hp[1]) * DIFF[S.diff].hp * ACTS[S.act].hp);
  return { id, hp, max: hp, blk: 0, str: 0, weak: 0, vuln: 0, burn: 0, mv: 0, last: [], taken: 0, flag: 0 };
}
function startBattle(S, enc, kind) {
  S.fights++;
  const b = S.b = { kind, turn: 0, foes: enc.map(id => mkFoe(S, id)), draw: [], hand: [], disc: [], gone: [], en: 0, maxEn: 3 + (has(S, 'pearl') ? 1 : 0) + (has(S, 'club') ? 1 : 0),
    blk: 0, str: 0, dex: 0, weak: 0, vuln: 0, burn: 0, thorns: 0, last: 6, chain: 0, atks: 0, pw: { blk: 0, burn: 0, keep: 0, linkBlk: 0, draw: 0, link: 0 }, tmp: 0 };
  b.draw = shuffle(S, S.deck.map(c => ({ ...c })));
  if (has(S, 'club')) { b.draw.push(mk(S, 'stain'), mk(S, 'stain')); shuffle(S, b.draw); }
  if (has(S, 'ink')) b.str = 1;
  if (has(S, 'thorn')) b.thorns = 3;
  b.foes.forEach(f => { if (has(S, 'mask')) f.weak = 1; if (has(S, 'mirror')) f.vuln = 1; plan(S, f, true); });
  S.phase = 'battle';
  startTurn(S);
  if (has(S, 'tile')) b.blk += 10;
}
function plan(S, f, first) {
  const d = FOES[f.id], n = d.mv.length;
  if (d.ai === 'seq') f.mv = first ? (d.kind ? 0 : ri(S, 0, n - 1)) : (f.mv + 1) % n;
  else { let m; do { m = ri(S, 0, n - 1); } while (n > 1 && f.last.length >= 2 && f.last[0] === m && f.last[1] === m); f.mv = m; }
  f.last = [f.mv, ...f.last].slice(0, 2);
}
function foeAtk(S, f, v) { let x = v * DIFF[S.diff].atk * ACTS[S.act].atk + f.str; if (f.weak) x *= 0.75; if (S.b.vuln) x *= 1.5; return Math.max(0, Math.floor(x)); }
function intent(S, f) {
  const d = FOES[f.id], m = d.mv[f.mv];
  if (d.trait === 'hidden') return { hidden: true, name: '?', atk: 0, n: 0, list: [] };
  const a = m.slice(1).find(x => x[0] === 'atk');
  return { name: m[0], atk: a ? foeAtk(S, f, a[1]) : 0, n: a ? a[2] || 1 : 0, list: m.slice(1).filter(x => x[0] !== 'atk') };
}
function startTurn(S) {
  const b = S.b; b.turn++; b.chain = 0;
  b.blk = Math.min(b.blk, b.pw.keep);
  b.en = b.maxEn + (b.turn === 1 && has(S, 'lantern') ? 1 : 0);
  b.foes.forEach(f => { f.taken = 0; });
  if (b.pw.blk) gainBlk(S, b.pw.blk);
  if (b.pw.burn) alive(S).forEach(f => addBurn(S, f, b.pw.burn));
  ev('turn', { n: b.turn });
  drawN(S, 5 + b.pw.draw + (has(S, 'robe') ? 1 : 0) + (b.turn === 1 ? 1 : 0));
}
function drawN(S, n) {
  const b = S.b;
  for (let i = 0; i < n; i++) {
    if (b.hand.length >= HAND_MAX) return;
    if (!b.draw.length) { if (!b.disc.length) return; b.draw = shuffle(S, b.disc); b.disc = []; ev('shuffle'); }
    const c = b.draw.pop(); b.hand.push(c); ev('draw', { k: c.k });
  }
}
function links(S, c) {                                        // 지금 이 카드를 쓰면 상생으로 이어지나?
  const l = S.b.last, e = CARDS[c.id].el;
  if (l === 6 || e === 6) return false;
  return l === 5 || e === 5 || (l + 1) % 5 === e;
}
const linkMul = S => 1 + LINK_BONUS + (has(S, 'seal') ? 0.25 : 0) + S.b.pw.link / 100;
const cycleNeed = S => has(S, 'scroll') ? 2 : CYCLE;
function calcDmg(S, v, link, f) {
  const b = S.b; let x = v + b.str; if (link) x *= linkMul(S); if (b.weak) x *= 0.75;
  if (b.kind !== 'fight' && has(S, 'claw')) x *= 1.2; if (f && f.vuln) x *= 1.5; return Math.max(0, Math.floor(x + 1e-9));
}
function calcBlk(S, v, link) { let x = v + S.b.dex; if (link) x *= linkMul(S); return Math.max(0, Math.floor(x + 1e-9)); }
function gainBlk(S, v) { S.b.blk += v; ev('blk', { who: -1, v, blk: S.b.blk }); }
function addBurn(S, f, v) { if (f.hp <= 0) return; f.burn += v + (has(S, 'coal') ? 1 : 0); ev('stat', { who: S.b.foes.indexOf(f), s: 'burn', v: f.burn }); }
function hurtFoe(S, f, v, src) {                             // src: atk는 방어에 막히고, burn은 그대로 들어가요
  if (f.hp <= 0) return;
  const d = FOES[f.id], who = S.b.foes.indexOf(f);
  if (d.trait === 'cap') v = Math.min(v, Math.max(0, d.cap - f.taken));
  let left = v;
  if (src !== 'burn') { const a = Math.min(f.blk, v); f.blk -= a; left = v - a; }
  f.taken += left; f.hp = Math.max(0, f.hp - left);
  ev('hit', { who, v: left, blocked: v - left, hp: f.hp, blk: f.blk, src });
  if (f.hp <= 0 && d.trait === 'revive' && !f.flag) { f.flag = 1; f.hp = 12; f.burn = f.weak = f.vuln = 0; ev('revive', { who, hp: 12 }); }
  else if (f.hp <= 0) { S.kills++; f.blk = 0; ev('die', { who }); }
  else if (d.trait === 'rage' && !f.flag && f.hp <= f.max / 2) { f.flag = 1; f.str += d.rage; f.weak = f.vuln = f.burn = 0; ev('rage', { who }); }
}
function hurtMe(S, v, src) {
  const b = S.b; let left = v;
  if (src !== 'burn') { const a = Math.min(b.blk, v); b.blk -= a; left = v - a; }
  S.hp = Math.max(0, S.hp - left);
  ev('hit', { who: -1, v: left, blocked: v - left, hp: S.hp, blk: b.blk, src });
  if (S.hp <= 0 && has(S, 'rooster') && !S.revived) { S.revived = 1; S.hp = Math.floor(S.maxhp * 0.3); ev('revive', { who: -1, hp: S.hp }); }
}
function run(S, c, list, f, link, x) {
  const b = S.b;
  for (const e of list) {
    const v = c ? val(c, e) : e[1], n = e[3] || 1;
    switch (e[0]) {
      case 'dmg': for (let i = 0; i < n; i++) hurtFoe(S, f, calcDmg(S, v, link, f), 'atk'); break;
      case 'xdmg': for (let i = 0; i < x; i++) hurtFoe(S, f, calcDmg(S, v, link, f), 'atk'); break;
      case 'dmgBlk': hurtFoe(S, f, calcDmg(S, b.blk, link, f), 'atk'); break;
      case 'aoe': alive(S).forEach(g => hurtFoe(S, g, calcDmg(S, v, link, g), 'atk')); break;
      case 'raw': alive(S).forEach(g => hurtFoe(S, g, v, 'atk')); break;
      case 'blk': gainBlk(S, calcBlk(S, v, link)); break;
      case 'rawBlk': gainBlk(S, v); break;
      case 'draw': drawN(S, v); break;
      case 'en': b.en += v; ev('en', { v }); break;
      case 'heal': S.hp = Math.min(S.maxhp, S.hp + v); ev('heal', { who: -1, v, hp: S.hp }); break;
      case 'burn': addBurn(S, f, v); break;
      case 'burnMul': if (f.hp > 0) { f.burn *= v; ev('stat', { who: b.foes.indexOf(f), s: 'burn', v: f.burn }); } break;
      case 'burnAll': alive(S).forEach(g => addBurn(S, g, v)); break;
      case 'weak': case 'vuln': if (f.hp > 0) { f[e[0]] += v; ev('stat', { who: b.foes.indexOf(f), s: e[0], v: f[e[0]] }); } break;
      case 'weakAll': alive(S).forEach(g => { g.weak += v; ev('stat', { who: b.foes.indexOf(g), s: 'weak', v: g.weak }); }); break;
      case 'vulnAll': alive(S).forEach(g => { g.vuln += v; ev('stat', { who: b.foes.indexOf(g), s: 'vuln', v: g.vuln }); }); break;
      case 'str': case 'dex': case 'thorns': b[e[0]] += v; ev('stat', { who: -1, s: e[0], v: b[e[0]] }); break;
      case 'stain': for (let i = 0; i < v; i++) b.disc.push(mk(S, 'stain')); ev('stain', { v }); break;
      case 'pBlk': b.pw.blk += v; break; case 'pBurn': b.pw.burn += v; break; case 'pKeep': b.pw.keep += v; break;
      case 'pLinkBlk': b.pw.linkBlk += v; break; case 'pDraw': b.pw.draw += v; break; case 'pLink': b.pw.link += v; break;
      default: throw new Error('모르는 효과: ' + e[0]);
    }
  }
}
function canPlay(S, c) { if (S.phase !== 'battle') return false; const k = cost(c); return k !== -2 && (k === -1 ? S.b.en > 0 : S.b.en >= k); }
function play(S, k, ti) {
  const b = S.b; if (S.phase !== 'battle') return false;
  const i = b.hand.findIndex(c => c.k === k); if (i < 0) return false;
  const c = b.hand[i], d = CARDS[c.id]; if (!canPlay(S, c)) return false;
  let f = null;
  if (d.tgt === 'e') { f = b.foes[ti]; if (!f || f.hp <= 0) return false; }
  const link = links(S, c), x = cost(c) === -1 ? b.en : 0;
  b.en -= cost(c) === -1 ? b.en : cost(c);
  b.hand.splice(i, 1);
  ev('play', { k, id: c.id, el: d.el, link, ti });
  if (link) {
    b.chain++; S.links++; S.best = Math.max(S.best, b.chain);
    if (b.pw.linkBlk) gainBlk(S, b.pw.linkBlk);
    if (b.chain === 1 && has(S, 'amber')) gainBlk(S, 4);
  }
  b.last = d.el;
  if (d.el === 3) alive(S).forEach(g => { if (FOES[g.id].trait === 'metal') { g.str++; ev('stat', { who: b.foes.indexOf(g), s: 'str', v: g.str }); } });
  run(S, c, d.fx, f, link, x);
  if (link && d.link) run(S, c, d.link, f, false, x);
  if (link && b.chain % cycleNeed(S) === 0) {               // 오행 순환: 기운 1, 카드 1장
    ev('cycle', {}); b.en++; drawN(S, 1);
    if (has(S, 'fan')) alive(S).forEach(g => hurtFoe(S, g, 9, 'atk'));
  }
  if (d.t === 'a' && has(S, 'drum') && ++b.atks % 8 === 0) { b.en++; ev('en', { v: 1 }); }
  if (d.ex || d.t === 'p') b.gone.push(c); else b.disc.push(c);
  checkEnd(S); return true;
}
function usePotion(S, i, ti) {
  const p = POTIONS[S.potions[i]]; if (!p) return false;
  const heal = p.fx[0][0] === 'heal';
  if (S.phase !== 'battle') { if (!heal || S.phase === 'over' || S.phase === 'win') return false; S.hp = Math.min(S.maxhp, S.hp + p.fx[0][1]); S.potions.splice(i, 1); return true; }
  let f = null; if (p.tgt === 'e') { f = S.b.foes[ti]; if (!f || f.hp <= 0) return false; }
  S.potions.splice(i, 1); run(S, null, p.fx, f, false, 0); checkEnd(S); return true;
}
function dropPotion(S, i) { if (i < 0 || i >= S.potions.length) return false; S.potions.splice(i, 1); return true; }
function endTurn(S) {
  if (S.phase !== 'battle') return false;
  const b = S.b;
  b.disc.push(...b.hand); b.hand = []; ev('discard');
  if (b.weak) b.weak--;
  if (b.burn) { hurtMe(S, b.burn, 'burn'); b.burn--; }
  if (checkEnd(S)) return true;
  const hadVuln = b.vuln > 0;
  for (const f of b.foes) {
    if (f.hp <= 0) continue;
    const who = b.foes.indexOf(f);
    f.blk = 0; f.taken = 0;
    if (f.burn) { const n = f.burn; f.burn--; hurtFoe(S, f, n, 'burn'); if (f.hp <= 0) continue; }
    foeAct(S, f, who);
    if (S.hp <= 0) break;
    if (f.hp <= 0) continue;
    if (FOES[f.id].trait === 'grow') { f.str++; ev('stat', { who, s: 'str', v: f.str }); }
    if (f.weak) f.weak--; if (f.vuln) f.vuln--;
    plan(S, f);
  }
  if (checkEnd(S)) return true;
  if (hadVuln) b.vuln--;
  startTurn(S); return true;
}
function foeAct(S, f, who) {
  const b = S.b, m = FOES[f.id].mv[f.mv];
  ev('act', { who, name: m[0], atk: m.slice(1).some(x => x[0] === 'atk') });
  for (const e of m.slice(1)) {
    const v = e[1];
    if (e[0] === 'atk') for (let i = 0; i < (e[2] || 1); i++) {
      hurtMe(S, foeAtk(S, f, v), 'atk');
      if (b.thorns && f.hp > 0) hurtFoe(S, f, b.thorns, 'thorns');
      if (S.hp <= 0 || f.hp <= 0) return;
    }
    else if (e[0] === 'blk') { f.blk += v; ev('blk', { who, v, blk: f.blk }); }
    else if (e[0] === 'blkAll') alive(S).forEach(g => { g.blk += v; ev('blk', { who: b.foes.indexOf(g), v, blk: g.blk }); });
    else if (e[0] === 'str') { f.str += v; ev('stat', { who, s: 'str', v: f.str }); }
    else if (e[0] === 'strAll') alive(S).forEach(g => { g.str += v; ev('stat', { who: b.foes.indexOf(g), s: 'str', v: g.str }); });
    else if (e[0] === 'heal') { f.hp = Math.min(f.max, f.hp + v); ev('heal', { who, v, hp: f.hp }); }
    else if (e[0] === 'stain') { for (let i = 0; i < v; i++) b.disc.push(mk(S, 'stain')); ev('stain', { v }); }
    else { b[e[0]] += v; ev('stat', { who: -1, s: e[0], v: b[e[0]] }); }
  }
}
function checkEnd(S) {
  if (S.phase !== 'battle') return true;
  if (S.hp <= 0) { S.phase = 'over'; ev('lose'); return true; }
  if (alive(S).length) return false;
  ev('win');
  const kind = S.b.kind, rw = { kind, cards: [], back: 'map' };
  if (has(S, 'gourd')) S.hp = Math.min(S.maxhp, S.hp + 5);
  let g = kind === 'boss' ? ri(S, 90, 110) : kind === 'elite' ? ri(S, 32, 42) : ri(S, 14, 24);
  if (has(S, 'coin')) g = Math.round(g * 1.3);
  rw.gold = g; S.gold += g;
  if (kind === 'boss' && S.act === 2) { S.phase = 'win'; return true; }
  if (kind === 'elite') rw.relic = gainRelic(S);
  if (rnd(S) < 0.38) { rw.potion = pick(S, Object.keys(POTIONS)); if (S.potions.length < POTION_MAX) { S.potions.push(rw.potion); rw.potionGot = 1; } }
  rw.cards = kind === 'boss' ? rollCards(S, 3 + (has(S, 'sandal') ? 1 : 0), null, 3) : rollCards(S, 3 + (has(S, 'sandal') ? 1 : 0), kind === 'elite' ? [42, 45, 13] : [62, 32, 6]);
  if (kind === 'boss') rw.boss = shuffle(S, Object.keys(RELICS).filter(r => RELICS[r].r === 5 && !has(S, r))).slice(0, 3);
  S.reward = rw; S.phase = 'reward'; return true;
}
// 카드 보상: i가 -1이면 받지 않고 넘어가요
function takeCard(S, i) {
  const r = S.reward; if (S.phase !== 'reward' || !r.cards.length || (i >= 0 && !r.cards[i])) return false;
  if (i >= 0) S.deck.push(mk(S, r.cards[i].id, r.cards[i].up));
  r.cards = []; nextReward(S); return true;
}
function takeBoss(S, i) { const r = S.reward; if (S.phase !== 'reward' || r.cards.length || !r.boss || !r.boss[i]) return false; gainRelic(S, r.boss[i]); r.boss = null; nextReward(S); return true; }
function nextReward(S) {
  const r = S.reward; if (r.boss) return;
  if (r.back === 'event') { S.reward = null; S.phase = 'event'; return; }
  if (r.kind === 'boss') { S.act++; S.row = -1; S.col = -1; S.hp = Math.min(S.maxhp, S.hp + Math.floor((S.maxhp - S.hp) * 0.75)); S.map = genMap(S); }
  S.b = null; toMap(S);
}

// ---------- 카드 설명 글 ----------
// 숫자는 «n» 으로 감싸고, 지금 전투에서 커진 값은 «+n», 작아진 값은 «-n»
function text(c, S, link, f) {
  const d = CARDS[c.id], live = S && S.phase === 'battle' && S.b;
  const num = (base, now) => now > base ? `«+${now}»` : now < base ? `«-${now}»` : `«${now}»`;
  const D = v => num(v, live ? calcDmg(S, v, link, f) : v), B = v => num(v, live ? calcBlk(S, v, link) : v);
  const line = (e, inLink) => {
    const v = val(c, e), n = `«${v}»`, t = e[3] || 1, dm = x => inLink ? n : D(x), bm = x => inLink ? n : B(x);
    return { dmg: () => t > 1 ? `피해 ${dm(v)}, ${t}번` : `피해 ${dm(v)}`, aoe: () => `모두에게 피해 ${dm(v)}`, xdmg: () => `남은 기운마다 피해 ${dm(v)}`,
      dmgBlk: () => live ? `내 방어만큼 피해 ${dm(S.b.blk)}` : '내 방어만큼 피해', blk: () => `방어 ${bm(v)}`, draw: () => `카드 ${n}장 뽑기`, en: () => `기운 ${n} 얻기`, heal: () => `체력 ${n} 회복`,
      burn: () => `화상 ${n}`, burnAll: () => `모두에게 화상 ${n}`, burnMul: () => `화상 ${n}배로`, weak: () => `약화 ${n}`, vuln: () => `빈틈 ${n}`, weakAll: () => `모두에게 약화 ${n}`, vulnAll: () => `모두에게 빈틈 ${n}`,
      str: () => `힘 ${n}`, dex: () => `굳셈 ${n}`, thorns: () => `가시 ${n}`, stain: () => `먹물 얼룩 ${n}장이 섞임`, raw: () => `모두에게 피해 ${n}`, rawBlk: () => `방어 ${n}`,
      pBlk: () => `차례마다 방어 ${n}`, pBurn: () => `차례마다 모두에게 화상 ${n}`, pKeep: () => `방어가 ${n}까지 다음 차례로 남음`, pLinkBlk: () => `상생할 때마다 방어 ${n}`, pDraw: () => `차례마다 카드 ${n}장 더`, pLink: () => `상생 효과 ${n}%p 더` }[e[0]]();
  };
  const L = d.fx.map(e => line(e));
  if (d.t === 'x') L.push('쓸 수 없어요');
  return { lines: L, link: (d.link || []).map(e => line(e, true)), ex: !!d.ex };
}

const API = { EL, DIFF, CARDS, RELICS, POTIONS, FOES, TRAITS, ACTS, EVENTS, ROWS, COLS, CYCLE, POTION_MAX, START_DECK,
  newRun, reachable, go, choices, choose, leave, rest, restAmount, canUp, pickCard, cancelPick, buy, takeCard, takeBoss,
  play, canPlay, endTurn, usePotion, dropPotion, links, linkMul, cycleNeed, intent, cost, text, alive, takeEvents, startBattle, calcDmg };
root.TOWER = API;
if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
