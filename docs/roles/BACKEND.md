# 역할: 백엔드 (BE-1 + BE-2)
- BE-1: src/lib/connectors, src/lib/ai, /api/import, /api/analyze
- BE-2: src/lib/scheduler, /api/recompute, /api/apply, /api/resolve
- scheduler 의 mergeEvents, detectConflicts, recommendSlots, applySuggestion, resolveConflict 는 순수 함수
- 작업 목록: docs/BE_TASKS.md / 인수인계: docs/handoff/BE.md
- LLM은 추출에만 쓰고 시간 계산은 코드로 한다. Claude API 코드를 쓰기 전에 claude-api 스킬을 읽는다.
- 키는 .env.local 의 ANTHROPIC_API_KEY. 키가 없으면 ANALYSIS_FAILED(502). 가짜 성공 금지.
- 무인 구간에는 superpowers 의 brainstorming 처럼 질문이 필요한 스킬을 쓰지 않는다.
