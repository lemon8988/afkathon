# BE 작업 목록 (위에서부터, P0)
verify 가 통과시킨 항목만 [x] 로 바꾼다. [~] 는 구현했지만 미검증.

## BE-2 통합/충돌/조율
- [x] B1 detectConflicts: overlap, buffer, potential, 권장 유지, 정렬 (T05~T09, T12)
- [x] B2 recommendSlots: 3일, 09~22시, 15분, 최대 3개 (T11, T16, fixture 후보 순서)
- [x] B3 mergeEvents: 병합 조건, 변경/취소, 근거 보존 (T02~T04)
- [x] B4 applySuggestion, resolveConflict: 재검증, 409 (T10, T13, T15)
- [x] B5 /api/recompute, /api/apply, /api/resolve + 입력 검증, 오류 계약

## BE-1 수집/추출
- [x] A1 카카오 PC TXT 파서, Gmail/Slack 텍스트 변환. text 없는 Gmail/Slack import 는 가상 테스트 계정 데이터 반환 (conversationId=<source>-test)
- [x] A2 /api/import
- [x] A3 LLM 구조화 추출 + quote 부분 문자열 확인 + 25초 제한(504). 실제 LLM 으로 fixture 확인 완료
- [x] A4 /api/analyze: 추출 → mergeEvents → 충돌/추천 (가짜 추출기로 T01 확인)

## 마무리
- [x] C1 fixture 전체 흐름: analyze → apply → 20:15~21:45, 충돌 0 (가짜 추출기)
- [x] C2 .env.example, README 실행 방법
- [x] C3 보안: 로그에 원문/키 없음(서버 실행 확인), 요청 1MB/필드 길이 제한, 메시지 속 지시문은 데이터로 취급

## 다음 (사람 확인 후)
- [x] D1 실제 키로 npm run test:llm 통과, 실제 API 로 심사 3단계 E2E 통과 (6.8초)
- [ ] D2 FE 와 첫 연결, 배포 URL 에서 3단계 확인
- [ ] D3 실제 Gmail/Slack 자동 조회 (승인된 테스트 계정이 있을 때만). 지금은 가상 테스트 데이터
