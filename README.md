<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.svg" />
  <img src="docs/logo.svg" width="96" alt="모여봄 로고" />
</picture>

# 모여봄

**오늘 모여서, 같이 보는 곳.**

실명은 잠가 두고 동물 · 빵 이름표로 이야기하고, 같이 공부하는 청소년 커뮤니티예요.
동아리가 직접 띄워 운영하고, 누구나 로그인 없이 읽어요.

[![License: AGPL v3](https://img.shields.io/badge/license-AGPL--3.0-1F1D24)](LICENSE)
![Docker](https://img.shields.io/badge/docker-compose-E2487B)
![Node](https://img.shields.io/badge/node-24-3FAF6E)
![Runtime deps](https://img.shields.io/badge/runtime%20deps-0-4F86F0)
![Version](https://img.shields.io/badge/version-0.2.1-F6C344)

<img src="docs/screenshots/home-pc.png" width="820" alt="모여봄 첫 화면 (PC)" />

</div>

> [!NOTE]
> **지금은 0.2.1 개발판이에요.** 정식 서비스 전이라 운영 책임자 · 청소년 보호 담당 이름을 `.env` 에 채워야 가입이 열려요. 바뀐 것은 [CHANGELOG.md](CHANGELOG.md) 에 있어요.

## 이렇게 써요

| 1. 로그인 없이 읽어요 | 2. 이름표로 이야기해요 | 3. 같이 공부해요 |
|:---:|:---:|:---:|
| <img src="docs/screenshots/home-phone.png" width="220" alt="휴대폰 첫 화면" /> | <img src="docs/screenshots/post-phone.png" width="220" alt="휴대폰 이야기 화면" /> | <img src="docs/screenshots/study-phone.png" width="220" alt="휴대폰 공부방 화면" /> |
| 오늘의 질문 · 새 이야기 · 내 책상을<br/>첫 화면에서 한눈에 봐요 | 만 14세 이상이면 가입하고<br/>댓글 · 공감 스티커 · 투표를 해요 | 타이머 · D-day · 플래너<br/>공부 기록은 나만 봐요 |

## 무엇이 되나요

**이야기**
- 오늘의 질문(하루 한 줄 답) · #주제(공부 · 게임 · 그림 · 음악 · 운동 · 고민) · 말머리 · 투표 · 사진
- 공감 스티커 다섯 가지 — 인기 순위는 만들지 않아요
- 댓글 · 답글 · 도움 된 답 · 저장 · #주제 구독 · 찾기 · 한 장씩 넘겨 보기 · 초안함
- 손님 글(글 비밀번호로 고치기 · 고친 기록은 운영진만) · 지워 달라는 요청
- 운영진에게만 보내기: 다른 사람에게 안 보여요 · 답은 알림으로 한 번 (1:1 쪽지는 없어요)

**모임 · 공부방**
- 작은 모임 · 잠긴 모임 · 미성년자 제한 모임, 모임 일정 · 할 일 · 모임 공부방
- 공부 타이머와 같이 공부하기 방(좌석표 · 과목 막대 · 이름표 찾기 · 채팅은 켠 사람끼리)
- D-day · 플래너 · 과제 · 단어장 · 단어 시험 · 시간표 · 시험 기간 · 과목별 목표 · 통계 · 한 달 돌아보기
- 내가 여는 공부방(공개 · 초대 코드)
- 공부할 때 소리: 빗소리 · 파도 · 백색소음 · 갈색소음(사이트 안에서 만들어요) · 운영진이 고른 유튜브 공식 채널 라이브(누를 때만 불러와요 · PC 는 작은 창 · 휴대폰은 타이머 아래 한 칸)

**에듀**
- 가입 없이 누구나 읽는 강의실 · 한 장씩 넘기는 강의 · 확인 문제 · 오답 노트 · 집중 모드
- 강의 묶음 · 강의 질문 · 강의자 신청 (운영진이 인정한 강의자만 써요)
- 강의 쓰기 작업대: PC 는 차례 · 쓰기 · 휴대폰 미리 보기 세 칸, 태블릿은 쓰기와 미리 보기를 바꿔 가며 써요

**어디서나**
- PC(`/`)와 휴대폰 · 태블릿(`/m`) 화면을 따로 맞췄어요 · 어둡게 · 고대비 · 글자 크기
- 앱처럼 깔기 · 인터넷이 끊겨도 읽던 강의 · 쪽마다 다른 링크 미리보기

<div align="center">
<img src="docs/screenshots/room-pc.png" width="410" alt="같이 공부하기 방 (PC)" />
<img src="docs/screenshots/lesson-pc.png" width="410" alt="에듀 강의 읽기 (PC)" />
<img src="docs/screenshots/tablet.png" width="410" alt="태블릿 가로 화면" />
<img src="docs/screenshots/dark-pc.png" width="410" alt="어두운 화면 (PC)" />
<img src="docs/screenshots/sound-pc.png" width="410" alt="같이 공부하기 방의 소리 판 (PC)" />
</div>

## 운영실

| 대시보드 | 실시간 현황 |
|:---:|:---:|
| <img src="docs/screenshots/admin-pc.png" width="410" alt="운영실 대시보드" /> | <img src="docs/screenshots/admin-live-pc.png" width="410" alt="운영실 실시간 현황" /> |

- **대시보드**: 먼저 할 일 · 확인 기다림 · 지난 14일 흐름 · #주제와 시간대 · 새 회원 · 운영 기록
- **처리**: 신고(위험한 것부터 · 한꺼번에) · 다시 봐 달라는 요청 · 새 사진 · 모임 · 강의자 · 오늘의 질문 · 공지 · 시즌 · 특별 게시판
- **지키기**: 실시간 현황 · 위험 신호 · 비상 스위치(글쓰기 · 가입을 잠시 멈춤) · 욕설 · 비속어 사전
- **두 사람 확인**: 쉬게 하기 · 영구히 막기 · 실명 보기 · IP 보기는 요청한 사람이 아닌 다른 운영진 한 명이 확인해야 적용돼요
- **시스템**: 운영실 2단계 확인(OTP) · 수사기관 요청 기록 · 백업 · `.env` 설정 점검 · 유튜브 플리 켜고 끄기와 목록(운영 책임자)

## 청소년을 지키는 약속

| 약속 | 어떻게 |
|---|---|
| 만 14세 미만은 쓰지 않아요 | 가입과 손님 글은 만 14세부터예요. 읽기와 에듀는 누구나 해요 |
| 실명은 잠가 둬요 | 다른 회원에게는 이름표만 보여요. 운영진도 다른 운영진의 확인을 받아 30분만 보고, 본 기록이 남아요 |
| 연락처가 오가지 않아요 | 1:1 쪽지가 없어요. 전화번호 · 이메일 · SNS 아이디 · 바깥 대화방 링크 · 학교와 반은 올리기 전에 걸러요 |
| 공부 기록은 나만 봐요 | 공부 시간 · 하루 끝 한 줄은 운영진도 볼 수 없어요 |
| 힘들 때 길을 알려요 | 힘든 낱말이 보이면 막지 않고 1388 · 109 를 안내하고, 운영진은 숨기기보다 먼저 안부를 물어요 |
| 바깥으로 새지 않아요 | 이메일 · 전화번호를 받지 않아요. 광고 · 분석 도구 · 바깥 글꼴 서버를 부르지 않아요. 공부방 유튜브 플리를 직접 누를 때만 YouTube 를 불러요 |

자세한 내용과 한계는 사이트의 `/#/privacy` · `/#/youth` · `/#/rules` 에 있어요.

## 링크 미리보기

글 · 강의 · 모임 위의 나누기 단추는 `#` 없는 주소(`/post/12`)를 보내요. 카카오톡 · 디스코드에 붙이면 쪽마다 다른 그림과 제목이 떠요. 숨긴 글 · 잠긴 모임은 이름을 보여 주지 않아요.

<div align="center">
<img src="app/public/og/home.png" width="400" alt="첫 화면 미리보기 그림" />
<img src="app/public/og/post.png" width="400" alt="이야기 미리보기 그림" />
<img src="app/public/og/study.png" width="400" alt="공부방 미리보기 그림" />
<img src="app/public/og/room.png" width="400" alt="같이 공부하기 미리보기 그림" />
</div>

그림 11장은 [`app/public/og/`](app/public/og) 에 있어요. 화면이 많이 바뀌면 `app` 폴더에서 `node scripts/ui/og.mjs` 로 다시 만들어요.

## 바로 띄우기

Docker 만 있으면 돼요.

```bash
git clone https://github.com/hatility/Moyeobom.git
cd Moyeobom
cp .env.example .env            # 아래 '정식으로 운영하기 전에'를 채워 주세요
docker compose up -d --build    # → http://localhost:8084
```

| 주소 | 무엇 |
|---|---|
| http://localhost:8084 | PC 화면 (휴대폰 · 태블릿은 `/m` 으로 넘어가요) |
| http://localhost:8084/m | 휴대폰 · 태블릿 화면 |
| 나 → 운영실 | 운영 책임자 계정으로 로그인한 뒤 (처음 들어갈 때 OTP 앱을 연결해요) |
| http://localhost:8084/healthz | 건강 검사 |

**정식으로 운영하기 전에** `.env` 에서 꼭 정해 주세요.

1. `OWNER_LOGIN` · `OWNER_PASSWORD`: 운영 책임자 계정 (처음 켤 때 만들어져요)
2. `IP_KEY`: 실명 · IP · 백업을 잠그는 열쇠 (`openssl rand -hex 32`). **서버 밖에도 꼭 적어 두세요.** 잃으면 백업이 있어도 풀 수 없어요
3. `CLUB_NAME` · `OPERATOR_NAME` · `GUARDIAN_NAME` · `GUARDIAN_CONTACT`: 운영하는 곳 · 운영 책임자 · 청소년 보호 담당. 비어 있으면 가입이 닫힌 '시험 운영 중'이에요
4. 프록시(HTTPS) 뒤에 둘 때: `TRUST_PROXY=1` 과 `SITE_URL`(바깥 주소 · 링크 미리보기 그림 주소에 써요)
5. `SIGNUP_OPEN` 은 비워 두세요 (시험할 때만 1)

> [!WARNING]
> 회원 · 글 · 기록은 Docker 볼륨 `moyeobom_moyeobom-data` 에 있어요. `docker compose down -v` 처럼 볼륨까지 지우면 모두 사라져요.

### 백업 · 되살리기

서버가 하루 한 번 스스로 백업해서 `/data/backups` 에 14개까지 남겨요. 백업은 `BACKUP_KEY`(없으면 `IP_KEY`)로 AES-256-GCM 잠금을 하고, `BACKUP_COPY_DIR` 을 주면 다른 디스크에도 한 벌 둬요.

```bash
docker compose exec web node scripts/restore.mjs /data/backups/<백업.db.enc> /data/restored.db
# 되돌릴 때: 서버를 멈추고 → /data/moyeobom.db 를 풀어 둔 파일로 바꾸고 (-wal · -shm 은 지워요) → 다시 띄워요
```

### 안 열릴 때

`docker-compose.yml` 이 있는 맨 위 폴더에서 차례로 확인해요.

| 이럴 때 | 이렇게 |
|---|---|
| 빌드가 `additional privileges requested` 를 묻고 멈춰요 | `COMPOSE_BAKE=false docker compose up -d --build` |
| `docker compose ps` 에 `web` 이 없거나 `Restarting` · `Exited` 예요 | `docker compose logs --tail 50 web` 의 마지막 오류를 봐요 |
| 로그에 `http://localhost:8080` 이 보여요 | 컨테이너 안 주소예요. 브라우저는 `.env` 의 `PORT`(기본 8084)로 열어요 |
| 서버 안에서 `curl localhost:8084/healthz` 는 `ok` 인데 다른 컴퓨터에서 안 열려요 | 서버 방화벽에서 그 포트를 열어요 (Rocky · RHEL: `sudo firewall-cmd --permanent --add-port=8084/tcp && sudo firewall-cmd --reload`) |

## 설정 (`.env`)

| 이름 | 기본값 | 무엇 |
|---|---|---|
| `OWNER_LOGIN` · `OWNER_PASSWORD` | `owner` · (없음) | 운영 책임자 계정 |
| `IP_KEY` | (없음) | IP · 실명을 잠그는 열쇠 (백업 열쇠도 여기서 나눠요) |
| `CLUB_NAME` · `OPERATOR_NAME` · `GUARDIAN_NAME` · `GUARDIAN_CONTACT` | (없음) | 처리방침 · 안내에 들어가는 이름. 운영 책임자 · 보호 담당이 비면 가입이 닫혀요 |
| `COPYRIGHT_CONTACT` | (없음) | 강의 저작권 신고를 받는 곳 |
| `SIGNUP_OPEN` | (없음) | 시험할 때만 `1` — 이름이 비어도 가입을 열어요 |
| `TRUST_PROXY` | (없음) | 프록시 뒤에서 진짜 IP · https 를 받아요 |
| `SITE_URL` | (없음) | 바깥 주소. 링크 미리보기 그림 주소에 써요 |
| `PORT` | `8084` | 바깥 포트 |
| `BACKUP_KEEP` · `BACKUP_KEY` · `BACKUP_COPY_DIR` | `14` · (`IP_KEY` 에서) · (없음) | 백업 개수 · 잠그는 열쇠 · 다른 곳에 한 벌 |
| `STAFF_2FA` · `STAFF_2FA_RESET` | 켜짐 · (없음) | 운영실 OTP 2단계 확인 · 휴대폰을 잃었을 때 연결 지우기 |
| `TERMS_URL` · `PRIVACY_URL` | (없음) | 이용약관 · 처리방침을 밖에 둘 때. 비우면 사이트 안 예시본이 보여요 |
| `SOURCE_URL` | (없음) | 화면 아래 '소스 · AGPL-3.0' 링크 |

설명은 [`.env.example`](.env.example) 에 함께 있어요.

## 만든 방식

- 서버: Node 24 하나 (`app/server.mjs`) — `node:http` 와 내장 `node:sqlite`, 실행에 필요한 바깥 패키지 없음
- 화면: 빌드 없는 화면 (ES 모듈 · `app/public`), CSP `script-src 'self'` · 프레임은 youtube-nocookie 하나만, 글꼴 · 아이콘도 사이트 안에
- 컨테이너: 루트 아닌 사용자 · 읽기 전용 · 권한 모두 빼기 · 메모리 1GB
- 비밀번호는 scrypt, 실명 · IP 는 AES-GCM 으로 잠그고 셀 때는 되돌릴 수 없는 꼬리표(HMAC)로, 쓰기 요청은 '한 번만 표'로 두 번 올라가지 않게

```bash
cd app
npm install          # 글꼴 · 아이콘만 받아요 (개발용)
npm run vendor       # → public/vendor
npm run dev          # http://localhost:8084 (시험용 운영 책임자 · 가입 열림)
npm test             # 서버 시험 653개
npm run check:ui     # 브라우저 점검 15묶음 (playwright-core 가 필요해요)
```

### 사람이 많을 때

빈 자료로 따로 띄운 서버에 `scripts/load.mjs` 로 잰 값이에요 (2026-12-02 · 맥).

| | 1,000명 | 3,000명 | 5,000명 |
|---|---|---|---|
| 응답 95% | 8ms | 6ms | 12ms |
| 초당 요청 | 219 | 644 | 1,051 |
| 서버 CPU 평균 | 29% | 46% | 58% |

5,000명이 같은 순간에 열어도 5.8초 안에 모두 떴고, 서버 오류(500)는 0건이었어요.

## 라이선스

[AGPL-3.0-or-later](LICENSE). 고쳐서 서비스하면 고친 소스를 쓰는 사람이 받을 수 있게 해야 해요 (`SOURCE_URL`).
저작권자 예외와 함께 쓴 것들(IBM Plex Sans KR · Lucide · 욕설 사전 자료)은 [NOTICE.md](NOTICE.md) 에 있어요.

만든 사람: 이명균 ([@aodrha03](https://github.com/aodrha03)) · [hatility (하틸리티)](https://github.com/hatility)

이 서비스는 AI(Claude)의 도움을 받아 만들었어요. 무엇을 만들지 정하고 살펴 고르고 내보내는 일과 그 책임은 만든 사람에게 있어요.
