# BE 작업 목록 (위에서부터, P0)
verify 가 통과시킨 항목만 [x] 로 바꾼다.

## BE-2 통합/충돌/조율
- [ ] B1 detectConflicts: overlap, buffer, potential, 권장 유지, 정렬 (T05~T09, T12)
- [ ] B2 recommendSlots: 3일, 09~22시, 15분, 최대 3개 (T11, T16, fixture 후보 순서)
- [ ] B3 mergeEvents: 병합 조건, 변경/취소, 근거 보존 (T02~T04)
- [ ] B4 applySuggestion, resolveConflict: 재검증, 409 (T10, T13, T15)
- [ ] B5 /api/recompute, /api/apply, /api/resolve + 입력 검증, 오류 계약

## BE-1 수집/추출
- [ ] A1 카카오 PC TXT 파서, Gmail/Slack 텍스트 변환, 테스트 데이터 조회
- [ ] A2 /api/import
- [ ] A3 LLM 구조화 추출 + 스키마 검증 + evidence.quote 부분 문자열 확인, 30초 제한(504)
- [ ] A4 /api/analyze: 추출 → mergeEvents → 충돌/추천 (T01, T03)

## 마무리
- [ ] C1 fixture 전체 흐름 API 테스트: analyze → apply → 20:15~21:45, 충돌 0
- [ ] C2 .env.example, README 실행 방법
- [ ] C3 보안 점검: 로그에 원문/키 없음, 입력 크기 제한
