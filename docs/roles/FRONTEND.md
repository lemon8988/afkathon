# 역할: 프런트엔드 (FE-1 + FE-2)
- FE-1: SourcePanel, ScheduleList, EventDetail, Settings
- FE-2: ConflictCard, SuggestionPanel, apiClient, 페이지 연결, 배포, Playwright E2E
- 작업 목록: docs/FE_TASKS.md / 인수인계: docs/handoff/FE.md
- 개발 전용 mock은 src/lib/contract/fixture.ts 기반. 실제 API 연결 후 비활성화.

## 시작 방법
1. clone 후 `npm install`, `git switch -c fe/frontend`
2. CLAUDE.local.md 파일을 만들고 `@docs/roles/FRONTEND.md` 한 줄 작성
3. 자기 에이전트는 .claude/agents/fe-*.md 로 추가
