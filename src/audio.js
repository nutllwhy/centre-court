// Original Web Audio foley. Bake short mono samples once and reuse them.
export function makeSound() {
  const rate = 32000, tau = Math.PI * 2;
  let ctx, bus, crowd, enabled = true, paused = false, unavailable = false;
  let seed = 43526, lastStep = -1, sole = 0;
  const clamp = (x, high = 1) => Math.min(high, Math.max(0, x));
  const rand = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
  const noise = () => 2 * rand() - 1;
  const clip = sec => new Float32Array(Math.ceil(rate * sec));
  const samples = Object.create(null), active = new Set();

  // Damped modes with a short pitch transient on contact.
  function mode(out, hz, duration, level, drop = 0, offset = 0) {
    let phase = 0, amp = level, bend = drop, inc = hz * tau / rate;
    const decay = Math.exp(-1 / (rate * duration)), slip = Math.exp(-1 / (rate * .008));
    const end = Math.min(out.length, offset + duration * rate * 8);
    for (let i = offset; i < end; ++i) {
      phase += inc * (1 + bend);
      out[i] += Math.sin(phase) * amp;
      amp *= decay; bend *= slip;
    }
  }
  // A burst of filtered turbulence with separate rise and decay constants.
  function air(out, low, high, rise, tail, level, offset = 0) {
    let slow = 0, fast = 0, env = level, attack = 1;
    const a = 1 - Math.exp(-tau * low / rate), b = 1 - Math.exp(-tau * high / rate);
    const release = Math.exp(-1 / (rate * tail)), onset = Math.exp(-1 / (rate * rise));
    const end = Math.min(out.length, offset + tail * rate * 7);
    for (let i = offset; i < end; i++) {
      const w = noise();
      fast += b * (w - fast); slow += a * (w - slow);
      out[i] += (fast - slow) * env * (1 - attack);
      attack *= onset; env *= release;
    }
  }
  function space(out, amount) {
    // Scattered returns off walls and upper seats, with softer treble.
    for (let j = 0; j < 19; j++) {
      const delay = Math.floor(rate * (.037 + (j + rand()) * .014));
      const gain = (j % 2 ? -1 : 1) * amount * Math.exp(-j * .14);
      let lp = 0;
      for (let i = delay; i < out.length; i++) {
        lp += .35 * (out[i - delay] - lp);
        out[i] += lp * gain;
      }
    }
  }
  function bake(out, volume, reverb = 0) {
    if (reverb) space(out, reverb);
    let peak = 0;
    for (let i = 0; i < out.length; i++) {
      out[i] = Math.tanh(out[i]);
      peak = Math.max(peak, Math.abs(out[i]));
    }
    const k = volume / (peak || 1);
    for (let i = 0; i < out.length; i++) out[i] *= k;
    const buffer = ctx.createBuffer(1, out.length, rate);
    buffer.getChannelData(0).set(out);
    return buffer;
  }
  function racket(kind) {
    const slice = kind === 'slice', serve = kind === 'serve', volley = kind === 'volley';
    const out = clip(.48), f = serve ? 1.08 : slice ? .95 : volley ? 1.04 : 1;
    // Ball shell, frame and strings decay at different rates.
    mode(out, 113*f, .028, .36, .84);
    mode(out, 174*f, .020, .24, .25);
    mode(out, 333*f, .012, .17, .19);
    mode(out, 527*f, slice ? .022 : .018, .15, .05);
    mode(out, 781*f, .012, .10, .11);
    mode(out, 1093*f, .009, .057, .07);
    air(out, 235, 1950, .00022, .013, 1.14);
    air(out, 1230, 6200, .00005, .004, serve ? .92 : .67);
    air(out, 120, 580, .003, .027, .6);
    if (slice) air(out, 780, 4200, .003, .028, .68);
    if (!volley) air(out, 300, 1620, .006, .048, .18);
    return bake(out, serve ? .98 : slice ? .68 : volley ? .72 : .92, .125);
  }
  // Short extra layers keep timbre independent of ball speed. A centred
  // impact excites the string bed. An edge strike rattles the rigid frame.
  function stringBed() {
    const out = clip(.37);
    mode(out, 132, .031, .38, .53);
    mode(out, 557, .025, .23, .053);
    mode(out, 821, .018, .13, .062);
    mode(out, 1263, .010, .074, .03);
    air(out, 1680, 7460, .00006, .004, .89);
    air(out, 750, 3680, .001, .009, .35);
    return bake(out, .70, .136);
  }
  function frame() {
    const out = clip(.26);
    mode(out, 208, .021, .30, .32);
    mode(out, 366, .026, .20, .06);
    mode(out, 983, .008, .12, .12);
    mode(out, 1637, .006, .077, .02, 189);
    air(out, 465, 2980, .00007, .007, 1.32);
    air(out, 612, 2600, .0005, .006, .65, 215);
    mode(out, 257, .013, .12, .10, 203);
    return bake(out, .62, .068);
  }
  function compression() {
    const out = clip(.41);
    mode(out, 97, .041, .44, .98);
    mode(out, 151, .031, .27, .59);
    air(out, 95, 768, .0003, .026, 1.06);
    air(out, 430, 4200, .0001, .006, .92);
    air(out, 123, 950, .009, .051, .21);
    return bake(out, .81, .149);
  }
  function grassStep() {
    const out = clip(.17), f = .90 + rand() * .22;
    // The shoe first brushes the turf, then compresses it under the sole.
    air(out, 760, 3520, .002, .015, .13);
    air(out, 145, 826, .0009, .018, .52, 155);
    mode(out, 81*f, .021, .09, .55, 142);
    mode(out, 143*f, .011, .034, .24, 253);
    air(out, 275, 1850, .0017, .015, .21, 580);
    for (let i = 0; i < 12; ++i)
      air(out, 965, 3810, .0006, .002, .054, Math.floor(rand()*1320));
    return bake(out, .172);
  }
  function ambient() {
    const out = clip(5);
    let lo = 0, mid = 0, hi = 0;
    for (let i = 0; i < out.length; i++) {
      const n = noise();
      lo += .035 * (n - lo); mid += .17 * (n - mid); hi += .32 * (n - hi);
      out[i] = ((mid - lo) + .11 * (hi - mid)) * Math.min(1, i / 1800, (out.length - i - 1) / 1800);
    }
    return bake(out, .009);
  }
  function applause() {
    const out = clip(2.15), hands = [];
    for (let j = 0; j < 10; j++) {
      const c = clip(.105), f = .72 + rand() * .65;
      air(c, 400*f, 3200*f, .0002, .009, .91);
      air(c, 1700*f, 5800*f, .0001, .004, .36);
      mode(c, 760*f, .005, .14, .48);
      mode(c, 1110*f, .004, .13, .35);
      hands.push(c);
    }
    for (let j = 0; j < 64; j++) {
      const pace = .20 + rand() * .15, amp = .04 + rand() ** 4 * .14;
      for (let t = rand() * .55; t < 1.9; t += pace + noise() * .027) {
        const c = hands[Math.floor(rand() * hands.length)];
        const k = amp * Math.min(1, 7 * t, (1.90 - t) ** 1.5);
        for (let i = 0, start = (t * rate) | 0; i < c.length; i++) out[start + i] += c[i] * k;
      }
    }
    air(out, 170, 1080, .20, .60, .39);
    air(out, 440, 2100, .20, .53, .20);
    for (let i = 0; i < out.length; i++) out[i] *= Math.min(1, (out.length - i) / 10000);
    return bake(out, .38, .085);
  }
  function build() {
    for (const kind of ['drive','slice','volley','serve']) samples[kind] = racket(kind);
    let out = clip(.28);
    mode(out, 111, .022, .45, .87);
    mode(out, 227, .009, .18, .35);
    air(out, 120, 1280, .0005, .011, 1.1);
    air(out, 1200, 4250, .0001, .007, .24);
    samples.bounce = bake(out, .42, .06);
    out = clip(.45);
    air(out, 170, 1300, .003, .041, .88);
    air(out, 610, 3950, .001, .031, .48);
    mode(out, 89, .048, .18, .52);
    for (let j = 0; j < 17; j++) air(out, 600, 4100, .0003, .004, .2, (rand()*3800)|0);
    samples.net = bake(out, .43, .068);
    out = clip(.18);
    air(out, 520, 2750, .008, .024, .75);
    mode(out, 147, .012, .086, .3);
    samples.toss = bake(out, .112);
    samples.crowd = ambient();
    samples.applause = applause();
    samples.stringBed = stringBed();
    samples.frame = frame();
    samples.compression = compression();
    for (let i=0;i<4;i++) samples['grass'+i] = grassStep();
  }
  function prepare() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { unavailable = true; return; }
    ctx = new AC({latencyHint:'interactive'});
    bus = ctx.createGain();
    bus.gain.value = .79;
    bus.connect(ctx.destination);
    build();
  }
  // Open the audio device during page setup, but start no sources until a
  // gesture. Some browsers require even construction to happen on a gesture.
  try { prepare(); } catch { ctx = bus = null; }
  function unlock() {
    if (!enabled || paused || unavailable) return;
    try {
      if (!ctx) prepare();
      if (!ctx) return;
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
      if (!crowd) {
        crowd = ctx.createBufferSource();
        crowd.buffer = samples.crowd;
        crowd.loop = true;
        crowd.connect(bus);
        crowd.start();
      }
    } catch { unavailable = true; }
  }
  function play(name, gain = 1, x = 0, pitch = 1) {
    if (!enabled || paused || unavailable || !ctx || !crowd || !samples[name]) return;
    const src = ctx.createBufferSource(), level = ctx.createGain();
    const pan = ctx.createStereoPanner && ctx.createStereoPanner();
    src.buffer = samples[name];
    src.playbackRate.value = pitch * (1 + noise() * .036);
    level.gain.value = gain;
    src.connect(level);
    if (pan) {
      pan.pan.value = Math.max(-.65, Math.min(.65, x * .09));
      level.connect(pan);
      pan.connect(bus);
    } else level.connect(bus);
    active.add(src);
    src.onended = () => {
      active.delete(src); src.disconnect(); level.disconnect(); if (pan) pan.disconnect();
    };
    src.start();
  }
  function sync() {
    if (unavailable) return;
    if (enabled && !paused) {
      unlock();
      if (bus) bus.gain.setTargetAtTime(.79, ctx.currentTime, .012);
    } else if (bus) {
      bus.gain.setTargetAtTime(0, ctx.currentTime, .005);
      active.forEach(src => src.stop(ctx.currentTime + .03));
    }
  }
  return {
    unlock,
    setEnabled(v) { enabled = !!v; sync(); },
    pause(v) { paused = !!v; sync(); },
    hit(type, speed = 100, x = 0, quality = 1, power = 0) {
      const v = clamp(speed / 174), q = clamp(quality), p = clamp(power);
      const sweet = clamp((q - .57) / .43);
      const snap = sweet * sweet * (3 - 2 * sweet);
      const strength = type === 'serve' ? .88 * v : type === 'slice' ? .16 * p : p;
      const dry = .306 + .18*v + .18*q + .138*strength;
      play(type, dry, x, .91 + .102*v + .048*q);
      if (snap > .02) play('stringBed', snap * (.221+.113*strength) * (type === 'slice' ? .33 : 1), x, .978 + .084*v);
      if (snap < .98) play('frame', (.092 + .46*(1-q)) * (1-snap), x, .914 + .096*v);
      if (strength > .12) play('compression', .402*strength*(.44+.56*q), x, 1.045-.13*strength);
    },
    step(x = 0, strength = .5) {
      if (!ctx || !crowd || !enabled || paused || unavailable || strength < .045) return;
      const s = clamp(strength);
      // Suppress near-simultaneous footsteps from the other baseline.
      if (ctx.currentTime - lastStep < .047 && s < .48) return;
      lastStep = ctx.currentTime;
      sole = (sole + (rand()<.45 ? 3 : 1)) % 4;
      play('grass'+sole, .046 + .727*s, x, 1.104 - .221*s + .047*noise());
    },
    bounce(x) { play('bounce', .87 + rand() * .13, x); },
    net() { play('net'); },
    toss() { play('toss'); },
    cheer(won, intensity = 1) {
      const energy = clamp(intensity, 1.6);
      if (energy > .01) play('applause', (won ? .95 : .63)*Math.sqrt(energy), 0, 1.094-.097*energy);
    }
  };
}
