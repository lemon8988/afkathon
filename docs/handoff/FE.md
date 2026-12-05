# FE 인수인계

브랜치 `fe/frontend`, PR #1 (main 대상, 병합 안 함).

## 변경 파일
- `src/lib/client/{apiClient,mock}.ts`, `apiClient.test.ts`
- `src/components/*` (Dashboard, SourcePanel, ScheduleList, EventDetail, SettingsPanel, ConflictCard, SuggestionPanel, format)
- `src/app/{page,layout}.tsx`, `src/app/globals.css`
- `e2e/robot.e2e.ts`, `playwright.config.ts`, devDependency `@playwright/test`
- `tools/kakao-export/*` (Python, 로컬 도구)
- `.gitignore`: Playwright 결과, kakao-export 설정/출력 추가

## 실행 명령과 결과 (15:47 기준)
| 명령 | 결과 |
|---|---|
| `npm test` | 8 passed |
| `npm run typecheck` | 통과 (새 clone은 `npm run build` 먼저: `next-env.d.ts` 생성) |
| `npm run build` | 통과 |
| `npx playwright test` | 7 passed (로컬, `/api/*`는 fixture로 응답) |
| `python -m unittest discover -s tools/kakao-export` | 9 passed |

## 실행 방법
- 개발(mock): `NEXT_PUBLIC_USE_MOCK=1 npm run dev`. production 빌드에서는 mock이 켜지지 않는다.
- 실제 서버 E2E: `E2E_BASE_URL=<배포 URL> npx playwright test` (route mock 없이 실제 API 호출)

## 가정
- 버튼 문구는 로봇 단계와 정확히 일치: `예시 데이터로 체험하기`, `통합 일정 분석하기`, `${title} 유지`, 후보 `적용`
- 예시 모드는 `fixtureSettings.now`, 직접 입력 분석은 현재 KST 시각을 `settings.now`로 보낸다.
- 409 STALE_* 이면 기존 결과를 유지하고 recompute 후 안내한다.
- 사용자 동의 체크는 직접 입력한 경우에만 요구한다 (예시 데이터는 가상 데이터).
- 화면을 `메시지 입력` / `일정 확인` 탭으로 나눴다. 분석 성공 시 일정 확인으로 이동한다.
- 마지막 Result·Settings는 브라우저 localStorage(`syncday:last`)에 저장해 입력 없이도 캘린더를 연다. "저장된 결과 지우기"로 삭제. 서버 저장은 없다.
- 일정 확인은 주간 캘린더. 날짜/일정 클릭 시 그날 목록과 수정 폼. 카테고리 필터는 계약의 `Event.category`(work/personal/unknown)를 쓴다.
- 일정 수정 폼에서 `category`도 바꿀 수 있다 (recompute로 전달, 판정은 BE).

## 남은 문제 / BE 요청
- `/api/import|analyze|recompute|apply|resolve` 라우트가 아직 없어 mock 없이 실행하면 분석 시 오류 배너가 뜬다.
- `next dev`가 `AGENTS.md`에 자동 추가하는 Next.js 안내 블록은 `fe/agy-fixes`에 커밋했다 (트리 정리 목적).
- tsconfig에 `"types": ["node"]`를 넣으면 새 clone에서도 typecheck가 바로 통과한다 (설정 파일이라 합의 필요).

## BE 요청 (agy 점검 16:56, BE 소유 파일이라 FE는 수정하지 않음)
- [major] `src/lib/ai/extract.ts`/`merge.ts`: LLM이 `end <= start`를 주면 이후 recompute/apply/resolve가 400. `end = null`로 정규화해 needs_review 처리 요청
- [major] `src/lib/connectors/parse.ts:48`: `Z`(UTC) 헤더를 시각 변환 없이 `+09:00`으로 바꿔 9시간 오차
- [major] `src/lib/scheduler/merge.ts:45,72`: 시간순 재정렬 뒤 `m.ref`가 아직 처리 안 된 언급을 가리키면 변경/취소 누락
- [minor] `parse.ts:23-25,49`: `25:99` 같은 시각을 그대로 ISO로 만들어 analyze 전체가 400. 무효하면 `null`로

## 보류 (API 키/인증 필요)
- Gmail/Slack 동기화 실제 조회, LLM 분석 실제 호출, Vercel 배포
- kakao-export 실제 방 실행: `config.json`에 방 이름을 넣은 뒤 `--dry-run` → 1회 실행. `Ctrl+S` 저장 창 동작은 미확인

## 계약 변경 요청
- 없음
