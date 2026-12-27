import qrcode from 'qrcode-generator'

const $ = id => document.getElementById(id)
const publicURL = 'https://nutllwhy.github.io/centre-court/'

// Render locally and keep a four-module white margin on all sides. The
// image can be saved by long-press in browsers without download support.
function makeCode(url) {
  const qr = qrcode(0, 'Q')
  qr.addData(url)
  qr.make()
  const n = qr.getModuleCount(), cell = 20
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = (n + 8) * cell
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#07281f'
  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) {
      if (qr.isDark(row, col)) ctx.fillRect((col+4)*cell, (row+4)*cell, cell, cell)
    }
  }
  return canvas.toDataURL()
}

export function invite(game, getBest) {
  const dialog = $('invite'), status = $('shareStatus'), input = $('manualCopy')
  let url, challenge
  function render(goal) {
    challenge = goal
    const link = new URL(publicURL)
    if (goal) link.searchParams.set('rally', goal)
    if (game.gamesToWin === 1) link.searchParams.set('quick', '1')
    url = link.href
    input.hidden = true
    status.textContent = ''
    $('inviteTitle').textContent = goal ? '挑战 ' + goal + ' 拍' : '扫码开打'
    $('inviteNote').textContent = goal ? '扫码和 AI 对打，单个回合达到 ' + goal + ' 拍就算成功。' :
      game.gamesToWin === 1 ? '手机扫码，和 AI 一局定胜负。' : '手机扫码就能和 AI 打一场。'
    $('qrMode').hidden = !getBest()
    $('qrMode').textContent = goal ? '只分享球场' : '改为挑战 ' + getBest() + ' 拍'
    $('sendLink').hidden = !navigator.share
    $('saveCode').download = 'Centre-Court' + (game.gamesToWin === 1 ? '-quick' : '') + (goal ? '-' + goal : '') + '.png'
    $('code').alt = goal ? '扫码挑战 ' + goal + ' 拍' : '扫码打开草地网球'
    try {
      $('saveCode').href = $('code').src = makeCode(url)
      $('saveCode').hidden = $('code').hidden = false
    } catch {
      // A browser blocking canvas export can still share the link.
      $('saveCode').hidden = $('code').hidden = true
      if (!goal) $('inviteTitle').textContent = '邀请朋友来打球'
      $('inviteNote').textContent = '复制下面的链接发给朋友。'
    }
  }
  $('share').onclick = () => {
    render(getBest())
    if (dialog.showModal) dialog.showModal()
    else {
      dialog.open = true
      dialog.setAttribute('open', '')
      $('closeInvite').focus()
    }
  }
  $('qrMode').onclick = () => render(challenge ? 0 : getBest())
  $('closeInvite').onclick = () => {
    if (dialog.close) dialog.close()
    else {
      dialog.open = false
      dialog.removeAttribute('open')
      $('share').focus()
    }
  }
  $('copyLink').onclick = async () => {
    const link = url
    try {
      await navigator.clipboard.writeText(link)
      if (url === link) status.textContent = challenge ? '挑战链接已复制' : '球场链接已复制'
    } catch {
      if (url !== link) return
      input.value = link
      input.hidden = false
      status.textContent = '请选择并复制链接'
      input.focus()
      input.select()
    }
  }
  $('sendLink').onclick = async () => {
    const text = challenge ? '我在草地球场打出了 ' + challenge + ' 拍，试试你能打几拍？' : '来草地中央球场打一场网球吧！'
    try {
      await navigator.share({ title: 'Centre Court · 草地网球', text, url })
    } catch (error) {
      if (error.name !== 'AbortError') status.textContent = '此处无法分享，可复制链接'
    }
  }
}
