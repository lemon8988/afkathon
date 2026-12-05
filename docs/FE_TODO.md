# FE/데이터 남은 할 일 (2026-12-05 정리)

기준 문서: `docs/TEAM_RULES.md`, `docs/FE_TASKS.md`, `docs/handoff/FE.md`, `SyncDay_*_Spec_v1.1.pdf`.
최우선 목표: 배포 URL에서 심사 로봇 3단계 통과.

## 현재 상태
- F1~F9 완료 (`fe/frontend` 브랜치, PR #1, 병합 전).
- 로컬 `main`은 `origin/main`보다 11커밋 뒤처져 있다. 작업 전에 브랜치를 최신으로 맞춘다.
- BE: `src/app/api/*` 라우트가 아직 없거나 진행 중이다. `docs/BE_TASKS.md` 항목이 모두 미완료다.
- FE 남은 작업은 모두 BE `/api/*`에 막혀 있다: F10, F11, F12.

## 할 일 (순서대로)

### 1. 브랜치 동기화
- [ ] `git fetch` 후 `git switch fe/frontend`, `origin/fe/frontend`와 맞춘다.
- [ ] `origin/main`(BE 진행분)을 확인하고, 충돌 여부를 본다. 병합은 사람 개입 구간에 한다.

### 2. BE 연결 대기 중 할 수 있는 일
- [ ] mock 모드로 로봇 3단계 회귀 확인: `NEXT_PUBLIC_USE_MOCK=1 npm run dev`, `npx playwright test`.
- [ ] handoff의 합의 요청 정리: tsconfig `"types": ["node"]`, `AGENTS.md` 자동 추가 블록 커밋 여부.
- [ ] 데이터: `tools/kakao-export` 실제 방 실행. `config.json`에 방 이름 → `--dry-run` → 1회 실행. `Ctrl+S` 저장 창 동작 확인.
- [ ] 데이터: 예시 입력(카카오 TXT, Gmail, Slack 텍스트)이 fixture와 같은 결과(일정 3개, 충돌 1개)를 내는지 BE와 함께 확인.

### 3. F10 — 실제 BE 연결 후 E2E
- [ ] BE `/api/import|analyze|recompute|apply|resolve` 머지 후 로컬에서 mock 없이 `npm run dev`.
- [ ] `E2E_BASE_URL=http://localhost:3000 npx playwright test` 통과 확인.
- [ ] 오류 계약 `{"error":{"code","message"}}`, 409 STALE_* 복구, 504 timeout 표시 확인.

### 4. F11 — 배포 (Vercel)
아래 "배포 방법" 절차대로 진행한다.

### 5. F12 — Gmail/Slack 실제 조회
- [ ] BE 동기화 API와 키가 준비된 뒤 SourcePanel 동기화 버튼을 실제 응답으로 확인. 범위 밖이면 보류로 기록.

### 6. 마무리 (140분 전)
- [ ] `npm run typecheck`, `npm test`, `npm run build` 실행 결과를 `docs/handoff/FE.md`에 기록.
- [ ] `docs/FE_TASKS.md` 상태 갱신 (F10~F12).
- [ ] 제출 버전 고정 후에는 P0 버그만 수정.

## 배포 방법 (Vercel)

Next.js App Router + API 라우트 구조라 Vercel이 가장 단순하다. 프런트와 `/api/*`가 한 프로젝트로 같이 배포된다. 별도 서버, DB 없음.

### 사전 조건
- BE `/api/*` 라우트가 `main`에 병합되어 있다 (없으면 배포해도 분석 단계에서 오류 배너).
- `fe/frontend`, `be/backend` 모두 `main`에 병합 (사람 개입 구간).
- 로컬에서 `npm run build` 통과.

### 방법 A: Vercel 대시보드 (권장)
1. vercel.com 로그인 → Add New → Project → GitHub 저장소 Import.
2. Framework: Next.js (자동 감지). Root Directory: 저장소 루트(`package.json` 위치). 빌드 명령은 기본값(`next build`).
3. Environment Variables (Production):
   - `ANTHROPIC_API_KEY` = 실제 키. 이 값은 서버 전용이다. `NEXT_PUBLIC_` 접두어를 붙이지 않는다.
   - `NEXT_PUBLIC_USE_MOCK`는 넣지 않는다. 공개 배포에서 mock 금지 (TEAM_RULES). production 빌드에서는 코드상으로도 꺼진다.
   - Gmail/Slack 키가 필요하면 BE가 정한 변수명으로 추가.
4. Production Branch = `main`. Deploy.
5. 배포 후 `main`에 push할 때마다 자동 재배포. 다른 브랜치는 Preview URL이 생긴다.

### 방법 B: CLI
```bash
npm i -g vercel
vercel login
vercel link                              # 프로젝트 연결
vercel env add ANTHROPIC_API_KEY production
vercel --prod                            # 프로덕션 배포, URL 출력
```

### 주의
- LLM 분석은 30초 제한(504) 계약이 있다. Vercel 함수 기본 실행 시간이 이보다 짧으면 타임아웃이 난다. 분석 라우트에 `export const maxDuration = 60;`를 넣을지 BE와 합의한다.
- 키는 Vercel 환경변수에만 둔다. `.env*` 커밋 금지, 로그에 원문/키 출력 금지.
- Hobby 플랜 Deployment Protection이 켜져 있으면 심사 로봇이 로그인 화면에 막힌다. Production URL은 공개로 둔다.

### 배포 검증 (F11 완료 조건)
- [ ] `E2E_BASE_URL=<배포 URL> npx playwright test` 통과 (route mock 없이 실제 API).
- [ ] 브라우저에서 직접 로봇 3단계:
  1. "예시 데이터로 체험하기" 클릭
  2. "통합 일정 분석하기" 클릭 → 일정 3개, 충돌 1개
  3. 고객사 미팅 유지 → 저녁 첫 추천 적용 → 20:15~21:45, 충돌 0, 변경안 표시
- [ ] 390px, 1280px 화면 확인.
- [ ] 배포 URL을 `docs/handoff/FE.md`와 README에 기록.

## 시간 기준 (TEAM_RULES)
60분 모듈 독립 실행 → 120분 배포 URL에서 3단계 작동 → 140분 제출 버전 고정.
