// 모여봄 화면 부품 — 이어진 시안에서 가져온 전용 아이콘 · 이름표 그림 · 공감 스티커 · 이용 규칙 카드
// ── 모여봄 전용 선 아이콘 (선 하나 + 진달래 '모임 점') ──
const MBI = {
 house:'<path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z"/><circle class="d" cx="12" cy="10.6" r="1.6"/>',
 hash:'<rect x="4" y="4" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="2"/><circle class="d" cx="16.75" cy="16.75" r="3"/>',
 'book-open':'<path d="M4 7c2.5-1.5 5.5-1.5 8 0 2.5-1.5 5.5-1.5 8 0v11c-2.5-1.5-5.5-1.5-8 0-2.5-1.5-5.5-1.5-8 0z"/><path d="M12 7v11"/><circle class="d" cx="12" cy="3.8" r="1.5"/>',
 user:'<circle cx="12" cy="8.5" r="3.5"/><path d="M5 19.5c1.2-3.3 4-5 7-5s5.8 1.7 7 5"/><circle class="d" cx="18.5" cy="6" r="1.6"/>',
 search:'<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/><circle class="d" cx="11" cy="11" r="1.7"/>',
 bell:'<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/><circle class="d" cx="17.5" cy="5.5" r="2"/>',
 'message-circle':'<path d="M12 4.5a7.5 7.5 0 1 1-3.2 14.3L5 20l1.2-3.6A7.5 7.5 0 0 1 12 4.5z"/><circle class="d" cx="12" cy="12" r="1.5"/>',
 'arrow-left':'<path d="M15 5l-7 7 7 7"/>', x:'<path d="M6 6l12 12M18 6 6 18"/>',
 ellipsis:'<circle cx="6" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle class="d" cx="18" cy="12" r="1.6"/>',
 lock:'<rect x="5" y="10.5" width="14" height="9.5" rx="3"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/><circle class="d" cx="12" cy="15.2" r="1.5"/>',
 settings:'<path d="M5 7h14M5 17h14"/><circle cx="9" cy="7" r="2.3" fill="#fff"/><circle class="d" cx="15" cy="17" r="2.3"/>',
 'thumbs-up':'<path d="M12 19s-7-4.4-7-9.5A3.8 3.8 0 0 1 12 7a3.8 3.8 0 0 1 7 2.5C19 14.6 12 19 12 19z"/><circle class="d" cx="12" cy="11.5" r="1.4"/>',
 lightbulb:'<path d="M9.5 17h5M10.5 20h3"/><path d="M12 4a5 5 0 0 0-3 9c.6.5 1 1.2 1 2h4c0-.8.4-1.5 1-2a5 5 0 0 0-3-9z"/><circle class="d" cx="12" cy="9.3" r="1.4"/>',
 'heart-handshake':'<circle cx="9.5" cy="12" r="5"/><circle cx="14.5" cy="12" r="5"/><circle class="d" cx="12" cy="12" r="1.6"/>',
 eye:'<path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z"/><circle class="d" cx="12" cy="12" r="2.3"/>',
 check:'<path d="m5.5 12.5 4 4 9-9"/>', 'chevron-right':'<path d="m9 5 7 7-7 7"/>', 'chevron-left':'<path d="m15 5-7 7 7 7"/>', plus:'<path d="M12 6v12M6 12h12"/>'
};
const SVG = b => `<svg class="lc mbi" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${b}</svg>`;
const ic = n => `<i data-lucide="${n}" class="lc"></i>`;
function icons() {
  document.querySelectorAll('i[data-lucide]').forEach(el => { const n = el.getAttribute('data-lucide'); if (MBI[n]) el.outerHTML = SVG(MBI[n]); });
  if (window.lucide) lucide.createIcons({ attrs: { 'stroke-width': 1.8 } });
}
// 이름표 그림 (모여봄 이름표.js 의 avatar). 손님은 회색 + 점선
const AV = (a, m, px, guest) => `<span class="av${guest ? ' guest' : ''}" style="width:${px}px;height:${px}px">${avatar(a, m || '차분한')}</span>`;
const TCOL = { '#공부': '#4F86F0', '#게임': '#E0A800', '#그림': '#9B7BEA', '#음악': '#E2487B', '#운동': '#3FAF6E', '#고민': '#F08A5D' };
const TAG = t => `<span class="tag" style="--tc:${TCOL[t]}">${t}</span>`;
// 공감 스티커 5종: 동그란 바탕 + 선 아이콘(모임 점). 고르면 색이 꽉 차요
const STK = [
 { k: '공감', i: 'thumbs-up', c: '#E2487B', bg: '#FDECF2', say: '나도 그래' },
 { k: 'ㅋㅋ', t: 'ㅋㅋ', c: '#B07D00', bg: '#FFF3C7', say: '웃겨' },
 { k: '토닥', i: 'heart-handshake', c: '#2F9A5E', bg: '#E2F4E9', say: '힘내' },
 { k: '도움', i: 'lightbulb', c: '#3A6FD8', bg: '#E6EEFD', say: '도움 됐어' },
 { k: '궁금', i: 'eye', c: '#7B5BD6', bg: '#EFE9FC', say: '더 알려 줘' },
];
const SK = k => STK.find(s => s.k === k);
const SBUB = (s, on) => `<i class="sb${on ? ' on' : ''}" style="--c:${s.c};--bg2:${s.bg}">${s.i ? ic(s.i) : s.t}</i>`;
const STKI = k => { const s = SK(k); return `<span class="mc" style="--c:${s.c}">${s.i ? ic(s.i) : '<b style="font-size:12px">ㅋㅋ</b>'}</span>`; };
// 이용 규칙 쉬운 요약 카드 8장
const RC = [
 { t: '모여봄은 이런 곳', i: 'flag', c: '#E2487B', bg: '#FDECF2', p: '오늘의 질문에 한 줄, #주제에서 이야기, 에듀에서 배우기. 만 14세 이상이 동물 이름표로 만나요', ex: '글에는 이름표만 · 책 읽는 수달' },
 { t: '내 정보는 내가 지켜요', i: 'lock', c: '#3A6FD8', bg: '#E6EEFD', p: '이름, 학교와 반, 전화번호, 사는 곳, 얼굴 사진은 올리지 않아요. 친구의 정보도 마찬가지예요', ex: '올리기 전에 모여봄이 한 번 더 살펴봐요' },
 { t: '다정하게 말해요', i: 'heart-handshake', c: '#2F9A5E', bg: '#E2F4E9', p: '욕, 놀림, 따돌림, 누군가를 겨냥한 글은 안 돼요. 생각이 달라도 사람은 존중해요', ex: '글은 비판해도 사람은 공격하지 않기' },
 { t: '따로 만나자는 말은 조심', i: 'ban', c: '#C2306A', bg: '#FDE7EF', p: '메신저, 오픈채팅, 전화로 옮겨 이야기하자는 말은 안 돼요. 그런 말을 들으면 바로 신고해 주세요', ex: '모여봄에는 쪽지가 없어요' },
 { t: '남의 것은 출처를', i: 'book-open', c: '#B07D00', bg: '#FFF3C7', p: '책, 문제집, 유료 강의, 웹툰을 통째로 옮기지 않아요. 빼낸 시험 문제도 올리지 않아요', ex: '조금 가져올 땐 출처 적기' },
 { t: '힘들 땐 혼자 견디지 않아요', i: 'phone', c: '#7B5BD6', bg: '#EFE9FC', p: '1388 청소년 상담과 109 자살 예방 상담은 24시간 열려 있어요. 운영진에게만 말할 수도 있어요', ex: '1388 · 109 · 학교폭력 117 · 긴급 112' },
 { t: '이상하면 신고해요', i: 'siren', c: '#D9622B', bg: '#FDE9DF', p: '··· 메뉴에서 이유를 고르면 끝이에요. 누가 신고했는지는 알리지 않아요. 3명이 신고하면 먼저 숨겨져요', ex: '운영진이 24시간 안에 봐요' },
 { t: '규칙을 어기면', i: 'list-checks', c: '#4B5563', bg: '#E2E4EA', p: '숨김과 경고 → 1일 → 7일 → 30일 → 영구 순서로 막아요. 성적인 글, 만나자는 말, 자해 방법은 바로 영구예요', ex: '억울하면 다시 봐 달라고 할 수 있어요' },
];
const rcard = (r, k) => `<div class="rcard" style="--c:${r.c};--bg2:${r.bg}"><span class="no">${k + 1} / ${RC.length}</span><span class="ri">${ic(r.i)}</span><h3>${r.t}</h3><p>${r.p}</p><div class="ex">${r.ex}</div></div>`;
