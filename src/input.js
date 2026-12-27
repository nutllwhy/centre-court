// The defaults only choose a control scheme. A narrow desktop window still
// needs keyboard controls, and a tablet can advertise a trackpad or desktop UA.
export function bindInput(apply) {
  const coarse = matchMedia('(pointer: coarse)')
  const fine = matchMedia('(pointer: fine)')
  const hover = matchMedia('(hover: hover)')
  const buttons = [...document.querySelectorAll('[data-mode]')]
  const valid = value => buttons.some(button => button.dataset.mode === value)
  const key = 'centre-court.input'
  let preference = new URLSearchParams(location.search).get('input')
  if (!valid(preference)) {
    try { preference = localStorage.getItem(key) } catch {}
    if (!valid(preference)) preference = 'auto'
  }
  let tapped = false

  function autoTouch() {
    if (tapped || coarse.matches || navigator.userAgentData?.mobile) return true
    if (/Android|iPhone|iPod|iPad|Mobi/i.test(navigator.userAgent)) return true
    if (!(navigator.maxTouchPoints > 0)) return false
    return navigator.platform === 'MacIntel' || !fine.matches ||
      !hover.matches || Math.min(innerWidth, innerHeight) <= 600
  }

  function update() {
    for (const button of buttons) {
      button.setAttribute('aria-pressed', String(preference === button.dataset.mode))
    }
    apply(preference === 'touch' || (preference === 'auto' && autoTouch()))
  }
  for (const button of buttons) {
    button.onclick = () => {
      preference = button.dataset.mode
      try { localStorage.setItem(key, preference) } catch {}
      update()
    }
  }
  // Switch before a touch on the court can start a mouse swing. On a
  // button, let the browser resolve the click target first: the controls
  // move on layout change, and a tap could otherwise miss its own button.
  function finger() {
    tapped = true
    if (preference === 'auto') update()
  }
  document.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch' && !tapped && preference === 'auto') {
      if (event.target.closest('button, label, input, a') && !autoTouch()) {
        document.addEventListener('click', finger, { capture: true, once: true })
      } else finger()
    }
  }, true)
  for (const query of [coarse, fine, hover]) {
    query.addEventListener?.('change', () => { if (preference === 'auto') update() })
  }
  update()
}
