import { describe, expect, it } from 'vitest'
import {
  ALL_HEXES, BOARD_COUNT, CREATURES, STONE_SLOTS, boardCells, distance, findArrival, findBloom, fromOffset, key, neighbors, previewPlacement, scoreBoard, stoneReport, stoneRing,
} from '../src/index.ts'
import type { Color, CreatureId, Hex, Pattern, PondBoard, StoneType } from '../src/index.ts'

const bare = (stones: StoneType[] = ['sixDiff', 'fourTwo', 'threeThree']): PondBoard => {
  const cells = boardCells(0)
  for (const c of Object.values(cells)) if (c.kind === 'border') delete c.tile
  return { boardId: 0, cells, stones, lotuses: [], creatures: [] }
}
let n = 0
const put = (b: PondBoard, h: Hex, color: Color, pattern: Pattern): void => {
  b.cells[key(h)]!.tile = { id: `t${n++}`, color, pattern }
}
const owner = (c: CreatureId): Record<Pattern, CreatureId> => ({ wave: c, dew: 'frog', vein: 'frog', blossom: 'frog', cloud: 'frog', scale: 'frog' })
const at = (col: number, row: number): Hex => fromOffset(col, row)
const PATTERNS6: Pattern[] = ['wave', 'dew', 'vein', 'blossom', 'cloud', 'scale']

describe('board', () => {
  it('has 24 border cells, 3 stones and 22 free cells, so a pond takes exactly 22 tiles', () => {
    for (let id = 0; id < BOARD_COUNT; id++) {
      const kinds = Object.values(boardCells(id)).map((c) => c.kind)
      expect([kinds.filter((k) => k === 'border').length, kinds.filter((k) => k === 'stone').length, kinds.filter((k) => k === 'empty').length]).toEqual([24, 3, 22])
    }
  })
  it('gives every inner cell 6 neighbours on the board, so no group is cut by the edge', () => {
    const keys = new Set(ALL_HEXES.map(key))
    const cells = boardCells(0)
    for (const c of Object.values(cells)) if (c.kind !== 'border') expect(neighbors(c.hex).every((h) => keys.has(key(h)))).toBe(true)
  })
  it('keeps the stones apart, so each stone is judged on 6 tiles', () => {
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) expect(distance(STONE_SLOTS[i]!, STONE_SLOTS[j]!)).toBeGreaterThanOrEqual(2)
  })
  it('paints each border with every colour and pattern 4 times and no matching neighbours', () => {
    for (let id = 0; id < BOARD_COUNT; id++) {
      const cells = boardCells(id)
      const ring = Object.values(cells).filter((c) => c.kind === 'border')
      const tally = (f: (c: (typeof ring)[number]) => string) => [...ring.reduce((m, c) => m.set(f(c), (m.get(f(c)) ?? 0) + 1), new Map<string, number>()).values()]
      expect(tally((c) => c.tile!.color)).toEqual([4, 4, 4, 4, 4, 4])
      expect(tally((c) => c.tile!.pattern)).toEqual([4, 4, 4, 4, 4, 4])
      for (const c of ring)
        for (const nb of neighbors(c.hex)) {
          const o = cells[key(nb)]
          if (o?.kind === 'border') expect(o.tile!.color === c.tile!.color || o.tile!.pattern === c.tile!.pattern).toBe(false)
        }
    }
  })
})

