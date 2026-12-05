# BE 인수인계 (2026-12-05, be/backend)

## 변경 파일
- src/lib/scheduler/: time, conflicts(detectConflicts), slots(recommendSlots), merge(mergeEvents), compute(compute/applySuggestion/resolveConflict)
- src/lib/connectors/: parse(카카오/Gmail/Slack), import
- src/lib/ai/: extract(Claude 구조화 출력), analyze(추출→통합→계산, 25초 제한)
- src/lib/server/: errors, http(공통 POST 처리), schemas(zod 입력 검증)
- src/app/api/{import,analyze,recompute,apply,resolve}/route.ts
- tests/, src/**/*.test.ts

## 실행 명령
- `npm test` (48개), `npm run typecheck`, `npm run build` → 모두 통과
- `npm run test:llm` → .env.local 에 ANTHROPIC_API_KEY 가 있을 때 실제 LLM 확인
- 서버 실행 후 5개 API 직접 호출 확인 (import/recompute/apply/resolve 200, 키 없는 analyze 502, 잘못된 입력 400)

## 테스트 통과/실패
- 통과: T01(가짜 추출기), T02~T13, T15~T17, fixture 후보 순서, 오류 계약
- 미검증: 실제 LLM 추출 품질 (키 없음). T14, T18 은 FE 담당

## 남은 문제
- 실제 LLM 이 fixture 에서 3개 일정/충돌 1을 내는지 미확인. 심사 3단계가 이것에 달려 있다.
- Gmail/Slack 실제 연동 없음: text 없이 호출하면 가상 테스트 계정 메시지(공통 fixture)를 돌려준다. conversationId 가 `gmail-test`/`slack-test`.
- LLM 전송 전 민감정보 마스킹 없음 (quote 부분 문자열 검증과 충돌). FE 의 전송 전 동의/미리보기에 의존.

## 가정
- Event.id = `<최초 근거 messageId>:<메시지 내 순번>` (예: gmail-1:0). fixture 의 e-work 등은 예시 ID.
- Message.id = `<source>-<순번>`. Gmail/Slack 은 빈 줄 또는 `---` 로 나뉜 블록 하나가 메시지 하나, 첫 줄 `(YYYY-MM-DD HH:MM +09:00)` 이 작성 시각.
- 예상 못 한 서버 오류는 502 ANALYSIS_FAILED 로 응답 (계약에 500 코드가 없음).
- 시작만 바뀌고 종료가 없는 변경은 종료를 null 로 두어 needs_review (종료 임의 확정 금지).
- potential 충돌로 resolve 요청 → 400 INVALID_INPUT. 없는 충돌/잘못된 keepEventId → 409 STALE_CONFLICT.
- 기본 여유 시간이 10분 미만이면 warnings 에 안내 추가.
- LLM 모델 claude-opus-5-5, effort low (30초 목표 때문).

## 계약 변경 요청
- 없음
