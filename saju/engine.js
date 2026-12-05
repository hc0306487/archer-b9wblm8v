// 사주 계산 엔진: 생년월일시 → 네 기둥(년·월·일·시), 십신, 오행, 대운.
// 절기는 태양 황경을 직접 계산해서 정해요(오차 수십 분 이내). 재미용이라 서머타임은 반영하지 않아요.
(function (root) {
  'use strict';
  const STEM_KO = ['갑', '을', '병', '정', '무', '기', '경', '신', '임', '계'];
  const STEM_HJ = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
  const BR_KO = ['자', '축', '인', '묘', '진', '사', '오', '미', '신', '유', '술', '해'];
  const BR_HJ = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
  const ANIMAL = ['쥐', '소', '호랑이', '토끼', '용', '뱀', '말', '양', '원숭이', '닭', '개', '돼지'];
  const ELEM = ['목', '화', '토', '금', '수'];
  const ELEM_HJ = ['木', '火', '土', '金', '水'];
  const BR_ELEM = [4, 2, 0, 0, 2, 1, 1, 2, 3, 3, 2, 4];
  const BR_MAIN = [9, 5, 0, 1, 4, 2, 3, 5, 6, 7, 4, 8]; // 지지의 본기(정기) 천간
  const SIPSIN = ['비견', '겁재', '식신', '상관', '편재', '정재', '편관', '정관', '편인', '정인'];
  const SIP_GROUP = ['비겁', '비겁', '식상', '식상', '재성', '재성', '관성', '관성', '인성', '인성'];

  const stemElem = s => Math.floor(s / 2);
  const mod = (a, n) => ((a % n) + n) % n;

  // 일간 d 기준으로 천간 t의 십신 번호(0~9)
  function sipsin(d, t) {
    const rel = mod(stemElem(t) - stemElem(d), 5);
    return rel * 2 + (d % 2 === t % 2 ? 0 : 1);
  }
  const sipsinBr = (d, b) => sipsin(d, BR_MAIN[b]);

  // 율리우스일 (UTC 기준 Date.UTC 밀리초에서)
  const jdFromMs = ms => ms / 86400000 + 2440587.5;
  // 태양의 겉보기 황경(도), Meeus 저정밀식
  function sunLon(ms) {
    const T = (jdFromMs(ms) - 2451545) / 36525;
    const r = Math.PI / 180;
    const L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T;
    const M = (357.52911 + 35999.05029 * T - 0.0001537 * T * T) * r;
    const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(M) + (0.019993 - 0.000101 * T) * Math.sin(2 * M) + 0.000289 * Math.sin(3 * M);
    const om = (125.04 - 1934.136 * T) * r;
    return mod(L0 + C - 0.00569 - 0.00478 * Math.sin(om), 360);
  }

  // 한국 표준시 오프셋(시간). 1954-03-21 ~ 1961-08-09 은 UTC+8:30
  function tzOffset(y, m, d) {
    const v = y * 10000 + m * 100 + d;
    return v >= 19540321 && v <= 19610809 ? 8.5 : 9;
  }
  const localToMs = (y, m, d, hh, mm) => Date.UTC(y, m - 1, d, hh, mm) - tzOffset(y, m, d) * 3600000;

  // 절(節) 시각 찾기: 황경이 15+30k 를 지나는 순간. dir=+1 다음, -1 이전
  function findJeol(ms, dir) {
    const cur = sunLon(ms);
    let target = dir > 0 ? mod(Math.floor((cur - 15) / 30) * 30 + 45, 360) : mod(Math.floor((cur - 15) / 30) * 30 + 15, 360);
    // 대략 위치 추정 후 이분 탐색
    let delta = mod(dir > 0 ? target - cur : cur - target, 360);
    if (delta === 0 && dir > 0) delta = 30;
    let guess = ms + dir * delta / 360 * 365.2422 * 86400000;
    let lo = guess - 3 * 86400000, hi = guess + 3 * 86400000;
    const f = t => { let x = sunLon(t) - target; if (x > 180) x -= 360; if (x < -180) x += 360; return x; };
    for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (f(mid) < 0) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  }

  const DAY_MS = 86400000;
  // 일주: 2000-01-01 은 무오(戊午)일 = 60갑자 54번
  function dayIndexOf(y, m, d) {
    return mod(54 + Math.round((Date.UTC(y, m - 1, d) - Date.UTC(2000, 0, 1)) / DAY_MS), 60);
  }
  const pillar = idx => ({ s: idx % 10, b: idx % 12, idx });
  const ganjiIdx = (s, b) => { for (let i = 0; i < 60; i++) if (i % 10 === s && i % 12 === b) return i; return -1; };

  /**
   * 사주 계산
   * @param {object} p {y,m,d, hh, mm, timeKnown, gender:'m'|'f'}  (양력, 한국 시각)
   */
  function compute(p) {
    const { y, m, d } = p;
    const known = !!p.timeKnown;
    const hh = known ? p.hh : 12, mm = known ? p.mm : 0;
    const ms = localToMs(y, m, d, hh, mm);
    const L = sunLon(ms);

    // 년주: 입춘(황경 315°) 기준
    let sy = y;
    if (m <= 2 && L >= 270 && L < 315) sy = y - 1;
    if (m === 1 && L >= 180) sy = y - 1; // 1월 초 동지 전후
    const yearP = pillar(mod(sy - 4, 60));

    // 월주: 절기 기준, 인(寅)월부터
    const mb = mod(2 + Math.floor(mod(L - 315, 360) / 30), 12);
    const ms0 = mod((yearP.s % 5) * 2 + 2 + mod(mb - 2, 12), 10);
    const monthP = pillar(ganjiIdx(ms0, mb));

    // 시: 동경 135°와 실제 경도(약 127.5°)의 차이 30분 보정 (UTC+8:30 시절엔 보정 없음)
    const corr = tzOffset(y, m, d) === 9 ? 30 : 0;
    const minutes = hh * 60 + mm;
    const solarMin = minutes - corr; // 지방 평균 태양시
    // 일주: 자시(子時) 시작(23시 무렵)부터 다음 날
    let dy = y, dm = m, dd = d;
    if (known && solarMin >= 23 * 60) {
      const t = new Date(Date.UTC(y, m - 1, d + 1));
      dy = t.getUTCFullYear(); dm = t.getUTCMonth() + 1; dd = t.getUTCDate();
    }
    const dayP = pillar(dayIndexOf(dy, dm, dd));

    let hourP = null;
    if (known) {
      const hb = Math.floor(mod(solarMin + 60, 1440) / 120);
      const hs = mod((dayP.s % 5) * 2 + hb, 10);
      hourP = pillar(ganjiIdx(hs, hb));
    }

    const ds = dayP.s;
    const pillars = { hour: hourP, day: dayP, month: monthP, year: yearP };
    // 오행 분포 (천간·지지 글자 수)
    const elems = [0, 0, 0, 0, 0];
    const groups = { 비겁: 0, 식상: 0, 재성: 0, 관성: 0, 인성: 0 };
    const chars = [];
    for (const k of ['hour', 'day', 'month', 'year']) {
      const P = pillars[k]; if (!P) continue;
      elems[stemElem(P.s)]++; elems[BR_ELEM[P.b]]++;
      chars.push({ pos: k, kind: 's', v: P.s, sip: k === 'day' ? -1 : sipsin(ds, P.s) });
      chars.push({ pos: k, kind: 'b', v: P.b, sip: sipsinBr(ds, P.b) });
    }
    for (const c of chars) if (c.sip >= 0) groups[SIP_GROUP[c.sip]]++;

    // 일간의 힘(재미용 간단 점수): 나를 돕는 글자(비겁·인성), 월지는 두 배
    let help = 0, total = 0;
    for (const c of chars) {
      if (c.sip < 0) continue;
      const w = c.pos === 'month' && c.kind === 'b' ? 2.5 : c.kind === 'b' ? 1.2 : 1;
      total += w; if (c.sip <= 1 || c.sip >= 8) help += w;
    }
    const strength = total ? help / total : 0.5;

    // 대운
    const yangYear = yearP.s % 2 === 0;
    const forward = (p.gender === 'm') === yangYear;
    const jeol = findJeol(ms, forward ? 1 : -1);
    const startAge = Math.max(1, Math.round(Math.abs(jeol - ms) / DAY_MS / 3));
    const daeun = [];
    for (let i = 1; i <= 9; i++) {
      const P = pillar(mod(monthP.idx + (forward ? i : -i), 60));
      daeun.push({ ...P, age: startAge + (i - 1) * 10 });
    }

    return { input: p, pillars, elems, groups, chars, strength, daeun, startAge, forward, dayStem: ds, sunLon: L, yearOfZodiac: sy };
  }

  // 특정 날짜(양력)의 일진/월건/세운
  function dayPillarOf(y, m, d) { return pillar(dayIndexOf(y, m, d)); }
  function yearPillarOf(sy) { return pillar(mod(sy - 4, 60)); }
  // 해당 해(입춘 기준)의 12달 월주: 인월(양력 2월 초)~축월(다음해 1월)
  function monthsOfYear(sy) {
    const ys = yearPillarOf(sy).s, out = [];
    for (let i = 0; i < 12; i++) {
      const b = mod(2 + i, 12), s = mod((ys % 5) * 2 + 2 + i, 10);
      out.push({ ...pillar(ganjiIdx(s, b)), solarMonth: i === 11 ? 1 : i + 2 });
    }
    return out;
  }
  // 지금 날짜의 세운 연도(입춘 기준)
  function sajuYearOf(y, m, d) {
    const L = sunLon(localToMs(y, m, d, 12, 0));
    if (m <= 2 && L >= 270 && L < 315) return y - 1;
    if (m === 1 && L >= 180) return y - 1;
    return y;
  }

  // 지지 관계
  const LIUHE = [[0, 1], [2, 11], [3, 10], [4, 9], [5, 8], [6, 7]];
  const isLiuhe = (a, b) => LIUHE.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
  const isChung = (a, b) => mod(a - b, 12) === 6;
  const isSamhap = (a, b) => a !== b && a % 4 === b % 4;
  const isStemHap = (a, b) => mod(a - b, 10) === 5;

  const api = {
    STEM_KO, STEM_HJ, BR_KO, BR_HJ, ANIMAL, ELEM, ELEM_HJ, BR_ELEM, BR_MAIN, SIPSIN, SIP_GROUP,
    stemElem, sipsin, sipsinBr, compute, sunLon, findJeol, localToMs, dayIndexOf, dayPillarOf, yearPillarOf,
    monthsOfYear, sajuYearOf, isLiuhe, isChung, isSamhap, isStemHap, ganjiIdx, mod
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Saju = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
