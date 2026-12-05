export const meta = {
  name: 'be-harness',
  description: 'SyncDay 백엔드: 구현(BE-1, BE-2 병렬) -> test -> verify -> review -> compound, 실패 시 최대 3번 재시도',
}

const scope = typeof args === 'string' && args.trim() ? args.trim() : 'docs/BE_TASKS.md 의 미완료 항목 전체'
const base = `대상: ${scope}. 먼저 docs/compound-log.md 를 읽고 반영해. 사람에게 질문하지 마.`
const verdict = {
  type: 'object',
  required: ['status', 'report'],
  properties: { status: { type: 'string', enum: ['PASS', 'FAIL', 'BLOCKED'] }, report: { type: 'string' } },
}
const MAX_RETRY = 3
const history = []
let feedback = ''
let status = 'FAIL'

for (let round = 0; round <= MAX_RETRY && status === 'FAIL'; round++) {
  phase(`Round ${round + 1}`)
  const fix = feedback ? `\n네 담당에 해당하는 실패를 고쳐:\n${feedback}` : ''
  const built = await parallel(['be-scheduler', 'be-ingest'].map(who => () =>
    agent(`${base} 네 담당 항목을 구현해.${fix}`, { agentType: who, label: who })))
  const summary = built.filter(Boolean).join('\n\n')
  history.push({ round: round + 1, step: 'coding', report: summary })

  for (const step of ['be-test', 'be-verify', 'be-review']) {
    const r = await agent(`${base} 아래 구현 보고를 참고해 네 단계를 수행해.\n${summary}`,
      { agentType: step, label: step, schema: verdict })
    status = r ? r.status : 'BLOCKED'
    const report = r ? r.report : `${step} 가 결과를 반환하지 않음`
    history.push({ round: round + 1, step, status, report })
    log(`${step}: ${status}`)
    if (status !== 'PASS') { feedback = `[${step}] ${report}`; break }
  }
  phase(`Record ${round + 1}`)
  await agent(`${base} 이번 라운드 상태는 ${status}. 기록하고 커밋해.\n${JSON.stringify(history.filter(h => h.round === round + 1))}`,
    { agentType: 'compound', label: 'compound' })
}

return { status, lastFailure: status === 'PASS' ? null : feedback }
