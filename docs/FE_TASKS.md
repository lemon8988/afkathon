# FE 작업 목록

| # | 작업 | 상태 |
|---|---|---|
| F1 | API client (`src/lib/client/apiClient.ts`): 5개 API, 오류 계약, timeout, stale 응답 무시 | 완료 |
| F2 | 개발 전용 mock (`src/lib/client/mock.ts`, fixture 재생) | 완료 |
| F3 | SourcePanel: 소스별 textarea, TXT 읽기, 동기화, 동의/전송 미리보기, 예시 입력 | 완료 |
| F4 | ScheduleList / EventDetail: 날짜별 목록, 근거, 시간/상태/유연성/여유 수정 → recompute | 완료 |
| F5 | SettingsPanel: 기본 여유 시간, 소스 순위(버튼) → recompute | 완료 |
| F6 | ConflictCard / SuggestionPanel: 비교, 권장 강조, 유지 선택, 후보 적용, 제외 확인, 보류 | 완료 |
| F7 | 오류/로딩/빈 상태, 409 복구, 390px/1280px | 완료 |
| F8 | Playwright E2E (`e2e/robot.e2e.ts`): 로봇 3단계, T13, T14, T17, T18 | 완료 (fixture 응답) |
| F9 | 카카오 PC 자동 내보내기 (`tools/kakao-export`) | 완료 (실제 방 실행은 보류) |
| F10 | 실제 BE 연결 후 E2E 재실행 (`E2E_BASE_URL`) | 보류: BE `/api/*` 필요 |
| F11 | 배포 (Vercel) + 배포 URL에서 로봇 3단계 | 보류: 배포 인증, BE |
| F12 | Gmail/Slack 동기화 실제 조회 | 보류: BE + API 키 |
