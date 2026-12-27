import test from 'node:test'
import assert from 'node:assert/strict'
import { Match, STEP } from '../src/game.js'

const silent = new Proxy({}, { get: () => () => {} })
const match = (emit = () => {}) => new Match(silent, emit)

function tick(g, count) {
  for (let i = 0; i < count; i++) g.tick(STEP)
}

function until(g, condition) {
  for (let i = 0; i < 480 && !condition(); i++) g.tick(STEP)
  assert.ok(condition(), 'Timed out in ' + g.phase)
}

function noScore(g) {
  assert.deepEqual(g.games, [0, 0])
  assert.deepEqual(g.points, [0, 0])
  assert.deepEqual(g.total, [0, 0])
  assert.equal(g.faults, 0)
}

test('only legal returns advance the warm-up, then a fresh match starts on player serve', t => {
  t.mock.method(Math, 'random', () => 0.5)
  const g = match()
  g.startDrill()
  let hits = 0, feeds = 0
  for (const play of [true, false, true, true]) {
    assert.equal(g.phase, 'toss')
    assert.equal(g.server, -1)
    assert.equal(g.diagonal, feeds % 2 ? -1 : 1)
    if (play) {
      until(g, () => g.reachable)
      tick(g, 24)
      g.down()
      g.release('drive')
      until(g, () => g.last === 1)
      assert.equal(g.drill.hits, hits, 'Contact alone is not a successful return')
      assert.equal(g.bounces, 0)
      hits++
    }
    until(g, () => g.phase === 'point')
    feeds++
    assert.deepEqual(g.drill, { hits, feeds })
    assert.equal(g.drillDone, hits === 3)
    noScore(g)
    until(g, () => g.phase !== 'point')
  }

  assert.equal(g.phase, 'ready')
  g.space()
  assert.equal(g.drill, null)
  assert.equal(g.phase, 'ready')
  assert.equal(g.server, 1)
  assert.equal(g.best, 0)
  assert.equal(g.fastest, 0)
  assert.ok(g.stats.every(row => row.speed === 0 && row.ace === 0))
  noScore(g)

  g.space()
  tick(g, 72)
  g.space()
  until(g, () => g.phase === 'play')
  assert.equal(g.last, 1)
  assert.equal(g.rally, 1)
  until(g, () => g.phase === 'point')
  assert.equal(g.display(1), '15')
  assert.deepEqual(g.total, [0, 1])
  until(g, () => g.phase === 'ready')
  g.startDrill()
  assert.equal(g.drill, null, 'Warm-up cannot interrupt a match in progress')
})

test('a wide warm-up return counts as a feed but does not earn a hit or a point', () => {
  const g = match()
  g.startDrill()
  until(g, () => g.canReturn)
  g.launch(1, 'drive', 0, 1.02, 11.5, 4.6, -8.65, 22, 138, 0, 0.173)
  until(g, () => g.phase === 'point')
  assert.equal(g.note, '出界')
  assert.deepEqual(g.drill, { hits: 0, feeds: 1 })
  noScore(g)
})

test('serve feedback differentiates early, late and missed presses at the timing boundaries', () => {
  for (const [ticks, grade, mistake] of [
    [44, 'Miss', 'early'],
    [45, 'Good', ''],
    [72, 'Perfect', ''],
    [99, 'Good', ''],
    [100, 'Miss', 'late'],
    [101, 'Miss', 'late'],
  ]) {
    const grades = []
    const g = match((event, value) => { if (event === 'grade') grades.push(value) })
    g.space()
    tick(g, ticks)
    if (ticks < 101) g.space() // Let the final toss expire without pressing.
    assert.deepEqual(grades, [grade], 'Serve tick ' + ticks)
    assert.equal(g.serveMistake, mistake)
    assert.equal(g.faults, mistake ? 1 : 0)
  }
})

test('skip ignores an immediate extra press and preserves second serve and double-fault scoring', () => {
  const g = match()
  for (const ticks of [24, 100]) {
    g.space()
    tick(g, ticks)
    g.space()
    assert.equal(g.phase, 'point')
    tick(g, 40)
    g.space()
    tick(g, 2)
    assert.equal(g.phase, 'point')
    g.space()
    tick(g, 1)
    assert.equal(g.phase, 'ready')
    assert.equal(g.serveMistake, '')
    if (ticks === 24) {
      assert.equal(g.faults, 1)
      assert.deepEqual(g.total, [0, 0])
      g.startDrill()
      assert.equal(g.drill, null)
    }
  }
  assert.equal(g.faults, 0)
  assert.equal(g.stats[0].faults, 1)
  assert.deepEqual(g.points, [0, 1])
  assert.deepEqual(g.total, [0, 1])
})

test('skipping the last point still ends the match exactly once', () => {
  let finished = 0
  const g = match(event => { if (event === 'finished') finished++ })
  g.games = [2, 0]
  g.points = [3, 0]
  g.end(1, '判分')
  tick(g, 42)
  g.space()
  tick(g, 2)
  assert.equal(g.phase, 'finished')
  assert.deepEqual(g.games, [3, 0])
  assert.equal(finished, 1)
})

test('quick matches keep deuce, cannot switch mid-match and end after one game', () => {
  const g = match()
  const point = side => {
    g.end(side, '判分')
    until(g, () => g.phase !== 'point')
  }
  assert.equal(g.gamesToWin, 3)
  g.setQuick(true)
  g.startDrill()
  g.reset()
  assert.equal(g.gamesToWin, 1)
  point(1)
  g.setQuick(false)
  assert.equal(g.gamesToWin, 1)
  for (const side of [1, 1, -1, -1, -1, 1, -1]) point(side)
  assert.equal(g.display(0), '40')
  assert.equal(g.display(1), '40')
  point(-1)
  assert.equal(g.display(1), 'AD')
  assert.equal(g.phase, 'ready')
  point(-1)
  assert.deepEqual(g.games, [0, 1])
  assert.equal(g.phase, 'finished')
  g.reset()
  g.setQuick(false)
  assert.equal(g.gamesToWin, 3)
})
