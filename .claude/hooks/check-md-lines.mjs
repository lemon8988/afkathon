import { readFileSync } from 'node:fs'
const file = JSON.parse(readFileSync(0, 'utf8')).tool_input?.file_path
if (file?.endsWith('.md')) {
  const lines = readFileSync(file, 'utf8').trimEnd().split('\n').length
  if (lines > 200) {
    console.error(`${file}: ${lines}줄. md 파일은 200줄 이하로 분리하세요.`)
    process.exit(2)
  }
}
