import { invite } from './invite.js'

// The game is fully offline. Only local preferences and the longest rally
// are saved. Share links carry only the optional rally target and format.
const $ = id => document.getElementById(id)
const key = 'centre-court.settings'
const validBest = value => Number.isInteger(value) && value >= 3 && value <= 9999 ? value : 0
const target = validBest(Number(new URLSearchParams(location.search).get('rally')))

function load() {
  try { return JSON.parse(localStorage.getItem(key)) || {} } catch { return {} }
}

export function session(game) {
  const prefs = load()
  let record = validBest(prefs.best)
  let achieved = false, muted = !!prefs.muted
  const save = () => {
    try {
      localStorage.setItem(key, JSON.stringify({
        best: Math.max(record, validBest(load().best)),
        level: game.nextLevel, muted,
        assist: $('assist').checked, autoReplay: $('autoReplay').checked
      }))
    } catch { /* Storage is optional, including in private tabs. */ }
  }
  if ([-1, 0, 1].includes(prefs.level)) game.selectLevel(prefs.level)
  for (const button of $('levels').children) {
    button.setAttribute('aria-pressed', String(+button.dataset.level === game.nextLevel))
    button.onclick = () => {
      game.selectLevel(+button.dataset.level)
      for (const option of $('levels').children) option.setAttribute('aria-pressed', String(option === button))
      $('levelNote').hidden = game.level === game.nextLevel
      save()
    }
  }
  for (const id of ['assist', 'autoReplay']) {
    $(id).checked = prefs[id] !== false
    $(id).addEventListener('change', save)
  }

  function updateGoal() {
    const goal = $('goal')
    goal.hidden = !target || !!game.drill
    goal.classList.toggle('achieved', achieved)
    $('goalText').textContent = achieved ? '挑战成功 · ' + game.best + ' 拍' : '好友挑战 · ' + target + ' 拍'
  }
  function score() {
    if (!game.winner || game.drill) return
    const passed = !achieved && target && game.rally >= target
    if (passed) achieved = true
    const previous = record
    if (game.rally > record && validBest(game.rally)) {
      record = game.rally
      save()
    }
    updateGoal()
    if (passed) return '挑战成功 · ' + game.rally + ' 拍'
    if (record > previous && previous > 0 && record >= 5) return '新纪录 · ' + record + ' 拍'
  }
  function details() {
    $('personalBest').textContent = record ? '本机最长回合  ' + record + ' 拍' : '邀请朋友来打球'
    $('shareLabel').textContent = record ? '分享挑战' : '分享球场'
  }
  invite(game, () => record)
  return {
    details, updateGoal, score, muted,
    reset() { achieved = false; updateGoal() },
    setMuted(value) { muted = value; save() }
  }
}
