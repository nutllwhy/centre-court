import test from 'node:test'
import assert from 'node:assert/strict'
import { Match, STEP } from '../src/game.js'

const silent = new Proxy({}, { get: () => () => {} })

function rally(level, net = false) {
  const g = new Match(silent, () => {})
  g.selectLevel(level)
  g.phase = 'play'
  g.rally = 2
  g.aiAtNet = net
  g.ai.z = net ? -3.27 : -12.3
  g.ai.x = 0.6
  return g
}

// Present identical incoming trajectories so only the opponent's read changes.
function feed(g, x = 0) {
  g.launch(1, 'drive', 0, 1.02, 11.5, x, -8.65, 22, 138, 0, 0.173)
  return g.aiPlan
}

function returnBall(g) {
  for (let i = 0; i < 230 && g.phase === 'play' && g.last === 1; i++) g.tick(STEP)
  assert.equal(g.last, -1)
  assert.equal(g.lastImpact.side, -1)
  return g.first
}

test('a repeated pass draws an earlier volley but changing direction breaks the read', t => {
  t.mock.method(Math, 'random', () => 0.38)
  const g = rally(0, true)
  const initial = feed(g)
  feed(g)
  feed(g)
  const steppedIn = feed(g)
  assert.ok(steppedIn.t < initial.t && steppedIn.z > initial.z + 1)
  const surprise = feed(g, -3.2)
  assert.ok(surprise.z < steppedIn.z - 1)
  g.ready()
  g.phase = 'play'
  g.aiAtNet = true
  g.ai.z = -3.27
  assert.equal(feed(g, -3.2).approach, 0)
})

test('a high, predictable pass can be volleyed short and wide on real contact', t => {
  t.mock.method(Math, 'random', () => 0.38)
  const g = rally(0, true)
  for (let i = 0; i < 4; i++) feed(g)
  const { x, z } = returnBall(g)
  assert.equal(g.ai.action, 'volley')
  assert.ok(Math.abs(x) > 2.8 && z > 0 && z < 6.4)
})

test('early baseline returns on easy leave less ground to cover', t => {
  t.mock.method(Math, 'random', () => 0.38)
  const gaps = [-1, 0, 1].map(level => {
    const g = rally(level)
    feed(g)
    return Math.abs(returnBall(g).x - g.me.x)
  })
  assert.ok(gaps[0] < gaps[1] && gaps[1] < gaps[2])
})
