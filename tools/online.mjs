// Usage: node tools/online.mjs <shots dir>  (needs the web on 8830 and the server on 2577)
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const [shots = 'shots', base = 'http://localhost:8830/'] = process.argv.slice(2)
mkdirSync(shots, { recursive: true })
const cli = join(process.env.APPDATA ?? join(homedir(), 'AppData/Roaming'), 'npm/node_modules/agent-browser/bin/agent-browser.js')
const browser = (session) => {
  const ab = (...args) => execFileSync(process.execPath, [cli, '--session', session, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  const js = (code) => {
    const out = JSON.parse(ab('eval', code, '--json'))
    return out.data?.result ?? out.result
  }
  return { ab, js, shot: (name) => ab('screenshot', join(shots, `online-${session}-${name}.png`)) }
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const PROBE = `(() => {
  const q = (s) => document.querySelector(s)
  return { picker: !!q('.picker'), pickerDone: (q('.offer .btn')?.textContent ?? '').startsWith('Chờ'), place: !!q('.hand.act'), take: !!q('.market.act'), result: !!q('.result'),
    away: document.querySelectorAll('.rival.away').length, deadline: !!q('.countdown') }
})()`

const A = browser('aosen-hostA')
const B = browser('aosen-guestB')
const report = { code: '', result: false, turnsA: 0, turnsB: 0, reconnect: 'not run', away: false }

async function step(p, who, key) {
  if (p.picker && !p.pickerDone) {
    who.ab('wait', '.offer-card')
    for (let i = 1; i <= 3; i++) who.ab('click', `.offer-card:nth-child(${i})`)
    who.ab('click', '.offer .btn')
    return
  }
  if (p.place) {
    who.ab('click', '.hand .tile-btn:first-child')
    await wait(200)
    const n = report[key]
    who.js(`(() => { const c = [...document.querySelectorAll('.pond .cell.open')]; document.querySelectorAll('.pond .cell[data-t]').forEach((x) => x.removeAttribute('data-t')); c[${n * 5} % c.length]?.setAttribute('data-t', '1') })()`)
    who.ab('click', '.pond .cell[data-t="1"]')
    report[key]++
    return
  }
  if (p.take) who.ab('click', '.market .tile-btn:not([disabled])')
}

try {
  for (const w of [A, B]) w.ab('set', 'viewport', '1280', '800')
  A.ab('open', base)
  A.ab('wait', '.title nav .btn.teal')
  A.ab('click', '.title nav .btn.teal')
  A.ab('wait', '.tabs button')
  A.ab('click', '.tabs button:last-child')
  A.ab('fill', '.field input', 'Lan')
  A.ab('click', '.setup .btn.big')
  A.ab('wait', '.room-code')
  report.code = A.js(`document.querySelector('.room-code').textContent`)
  A.shot('1-lobby')

  B.ab('open', base)
  B.ab('wait', '.title nav .btn.teal')
  B.ab('click', '.title nav .btn.teal')
  B.ab('wait', '.tabs button')
  B.ab('click', '.tabs button:last-child')
  B.ab('fill', '.field input', 'Minh')
  B.ab('fill', '.join .code', report.code)
  B.ab('click', '.join .btn')
  B.ab('wait', '.room-code')
  await wait(500)
  A.shot('2-lobby-two')
  A.ab('click', '.room .btn.big')

  const started = Date.now()
  while (Date.now() - started < 12 * 60_000) {
    const pa = A.js(PROBE)
    const pb = B.js(PROBE)
    if (pa.result && pb.result) {
      report.result = true
      await wait(1500)
      A.shot('9-result')
      B.shot('9-result')
      break
    }
    if (report.reconnect === 'not run' && report.turnsB === 4) {
      B.ab('reload')
      await wait(800)
      report.away = A.js(PROBE).away > 0
      B.ab('wait', '.pond', '--timeout', '15000')
      report.reconnect = B.js(`!!document.querySelector('.pond')`) ? 'back in game' : 'lost'
      A.shot('5-after-reconnect')
      continue
    }
    for (const [p, who, k] of [[pa, A, 'turnsA'], [pb, B, 'turnsB']]) {
      try { await step(p, who, k) } catch (e) { report.retries = (report.retries ?? 0) + 1; if (report.retries > 40) throw e }
    }
    await wait(300)
  }
  console.log(JSON.stringify(report))
} finally {
  for (const w of [A, B]) try { w.ab('close') } catch {}
}
