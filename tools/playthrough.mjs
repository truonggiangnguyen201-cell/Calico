// Usage: node tools/playthrough.mjs <solo|hotseat|tutorial> <width> <height> <shots dir> [maxTurns]
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const [mode = 'solo', width = '1440', height = '900', shots = 'shots', maxTurns = '99'] = process.argv.slice(2)
mkdirSync(shots, { recursive: true })
const cli = join(process.env.APPDATA ?? join(homedir(), 'AppData/Roaming'), 'npm/node_modules/agent-browser/bin/agent-browser.js')
const session = `aosen-${mode}-${width}`
const ab = (...args) => execFileSync(process.execPath, [cli, '--session', session, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
const js = (code) => {
  const out = JSON.parse(ab('eval', code, '--json'))
  return out.data?.result ?? out.result
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const shot = (name) => ab('screenshot', join(shots, `${mode}-${width}-${name}.png`))

const PROBE = `(() => {
  const q = (s) => document.querySelector(s)
  const off = [...document.querySelectorAll('button, .panel, .banner, .rival')].filter((e) => { const r = e.getBoundingClientRect(); const strip = e.closest('.left, .rivals'); return r.width > 0 && !(strip && getComputedStyle(strip).overflowX === 'auto') && (r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.top < -1) }).map((e) => (e.ariaLabel || e.textContent || e.className).slice(0, 30))
  return { picker: !!q('.picker'), pickerDone: (q('.offer .btn')?.textContent ?? '').startsWith('Chờ'),
    place: !!q('.hand.act'), take: !!q('.market.act'), result: !!q('.result'), coach: q('.coach p')?.textContent ?? '', banner: q('.banner')?.textContent ?? '', off,
    placed: [...document.querySelectorAll('.rival.mine small')].map((e) => e.textContent).join('') }
})()`

const offs = new Set()
let result = 'timeout'
let turns = 0
try {
  ab('set', 'viewport', width, height)
  ab('open', process.env.BASE ?? 'http://localhost:8830/')
  ab('wait', '.title nav .btn')
  shot('0-menu')
  if (mode === 'tutorial') ab('click', '.title nav .btn.cream')
  else {
    ab('click', mode === 'solo' ? '.title nav .btn.pink' : '.title nav .btn.teal')
    await wait(400)
    if (mode === 'hotseat') ab('click', '.tabs button:first-child')
    await wait(300)
    shot('1-setup')
    ab('click', '.setup .btn.big')
  }
  const started = Date.now()
  let shotPlace = false
  while (Date.now() - started < 12 * 60_000) {
    const p = js(PROBE)
    p.off.forEach((x) => offs.add(x))
    if (p.result) {
      await wait(1500)
      shot('9-result')
      result = 'result'
      break
    }
    if (p.picker && !p.pickerDone) {
      shot('2-stones')
      for (let i = 1; i <= 3; i++) ab('click', `.offer-card:nth-child(${i})`)
      ab('click', '.offer .btn')
      await wait(500)
      continue
    }
    if (p.place) {
      if (p.coach && turns < 3) shot(`3-coach-${turns}`)
      ab('click', '.hand .tile-btn:not([disabled])')
      await wait(250)
      if (!shotPlace) {
        ab('hover', '.pond .cell.open')
        await wait(300)
        shot('4-holding')
        shotPlace = true
      }
      js(`(() => { const c = [...document.querySelectorAll('.pond .cell.open')]; document.querySelectorAll('.pond .cell[data-t]').forEach((x) => x.removeAttribute('data-t')); c[${turns * 7} % c.length]?.setAttribute('data-t', '1') })()`)
      ab('click', '.pond .cell[data-t="1"]')
      await wait(350)
      if (js(`!!document.querySelector('.pond.active .cell.armed')`)) ab('click', '.pond .cell.armed')
      turns++
      if (turns === 6) shot('5-midgame')
      if (turns >= Number(maxTurns)) { result = 'stopped'; break }
      continue
    }
    if (p.take) {
      ab('click', '.market .tile-btn:not([disabled])')
      await wait(300)
      continue
    }
    await wait(300)
  }
  shot('9-end')
  console.log(JSON.stringify({ mode, width, result, turns, overflow: [...offs] }))
} finally {
  try { ab('close') } catch {}
}
