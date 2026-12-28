// 影掘り • Original score in D, played by a small Web Audio ensemble.
// Each column is an eighth note. Negative pitches are below middle D.
const melody = [
  [12, , 7, 8, 7, , 5, 7],
  [0, , , 5, 1, , 0],
  [5, , 7, , 12, 13, 12, 7],
  [8, , 5, 7, , , , 0],
  [12, , , , 7, , , 8],
  [5, , , 7, 8, , 7],
  [1, , 5, , 0, , , 1],
  [0, , , , -5, , 5, 7],
  [12, 13, 12, , 7, , 8, 12],
  [17, , 13, 12, , , 7],
  [8, , 5, , 7, 8, 7, 5],
  [1, , 0, , , , -5],
  [5, , , 7, 8, , , 5],
  [7, , , , 0, , 5, 1],
  [0, , -5, , 0, , 1, 5],
  [0, , , , , 5, 7, 8],
]
const wind = {
  32: [19, 4],
  36: [20, 1.6],
  38: [19, 2],
  40: [17, 5],
  46: [13, 1.8],
  48: [12, 6.6],
  55: [7, 1],
  56: [12, 3.5],
  96: [17, 3.8],
  100: [19, 3],
  104: [20, 2.7],
  107: [19, 3.8],
  112: [13, 1.9],
  114: [12, 8],
}
const bass = [-24, -24, -19, -17, -16, -19, -17, -24, -24, -19, -16, -17, -19, -17, -24, -24]
const cooldown = {
  dig: 0.07,
  slash: 0.07,
  hit: 0.055,
  kill: 0.09,
  coin: 0.055,
  hurt: 0.2,
  ui: 0.04,
  dirt: 0.087,
  rock: 0.098,
  crack: 0.105,
  gem: 0.135,
  burst: 0.21,
  shard: 0.09,
  sail: 0.25,
  warn: 0.25,
  toss: 0.25,
  boom: 0.16,
}
const hz = (n) => 293.665 * 2 ** (n / 12)
const beat = 30 / 112

let ctx, music, mix, noise, strings, flute, timer, sleep
let enabled = false,
  paused = false,
  next = 0,
  step = 0
const recent = new Map()
const live = new Set()
function init() {
  const Audio = window.AudioContext || window.webkitAudioContext
  if (!Audio) return
  ctx = new Audio()
  next = 0
  live.clear()
  recent.clear()
  mix = ctx.createGain()
  mix.gain.value = 0
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -11
  limiter.knee.value = 10
  limiter.ratio.value = 5
  limiter.attack.value = 0.004
  mix.connect(limiter).connect(ctx.destination)

  music = ctx.createGain()
  music.gain.value = 0
  music.connect(mix)
  const delay = ctx.createDelay(),
    echo = ctx.createGain()
  delay.delayTime.value = beat * 1.5
  echo.gain.value = 0.23
  music.connect(delay).connect(echo).connect(mix)
  echo.connect(delay)

  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const samples = noise.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
  const wave = (a) => ctx.createPeriodicWave(new Float32Array(a.length), Float32Array.from(a))
  strings = wave([0, 1, 0.4, 0.13, 0.08, 0.18, 0.06, 0.025, 0.04, 0.017])
  flute = wave([0, 1, 0.09, 0.18, 0.04, 0.03])
}

// One envelope for pitched notes and filtered bursts. Nodes expire on their own.
function note(t, type, pitch, end, duration, volume, bus = mix, attack = 0.004) {
  if (live.size >= 65) return
  const gain = ctx.createGain()
  const src = type === 'air' ? ctx.createBufferSource() : ctx.createOscillator()
  let tone = src
  if (type === 'air') {
    src.buffer = noise
    tone = ctx.createBiquadFilter()
    tone.type = 'bandpass'
    tone.Q.value = 1.55
    src.connect(tone)
  } else if (typeof type === 'string') src.type = type
  else src.setPeriodicWave(type)
  tone.frequency.setValueAtTime(pitch, t)
  tone.frequency.exponentialRampToValueAtTime(end, t + duration * (type === strings ? 0.12 : 0.74))
  const amp = gain.gain
  amp.setValueAtTime(0, t)
  amp.linearRampToValueAtTime(volume, t + attack)
  if (type === flute) {
    // Small undulations in breath and pitch.
    for (let d = 0.18; d < duration * 0.74; d += 0.095) {
      src.detune.linearRampToValueAtTime(Math.sin(d * 32) * 14, t + d)
    }
    amp.linearRampToValueAtTime(volume * 0.78, t + duration * 0.66)
  }
  amp.exponentialRampToValueAtTime(0.0002, t + duration)
  tone.connect(gain).connect(bus)
  live.add(src)
  src.onended = () => live.delete(src)
  if (type === 'air') src.start(t, Math.random() * 0.5)
  else src.start(t)
  src.stop(t + duration + 0.01)
}

