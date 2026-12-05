# Compound Log

형식: `## YYYY-MM-DD | tags | category` 아래에 문제, 원인, 다음에 지킬 것

## 2026-12-05 | analyze, timeout | bug
- 문제: 시간 초과 시 504 대신 502 가 나옴.
- 원인: abort() 가 추출기를 먼저 실패시켜 Promise.race 에서 추출기 오류가 이김.
- 지킬 것: 타임아웃은 reject 를 먼저 하고 abort 는 그 뒤에. catch 에서 signal.aborted 를 먼저 확인.

## 2026-12-05 | test, llm | process
- 결정: LLM 은 주입 가능한 Extractor 로 분리해 가짜 추출기로 흐름을 테스트한다. 실제 품질은 npm run test:llm 으로 따로 확인하며, 가짜 결과를 실제 성공으로 보고하지 않는다.

## 2026-12-05 | e2e, llm, latency | process
- 실제 LLM 분석은 수 초 걸린다(입력 1.7k, 출력 0.7k 토큰, 약 $0.02/회). FE E2E 의 기본 5초 대기로는 실패하므로 실제 API 대상 E2E 는 expect 대기를 늘려 실행한다.
- 실제 API 로 심사 3단계 통과 (전체 6.8초).
