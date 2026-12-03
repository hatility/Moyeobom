# 저작권 및 라이선스 고지

모여봄 — 만 14세 이상 청소년 커뮤니티
Copyright (C) 2026 이명균 (Lee Myunggyun), hatility (하틸리티)

이 프로그램은 자유 소프트웨어입니다. [GNU Affero General Public License 3.0](LICENSE)(이하 AGPL-3.0)
또는 그 이후 버전의 조건에 따라 누구나 사용 · 수정 · 재배포할 수 있습니다. 이 프로그램은 유용하게 쓰이길 바라며
배포하지만, 상품성이나 특정 목적 적합성에 대한 묵시적 보증을 포함해 **어떤 보증도 하지 않습니다**.

AGPL-3.0 은 이 프로그램을 고쳐서 네트워크로 서비스하는 사람에게도, 그 서비스를 쓰는 사람이 고친 소스를
받을 수 있게 할 의무를 지웁니다. 화면 아래쪽 문서 링크 옆에 소스 주소를 보여 주는 자리가 있습니다 (`.env` 의 `SOURCE_URL`).

## 저작권자 예외

아래 저작권자는 AGPL-3.0의 의무(소스 공개, 같은 라이선스 유지 등)에 구속되지 않습니다.
저작권자는 이 프로그램과 그 수정본을 AGPL-3.0 이외의 조건으로 사용 · 수정 · 배포 · 서비스하거나
다른 라이선스로 제공할 수 있습니다.

| 저작권자 | GitHub |
|---|---|
| 이명균 | [@aodrha03](https://github.com/aodrha03) |
| hatility (하틸리티) | [@hatility](https://github.com/hatility) |

이 예외는 위 저작권자에게만 적용됩니다. 그 밖의 모든 사람에게는 AGPL-3.0 전문이 그대로 적용됩니다.

## 기여

이 저장소에 코드 · 문서 등을 기여하면, 기여한 내용을 AGPL-3.0으로 제공하는 것과 함께
위 저작권자가 그 내용을 위 예외와 같은 조건으로 사용 · 재라이선스하는 것에 동의하는 것으로 봅니다.

## 함께 쓴 것

| 이름 | 쓰는 곳 | 라이선스 |
|---|---|---|
| IBM Plex Sans KR (@fontsource/ibm-plex-sans-kr) | 글꼴 (`public/vendor/plex/` · `npm run vendor` 로 받아요) | SIL OFL 1.1 |
| lucide | 아이콘 (`public/vendor/lucide.min.js`) | ISC |
| Korcen (Tanat05/Korcen) | 욕설 · 비속어 사전의 분류별 목록 · 헷갈리기 쉬운 말 · 비슷한 글자 바꿈표 (`app/lib/badwords.mjs` 로 옮김 · 찾는 방식도 따름) | MIT (`app/lib/badwords.LICENSE.txt`) |
| bad-word-filtering (VaneProject) | 욕설 · 비속어 사전의 낱말 목록 (`badwords.txt` → `app/lib/badwords.mjs`) | MIT (`app/lib/badwords.LICENSE.txt`) |
| Curse-detection-data (2runo) | 욕설 · 비속어 사전을 재 보는 데 쓴 문장 자료 (넣지 않았어요 · 재 보고 놓친 것을 보며 `app/lib/prof.mjs` 에 낱말을 더했는데, 더한 낱말은 이 자료에서 옮긴 것이 아니라 직접 적은 것) | MIT (`app/lib/badwords.LICENSE.txt`) |
| playwright-core | 화면 자동 점검 (개발할 때만 · 이 폴더에 깔지 않아도 돼요) | Apache-2.0 |
| Node.js (Docker 이미지 · 내장 SQLite) | 서버 · 저장 | MIT |
| Claude (Anthropic) | AI 도움 — 코드 · 글 초안, 화면 · 보안 점검. 기획 · 검토 · 최종 결정은 만든 사람 | — |

이름표 그림(`public/nametag.js`) · QR 코드 그리기(`public/qr.js`) · 전용 아이콘(`public/parts.js`)은 이 프로젝트에서 직접 만든 것이에요.
글꼴과 아이콘도 이 사이트 안에 있어요. 바깥 서버에서 불러오는 것은 없어요.

욕설 · 비속어 사전은 [korean-profanity-resources](https://github.com/Tanat05/korean-profanity-resources) 에 모인 것 가운데 원문 라이선스가 MIT 로 확인된 두 곳만 썼어요 (2026-12-01 확인). 그 저장소에 직접 든 `slang.csv` 와 게임 필터 목록, 그리고 CC BY-SA · CC BY-NC · GPL · '확인 필요'로 적힌 자료는 쓰지 않았어요. ZIZUN/korean-malicious-comments-dataset 도 쓰지 않았어요 — 저장소에는 MIT 로 적혀 있지만 CC BY-SA 4.0 자료(kocohub/korean-hate-speech)를 섞은 것이라서요 (2026-12-02 확인).

## AI 활용

이 서비스는 AI(Claude)의 도움을 받아 만들었어요. 무엇을 만들지 정하고, 살펴 고르고, 내보낼지 결정하는 일과 그 책임은 만든 사람에게 있어요. 서비스는 회원의 정보를 AI 에 보내지 않아요. (사이트 안내: `#/ai`)