describe('lotus', () => {
  it('blooms one lotus for 3 touching leaves of one colour', () => {
    const b = bare()
    put(b, at(3, 2), 'pink', 'wave')
    put(b, at(3, 1), 'pink', 'dew')
    expect(findBloom(b, at(3, 1))).toBeNull()
    put(b, at(4, 2), 'pink', 'vein')
    expect(findBloom(b, at(4, 2))?.tileIds).toHaveLength(3)
  })
  it('gives a group of 5 only one lotus, and its leaves never count again', () => {
    const b = bare()
    const hs = [at(1, 1), at(2, 1), at(3, 1), at(4, 1), at(5, 1)]
    hs.slice(0, 4).forEach((h) => put(b, h, 'teal', 'wave'))
    const first = findBloom(b, hs[0]!)!
    b.lotuses.push(first)
    put(b, hs[4]!, 'teal', 'wave')
    expect(findBloom(b, hs[4]!)).toBeNull()
    expect(scoreBoard(b, 'p').lotus).toBe(3)
  })
  it('takes the whole group when one leaf joins two pairs, so 5 leaves give 1 lotus', () => {
    const b = bare()
    put(b, at(1, 1), 'yellow', 'wave')
    put(b, at(2, 1), 'yellow', 'dew')
    put(b, at(4, 1), 'yellow', 'vein')
    put(b, at(5, 1), 'yellow', 'cloud')
    put(b, at(3, 1), 'yellow', 'scale')
    expect(findBloom(b, at(3, 1))?.tileIds).toHaveLength(5)
  })
  it('blooms a second lotus from 3 fresh leaves even when they touch the first lotus', () => {
    const b = bare()
    ;[at(1, 1), at(2, 1), at(3, 1)].forEach((h) => put(b, h, 'purple', 'wave'))
    b.lotuses.push(findBloom(b, at(3, 1))!)
    put(b, at(1, 2), 'purple', 'dew')
    put(b, at(2, 2), 'purple', 'dew')
    expect(findBloom(b, at(2, 2))).toBeNull()
    put(b, at(1, 3), 'purple', 'dew')
    expect(findBloom(b, at(1, 3))?.tileIds).toHaveLength(3)
  })
  it('adds 3 for lotuses of all 6 colours', () => {
    const b = bare()
    b.lotuses = (['pink', 'teal', 'yellow', 'purple', 'orange', 'green'] as Color[]).map((color) => ({ color, tileIds: [] }))
    const s = scoreBoard(b, 'p')
    expect([s.lotus, s.rainbow]).toEqual([18, 3])
  })
  it('counts printed border leaves in a group', () => {
    const cells = boardCells(0)
    const b: PondBoard = { boardId: 0, cells, stones: ['sixDiff', 'fourTwo', 'threeThree'], lotuses: [], creatures: [] }
    const edge = at(1, 1)
    const borders = neighbors(edge).map((h) => cells[key(h)]).filter((c) => c?.kind === 'border')
    const color = borders[0]!.tile!.color
    const inner = neighbors(edge).find((h) => cells[key(h)]?.kind === 'empty')!
    put(b, edge, color, 'wave')
    put(b, inner, color, 'wave')
    expect(findBloom(b, inner)?.tileIds).toContain(borders[0]!.tile!.id)
  })
})

describe('creatures', () => {
  it('brings a frog to any 3 touching leaves of its pattern', () => {
    const b = bare()
    ;[at(1, 1), at(2, 1), at(1, 2)].forEach((h) => put(b, h, 'pink', 'wave'))
    expect(findArrival(b, at(1, 2), owner('frog'))).toEqual({ creature: 'frog', tileIds: expect.any(Array) })
  })
  it('brings a snail only to 3 in a straight line, not to a triangle', () => {
    const tri = bare()
    ;[at(1, 1), at(2, 1), at(1, 2)].forEach((h) => put(tri, h, 'pink', 'wave'))
    expect(findArrival(tri, at(1, 2), owner('snail'))).toBeNull()
    const ln = bare()
    ;[at(1, 1), at(2, 1), at(3, 1)].forEach((h) => put(ln, h, 'pink', 'wave'))
    expect(findArrival(ln, at(3, 1), owner('snail'))?.tileIds).toHaveLength(3)
  })
  it('lets a shape creature take only its tiles from a bigger group', () => {
    const b = bare()
    ;[at(1, 1), at(2, 1), at(1, 2), at(1, 3)].forEach((h) => put(b, h, 'pink', 'wave'))
    put(b, at(3, 1), 'teal', 'wave')
    const got = findArrival(b, at(3, 1), owner('snail'))
    expect(got?.tileIds).toHaveLength(3)
    b.creatures.push(got!)
    const left = Object.values(b.cells).filter((c) => c.tile?.pattern === 'wave' && !got!.tileIds.includes(c.tile.id))
    expect(left).toHaveLength(2)
  })
  it('finds the gold carp flower whichever of its 7 leaves comes last', () => {
    const centre = at(3, 3)
    const flower = [centre, ...neighbors(centre)]
    for (const last of flower) {
      const b = bare(['sixDiff', 'fourTwo', 'threeThree'])
      for (const h of flower) {
        const c = b.cells[key(h)]!
        c.kind = 'empty'
        delete c.slot
      }
      flower.filter((h) => key(h) !== key(last)).forEach((h) => put(b, h, 'green', 'wave'))
      expect(findArrival(b, last, owner('goldCarp'))).toBeNull()
      put(b, last, 'green', 'wave')
      expect(findArrival(b, last, owner('goldCarp'))?.tileIds).toHaveLength(7)
    }
  })
  it('finds the rhombus perch and the 4-line heron in every rotation', () => {
    for (const id of ['perch', 'heron'] as const) {
      const def = CREATURES[id]
      if (def.rule.kind !== 'shape') throw new Error('shape expected')
      let shape = def.rule.shape
      for (let r = 0; r < 6; r++) {
        const b = bare()
        const origin = at(3, 3)
        const cells = shape.map((s) => ({ q: origin.q + s.q, r: origin.r + s.r }))
        for (const h of cells) {
          const c = b.cells[key(h)]!
          c.kind = 'empty'
          delete c.slot
        }
        cells.forEach((h) => put(b, h, 'pink', 'wave'))
        expect(findArrival(b, cells.at(-1)!, owner(id))?.creature).toBe(id)
        shape = shape.map((h) => ({ q: -h.r, r: h.q + h.r }))
      }
    }
  })
})

