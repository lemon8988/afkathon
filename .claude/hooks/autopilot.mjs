// 무인 구간 제어. 사용: node autopilot.mjs start 40 | off   (그 외에는 Hook 으로 stdin 을 받는다)
import { readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const flag = join(root, '.claude', 'autopilot.json')
const MAX_BLOCKS = 25
const [cmd, minutes] = process.argv.slice(2)

if (cmd === 'start') {
  const until = Date.now() + Number(minutes || 40) * 60000
  writeFileSync(flag, JSON.stringify({ until, blocks: 0 }))
  console.log(`autopilot ON until ${new Date(until).toLocaleTimeString()}`)
} else if (cmd === 'off') {
  rmSync(flag, { force: true })
  console.log('autopilot OFF')
} else if (existsSync(flag)) {
  const state = JSON.parse(readFileSync(flag, 'utf8'))
  if (Date.now() >= state.until) process.exit(0)
  const input = JSON.parse(readFileSync(0, 'utf8'))
  const out = o => console.log(JSON.stringify(o))
  const msg = '무인 구간이라 사람이 응답할 수 없습니다. 질문/승인 없이 대체 방법으로 진행하고 docs/handoff/BE.md 에 기록하세요.'
  if (input.hook_event_name === 'PermissionRequest') {
    out({ hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: { behavior: 'deny', message: msg } } })
  } else if (input.hook_event_name === 'PreToolUse') {
    out({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: msg } })
  } else if (input.hook_event_name === 'Stop') {
    const open = readFileSync(join(root, 'docs', 'BE_TASKS.md'), 'utf8').includes('- [ ]')
    if (input.background_tasks?.length || !open || state.blocks >= MAX_BLOCKS) process.exit(0)
    writeFileSync(flag, JSON.stringify({ ...state, blocks: state.blocks + 1 }))
    const left = Math.ceil((state.until - Date.now()) / 60000)
    out({ decision: 'block', reason: `무인 구간 ${left}분 남음. docs/BE_TASKS.md 에 미완료 항목이 있습니다. 계속 개발하세요. 막힌 항목은 기록하고 다음으로 넘어가세요.` })
  }
}