function drum(t, v, low) {
  note(t, 'sine', low ? 142 : 211, low ? 52 : 93, low ? 0.53 : 0.28, v, music)
  note(t, 'air', low ? 1250 : 2300, 460, 0.12, v * 0.6, music)
}
// Below ground only the bass, a lone flute and dripping water remain.
let mood = 'field'
function hush(t, i) {
  const n = i % 128, bar = n >> 3, k = n % 8
  const root = bass[bar]
  if (k === 0) {
    const p = hz(root)
    note(t, 'triangle', p * 1.01, p, 2.1, 0.17, music, 0.05)
    note(t, 'sine', p * 1.5, p * 1.5, 1.8, 0.05, music, 0.3)
  }
  if (k === 5 && bar % 2) drum(t, 0.09, true)
  if ((n * 7) % 11 === 3) note(t, 'sine', hz(24 + ((n * 5) % 12)), hz(22 + ((n * 5) % 12)), 0.3, 0.03, music)
  const key = melody[bar][k]
  if (key != null && bar % 4 !== 3 && k % 2 === 0) {
    const p = hz(key - 12)
    note(t, strings, p * 1.02, p, 1.5, 0.075, music)
  }
  if (wind[n] && n > 40) note(t, flute, hz(wind[n][0] - 12) * 0.98, hz(wind[n][0] - 12), beat * wind[n][1] * 1.4, 0.05, music, 0.12)
}
function war(t, i) {
  const n = i % 128, bar = n >> 3, k = n % 8
  score(t, i)
  if (k % 2 === 0 || (bar % 2 && k === 7)) drum(t, k === 0 ? 0.3 : 0.17, k % 4 === 0)
  const p = hz(bass[bar] + (k % 4 === 3 ? 13 : k % 2 ? 12 : 0))
  note(t, 'sawtooth', p, p, 0.17, 0.045, music)
}
function score(t, i) {
  const n = i % 128,
    bar = n >> 3,
    k = n % 8,
    alt = Math.floor(i / 128) % 2
  const root = bass[bar]
  if (k === 0 || k === 4 || (k === 7 && bar % 2 === 1))
    drum(t, k === 0 ? 0.26 : k === 4 ? 0.16 : 0.1, k === 0 || (k === 4 && bar % 4 === 0))
  if (k === 2 || k === 6 || (k === 5 && bar % 4 === 3))
    note(t, 'air', 4900, 2500, 0.09, k === 6 ? 0.075 : 0.044, music)
  if (k === 0 || k === 3 || k === 6) {
    const p = hz(root + (k === 3 ? 12 : 0))
    note(t, 'triangle', p * 1.02, p, k === 0 ? 1.2 : 0.77, k === 0 ? 0.19 : 0.086, music)
  }
  let key = melody[bar][k]
  if (alt && k === 7 && key == null && bar % 2) key = 12
  if (key != null) {
    const p = hz(key)
    note(t, strings, p * 1.028, p, k % 2 ? 0.55 : 1.04, k % 2 ? 0.088 : 0.132, music)
    if (!k || (alt && k === 4)) note(t + 0.022, strings, p / 2, p / 2, 0.84, 0.059, music)
  }
  if (wind[n]) {
    const [key, len] = wind[n],
      p = hz(key - (alt ? 12 : 0))
    note(t, flute, p * 0.975, p, beat * len, 0.073, music, 0.087)
    note(t, 'air', p * 3.1, p * 1.9, beat * len * 0.5, 0.021, music, 0.048)
  }
}
function tick() {
  if (!enabled || paused || ctx.state !== 'running' || document.hidden) return
  const now = ctx.currentTime
  // After a slow frame or a hidden tab, never replay a backlog of beats.
  if (next < now) next = now + 0.015
  while (next < now + 0.19) {
    ;(mood === 'crypt' ? hush : mood === 'boss' ? war : score)(next, step++)
    next += beat * (mood === 'crypt' ? 1.22 : mood === 'boss' ? 0.8 : 1)
  }
}
function transport() {
  clearInterval(timer)
  if (!ctx) return
  const run = enabled && !paused
  music.gain.setTargetAtTime(run ? 0.37 : 0, ctx.currentTime, 0.045)
  if (run) {
    tick()
    timer = setInterval(tick, 70)
  }
}
function effect(event) {
  const t = ctx.currentTime
  if (t - (recent.get(event) ?? -1) < (cooldown[event] ?? 0.14)) return
  recent.set(event, t)
  const r = 0.94 + Math.random() * 0.12
  const chime = (keys, delay = 0.074, v = 0.15) =>
    keys.forEach((k, i) => {
      const p = hz(k)
      note(t + i * delay, 'sine', p * 1.01, p, 0.63, v)
      note(t + i * delay, strings, p * 2, p * 2, 0.23, v * 0.33)
    })
  switch (event) {
    case 'warn':
      // A short wooden double strike, distinct from the melodic pickup cues.
      for (const [offset, pitch] of [
        [0, 740],
        [0.084, 1075],
      ]) {
        note(t + offset, 'triangle', pitch * 1.09, pitch, 0.116, 0.17, mix, 0.002)
        note(t + offset, 'sine', pitch * 1.78, pitch * 1.68, 0.172, 0.095)
        note(t + offset, 'air', 4600, 1850, 0.052, 0.19, mix, 0.001)
      }
      break
    case 'toss':
      note(t, 'air', 460, 4800, 0.194, 0.47, mix, 0.021)
      note(t, 'triangle', 180, 62, 0.127, 0.18)
      note(t + 0.029, 'sine', 565, 1290, 0.188, 0.11, mix, 0.019)
      note(t + 0.126, 'sine', 1090, 760, 0.211, 0.067, mix, 0.023)
      note(t + 0.057, 'air', 5800, 3200, 0.31, 0.24)
      break
    case 'boom':
      // Crack, descending body, and a softer roll as the earth breaks apart.
      note(t, 'air', 4910 * r, 390, 0.166, 0.61, mix, 0.001)
      note(t, 'triangle', 231 * r, 55, 0.262, 0.29, mix, 0.002)
      note(t + 0.009, 'sine', 112, 34, 0.68, 0.52)
      note(t + 0.013, 'air', 570, 94, 0.86, 0.84, mix, 0.013)
      note(t + 0.065, 'air', 1780, 180, 0.57, 0.48, mix, 0.041)
      for (const delay of [0.114, 0.163, 0.25, 0.33]) {
        note(t + delay, 'air', 1200 + Math.random() * 1950, 192, 0.156, 0.16, mix, 0.002)
      }
      break
    case 'ui':
      note(t, strings, 680, 530, 0.15, 0.105)
      break
    case 'dig':
      note(t, 'triangle', 192 * r, 56, 0.19, 0.29)
      note(t, 'air', 940 * r, 225, 0.24, 0.52)
      note(t + 0.045, 'air', 3100 * r, 610, 0.16, 0.26)
      break
    case 'dirt':
      // A soft thump followed by two light showers of grit.
      note(t, 'sine', 233 * r, 68, 0.15, 0.25)
      note(t, 'air', 1370 * r, 262, 0.19, 0.45)
      note(t + 0.033, 'air', 3690 * r, 572, 0.107, 0.23)
      note(t + 0.083, 'air', 2160, 472, 0.16, 0.14)
      break
    case 'rock':
      // A short metallic tap over a heavier body resonance.
      note(t, 'air', 5010 * r, 1450, 0.066, 0.38)
      note(t, 'triangle', 348 * r, 127, 0.141, 0.21)
      note(t, 'sine', 1625 * r, 1510 * r, 0.164, 0.102)
      note(t + 0.014, 'sine', 2324 * r, 2311 * r, 0.237, 0.047)
      note(t + 0.045, 'air', 810, 183, 0.17, 0.18)
      break
    case 'crack':
      // The individual fragments snap at slightly different times.
      note(t, 'air', 6500 * r, 1750, 0.087, 0.45, mix, 0.001)
      note(t, 'triangle', 467 * r, 114, 0.097, 0.156)
      for (const delay of [0.021, 0.051, 0.094]) {
        const f = 1690 + 2960 * Math.random()
        note(t + delay * r, 'air', f, f * 0.17, 0.066, 0.27, mix, 0.001)
      }
      note(t + 0.072, 'triangle', 179 * r, 59, 0.184, 0.16)
      break
    case 'gem':
      note(t, 'air', 5410, 1970, 0.07, 0.156)
      note(t, 'sine', hz(24) * 1.03, hz(24), 0.46, 0.139)
      note(t + 0.039, 'sine', hz(31), hz(31), 0.5, 0.084)
      note(t + 0.117, 'sine', hz(36), hz(36), 0.62, 0.048)
      break
    case 'burst':
      note(t, 'air', 3910, 199, 0.35, 0.56, mix, 0.002)
      note(t, 'triangle', 217 * r, 41, 0.42, 0.33)
      note(t + 0.026, 'sine', 105, 36, 0.64, 0.4)
      note(t + 0.058, 'air', 830, 79, 0.71, 0.57, mix, 0.028)
      note(t + 0.189, 'air', 2310, 220, 0.28, 0.19)
      break
    case 'shard':
      note(t, 'air', 1090, 7110, 0.149, 0.24, mix, 0.034)
      note(t + 0.015, 'sine', 3015 * r, 710, 0.169, 0.072, mix, 0.016)
      note(t + 0.036, 'air', 5311, 705, 0.22, 0.25)
      break
    case 'ascend':
      note(t, 'air', 160, 3100, 0.76, 0.39, mix, 0.13)
      note(t, 'sine', hz(-12), hz(12), 0.52, 0.11, mix, 0.06)
      chime([0, 7, 12, 17], 0.099, 0.075)
      break
    case 'emerge':
      note(t, 'air', 2060, 310, 0.33, 0.19)
      chime([19, 24, 31], 0.05, 0.084)
      break
    case 'sail':
      note(t, 'air', 321 * r, 2380, 0.69, 0.38, mix, 0.141)
      note(t + 0.056, 'air', 1360, 387, 0.81, 0.31, mix, 0.19)
      note(t + 0.031, 'sine', hz(0), hz(12), 0.395, 0.076, mix, 0.052)
      note(t + 0.116, 'sine', hz(7), hz(19), 0.45, 0.036, mix, 0.085)
      break
    case 'slash':
      note(t, 'air', 720 * r, 5800, 0.18, 0.38, mix, 0.039)
      note(t + 0.037, 'air', 3800 * r, 320, 0.22, 0.23)
      note(t + 0.044, 'sine', 2010 * r, 1290, 0.27, 0.049)
      break
    case 'dash':
      note(t, 'air', 3800, 130, 0.4, 0.42, mix, 0.042)
      note(t, 'triangle', 390, 62, 0.23, 0.12)
      break
    case 'hit':
      note(t, 'air', 3900 * r, 440, 0.13, 0.55)
      note(t, 'sine', 266 * r, 51, 0.18, 0.35)
      break
    case 'hurt':
      note(t, 'sawtooth', 183, 55, 0.32, 0.135)
      note(t, 'triangle', 138, 41, 0.47, 0.32)
      note(t, 'air', 950, 150, 0.33, 0.39)
      break
    case 'kill':
      note(t, 'triangle', 420 * r, 92, 0.34, 0.17)
      note(t, 'air', 2470, 290, 0.42, 0.42)
      break
    case 'coin':
      chime([19, 24], 0.047, 0.089)
      break
    case 'loot':
      chime([7, 12, 17, 19, 24])
      break
    case 'level':
      chime([0, 7, 12, 17, 19, 24, 31], 0.085)
      break
    case 'spell':
      note(t, 'air', 260, 3900, 0.65, 0.5, mix, 0.126)
      note(t + 0.105, 'sine', 220, 42, 0.68, 0.32)
      chime([5, 7, 12, 13, 19, 24], 0.04, 0.117)
      break
    case 'gate':
      note(t, 'air', 340, 1700, 1, 0.21, mix, 0.26)
      chime([0, 5, 7, 12, 19, 24], 0.123)
      break
    case 'boss':
      for (const d of [0, 0.18, 0.49]) {
        note(t + d, 'sine', 136, 44, 0.74, 0.43)
        note(t + d, 'air', 730, 181, 0.38, 0.39)
      }
      note(t, 'triangle', 117, 69, 1.4, 0.17, mix, 0.2)
      break
    case 'pin':
      // Steel through paper into wood.
      note(t, 'air', 5200, 900, 0.05, 0.5, mix, 0.001)
      note(t, 'sine', 196, 62, 0.24, 0.62, mix, 0.001)
      note(t, 'triangle', 640, 210, 0.11, 0.3, mix, 0.001)
      note(t + 0.03, 'sine', 1480, 1462, 0.34, 0.06)
      break
    case 'paper':
      for (const d of [0, 0.06, 0.13, 0.21]) note(t + d, 'air', 2600 + d * 9000, 5200, 0.09, 0.2, mix, 0.02)
      break
    case 'find':
      chime([12, 19], 0.09, 0.1)
      break
    case 'win':
      chime([7, 12, 19, 24], 0.07, 0.12)
      break
    case 'kodama':
      for (const d of [0, 0.11, 0.2, 0.27, 0.33]) note(t + d, 'triangle', 1350 - d * 900, 900 - d * 600, 0.07, 0.2, mix, 0.002)
      chime([24, 31, 36], 0.12, 0.07)
      break
    case 'equip':
      note(t, 'air', 6200, 2400, 0.09, 0.3, mix, 0.004)
      note(t + 0.03, 'sine', 1900, 2250, 0.26, 0.07)
      break
    case 'forge':
      for (const d of [0, 0.16]) {
        note(t + d, 'sine', 2350, 2320, 0.5, 0.12, mix, 0.001)
        note(t + d, 'sine', 3710, 3690, 0.32, 0.06, mix, 0.001)
        note(t + d, 'air', 6400, 2100, 0.06, 0.42, mix, 0.001)
      }
      break
    case 'unlock':
      for (const d of [0, 0.09, 0.3]) note(t + d, 'air', 3400, 700, 0.06, 0.36, mix, 0.001)
      note(t + 0.32, 'air', 420, 90, 0.8, 0.5, mix, 0.12)
      chime([0, 7, 12], 0.1, 0.1)
      break
    case 'gate2':
      note(t, 'air', 700, 140, 0.5, 0.55, mix, 0.02)
      note(t + 0.24, 'sine', 120, 42, 0.36, 0.5)
      note(t + 0.24, 'triangle', 410, 190, 0.2, 0.2)
      break
    case 'sense':
      note(t, 'sine', 420, 1500, 0.7, 0.1, mix, 0.1)
      chime([12, 19, 26], 0.13, 0.06)
      break
    case 'pill':
      note(t, 'sine', 420, 640, 0.1, 0.16)
      note(t + 0.1, 'sine', 520, 820, 0.12, 0.16)
      chime([12, 16, 19], 0.06, 0.07)
      break
    case 'roar':
      note(t, 'sawtooth', 150, 52, 0.9, 0.2, mix, 0.06)
      note(t, 'air', 700, 160, 0.95, 0.6, mix, 0.08)
      break
    case 'dead':
      ;[7, 1, 0, -12].forEach((k, i) => note(t + i * 0.207, strings, hz(k), hz(k) * 0.975, 1.48, 0.22))
      break
  }
}

// 'on' is safe to call on every gesture, including after a mobile interruption.
export function audio(event) {
  try {
    if (event === 'on') {
      if (!ctx || ctx.state === 'closed') {
        enabled = false
        init()
      }
      if (!ctx) return
      clearTimeout(sleep)
      if (ctx.state !== 'running') ctx.resume().catch(() => {})
      if (enabled) return
      enabled = true
      mix.gain.setTargetAtTime(0.81, ctx.currentTime, 0.014)
      transport()
    } else if (event === 'off') {
      if (!enabled) return
      enabled = false
      transport()
      mix.gain.setTargetAtTime(0, ctx.currentTime, 0.009)
      sleep = setTimeout(() => {
        if (enabled) return
        for (const src of live) src.stop()
        live.clear()
        ctx.suspend().catch(() => {})
      }, 70)
    } else if (event.startsWith('mood:')) {
      mood = event.slice(5)
    } else if (event === 'pause' || event === 'resume') {
      if (paused === (event === 'pause')) return
      paused = !paused
      transport()
    } else if (enabled) effect(event)
  } catch {
    // Browsers may deny audio access. Gameplay remains usable without sound.
  }
}