describe('stones', () => {
  const ring = stoneRing(0)
  const fill = (stone: StoneType, colors: Color[], patterns: Pattern[]) => {
    const b = bare([stone, 'fourTwo', 'threeThree'])
    ring.forEach((h, i) => put(b, h, colors[i]!, patterns[i]!))
    return stoneReport(b, 0)
  }
  const cases: Record<StoneType, { colors: Color[]; patterns: Pattern[]; miss: Pattern[] }> = {
    sixDiff: { colors: ['pink', 'teal', 'yellow', 'purple', 'orange', 'green'], patterns: PATTERNS6, miss: ['wave', 'wave', 'vein', 'blossom', 'cloud', 'scale'] },
    fourTwo: { colors: ['pink', 'pink', 'pink', 'pink', 'teal', 'teal'], patterns: ['wave', 'wave', 'wave', 'wave', 'dew', 'dew'], miss: ['wave', 'wave', 'wave', 'dew', 'dew', 'dew'] },
    threeThree: { colors: ['pink', 'pink', 'pink', 'teal', 'teal', 'teal'], patterns: ['wave', 'wave', 'wave', 'dew', 'dew', 'dew'], miss: ['wave', 'wave', 'dew', 'dew', 'vein', 'vein'] },
    twoTwoTwo: { colors: ['pink', 'pink', 'teal', 'teal', 'green', 'green'], patterns: ['wave', 'wave', 'dew', 'dew', 'vein', 'vein'], miss: ['wave', 'wave', 'wave', 'dew', 'dew', 'vein'] },
    threeTwoOne: { colors: ['pink', 'pink', 'pink', 'teal', 'teal', 'green'], patterns: ['wave', 'wave', 'wave', 'dew', 'dew', 'vein'], miss: ['wave', 'wave', 'dew', 'dew', 'vein', 'vein'] },
    twoTwoOneOne: { colors: ['pink', 'pink', 'teal', 'teal', 'green', 'orange'], patterns: ['wave', 'wave', 'dew', 'dew', 'vein', 'cloud'], miss: ['wave', 'wave', 'dew', 'dew', 'vein', 'vein'] },
  }
  const mixed: Color[] = ['pink', 'pink', 'pink', 'pink', 'pink', 'teal']
  for (const [stone, c] of Object.entries(cases) as [StoneType, (typeof cases)[StoneType]][]) {
    it(`${stone}: colour only, both, and a miss`, () => {
      const one = fill(stone, c.colors, c.miss)
      const both = fill(stone, c.colors, c.patterns)
      const miss = fill(stone, mixed, c.miss)
      expect([one.color, one.pattern]).toEqual(['met', 'dead'])
      expect(one.points).toBeGreaterThan(0)
      expect(both.points).toBeGreaterThan(one.points)
      expect(miss.points).toBe(0)
    })
  }
  it('previews the lotus and creature a leaf would earn, and warns when it ruins a stone, without changing the pond', () => {
    const b = bare(['twoTwoTwo', 'fourTwo', 'threeThree'])
    put(b, ring[0]!, 'pink', 'wave')
    put(b, ring[1]!, 'pink', 'wave')
    const snapshot = JSON.stringify(b)
    const p = previewPlacement(b, { id: 'x', color: 'pink', pattern: 'wave' }, ring[2]!, owner('frog'))
    expect(p).toEqual({ lotus: 'pink', creature: 'frog', points: 6, broken: ['twoTwoTwo'], finished: [] })
    expect(JSON.stringify(b)).toBe(snapshot)
  })
  it('says a stone is still open while its pattern can be finished, and dead once it cannot', () => {
    const b = bare(['twoTwoTwo', 'fourTwo', 'threeThree'])
    put(b, ring[0]!, 'pink', 'wave')
    put(b, ring[1]!, 'pink', 'wave')
    expect(stoneReport(b, 0).color).toBe('open')
    put(b, ring[2]!, 'pink', 'wave')
    expect(stoneReport(b, 0).color).toBe('dead')
  })
})
