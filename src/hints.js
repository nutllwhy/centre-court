import { Vector3 } from 'three'
import { clamp } from './flight.js'

const $ = id => document.getElementById(id)
function write(el, value) {
  if (el.textContent !== value) el.textContent = value
}

export function courtHints(camera) {
  const screen = new Vector3()
  const ring = $('serveRing'), coach = $('coach'), incoming = $('incoming')
  const marks = [...$('marks').children]

  function update(g, touch, w, h, replay) {
    const ready = g.phase === 'ready'
    const point = g.phase === 'point'
    const practice = !!g.drill
    const toss = g.phase === 'toss' && g.server === 1 && !g.serveAt
    const returning = g.phase === 'play' && g.last === -1 && !g.buffer
    const cue = !!g.reachable

    $('preMatch').hidden = !g.preMatch
    $('warmBoard').hidden = !practice
    if (practice) {
      write($('warmScore'), g.drill.hits + ' / 3')
      marks.forEach((el, i) => el.classList.toggle('hit', i < g.drill.hits))
      write($('exitDrill').lastElementChild, ready && g.drillDone ? '再练一轮' : '退出热身')
    }

    const next = $('next')
    next.hidden = touch || practice || !point || g.time - g.pointAt < .34 || replay
    if (!next.hidden) write(next.lastElementChild, !g.winner ? '准备二发' :
      g.matchOver ? '查看战绩' : '下一分')

    // A fixed target at the toss apex lets the eye stay on the ball.
    ring.hidden = !toss
    if (toss) {
      screen.set(g.me.x + .40, 2.88, g.me.z - .48).project(camera)
      const scale = .72 + Math.min(.58, Math.abs(g.tossTime - .6) * 1.25)
      ring.style.transform = 'translate(' + (1 + screen.x) * w / 2 + 'px,' +
        (1 - screen.y) * h / 2 + 'px) scale(' + scale + ')'
      ring.classList.toggle('now', Math.abs(g.tossTime - .6) <= .085)
      ring.classList.toggle('late', g.tossTime > .685)
    }
    $('prompt').classList.toggle('now', toss && Math.abs(g.tossTime - .6) <= .085)

    // Keep the timing cue beside the near player, away from the incoming ball.
    // Drop it after the first few points to keep the court clear.
    const beginner = g.total[0] + g.total[1] < 3
    const early = g.lead > .04 && g.lead < 1.1
    const available = g.time >= g.lockUntil
    const show = returning && available && (cue || early) && (practice || beginner)
    const manual = !touch || !$('assist').checked
    const x = g.first && g.ball.vz > 0 ? g.ball.x + g.ball.vx * clamp(g.lead, 0, 1.1) : g.ball.x
    const gap = x - g.me.x
    const direct = manual && !cue && Math.abs(gap) > 1.38
    incoming.hidden = !show || (!practice && !direct && (!touch || !cue))
    if (!incoming.hidden) {
      screen.set(g.me.x, 1.05, g.me.z).project(camera)
      const fx = (1 + screen.x) * w / 2
      const side = fx > w * .62 ? -1 : fx < w * .38 ? 1 : g.ball.x < g.me.x ? 1 : -1
      const px = fx + side * clamp(.116 * h + 42, 86, 158)
      incoming.style.left = Math.round(clamp(px, 52, w - 52)) + 'px'
      incoming.style.top = Math.round(clamp((1-screen.y)*h/2, h*.44, h*.69)) + 'px'
      incoming.classList.toggle('now', cue)
      write(incoming.firstElementChild, direct ? gap < 0 ? '←' : '→' : '')
      write(incoming.lastElementChild, direct ? '移动' : cue ?
        g.held || g.slicePreview ? '松手' : touch ? '轻点' : '点左键' : '等亮绿')
    }
    coach.hidden = !practice || touch || point || g.held || cue || (ready && g.drillDone)
    if (!coach.hidden) {
      write(coach, g.last === 1 ? '回球落在界内就算成功' : g.buffer ? '挥拍中' :
        ['脚下亮绿时点左键，接回 3 球', '移动鼠标选落点，亮绿时点左键', '也可以亮绿时点右键放短球'][g.drill.hits])
    }
  }
  return update
}

// The match simulation retains localized result labels. Add the actionable
// tip outside it so touch and keyboard users see the right instruction.
export function pointNotice(g, touch, grade, milestone) {
  const why = g.note
  if (g.drill) {
    const line = g.winner === 1 ? (g.drillDone ? '热身完成' : '回球成功') :
      why.includes('过早') ? '等亮绿再打' : why.includes('出界') ? '落点往里收' :
      why.includes('下网') ? '下次打深一点' : '下次早一点'
    return '<strong>' + line + '</strong><span>' + g.drill.hits + ' / 3</span>'
  }
  const won = g.winner === 1
  const title = g.decidingShot ? why : won ? '你得分' : g.winner === -1 ? '对手得分' : '一发失误'
  if (g.serveMistake && grade === 'Miss') {
    const advice = g.serveMistake === 'early' ?
      (touch ? '点早了，等球到顶再点' : '按早了，等球到顶再按') :
      (touch ? '晚了，亮绿就点' : '晚了，亮绿就按空格')
    const info = g.decidingShot ? why + ' · 双误' : g.winner ? '双误 · 对手得分' : '准备二发'
    return '<i>Miss</i><span>' + info + '</span><span class="subline">' + advice + '</span>'
  }
  let detail = g.decidingShot ? g.games.join(' – ') + '　' + g.decidingShot : why
  if (won && detail === '二跳未接') detail = '对手未接到'
  if (detail.startsWith('穿越得分')) detail = detail.replace('穿越得分', '穿越球')
  if (detail === '二跳未接') detail = '来球已弹两次'
  if (detail.length > 15) detail = detail.replace('二跳未接 · ', '')
  const tip = milestone || ''
  return '<strong class="resultLabel">' + title + '</strong><span>' + detail + '</span>' +
    (tip ? '<span class="subline milestone">' + tip + '</span>' : '')
}
