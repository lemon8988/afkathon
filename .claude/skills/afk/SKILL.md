---
name: afk
description: 사람이 자리를 비우는 무인 개발 구간을 시작한다. 사용자가 /afk, 자율 실행, 무인 구간 시작을 말할 때 사용. 인자는 분(기본 40).
---
1. 현재 브랜치가 be/backend 인지 확인한다. 아니면 `git switch be/backend` (없으면 -c).
2. `node .claude/hooks/autopilot.mjs start <분>` 실행.
3. be-harness 워크플로우를 실행한다.
4. 워크플로우가 끝났는데 docs/BE_TASKS.md 에 미완료가 있고 시간이 남았으면 다시 실행한다. 워크플로우를 쓸 수 없으면 be-* 에이전트를 같은 순서로 직접 호출한다.
5. 사람에게 질문하지 않는다. docs/TEAM_RULES.md 의 자율 실행 구간 규칙을 따른다.
6. 끝나면 docs/handoff/BE.md 를 갱신하고 `node .claude/hooks/autopilot.mjs off` 실행.
