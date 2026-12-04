// 모여봄 이름표 그림 — 이름(하는 일 · 꾸미는 말 + 동물 · 빵, 회사원은 + 직급)으로 그림(SVG)을 만든다.
// 같은 이름이면 언제나 같은 그림. 쓰는 곳: 랜덤 이름 그림 시안.html · 이어진 시안 (추천 조합).html

// ── 그리는 도구 (모두 100 × 100 칸) ──
const INK = '#1F1D24', PK = '#E2487B';
const c = (x, y, r, f, ex = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"${ex}/>`;
const e = (x, y, rx, ry, f, ex = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${f}"${ex}/>`;
const p = (d, f, ex = '') => `<path d="${d}" fill="${f}"${ex}/>`;
const st = (d, col = INK, w = 1.8, ex = '') => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${ex}/>`;
const EDGE = ' stroke="rgba(31,29,36,.12)" stroke-width="1.2"';          // 흰 동물 테두리
const J = col => ` stroke="${col}" stroke-width="5" stroke-linejoin="round"`; // 뾰족한 귀 끝을 둥글게
const ring = (n, R, cx, cy, r, f) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2 - Math.PI / 2; return c((cx + R * Math.cos(a)).toFixed(1), (cy + R * Math.sin(a)).toFixed(1), r, f); }).join('');
const star = (cx, cy, ro, ri, n, f) => { let d = ''; for (let i = 0; i < n * 2; i++) { const r = i % 2 ? ri : ro, a = i / (n * 2) * Math.PI * 2 - Math.PI / 2; d += (i ? 'L' : 'M') + (cx + r * Math.cos(a)).toFixed(1) + ' ' + (cy + r * Math.sin(a)).toFixed(1); } return p(d + 'Z', f, ` stroke="${f}" stroke-width="2.5" stroke-linejoin="round"`); };

// ── 동물 20 : 몸 그림(base) · 눈 자리 · 코(진달래 점) 자리 · 입 자리 · 볼(부리 동물) ──
const ANIMALS = {
 '고양이': { base: p('M27.5 44 30.5 17 47 31Z', '#F4B183', J('#F4B183')) + p('M72.5 44 69.5 17 53 31Z', '#F4B183', J('#F4B183')) + p('M32.5 35 33.5 24.5 40.5 30.5Z', '#F9D3C3') + p('M67.5 35 66.5 24.5 59.5 30.5Z', '#F9D3C3') + c(50, 55, 27, '#F4B183') + st('M50 30.5v6M44 31.8l1.4 5M56 31.8l-1.4 5', '#E39563', 2.4) + st('M31 60H21M31 64.5l-9.5 2M69 60h10M69 64.5l9.5 2', 'rgba(31,29,36,.3)', 1.3),
   eyes: [[40, 53], [60, 53]], nose: [50, 60.5], mouth: [50, 64.5] },
 '강아지': { base: c(50, 55, 27, '#E9C39B') + e(61, 51, 8, 7, '#D9A26E') + e(25.5, 50, 9, 17, '#B98450', ' transform="rotate(18 25.5 50)"') + e(74.5, 50, 9, 17, '#B98450', ' transform="rotate(-18 74.5 50)"') + e(50, 64, 12.5, 9.5, '#F8E8D6'),
   eyes: [[40, 51], [60, 51]], nose: [50, 60], mouth: [50, 64.5] },
 '토끼': { base: e(39, 22, 7.5, 19, '#F7F3EF', EDGE) + e(61, 22, 7.5, 19, '#F7F3EF', EDGE) + e(39, 23, 3.6, 13, '#F8C9D8') + e(61, 23, 3.6, 13, '#F8C9D8') + c(50, 57, 26, '#F7F3EF', EDGE),
   eyes: [[40, 55], [60, 55]], nose: [50, 62], mouth: [50, 66] },
 '곰': { base: c(29, 33, 10, '#B07E5C') + c(71, 33, 10, '#B07E5C') + c(29, 33, 5.2, '#E2C2A4') + c(71, 33, 5.2, '#E2C2A4') + c(50, 56, 27, '#B07E5C') + e(50, 65, 12, 9, '#E9D0B8'),
   eyes: [[40, 53], [60, 53]], nose: [50, 61.5], mouth: [50, 65.5] },
 '판다': { base: c(29, 33, 9.5, '#2A2730') + c(71, 33, 9.5, '#2A2730') + c(50, 56, 27, '#FFFFFF', EDGE) + e(39.5, 54, 7, 8.6, '#2A2730', ' transform="rotate(28 39.5 54)"') + e(60.5, 54, 7, 8.6, '#2A2730', ' transform="rotate(-28 60.5 54)"'),
   eyes: [[40, 53], [60, 53]], ec: '#fff', er: 2.4, nose: [50, 62.5], mouth: [50, 66.5] },
 '여우': { base: p('M26 46 28 14 46 30Z', '#F08A4B', J('#F08A4B')) + p('M74 46 72 14 54 30Z', '#F08A4B', J('#F08A4B')) + p('M30.5 35 31.5 22 39.5 29Z', '#FFE3CF') + p('M69.5 35 68.5 22 60.5 29Z', '#FFE3CF') + c(50, 55, 27, '#F08A4B') + p('M23.5 58C30 62 40 63.5 50 63.5S70 62 76.5 58C75 72 64 82 50 82S25 72 23.5 58Z', '#FFF5EC'),
   eyes: [[40, 52], [60, 52]], nose: [50, 65], mouth: [50, 69] },
 '너구리': { base: c(30, 33, 8.5, '#6E6D78') + c(70, 33, 8.5, '#6E6D78') + c(30, 33, 4.2, '#DCDCE3') + c(70, 33, 4.2, '#DCDCE3') + c(50, 56, 27, '#A6A6B1') + p('M24.5 55C30 45 41 47 46 52.5Q50 55.5 54 52.5C59 47 70 45 75.5 55C70 61.5 60 60.5 55 58.5Q50 57 45 58.5C40 60.5 30 61.5 24.5 55Z', '#4B4954') + e(50, 66, 11, 8, '#F5F5F8'),
   eyes: [[39.5, 53.5], [60.5, 53.5]], ec: '#fff', er: 2.4, nose: [50, 62.5], mouth: [50, 66.5] },
 '수달': { base: c(23.5, 45, 5, '#7A5038') + c(76.5, 45, 5, '#7A5038') + e(50, 57, 29, 25, '#8F6248') + p('M27 62C29 52 39 50 50 54C61 50 71 52 73 62C71 74 61 80 50 80S29 74 27 62Z', '#E8D3BE') + st('M36 66l-9-1.5M36 69.5l-8.5 1.5M64 66l9-1.5M64 69.5l8.5 1.5', 'rgba(31,29,36,.35)', 1.3),
   eyes: [[39.5, 52], [60.5, 52]], nose: [50, 60.5], nr: [4, 3], mouth: [50, 65] },
 '햄스터': { base: c(31, 35, 7.5, '#F2C98C') + c(69, 35, 7.5, '#F2C98C') + c(31, 35, 3.8, '#F8C6D4') + c(69, 35, 3.8, '#F8C6D4') + e(50, 57, 30, 26, '#F2C98C') + e(33.5, 65, 10, 8, '#FFF7EA') + e(66.5, 65, 10, 8, '#FFF7EA') + e(50, 66, 7.5, 6, '#FFF7EA'),
   eyes: [[40, 54], [60, 54]], nose: [50, 61], mouth: [50, 64.8] },
 '펭귄': { base: c(50, 56, 28, '#2F3140') + c(41.5, 59, 13.5, '#fff') + c(58.5, 59, 13.5, '#fff') + e(50, 68, 15, 11, '#fff') + p('M45 63.5Q50 60.5 55 63.5Q50 69.5 45 63.5Z', '#F6A93B'),
   eyes: [[42, 57], [58, 57]], er: 3, blush: [[35, 64.5], [65, 64.5]] },
 '부엉이': { base: p('M27 38 25 19 40 30Z', '#A98263', J('#A98263')) + p('M73 38 75 19 60 30Z', '#A98263', J('#A98263')) + c(50, 56, 27, '#A98263') + c(40, 54, 9.8, '#F3E4D1') + c(60, 54, 9.8, '#F3E4D1') + p('M46.5 61.5H53.5L50 67.5Z', '#F6A93B', ' stroke="#F6A93B" stroke-width="1.5" stroke-linejoin="round"'),
   eyes: [[40, 54], [60, 54]], er: 4.2, blush: [[30.5, 64], [69.5, 64]] },
 '거북이': { base: e(50, 93, 38, 22, '#5E9F59') + st('M27 86l9-9h28l9 9', '#4C8848', 2.2) + c(50, 50, 23, '#92CC80'),
   eyes: [[42, 48], [58, 48]], er: 3, mouth: [50, 56], blush: [[36, 55], [64, 55]] },
 '개구리': { base: c(36, 38, 10.5, '#7EC46C') + c(64, 38, 10.5, '#7EC46C') + e(50, 60, 30, 22, '#7EC46C') + c(36, 38, 6.8, '#fff') + c(64, 38, 6.8, '#fff') + st('M37 64Q50 73 63 64', INK, 2),
   eyes: [[36, 38.5], [64, 38.5]], blush: [[29, 62], [71, 62]] },
 '병아리': { base: st('M48 32Q45 24 49 20M52 32Q53.5 25 57.5 23', '#F2C230', 3.2) + c(50, 57, 26, '#FFD54A') + p('M45.5 61.5 50 58.5 54.5 61.5 50 65Z', '#F59E2B', ' stroke="#F59E2B" stroke-width="1.2" stroke-linejoin="round"'),
   eyes: [[41, 55], [59, 55]], blush: [[35, 63], [65, 63]] },
 '고슴도치': { base: star(50, 53, 37, 29, 18, '#8C6A55') + c(50, 60, 23, '#F2DDC5') + c(36.5, 40, 4.5, '#E6C7A6') + c(63.5, 40, 4.5, '#E6C7A6'),
   eyes: [[42, 58], [58, 58]], er: 3, nose: [50, 65], mouth: [50, 69] },
 '코알라': { base: c(25, 40, 14, '#AEB3BE') + c(75, 40, 14, '#AEB3BE') + c(25, 41, 8, '#F2F3F6') + c(75, 41, 8, '#F2F3F6') + c(50, 57, 26, '#AEB3BE'),
   eyes: [[40, 54], [60, 54]], er: 3, nose: [50, 63], nr: [5.2, 7] },
 '사자': { base: c(50, 55, 30, '#D2873F') + ring(12, 29, 50, 55, 10.5, '#D2873F') + c(33, 37, 6, '#F6BE63') + c(67, 37, 6, '#F6BE63') + c(33, 37, 3, '#E8A24B') + c(67, 37, 3, '#E8A24B') + c(50, 57, 23, '#F6BE63') + e(50, 65, 10.5, 7.5, '#FCE6BD'),
   eyes: [[41, 54], [59, 54]], er: 3, nose: [50, 62], mouth: [50, 66] },
 '호랑이': { base: c(30, 33, 9, '#F5A24C') + c(70, 33, 9, '#F5A24C') + c(30, 33, 4.6, '#FFF3E3') + c(70, 33, 4.6, '#FFF3E3') + c(50, 56, 27, '#F5A24C') + st('M50 30.5v7M43.5 32l1.6 5.5M56.5 32l-1.6 5.5M23.5 53h7M24.5 60h6M76.5 53h-7M75.5 60h-6', '#4B3326', 2.4) + e(50, 65, 12.5, 9, '#FFF3E3'),
   eyes: [[40, 52], [60, 52]], nose: [50, 61.5], mouth: [50, 65.5] },
 '양': { base: '<g transform="translate(0 1.8)">' + ring(10, 23, 50, 50, 10.5, '#E4DDD3') + c(50, 50, 25, '#E4DDD3') + '</g>' + ring(10, 23, 50, 50, 10.5, '#FFFFFF') + c(50, 50, 25, '#FFFFFF') + e(29, 57, 7.5, 4, '#5D4E48', ' transform="rotate(-20 29 57)"') + e(71, 57, 7.5, 4, '#5D4E48', ' transform="rotate(20 71 57)"') + e(50, 60, 15, 18, '#5D4E48') + c(44, 43.5, 6, '#fff') + c(50, 41.5, 6.5, '#fff') + c(56, 43.5, 6, '#fff'),
   eyes: [[44, 57], [56, 57]], ec: '#fff', er: 2.3, nose: [50, 66], nr: [3, 2.3] },
 '다람쥐': { base: p('M64 80C88 78 94 54 85 37C78 24 62 25 61 36C68 31 77 36 77 47C77 59 66 65 64 80Z', '#B97A45') + st('M70 70C82 66 86 52 81 41', '#D9A574', 2.4) + c(32, 33, 6.5, '#B87A4B') + c(68, 33, 6.5, '#B87A4B') + c(32, 33, 3.2, '#F1D6BC') + c(68, 33, 3.2, '#F1D6BC') + c(50, 56, 26, '#C98B58') + st('M25.5 48.5Q31 46 35.5 48.5M64.5 48.5Q69 46 74.5 48.5', '#F6E3CF', 2.6) + st('M25 53.5Q30 52.5 34.5 53M65.5 53Q70 52.5 75 53.5', '#7A4E2E', 2.6) + e(37, 64, 9, 7, '#F6E3CF') + e(63, 64, 9, 7, '#F6E3CF') + e(50, 64.5, 7, 6, '#F6E3CF'),
   eyes: [[40, 53], [60, 53]], nose: [50, 60.5], mouth: [50, 64.5] },
};

// ── 하는 일 33 : 주제(바탕색) · 배지 아이콘(24 칸 선 그림) ──
const CAT = { 공부: '#E4EDFD', 게임: '#FFF1C7', 그림: '#EEE7FC', 음악: '#FCE4ED', 운동: '#DFF2E5', 일상: '#FDE9DF' };
const ACTS = {
 '책 읽는': { cat: '공부', i: 'M4 6.5c2.6-1.4 5.4-1.4 8 0 2.6-1.4 5.4-1.4 8 0V18c-2.6-1.4-5.4-1.4-8 0-2.6-1.4-5.4-1.4-8 0zM12 6.5V18' },
 '일기 쓰는': { cat: '공부', i: 'M6.5 4h9a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-9zM10 9h4.5M10 13h3.5' },
 '코딩하는': { cat: '공부', i: 'M8.5 8 4.5 12l4 4M15.5 8l4 4-4 4M13.2 6.5l-2.4 11' },
 '퍼즐 푸는': { cat: '공부', i: 'M5 9h3.2a2.3 2.3 0 1 1 4.6 0H16v3.2a2.3 2.3 0 1 1 0 4.6V20H5z' },
 '별 보는': { cat: '공부', i: 'M12 4.5l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7z' },
 '게임하는': { cat: '게임', i: 'M7 9h10a4 4 0 0 1 4 4v1.5a3 3 0 0 1-5.3 1.9L14.5 15h-5l-1.2 1.4A3 3 0 0 1 3 14.5V13a4 4 0 0 1 4-4zM8 11.5v3M6.5 13h3M15.5 12.2h.01M17.5 14h.01' },
 '블록 쌓는': { cat: '게임', i: 'M4.5 13h9v6h-9zM10.5 7h9v6h-9zM6.5 13v-1.5H9V13M12.5 7V5.5H15V7M16 7V5.5h2.5V7' },
 '그림 그리는': { cat: '그림', i: 'M15.5 4.5l4 4L9 19H5v-4zM13.5 6.5l4 4' },
 '사진 찍는': { cat: '그림', i: 'M4.5 8.5h3l1.5-2h6l1.5 2h3v10h-15zM12 10.3a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4z' },
 '영화 보는': { cat: '그림', i: 'M5 5h14v14H5zM9 5v14M15 5v14M5 9.5h4M5 14.5h4M15 9.5h4M15 14.5h4' },
 '노래하는': { cat: '음악', mouth: 'o', i: 'M12 4a3 3 0 0 1 3 3v4a3 3 0 0 1-6 0V7a3 3 0 0 1 3-3zM6.5 11a5.5 5.5 0 0 0 11 0M12 16.5V20' },
 '기타 치는': { cat: '음악', i: 'M19.5 4.5l-6.2 6.2M9.5 10a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM9.5 14.5h.01' },
 '드럼 치는': { cat: '음악', i: 'M5 10c0-1.4 3.1-2.5 7-2.5s7 1.1 7 2.5-3.1 2.5-7 2.5-7-1.1-7-2.5zM5 10v6.5c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V10M9.5 7.5 6.5 4M14.5 7.5l3-3.5' },
 '음악 듣는': { cat: '음악', i: 'M4.5 15v-2.5a7.5 7.5 0 0 1 15 0V15M4.5 14.5H7v5H6a1.5 1.5 0 0 1-1.5-1.5zM19.5 14.5H17v5h1a1.5 1.5 0 0 0 1.5-1.5z' },
 '피아노 치는': { cat: '음악', i: 'M4.5 6h15v12h-15zM9.5 12.5V18M14.5 12.5V18M8 6v6.5h3V6M13 6v6.5h3V6' },
 '춤추는': { cat: '음악', i: 'M12 4.5l1.8 4.7 4.7 1.8-4.7 1.8L12 17.5l-1.8-4.7-4.7-1.8 4.7-1.8zM18.5 16.5v3M17 18h3' },
 '축구하는': { cat: '운동', i: 'M12 4.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15zM12 9l2.4 1.7-.9 2.8h-3l-.9-2.8zM12 9V4.5M14.4 10.7l4.3-1.4M13.5 13.5l2.6 3.6M10.5 13.5l-2.6 3.6M9.6 10.7 5.3 9.3' },
 '농구하는': { cat: '운동', i: 'M12 4.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15zM4.5 12h15M12 4.5v15M6.7 6.7c2.4 2.6 2.4 8 0 10.6M17.3 6.7c-2.4 2.6-2.4 8 0 10.6' },
 '자전거 타는': { cat: '운동', i: 'M6.5 12.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM17.5 12.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM6.5 16l3.5-6h5l2.5 6M10 10l2 6M14 7.5h2l-1 2.5' },
 '달리는': { cat: '운동', i: 'M13 3.5 6.5 13H12l-1 7.5L17.5 11H12z' },
 '수영하는': { cat: '운동', i: 'M3.5 10c2.1-1.6 3.9-1.6 6 0s3.9 1.6 6 0 3.9-1.6 5 0M3.5 15c2.1-1.6 3.9-1.6 6 0s3.9 1.6 6 0 3.9-1.6 5 0' },
 '줄넘기하는': { cat: '운동', i: 'M7.5 9.5c0 10 9 10 9 0M5.5 3.5h4v6h-4zM14.5 3.5h4v6h-4z' },
 '배드민턴 치는': { cat: '운동', i: 'M9 15 6 6h12l-3 9zM10.5 15v2.5a1.5 1.5 0 0 0 3 0V15M8 10.5h8' },
 '산책하는': { cat: '운동', i: 'M5 19c0-8 5-13 14-14 0 9-5 14-14 14zM5 19l8-8' },
 '요리하는': { cat: '일상', i: 'M10 7.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM15.5 13H21' },
 '라면 끓이는': { cat: '일상', i: 'M4 12h16a8 8 0 0 1-16 0zM9 9c-1-1.5 1-2.5 0-4M13 9c-1-1.5 1-2.5 0-4M15 9l4-5' },
 '빵 굽는': { cat: '일상', i: 'M6 19v-8.5A3.5 3.5 0 0 1 7.5 4h9a3.5 3.5 0 0 1 1.5 6.5V19z' },
 '꽃 키우는': { cat: '일상', i: 'M7 13.5h10l-1.5 6h-7zM12 13.5V9M12 9c0-2.4-1.8-4-4.2-4 0 2.4 1.8 4 4.2 4zM12 9c0-2.4 1.8-4 4.2-4 0 2.4-1.8 4-4.2 4z' },
 '낮잠 자는': { cat: '일상', eye: 'sleep', i: 'M6 7.5h5l-5 6h5M13.5 12.5h4l-4 5h4' },
 '비눗방울 부는': { cat: '일상', i: 'M9 9.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM16.5 5a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6zM17.5 14a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z' },
 '연 날리는': { cat: '일상', i: 'M12 3.5 17.5 10 12 16.5 6.5 10zM12 3.5v13M6.5 10h11M12 16.5c0 2 1.5 3.5 3.5 3.5' },
 '코코아 마시는': { cat: '일상', i: 'M5 9.5h11V14a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 11h1.5a2.5 2.5 0 0 1 0 5H16M9 6.5c-.6-1 .6-1.5 0-2.5M12 6.5c-.6-1 .6-1.5 0-2.5' },
 '달 보는': { cat: '일상', i: 'M18.5 14.5A7 7 0 1 1 9.5 5.5a5.5 5.5 0 0 0 9 9z' },
};
// ── 꾸미는 말 9 : 배지 없이 표정이 바뀜 ──
const ADJ = { '차분한': {}, '느긋한': { eye: 'flat' }, '다정한': { eye: 'happy' }, '수줍은': { blush: .55 }, '씩씩한': { mouth: 'open' }, '엉뚱한': { eye: 'wink' }, '반짝이는': { sparkle: 1 }, '호기심 많은': { eye: 'big' }, '배고픈': { mouth: 'o' },
  // 2026-12-02 더함 (부하 시험: 회원 1,633명째부터 청소년 이름표가 바닥났어요) — 그림은 그대로, 표정(눈 · 입 · 볼 · 반짝임)만 골라 써요
  '신난': { eye: 'happy', mouth: 'open' }, '졸린': { eye: 'sleep' }, '꿈꾸는': { eye: 'sleep', sparkle: 1 }, '놀란': { eye: 'big', mouth: 'o' }, '설레는': { blush: .55, sparkle: 1 }, '용감한': { mouth: 'open' }, '상냥한': { eye: 'happy', blush: .45 }, '성실한': {}, '부지런한': { eye: 'big' }, '똑똑한': { eye: 'big', sparkle: 1 }, '침착한': { eye: 'flat' }, '명랑한': { eye: 'happy', mouth: 'open', blush: .4 }, '쾌활한': { mouth: 'open', sparkle: 1 }, '조용한': { eye: 'flat', blush: .4 }, '장난스러운': { eye: 'wink', mouth: 'open' }, '진지한': { eye: 'flat', mouth: 'o' }, '꼼꼼한': { eye: 'big', blush: .4 }, '느릿한': { eye: 'sleep', mouth: 'o' }, '날쌘': { eye: 'big', mouth: 'open' }, '행복한': { eye: 'happy', sparkle: 1 }, '뿌듯한': { eye: 'happy', blush: .5 }, '상큼한': { eye: 'wink', sparkle: 1 }, '포근한': { eye: 'sleep', blush: .45 }, '든든한': { blush: .35 }, '의젓한': {}, '산뜻한': { sparkle: 1 }, '똘똘한': { eye: 'big', mouth: 'o', sparkle: 1 }, '멋진': { eye: 'wink' }, '친절한': { eye: 'happy' }, '당당한': { eye: 'big', mouth: 'open', sparkle: 1 }, '자유로운': { eye: 'wink', mouth: 'open', sparkle: 1 }, '생각 많은': { eye: 'flat', mouth: 'o' }, '새침한': { eye: 'flat', blush: .55 }, '덤덤한': { eye: 'flat', sparkle: 1 }, '열정적인': { mouth: 'open', sparkle: 1, blush: .4 }, '꿋꿋한': { mouth: 'open', blush: .3 }, '너그러운': { eye: 'happy', blush: .35 }, '시크한': { eye: 'flat', blush: .3, sparkle: 1 }, '순한': { eye: 'sleep', blush: .3 }, '해맑은': { eye: 'happy', mouth: 'open', sparkle: 1 }, '우아한': { eye: 'flat', blush: .35, sparkle: 1 }, '말랑한': { blush: .6, mouth: 'o' }, '뽀송한': { blush: .4, sparkle: 1 }, '튼튼한': { eye: 'big', mouth: 'open', blush: .35 }, '싱그러운': { eye: 'happy', sparkle: 1, blush: .35 }, '재치 있는': { eye: 'wink', blush: .4 }, '센스 있는': { eye: 'wink', mouth: 'open', sparkle: 1 }, '여유로운': { eye: 'flat', blush: .35 }, '잠 많은': { eye: 'sleep', blush: .4 }, '목소리 큰': { eye: 'big', mouth: 'open' },
  // 2026-12-02 더함 2 (동접 5,000 시험 준비: 청소년 이름표 3,680 → 6,880) — 그림은 그대로, 표정(눈 · 입 · 볼 · 반짝임)만 골라 써요
  '활발한': { eye: 'happy', mouth: 'open', blush: .3 }, '다부진': { mouth: 'open', blush: .3 }, '듬직한': { eye: 'flat', blush: .3 }, '수다스러운': { mouth: 'open', blush: .45 }, '웃음 많은': { eye: 'happy', mouth: 'open', blush: .5 }, '눈치 빠른': { eye: 'wink', blush: .3 }, '손 빠른': { eye: 'big', blush: .3 }, '생기 있는': { sparkle: 1, blush: .45 }, '기운찬': { mouth: 'open', blush: .5 }, '따뜻한': { eye: 'happy', blush: .55 },
  '반듯한': { eye: 'flat', mouth: 'o', blush: .3 }, '단정한': { eye: 'flat', blush: .45 }, '깔끔한': { sparkle: 1, blush: .3 }, '귀여운': { blush: .6, sparkle: 1 }, '밝은': { eye: 'happy', mouth: 'open', blush: .45 }, '맑은': { eye: 'big', sparkle: 1, blush: .3 }, '야무진': { eye: 'big', mouth: 'open', sparkle: 1, blush: .4 }, '똑 부러진': { eye: 'flat', sparkle: 1, mouth: 'open' }, '다재다능한': { eye: 'wink', sparkle: 1, blush: .4 }, '끈기 있는': { eye: 'flat', mouth: 'open', blush: .3 },
  '몰입한': { eye: 'flat', mouth: 'o', sparkle: 1 }, '꿈 많은': { eye: 'sleep', sparkle: 1, blush: .4 }, '웃는': { eye: 'happy', mouth: 'open' }, '미소 짓는': { eye: 'happy', blush: .3 }, '상상 많은': { eye: 'big', sparkle: 1, mouth: 'o' }, '기발한': { eye: 'wink', mouth: 'o', sparkle: 1 }, '영리한': { eye: 'big', blush: .35, sparkle: 1 }, '슬기로운': { eye: 'flat', sparkle: 1, blush: .4 }, '지혜로운': { eye: 'flat', blush: .5 }, '반가운': { eye: 'happy', mouth: 'open', sparkle: 1, blush: .45 },
  '따스한': { eye: 'sleep', blush: .55 }, '늠름한': { eye: 'big', mouth: 'open', blush: .3 }, '활기찬': { eye: 'big', mouth: 'open', sparkle: 1, blush: .45 }, '다정다감한': { eye: 'happy', blush: .6 }, '담백한': { eye: 'flat', mouth: 'o', blush: .3 }, '소탈한': { eye: 'happy', mouth: 'o' }, '털털한': { eye: 'wink', mouth: 'open', blush: .35 }, '낭만적인': { eye: 'sleep', sparkle: 1, blush: .55 }, '감성적인': { eye: 'sleep', mouth: 'o', blush: .45 }, '이성적인': { eye: 'flat', mouth: 'o', blush: .3, sparkle: 1 },
  '계획적인': { eye: 'big', mouth: 'o', blush: .3 }, '즉흥적인': { eye: 'wink', mouth: 'open', blush: .5 }, '꾸준한': { eye: 'flat', blush: .4, mouth: 'open' }, '성숙한': { eye: 'flat', blush: .45, sparkle: 1 }, '겸손한': { eye: 'sleep', blush: .35 }, '정직한': { eye: 'big', blush: .45 }, '솔직한': { eye: 'big', mouth: 'open', blush: .45 }, '유쾌한': { eye: 'wink', mouth: 'open', sparkle: 1, blush: .4 }, '상쾌한': { eye: 'happy', sparkle: 1, mouth: 'o' }, '통통 튀는': { eye: 'wink', mouth: 'open', blush: .55 },
  '무던한': { eye: 'flat', mouth: 'o', blush: .45 }, '끈질긴': { eye: 'big', mouth: 'open', sparkle: 1, blush: .3 }, '성격 좋은': { eye: 'happy', blush: .4, sparkle: 1 }, '인사 잘하는': { eye: 'happy', mouth: 'open', blush: .55 }, '의리 있는': { eye: 'flat', mouth: 'open', sparkle: 1 }, '정 많은': { eye: 'happy', blush: .5, mouth: 'o' }, '마음 넓은': { eye: 'sleep', mouth: 'open', blush: .35 }, '손재주 좋은': { eye: 'big', mouth: 'o', blush: .4 }, '노력하는': { eye: 'flat', mouth: 'open', blush: .45 }, '또렷한': { eye: 'big', sparkle: 1, blush: .5 },
  '생각 깊은': { eye: 'sleep', mouth: 'o', sparkle: 1 }, '귀 밝은': { eye: 'big', mouth: 'o', blush: .3, sparkle: 1 }, '부드러운': { eye: 'sleep', blush: .5, sparkle: 1 }, '수수한': { blush: .45 }, '기특한': { eye: 'happy', blush: .45, sparkle: 1 }, '대범한': { eye: 'flat', mouth: 'open', blush: .3 }, '섬세한': { eye: 'flat', blush: .55, sparkle: 1 }, '고요한': { eye: 'sleep', blush: .3, mouth: 'o' }, '넉넉한': { eye: 'happy', mouth: 'o', blush: .35 }, '믿음직한': { eye: 'flat', blush: .5, mouth: 'o' },
  '재빠른': { eye: 'wink', mouth: 'open', sparkle: 1 }, '눈 밝은': { eye: 'big', blush: .55 }, '독특한': { eye: 'wink', mouth: 'o', blush: .45 }, '특별한': { eye: 'happy', sparkle: 1, blush: .55 }, '사려 깊은': { eye: 'sleep', blush: .45, sparkle: 1 }, '배려하는': { eye: 'happy', blush: .45, mouth: 'o' }, '힘찬': { eye: 'big', mouth: 'open', blush: .5 }, '우직한': { eye: 'flat', mouth: 'o', blush: .55 }, '건강한': { mouth: 'open', sparkle: 1, blush: .5 }, '단단한': { eye: 'flat', mouth: 'open', blush: .45, sparkle: 1 } };

// ── 빵 20 : 코 대신 볼에 진달래 점. base 가 함수면 바탕색을 받음(도넛 구멍) ──
const BREADS = {
 '식빵': { base: p('M24 50C16 48 14 30 26 26C30 18 44 17 50 23C56 17 70 18 74 26C86 30 84 48 76 50V80Q76 86 70 86H30Q24 86 24 80Z', '#D99A55') + p('M28.5 50C21.5 47 20.5 33.5 29.5 30.5C33 24 45 23 50 28.5C55 23 67 24 70.5 30.5C79.5 33.5 78.5 47 71.5 50V79Q71.5 81.5 69 81.5H31Q28.5 81.5 28.5 79Z', '#FFF3DC'),
   eyes: [[42, 56], [58, 56]], mouth: [50, 62], blush: [[35.5, 63], [64.5, 63]] },
 '크루아상': { base: [[19, 64, 9, 7, 40, '#E39A45'], [81, 64, 9, 7, -40, '#E39A45'], [31, 55, 12, 10.5, 25, '#EBA853'], [69, 55, 12, 10.5, -25, '#EBA853'], [50, 52, 15, 16, 0, '#F0B565']].map(([x, y, rx, ry, r, f]) => e(x, y, rx, ry, f, ` transform="rotate(${r} ${x} ${y})" stroke="#C47F30" stroke-width="1.4"`)).join(''),
   eyes: [[44.5, 51], [55.5, 51]], er: 2.8, mouth: [50, 57], blush: [[40, 57.5], [60, 57.5]] },
 '소금빵': { base: e(50, 60, 33, 22, '#E2A35A') + e(50, 52, 25, 11, '#EDBB78') + st('M24 52q6 9 2 21M76 52q-6 9-2 21', '#C9873F', 2.2) + [[38, 44], [46, 41], [55, 42], [62, 45], [50, 46]].map(([x, y]) => `<rect x="${x - 1.6}" y="${y - 1.2}" width="3.2" height="2.4" rx=".8" fill="#fff"/>`).join(''),
   eyes: [[43, 60], [57, 60]], mouth: [50, 66], blush: [[37, 66], [63, 66]] },
 '단팥빵': { base: c(50, 58, 30, '#C98845') + e(50, 46, 22, 12, '#D69A55') + e(50, 31.5, 4.5, 2.8, '#A66A30') + e(46.5, 30, 1.3, .8, '#FFF6E0') + e(53, 30.5, 1.3, .8, '#FFF6E0') + e(50, 28.5, 1.3, .8, '#FFF6E0'),
   eyes: [[41, 60], [59, 60]], mouth: [50, 66], blush: [[35, 67], [65, 67]] },
 '크림빵': { base: e(50, 60, 32, 23, '#E3AE6A') + p('M27 50Q50 34 73 50Q50 44 27 50Z', '#FFF6DC') + e(50, 70, 26, 10, '#E9B977', ' opacity=".5"'),
   eyes: [[42, 61], [58, 61]], mouth: [50, 67], blush: [[36, 67], [64, 67]] },
 // 무늬 틀 id 도 그림마다 다르게(아래 draw 와 같은 까닭): 한 id 를 나눠 쓰면 첫 멜론빵이 숨은 칸에 있을 때 다른 멜론빵의 격자 무늬가 빵 밖으로 번졌어요 (12-04)
 '멜론빵': { base: () => { const k = 'mbm' + ++MB_CLIP; return `<defs><clipPath id="${k}"><circle cx="50" cy="58" r="30"/></clipPath></defs>` + c(50, 58, 30, '#F2CD6E') + `<g clip-path="url(#${k})">${st(Array.from({ length: 9 }, (_, k) => { const o = (k - 4) * 11; return `M${10 + o} 20L${90 + o} 100M${90 - o} 20L${10 - o} 100`; }).join(''), '#DDB04E', 2)}</g>`; },
   eyes: [[42, 60], [58, 60]], mouth: [50, 66], blush: [[36, 66], [64, 66]] },
 '붕어빵': { base: p('M16 58C22 40 46 33 62 39L82 28Q86 44 81 58Q86 72 82 88L62 77C46 83 22 76 16 58Z', '#D9933F') + p('M40 37Q50 28 60 37Z', '#C97F2F') + st('M46 50q4 4 0 8M55 48q4 4 0 8M64 50q4 4 0 8M50 60q4 4 0 8M59 60q4 4 0 8', '#B8752B', 2),
   eyes: [[26, 53], [35, 53]], er: 3, mouth: [30.5, 60], blush: [[22, 59], [39, 59]] },
 '도넛': { base: bg => e(50, 62, 33, 25, '#D9944F') + p('M19 58C19 44 33 36 50 36S81 44 81 58C81 62 76 61 72 64C66 68 62 62 56 66C50 70 46 64 40 67C34 70 30 64 25 66C21 67 19 62 19 58Z', '#FFF3F6') + e(50, 49, 9, 5, bg) + [['#4F86F0', 30, 50, 30], ['#3FAF6E', 38, 42, -20], ['#F6C344', 62, 42, 40], ['#F08A5D', 70, 52, -30], ['#9B7BEA', 58, 56, 10], ['#4F86F0', 44, 57, 60]].map(([f, x, y, r]) => `<rect x="${x - 3}" y="${y - 1}" width="6" height="2" rx="1" fill="${f}" transform="rotate(${r} ${x} ${y})"/>`).join(''),
   eyes: [[42, 72], [58, 72]], er: 3, mouth: [50, 77.5], blush: [[35, 77], [65, 77]] },
 '머핀': { base: p('M22 63C20 44 34 31 50 31S80 44 78 63Q50 70 22 63Z', '#C98A4E') + c(39, 44, 2.6, '#5B5FB0') + c(57, 40, 2.4, '#5B5FB0') + c(65, 52, 2.4, '#5B5FB0') + c(47, 52, 2.2, '#5B5FB0') + p('M27 63H73L67 92H33Z', '#BFD5F7') + st('M38 64.5l2 26M50 64.5v26M62 64.5l-2 26', '#9DBCEB', 2),
   eyes: [[43, 74], [57, 74]], er: 3, mouth: [50, 80], blush: [[36, 80], [64, 80]] },
 '바게트': { base: '<rect x="7" y="45" width="86" height="27" rx="13.5" fill="#D8994F" stroke="#C3833D" stroke-width="1.4"/>' + st('M24 49l9 9M41 47l8 8M58 47l8 8M75 49l7 7', '#F1C88B', 3.4),
   eyes: [[43, 62], [57, 62]], er: 3, mouth: [50, 67], blush: [[36.5, 66.5], [63.5, 66.5]] },
 '와플': { base: '<rect x="21" y="29" width="58" height="58" rx="13" fill="#E9B25D"/>' + st('M21 43.5H79M21 58H79M21 72.5H79M35.5 29V87M50 29V87M64.5 29V87', '#D29A44', 2.6) + '<rect x="58" y="31" width="14" height="10" rx="2.5" fill="#FFE38A"/>',
   eyes: [[42.5, 51], [57.5, 51]], mouth: [50, 65], blush: [[36, 65], [64, 65]] },
 '팬케이크': { base: '<rect x="17" y="70" width="66" height="14" rx="7" fill="#DC9A50"/><rect x="17" y="56" width="66" height="14" rx="7" fill="#E3A65C"/><rect x="17" y="42" width="66" height="14" rx="7" fill="#EAB167"/>' + e(50, 43, 33, 7, '#F5C986') + '<rect x="43" y="35" width="14" height="8" rx="2.5" fill="#FFE38A"/>',
   eyes: [[42, 61], [58, 61]], er: 3, mouth: [50, 65.5], blush: [[34, 65], [66, 65]] },
 '소보로빵': { base: c(50, 58, 30, '#D7A15E') + Array.from({ length: 30 }, (_, i) => { const a = i * 2.39996, r = 3 + (i * 7 % 23); return c((50 + r * Math.cos(a)).toFixed(1), (45 + r * .62 * Math.sin(a)).toFixed(1), (2.2 + (i % 3) * .6).toFixed(1), i % 2 ? '#C3863F' : '#EBC384'); }).join(''),
   eyes: [[42, 64], [58, 64]], mouth: [50, 70], blush: [[36, 70], [64, 70]] },
 '카스텔라': { base: '<rect x="20" y="30" width="60" height="56" rx="6" fill="#FFD872"/><rect x="20" y="30" width="60" height="12" rx="6" fill="#9C5B2B"/><rect x="20" y="36" width="60" height="6" fill="#9C5B2B"/><rect x="20" y="80" width="60" height="6" rx="3" fill="#F2F2F2"/>',
   eyes: [[42, 58], [58, 58]], mouth: [50, 64], blush: [[34.5, 64], [65.5, 64]] },
 '에그타르트': { base: ring(16, 28, 50, 58, 6, '#D99A50') + c(50, 58, 28, '#D99A50') + c(50, 58, 22, '#FFD24D') + e(40, 49, 4, 2.5, '#E8A23A', ' opacity=".8"') + e(59, 72, 5, 3, '#E8A23A', ' opacity=".8"') + e(57, 46, 3, 2, '#E8A23A', ' opacity=".7"'),
   eyes: [[43, 58], [57, 58]], mouth: [50, 64], blush: [[37, 64], [63, 64]] },
 '찐빵': { base: p('M17 78C17 47 31 30 50 30S83 47 83 78Q50 87 17 78Z', '#FFF9F0', EDGE) + st('M43 34Q50 41 57 34M50 30v7', '#E6D8C5', 2) + c(50, 43, 2.4, PK),
   eyes: [[42, 60], [58, 60]], mouth: [50, 66], blush: [[35.5, 66], [64.5, 66]] },
 '롤케이크': { base: c(50, 58, 30, '#EDB866') + c(50, 58, 26, '#F6CC85') + st('M50 58m-3.5 0a3.5 3.5 0 1 1 7 0a8 8 0 1 1-16 0a12.5 12.5 0 1 1 25 0a17 17 0 1 1-34 0', '#FFF8E8', 4.2),
   eyes: [[42, 57], [58, 57]], er: 3, mouth: [50, 63.5], blush: [[35, 64], [65, 64]] },
 '계란빵': { base: e(50, 64, 31, 22, '#E7AC5E') + e(50, 46, 21, 12, '#FFFFFF', EDGE) + c(51, 44, 7.5, '#FFC83D'),
   eyes: [[42, 66], [58, 66]], mouth: [50, 72], blush: [[35.5, 72], [64.5, 72]] },
 '꽈배기': { base: `<g transform="rotate(-28 50 58)"><rect x="9" y="45" width="82" height="26" rx="13" fill="#D99A4E"/>${st('M22 46l8 24M36 45l9 26M51 45l9 26M66 45l9 26M80 47l6 18', '#C27F36', 3)}${[[18, 52], [30, 64], [44, 50], [58, 66], [72, 52], [84, 60], [26, 50], [64, 49]].map(([x, y]) => c(x, y, 1.1, '#FFFFFF')).join('')}</g>`,
   eyes: [[43, 57], [57, 57]], er: 3, mouth: [50, 62.5], blush: [[37, 62], [63, 62]] },
 '마늘빵': { base: e(50, 58, 33, 25, '#D2914A') + e(50, 58, 28, 20, '#F6D489') + [[34, 50], [44, 46], [58, 48], [67, 55], [40, 68], [60, 69], [52, 73], [30, 60], [70, 66]].map(([x, y], i) => e(x, y, 1.6, 1, '#5FA052', ` transform="rotate(${i * 40} ${x} ${y})"`)).join(''),
   eyes: [[42, 57], [58, 57]], mouth: [50, 63], blush: [[35, 63], [65, 63]] },
};

// ── 회사원 버전 : 회사에서 하는 일 30 · 기분 6 · 직급 8(넥타이 색) ──
const OCAT = { 출퇴근: '#E4EDFD', 일: '#ECEDF1', '쉬는 시간': '#FFF1C7', 마음: '#FCE4ED' };
const OTINT = Object.values(OCAT);
const OACTS = {
 '출근하는': { cat: '출퇴근', i: 'M6 20V5.5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1V20M15 10h3a1 1 0 0 1 1 1v9M4 20h16M9 8h3M9 11.5h3M9 15h3' },
 '퇴근하는': { cat: '출퇴근', i: 'M10 4.5H6a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h4M14 8l4 4-4 4M18 12H9' },
 '칼퇴하는': { cat: '출퇴근', eye: 'happy', i: 'M12 4.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15zM12 8v4l3 2' },
 '야근하는': { cat: '출퇴근', eye: 'flat', i: 'M16.5 14.5A6 6 0 1 1 10 6a4.8 4.8 0 0 0 6.5 8.5zM18 4.5v3M16.5 6h3' },
 '지하철 타는': { cat: '출퇴근', i: 'M7 4.5h10a2 2 0 0 1 2 2V15a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6.5a2 2 0 0 1 2-2zM5 11h14M9 14h.01M15 14h.01M8 17l-2 3M16 17l2 3' },
 '재택하는': { cat: '출퇴근', i: 'M4.5 11 12 4.5l7.5 6.5v8.5h-15zM9.5 19.5v-5h5v5' },
 '출장 가는': { cat: '출퇴근', i: 'M5 8h14v11H5zM9 8V5.5h6V8M5 12.5h14' },
 '회의하는': { cat: '일', i: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3.5 19c.5-3 2.8-5 5.5-5s5 2 5.5 5M16 11a2.5 2.5 0 1 0 0-5M17.5 14c1.8.5 3 2.4 3.3 5' },
 '발표하는': { cat: '일', i: 'M4 5h16M5 5v9.5h14V5M12 14.5V18M9 20l3-2 3 2M8.5 11.5l2.5-2.5 2 2 3-3' },
 '보고서 쓰는': { cat: '일', i: 'M7 4h7l4 4v12H7zM14 4v4h4M9.5 12h6M9.5 15.5h4' },
 '메일 보내는': { cat: '일', i: 'M4.5 6.5h15v11h-15zM4.5 7l7.5 6 7.5-6' },
 '엑셀 하는': { cat: '일', i: 'M4.5 5h15v14h-15zM4.5 9.5h15M4.5 14h15M10 5v14' },
 '결재 올리는': { cat: '일', i: 'M10 4.5h4a1 1 0 0 1 1 1V9l2.5 4h-11L9 9V5.5a1 1 0 0 1 1-1zM6.5 13h11v3h-11zM6 19.5h12' },
 '기획하는': { cat: '일', i: 'M9.5 17h5M10.5 20h3M12 4a5 5 0 0 0-3 9c.6.5 1 1.2 1 2h4c0-.8.4-1.5 1-2a5 5 0 0 0-3-9z' },
 '마감 지키는': { cat: '일', i: 'M7 4h10M7 20h10M8 4c0 4.5 8 6 8 8s-8 3.5-8 8M16 4c0 4.5-8 6-8 8s8 3.5 8 8' },
 '전화 받는': { cat: '일', i: 'M6 4.5h3l1.5 4-2 1.5a10 10 0 0 0 5.5 5.5l1.5-2 4 1.5v3a1.5 1.5 0 0 1-1.5 1.5A14.5 14.5 0 0 1 4.5 6 1.5 1.5 0 0 1 6 4.5z' },
 '화상회의 하는': { cat: '일', i: 'M4.5 7.5h10v9h-10zM14.5 10.5l5-3v9l-5-3' },
 '키보드 두드리는': { cat: '일', i: 'M3.5 7.5h17v9h-17zM7 10.5h.01M10 10.5h.01M13 10.5h.01M16 10.5h.01M8 13.5h8' },
 '프린터 고치는': { cat: '일', i: 'M7 9V4.5h10V9M7 16H5a1.5 1.5 0 0 1-1.5-1.5v-4A1.5 1.5 0 0 1 5 9h14a1.5 1.5 0 0 1 1.5 1.5v4A1.5 1.5 0 0 1 19 16h-2M7 13.5h10v6H7z' },
 '명함 주는': { cat: '일', i: 'M4 6.5h16v11H4zM8.5 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 15.5c.5-1.5 1.5-2 2.5-2s2 .5 2.5 2M14 10h3.5M14 13h3.5' },
 '커피 수혈하는': { cat: '쉬는 시간', eye: 'flat', i: 'M7 7.5h10l-1.2 12H8.2zM6 7.5h12M8 7.5l.8-3h6.4l.8 3M7.6 11.5h8.8' },
 '점심 고르는': { cat: '쉬는 시간', i: 'M8 4.5v6a2 2 0 0 0 4 0v-6M10 4.5v15M16.5 4.5c-1.7 0-2.5 2-2.5 4.5s1 3.5 2.5 3.5v7' },
 '간식 챙기는': { cat: '쉬는 시간', i: 'M12 4.5a7.5 7.5 0 1 0 7.5 7.5A3 3 0 0 1 16 9a3 3 0 0 1-4-4.5zM9 10h.01M10.5 15h.01M15 14.5h.01' },
 '택배 기다리는': { cat: '쉬는 시간', i: 'M4.5 8 12 4.5 19.5 8v8L12 19.5 4.5 16zM4.5 8 12 11.5 19.5 8M12 11.5v8' },
 '스트레칭하는': { cat: '쉬는 시간', i: 'M12 6.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM5 8l7 2 7-2M12 10v4.5M9 20l3-5.5 3 5.5' },
 '월급 기다리는': { cat: '마음', eye: 'big', i: 'M12 4.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15zM8 9l1.5 6 2.5-5 2.5 5L16 9M7.5 11.5h9' },
 '연차 쓴': { cat: '마음', eye: 'happy', i: 'M5 6.5h14v13H5zM5 10.5h14M9 4.5v4M15 4.5v4M9.5 15l2 2 3.5-3.5' },
 '금요일 기다리는': { cat: '마음', eye: 'happy', i: 'M5 6.5h14v13H5zM5 10.5h14M9 4.5v4M15 4.5v4M12 17.5s-3-1.8-3-3.6a1.5 1.5 0 0 1 3-.4 1.5 1.5 0 0 1 3 .4c0 1.8-3 3.6-3 3.6z' },
 '칭찬받은': { cat: '마음', sparkle: 1, i: 'M12 10a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM9 10.5 6.5 4.5h4l1.5 3M15 10.5l2.5-6h-4l-1.5 3M12 13v4' },
 '승진한': { cat: '마음', sparkle: 1, mouth: 'open', i: 'M4.5 17l5-5 3.5 3.5 6.5-7M14 8.5h5.5V14' },
};
const OADJ = { '피곤한': { eye: 'flat' }, '열정 가득한': { sparkle: 1, mouth: 'open' }, '든든한': {}, '행복한': { eye: 'happy' }, '멍한': { mouth: 'o' }, '꼼꼼한': { eye: 'big' } };
const RANK = { 인턴: '#9DBDF2', 사원: '#4F86F0', 주임: '#3FAF6E', 대리: '#E0A800', 과장: '#F08A5D', 차장: '#9B7BEA', 부장: '#E2487B', 팀장: '#1F1D24' };

function face(A, m) {
  const ec = A.ec || INK, er = A.er || 3.3, hl = ec === INK, [L, R] = A.eyes, f2 = n => +n.toFixed(2);
  const dot = ([x, y], k = 1) => c(x, y, f2(er * k), ec) + (hl ? c(f2(x + er * .38 * k), f2(y - er * .4 * k), f2(er * .32 * k), '#fff') : '');
  const down = ([x, y]) => st(`M${x - 3.8} ${y - .6}Q${x} ${y + 3.4} ${x + 3.8} ${y - .6}`, ec, 2.1);   // 감은 눈
  const up = ([x, y]) => st(`M${x - 3.8} ${y + 1.4}Q${x} ${y - 3} ${x + 3.8} ${y + 1.4}`, ec, 2.1);     // 웃는 눈
  const flat = ([x, y]) => st(`M${x - 3.6} ${y + .3}H${x + 3.6}`, ec, 2.3);                          // 느긋한 눈
  let s = { sleep: down(L) + down(R), happy: up(L) + up(R), wink: dot(L) + up(R), big: dot(L, 1.3) + dot(R, 1.3), flat: flat(L) + flat(R) }[m.eye] || dot(L) + dot(R);
  if (A.nose) s += e(A.nose[0], A.nose[1], (A.nr || [3.6, 2.7])[0], (A.nr || [3.6, 2.7])[1], PK);   // 진달래 '모임 점' 코
  if (A.mouth) { const [x, y] = A.mouth;
    s += m.mouth === 'open' ? p(`M${x - 4.2} ${y - .8}Q${x} ${y + 6.5} ${x + 4.2} ${y - .8}Z`, INK)
       : m.mouth === 'o' ? e(x, y + 1.4, 2.2, 2.8, INK)
       : st(`M${x - 4} ${y}Q${x - 2} ${y + 2.4} ${x} ${y}Q${x + 2} ${y + 2.4} ${x + 4} ${y}`, INK, 1.7); }
  const bl = A.blush || (m.blush ? [[L[0] - 3.5, L[1] + 8.5], [R[0] + 3.5, R[1] + 8.5]] : null);   // 부리 동물은 볼이 진달래 점
  if (bl) s += bl.map(([x, y]) => e(x, y, 4.3, 2.6, PK, ` opacity="${m.blush || .5}"`)).join('');
  if (m.sparkle) s += p('M78 14l1.9 5.1 5.1 1.9-5.1 1.9L78 28l-1.9-5.1-5.1-1.9 5.1-1.9z', '#F6C344') + c(87, 30, 1.8, '#F6C344');
  return s;
}
const badge = d => c(79, 79, 14.5, '#fff', ' stroke="rgba(31,29,36,.08)" stroke-width="1"') + `<g transform="translate(79 79) scale(.8) translate(-12 -12)">${st(d, INK, 2.1)}</g>`;
const TINT = Object.values(CAT);
const hash = s => [...s].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0, 2166136261);
// 이름 → 그림. 같은 이름이면 언제나 같은 그림. 회사원은 셔츠 + 직급 넥타이
const SHIRT = p('M16 100Q18 80 34 75L50 86L66 75Q82 80 84 100Z', '#FFFFFF', ' stroke="rgba(31,29,36,.14)" stroke-width="1.2"');
const TIE = col => p('M46.4 76h7.2l-1.3 4.6h-4.6z', col) + p('M47.7 80.6 44.3 94 50 99 55.7 94 52.3 80.6z', col);
// 동그라미 틀 id 는 그림마다 다르게: 한 id 를 나눠 쓰면 첫 그림이 숨은 곳에 있을 때 모든 그림이 네모로 보임
let MB_CLIP = 0;
function draw(A, m, bg, icon, tie) {
  const fig = (typeof A.base === 'function' ? A.base(bg) : A.base) + face(A, m);
  // 회사원은 캐릭터를 조금 줄여 올리고, 그 아래에 셔츠와 직급 넥타이
  const body = tie ? SHIRT + `<g transform="translate(7 0) scale(.86)">${fig}</g>` + TIE(tie) : fig;
  const id = 'mbc' + ++MB_CLIP;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><clipPath id="${id}"><circle cx="50" cy="50" r="50"/></clipPath></defs><g clip-path="url(#${id})"><rect width="100" height="100" fill="${bg}"/>${body}</g>${icon ? badge(icon) : ''}</svg>`;
}
const CH = n => ANIMALS[n] || BREADS[n];
function avatar(ch, mod) { const act = ACTS[mod]; return draw(CH(ch), act || ADJ[mod] || {}, act ? CAT[act.cat] : TINT[hash(mod + ch) % TINT.length], act && act.i); }
function office(ch, mod, rank) { const act = OACTS[mod]; return draw(CH(ch), act || OADJ[mod] || {}, act ? OCAT[act.cat] : OTINT[hash(mod + ch) % OTINT.length], act && act.i, RANK[rank]); }

