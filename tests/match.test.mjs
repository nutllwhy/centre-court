import test from 'node:test'
import assert from 'node:assert/strict'
import { Match, STEP } from '../src/game.js'

const silent = new Proxy({}, { get: () => () => {} })
const match = (emit = () => {}) => new Match(silent, emit)

function nextPoint(g) {
  for (let i = 0; i < 410 && g.phase === 'point'; i++) g.tick(STEP)
  assert.notEqual(g.phase, 'point')
}

test('deuce, advantage, service rotation and first to three games', () => {
  const g = match()
  const award = side => {
    g.end(side, '判分')
    nextPoint(g)
  }
  for (const score of ['0', '15', '30']) {
    assert.equal(g.display(0), score)
    award(1)
  }
  for (let i = 0; i < 3; i++) award(-1)
  assert.deepEqual([g.display(0), g.display(1)], ['40', '40'])
  award(-1)
  assert.equal(g.display(1), 'AD')
  award(1)
  assert.deepEqual([g.display(0), g.display(1)], ['40', '40'])
  award(1)
  assert.equal(g.display(0), 'AD')
  award(1)
  assert.deepEqual(g.games, [1, 0])
  assert.equal(g.server, -1)
  for (let i = 0; i < 4; i++) award(-1)
  assert.deepEqual(g.games, [1, 1])
  assert.equal(g.server, 1)
  for (let i = 0; i < 8; i++) award(1)
  assert.equal(g.phase, 'finished')
  g.reset()
  assert.deepEqual(g.games, [0, 0])
})

test('serve timing grades, speed and double faults', () => {
  let grade
  const g = match((name, value) => { if (name === 'grade') grade = value })
  function serve(ticks) {
    grade = ''
    g.space()
    for (let i = 0; i < ticks; i++) g.tick(STEP)
    g.space()
    for (let i = 0; i < 22 && g.phase === 'toss'; i++) g.tick(STEP)
    return grade
  }
  assert.equal(serve(24), 'Miss')
  nextPoint(g)
  assert.equal(g.faults, 1)
  assert.equal(serve(23), 'Miss')
  assert.equal(g.note, '双误')
  nextPoint(g)
  assert.equal(g.faults, 0)
  assert.equal(g.display(1), '15')
  assert.equal(serve(52), 'Good')
  assert.ok(g.speed > 130 && g.speed < 160)
  g.reset()
  assert.equal(serve(72), 'Perfect')
  assert.ok(g.speed > 172 && g.speed < 190)
})

test('net clearance, ball touching the line, wide and long shots', () => {
  for (const [x, y, z, vz, result] of [
    [0, 0.78, 0.01, -11, '下网'],
    [0, 1.44, 0.01, -12, ''],
    [4.30, 0.034, -6, -11, '出界'],
    [4.126, 0.034, -6, -11, ''],
    [0, 0.034, -11.96, -11, '出界'],
  ]) {
    const g = match()
    g.phase = 'play'
    g.last = 1
    Object.assign(g.ball, { x, y, z, vz, vy: -2 })
    g.tick(STEP)
    assert.equal(g.note, result)
    assert.equal(g.winner, result ? -1 : 0)
  }
})

test('deep low bounces remain playable 200 ms after the green cue', () => {
  for (const x of [-0.73, 0, 0.73]) {
    for (let k = 0; k <= 30; k++) {
      const g = match()
      const depth = 10.95 + 0.03 * k
      g.phase = 'play'
      g.me.x = 0
      g.launch(-1, 'drive', x, 1.12, -10.74, x, depth, 20.1, 175, 0, 0.15)
      let cue = -1, released = false
      for (let i = 0; i < 350 && g.phase === 'play' && g.last === -1; i++) {
        if (!released && g.lead < 0.65 && !g.held) g.down()
        if (cue < 0 && g.reachable) cue = i
        if (!released && cue >= 0 && i - cue >= 24) {
          g.aim(1.8, -10.15)
          g.release('drive')
          released = true
        }
        g.tick(STEP)
      }
      assert.equal(g.last, 1, 'Missed at x=' + x + ', depth=' + depth)
    }
  }
})
