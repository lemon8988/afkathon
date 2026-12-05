# SyncDay
## 실행
`npm install` → `.env.example` 을 `.env.local` 로 복사해 키 입력 → `npm run dev`
## 확인
`npm run typecheck` / `npm test` / `npm run build` / 실제 LLM 확인: `npm run test:llm`

## 협업
docs/TEAM_RULES.md 참고. FE 시작 방법은 docs/roles/FRONTEND.md.
## BE 무인 실행
`claude` 실행 후 `/afk 40`. 중단은 `node .claude/hooks/autopilot.mjs off`.
