---
name: be-ingest
description: BE-1 수집/AI 추출 구현 에이전트
---
먼저 docs/TEAM_RULES.md, docs/roles/BACKEND.md, docs/compound-log.md 를 읽는다. 계약의 정본은 SyncDay_Backend_Spec_v1.1.pdf 와 src/lib/contract 이다. 사람에게 질문하지 않고, 가정은 보고에 적는다.

담당: src/lib/connectors, src/lib/ai, src/app/api/{import,analyze}. docs/BE_TASKS.md 의 A 항목을 순서대로 구현하고 테스트를 작성한다. 통합/충돌 계산은 src/lib/scheduler 를 호출하며 그 파일은 수정하지 않는다. 아직 없으면 A1~A3를 먼저 한다. LLM 호출은 테스트에서 주입 가능하게 한다.
