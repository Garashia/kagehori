import { inFrame, guides } from './signals.js?v=7.0.0'
import { direct } from './encounter.js?v=7.0.0'
import { View } from './scene.js?v=7.0.0'
import { Run, create, floor, enrol, nextXP, zone, zones, arts, hues, title, pillCap, clamp, dist, TAU } from './core.js?v=7.0.0'
import { roomNames } from './delve.js?v=7.0.0'
import { Chart, radar, horizon, explored, plan, stamp, pin } from './chart.js?v=7.0.0'
import { menus, itemIcon } from './menus.js?v=7.0.0'
import { marks, done, mark } from './wilds.js?v=7.0.0'
import { lords, kinds } from './bestiary.js?v=7.0.0'
import { errands, relics, sets, boostText } from './relics.js?v=7.0.0'
import { uniques, arms } from './arsenal.js?v=7.0.0'
import { icon } from './icons.js?v=7.0.0'
import { audio } from './audio.js?v=7.0.0'
const $ = (id) => document.getElementById(id),
  ui = (id, html) => {
    if ($(id).textContent !== String(html)) $(id).textContent = html
  }
document.querySelectorAll('[data-icon]').forEach((e) => (e.innerHTML = icon(e.dataset.icon)))
const key = 'kagehori.v7',
  former = 'kagehori.v6'
let preview,
  previewTime = 0,
  state = 'title',
  run,
  view,
  saved,
  sound = true,
  storageOK = true,
  toastID,
  hintID,
  clock = 0,
  modalParent = ''
let input = { x: 0, z: 0 },
  pressed = {},
  held = {},
  queued = {},
  stickID = null,
  origin,
  cameraDrag = null,
  bore = null,
  keyTilt = 0,
  aiming = null,
  popups = [],
  pins = [],
  galloping = false,
  rested = 0,
  chart = null
try {
  const s = JSON.parse(localStorage.getItem(key))
  if (s?.version === 7 && s.p && Array.isArray(s.strokes)) saved = s
  else {
    // The land was redrawn in this edition. The ninja and the realm remain.
    const old = JSON.parse(localStorage.getItem(former))
    if (old?.version === 6 && old.p) saved = JSON.parse(JSON.stringify(floor(enrol({ ...old.p, choices: old.p.choices || [] }), old.d || 1)))
  }
  sound = localStorage.getItem(key + '.sound') !== 'off'
} catch {
  storageOK = false
}
function save() {
  if (!run) return
  saved = run.snapshot()
  try {
    localStorage.setItem(key, JSON.stringify(saved))
  } catch {
    storageOK = false
  }
}
function soundIcon() {
  document.querySelectorAll('.sound').forEach((el) => {
    el.innerHTML = icon(sound ? 'sound' : 'mute')
    el.title = sound ? '音を消す' : '音を出す'
    el.setAttribute('aria-pressed', sound)
    el.onclick = () => {
      sound = !sound
      audio(sound ? 'on' : 'off')
      soundIcon()
      try {
        localStorage.setItem(key + '.sound', sound ? 'on' : 'off')
      } catch {}
    }
  })
  document.querySelectorAll('.screen').forEach((el) => {
    if (!document.fullscreenEnabled && !document.webkitFullscreenEnabled) el.hidden = true
    el.onclick = async () => {
      try {
        if (document.fullscreenElement || document.webkitFullscreenElement)
          await (document.exitFullscreen || document.webkitExitFullscreen).call(document)
        else
          await (
            document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen
          ).call(document.documentElement)
      } catch {
        el.hidden = true
      }
    }
  })
}
function resumeAudio() {
  if (sound) audio('on')
}
function titleInfo() {
  $('titleReset').hidden = !saved
  $('start').querySelector('span').textContent = saved ? '続きから' : 'いざ、出陣'
  $('record').textContent = saved
    ? '第 ' + saved.d + ' 域　／　Lv. ' + saved.p.level + '　／　神器 ' + Object.keys(saved.p.uniques || {}).length + '　秘宝 ' + Object.keys(saved.p.relics || {}).length
    : storageOK
      ? ''
      : 'この環境では進行を保存できません'
}
titleInfo()
soundIcon()
for (let i = 0; i < 54; i++) {
  const a = document.createElement('i'),
    r = Math.random
  a.style.cssText =
    'left:' +
    r() * 97 +
    '%;width:' +
    (r() * 2 + 0.7) +
    'px;height:' +
    (r() * 4 + 1) +
    'px;animation-duration:' +
    (r() * 8 + 5) +
    's;animation-delay:-' +
    r() * 15 +
    's'
  $('sparks').appendChild(a)
}
const tip = $('tips').getContext('2d')
const coarse = matchMedia('(pointer:coarse)')
const actionKeys = {
  KeyJ: 'attack',
  KeyK: 'dash',
  Space: 'jump',
  KeyL: 'spell',
  KeyF: 'dig',
  KeyQ: 'down',
  KeyX: 'up',
  KeyC: 'ascend',
  KeyG: 'use',
  KeyV: 'sense',
  KeyZ: 'swap',
  KeyH: 'pill',
}
let mapTimer = 0,
  delayedAttack = 0,
  last = 0,
  bank = 0,
  ready = false,
  shownAscentHint = false
function resize() {
  if (view) {
    view.resize()
    if (state === 'title' && view.w) view.draw(0)
  }
  const ratio = Math.min(devicePixelRatio, 1.5)
  $('tips').width = innerWidth * ratio
  $('tips').height = innerHeight * ratio
  tip.setTransform(ratio, 0, 0, ratio, 0, 0)
  if (run && view && state !== 'title') {
    view.draw(0)
    updateHUD(0)
  }
}
addEventListener('resize', resize)
resize()
function toast(message, color = '#ffdf8d', time = 2200) {
  clearTimeout(toastID)
  $('toast').textContent = message
  $('toast').style.color = color
  toastID = setTimeout(() => ($('toast').textContent = ''), time)
}
function hint(text, ms = 4600) {
  clearTimeout(hintID)
  $('hint').innerHTML = text
  delete $('hint').dataset.ascent
  if (ms) hintID = setTimeout(() => ($('hint').textContent = ''), ms)
}
// Small finds scroll by at the side; big ones get a stamped banner.
function feed(text, color = '#fff3d9') {
  const li = document.createElement('li')
  li.textContent = text
  li.style.setProperty('--c', color)
  $('feed').prepend(li)
  while ($('feed').children.length > 5) $('feed').lastChild.remove()
  setTimeout(() => li.classList.add('gone'), 3600)
  setTimeout(() => li.remove(), 4200)
}
const banners = []
let bannerID
function banner(mark, head, sub = '', color = '#ffc965', time = 2600) {
  if (banners.length > 5) banners.splice(1, 1)
  banners.push([mark, head, sub, color, time])
  if (!bannerID) nextBanner()
}
function nextBanner() {
  const b = banners.shift(), el = $('banner')
  bannerID = null
  el.hidden = !b
  if (!b) return
  el.firstElementChild.textContent = b[0]
  el.querySelector('strong').textContent = b[1]
  el.querySelector('span').textContent = b[2]
  el.style.setProperty('--c', b[3])
  el.style.animation = 'none'
  void el.offsetWidth
  el.style.animation = ''
  bannerID = setTimeout(nextBanner, banners.length ? Math.min(1900, b[4]) : b[4])
}
const sounds = {
  take: 'coin', blast: 'burst', smash: 'rock', jump: 'sail', land: 'dirt', return: 'gate', waystone: 'gate', discover: 'find', clear: 'win', cleared: 'win',
  errand: 'win', prayer: 'gate', kodama: 'kodama', relic: 'level', relicarm: 'level', secret: 'win', trial: 'gate', ring: 'gem', general: 'boss', lord: 'boss',
  roar: 'roar', triumph: 'level', shatter: 'burst', armor: 'rock', break: 'crack', collapse: 'crack', slam: 'boom', impact: 'crack', dive: 'dirt', rise: 'dirt',
  unlock: 'unlock', shutter: 'gate2', lantern: 'gem', hook: 'shard', bolt: 'crack', gather: 'spell', sense: 'sense', pill: 'pill', swap: 'equip', plunge: 'hurt',
  spring: 'gate', rank: 'win', curse: 'boss', map: 'paper', enter: 'gate2', lid: 'burst', draught: 'sail', renew: 'boss',
}
const silent = new Set(['text', 'room', 'ward', 'link', 'outside'])
const numerals = '〇一二三四五'
let found = []
function event(type, q, v, i, a) {
  view.effect(type, q, v, i, a)
  if (!silent.has(type))
    audio(
      type === 'dig'
        ? ['dirt', 'dirt', 'gem', 'gem', 'burst', 'rock', 'dirt', 'dirt', 'rock', 'crack', 'rock', 'crack', 'rock'][v] || 'dig'
        : type === 'slash' && a === 'bow' ? 'shard' : type === 'slash' && a === 'cannon' ? 'boom' : sounds[type] || type,
    )
  const pop = (txt, color, scale = 1) =>
    popups.push({ x: q.x, y: q.y, z: q.z, h: q.kind === 'boss' ? 2.55 : q.girth ? 3 : 1.62, txt, color, scale, t: 0 })
  switch (type) {
    case 'text': return pop(v, i)
    case 'hit': return pop(v + (i ? '!' : ''), i ? '#ffd14d' : '#fff9da', i ? 1.45 : 1)
    case 'coin': return pop('+' + v + ' 両', '#ffdb62')
    case 'hurt': return pop('−' + v, '#ff6359', 1.2)
    case 'loot':
      $('bag').classList.add('new')
      return feed(v, i)
    case 'take':
      if (q.kind === 'jade') banner('玉', '勾玉を得た', `封印 ${Math.min(3, run.w.jade + 1)} / 3`, '#ffdc61')
      return
    case 'ascend':
      clearInput()
      hint('')
      $('toast').textContent = ''
      return
    case 'emerge':
      clearInput()
      return save()
    case 'waystone': return banner('火', q.name || '篝火', '篝火を解放した。地図からいつでも転移できる', '#7dffe4')
    case 'gate': return banner('門', '封印は解けた', '地図から神域へ転移し、光る鳥居をくぐれ', '#6ffff0', 4200)
    case 'discover':
      found.push(q)
      return
    case 'clear':
      if (q.kind === 'guard') banner('城', q.name + ' を鎮めた', '守り手が抱えていた勾玉の封が解けた')
      else if (q.kind === 'camp') banner('営', '野営を鎮めた', '葛籠の封が解けた', '#ff8a66')
      else if (q.kind === 'bounty') banner('首', '賞金首 討伐', q.name, '#ff5f6d')
      else if (q.kind === 'cursed') banner('呪', '呪いを祓った', '', '#e07bff')
      return
    case 'errand': return banner('任', v, i, '#ffe27a', 2300)
    case 'map':
      pins.push(v.id)
      if (state === 'shop') showPin()
      return
    case 'relic': return banner('宝', v.name, i ? `揃い効果　${i}` : boostText(v), '#ffd64f', i ? 4200 : 3200)
    case 'relicarm':
      reveals.push([v, i])
      return
    case 'kodama': return banner('木', '木霊を見つけた', v ? `贈り物　${v}` : `通算 ${run.w.p.kodama} 体`, '#b8ffc4', 2100)
    case 'prayer': return banner('祠', '祠に祈りを捧げた', '最大体力 +6　攻撃 +1%', '#8fffd2')
    case 'trial':
      if (v === 'start') banner('風', '風渡りの試練', '光の輪を順にくぐれ。疾走は有効だ', '#8fdcff', 1800)
      else banner('風', v === 'win' ? '試練を越えた' : '時間切れ', v === 'win' ? '最後の輪に褒美が現れた' : '石柱に触れれば何度でも挑める', '#8fdcff')
      return
    case 'curse': return banner('呪', '罠だ！', '現れた妖をすべて討て', '#e07bff', 1700)
    case 'general': return banner('将', '獄門将軍', '結界の中で決着をつけよ', '#ff5a5f', 2600)
    case 'ward': return toast('結界からは出られない', '#ff9aa8', 1200)
    case 'rank': return banner('一二三'[v - 1], `${kinds[q.kind].name}の弱点を見抜いた`, `与えるダメージ +${v * 8}%`, '#ff8a66', 2200)
    case 'lord': return banner('主', q.title, lords[q.form].lore, '#ff5a5f', 3200)
    case 'triumph': return banner('主', '迷宮を制した', q.title, '#ffd45e', 3200)
    case 'cleared': return q.kind === 'goal' ? toast('床の封印が崩れていく…', '#ffb7a0', 1700) : feed('仕掛けが解けた', '#ffe27a')
    case 'lid': return feed('縦穴の底に、次の階がある', '#ffe27a')
    case 'enter':
      whereabouts()
      if (v.floor === 1) banner('迷', v.name, `全${numerals[v.floors]}階　最奥に主が眠る`, '#c79bff', 2400)
      else banner('迷', `${numerals[v.floor]}ノ階`, v.last ? 'この階の奥に、迷宮の主がいる' : v.name, '#c79bff', 2200)
      if (v.floor === 1 && !i && !run.w.p.tally.crypts) hint((coarse.matches ? '「眼」の印' : '<kbd>V</kbd>') + ' 千里眼で、宝と隠し部屋の気配を探れる。岩は掘り抜ける', 6500)
      return
    case 'outside': return whereabouts()
    case 'renew': return banner('迷', q.name, '間取りが変わり、妖が再び巣食った', '#c79bff')
    case 'secret': return banner('隠', '隠し部屋を見つけた', '', '#d9b0ff')
    case 'unlock': return banner('鍵', '封じの扉が開いた', '', '#ffc531', 1700)
    case 'spring': return feed('湧き水で傷が癒えた', '#8fffd2')
    case 'room':
      if (['arena', 'key', 'treasure', 'lantern', 'goal', 'spikes', 'abyss'].includes(q.kind)) toast((q.kind === 'goal' && run.w.crypt.last ? '主の間' : roomNames[q.kind]) + (q.kind === 'lantern' ? '　四つの灯を同時に灯せ' : ''), '#e6d6ff', 1900)
      return
    case 'plunge': return toast('奈落から引き上げられた', '#ffb7a0', 1300)
    case 'sense':
      if (!v) toast('この近くには何もない', '#b6e9dd', 1200)
  }
}
const reveals = []
// Several finds in one breath share a single line.
function report() {
  if (!found.length) return
  const [s] = found, m = marks[s.kind]
  if (found.length > 1) banner('見', `${found.length} か所を見つけた`, found.map((q) => marks[q.kind][1]).filter((t, i, a) => a.indexOf(t) === i).join('・'), '#8dffe6', 2200)
  else banner(m[0], s.name || m[1], m[1] === s.name ? '地図に記した' : m[1] + 'を見つけた', m[2], 2000)
  found = []
}
function clearInput() {
  input = { x: 0, z: 0 }
  pressed = {}
  held = {}
  queued = {}
  delayedAttack = 0
  keyTilt = 0
  stickID = cameraDrag = bore = aiming = null
  galloping = false
  if (view) view.aimBomb = false
  if (run) run.w.looking = run.w.diving = false
  $('stick').removeAttribute('style')
  $('stick').firstChild.removeAttribute('style')
  document.querySelectorAll('.pressed').forEach((n) => n.classList.remove('pressed'))
}
// The nameplate at the top follows the ninja in and out of the ground.
function whereabouts() {
  const { w } = run, { crypt } = w
  $('hud').classList.toggle('inside', !!crypt)
  $('floor').innerHTML = crypt
    ? `<strong>${numerals[crypt.floor]}ノ階</strong>${crypt.name}`
    : `<strong>第 ${w.d} 域</strong>${zones[zone(w.d)]}`
  $('goal').dataset.key = $('tasks').dataset.key = ''
}
function setWorld(w) {
  run = new Run(w, event)
  view.title = false
  if (view.w !== w) view.setup(w)
  w.diving = false
  run.inFrame = (e, h) => inFrame(view, e, h)
  preview = null
  $('toast').textContent = ''
  $('use').hidden = true
  popups = []
  found = []
  clock = 0
  mapTimer = 0
  // The first step starts the clock; later worlds are already in motion.
  ready = state === 'travel'
  shownAscentHint = false
  $('title').hidden = true
  $('hud').hidden = false
  whereabouts()
  resize()
  direct(run, 0)
  hint(
    w.open
      ? '地図から神域へ転移し、光る鳥居をくぐれ'
      : coarse.matches
        ? '左で移動　右で視点　「疾走」はタップで入切'
        : '<kbd>WASD</kbd> 移動　<kbd>Shift</kbd> 疾走　<kbd>M</kbd> 地図　<kbd>V</kbd> 千里眼　<kbd>G</kbd> 調べる',
    ready ? 6000 : 0,
  )
  audio(w.crypt ? 'mood:crypt' : 'mood:field')
  if (w.p.hp <= 0) run.revive()
  save()
  if (w.through) descend()
  else if (w.p.choices.length) choice()
  else play()
}
// A curtain falls only between two realms. Everything inside one is seamless.
function travel(head, sub, make) {
  if (state === 'travel') return
  clearInput()
  state = 'travel'
  const v = $('veil')
  v.querySelector('strong').textContent = head
  v.querySelector('span').textContent = sub
  v.className = 'shut'
  setTimeout(() => {
    try {
      make()
    } finally {
      setTimeout(() => (v.className = ''), 420)
    }
  }, 360)
}
// Give up on a labyrinth: back to the grass in front of its stairs.
function flee() {
  const { mouth, f } = run.land.vaults[run.w.crypt.site]
  run.surface({ x: mouth.x - f.x * 7, z: mouth.z - f.z * 7 })
  view.settle?.()
}
function interact() {
  const act = run.use()
  if (!act) return
  audio('ui')
  if (act.kind === 'merchant') open('shop', () => ui$.shop(act.site))
}
const threat = (r = 15) => run.w.enemies.some((e) => e.hp > 0 && !e.hide && (e.front || e.girth || e.kind === 'boss') && dist(e, run.w.p) < r)
function play() {
  $('dialog').hidden = true
  state = 'play'
  clearInput()
  audio('resume')
  last = performance.now()
  bank = 0
  save()
}
function wake() {
  if (!ready) {
    ready = true
    clearTimeout(hintID)
    hintID = setTimeout(() => ($('hint').textContent = ''), 2400)
  }
}
$('start').onclick = () => {
  resumeAudio()
  audio('ui')
  try {
    view ??= new View($('stage'))
  } catch (e) {
    console.error(e)
    modal(
      'error',
      '描画を開始できません',
      '<p>ブラウザの描画機能を初期化できませんでした。ページを再読み込みするか、別のブラウザで開いてください。</p>',
    )
    return
  }
  setWorld(saved ? JSON.parse(JSON.stringify(saved)) : preview || create())
}
function showIsland() {
  if (state !== 'title' || document.hidden) return
  try {
    view ??= new View($('stage'))
    preview ??= create()
    view.title = true
    if (view.w !== preview) view.setup(preview)
    view.draw(0.016)
    $('title').classList.add('live')
  } catch (e) {
    console.error(e)
    preview = null
  }
}
requestAnimationFrame(showIsland)
function home() {
  clearInput()
  save()
  state = 'title'
  audio('pause')
  $('dialog').hidden = true
  $('title').hidden = false
  $('hud').hidden = true
  $('toast').textContent = ''
  titleInfo()
  $('title').classList.remove('live')
  requestAnimationFrame(showIsland)
}
function modal(id, title, body, canClose = true) {
  clearInput()
  state = id
  audio('pause')
  save()
  const panel = $('panel')
  panel.className = id + 'View'
  if (id !== 'map') chart = null
  panel.innerHTML =
    (canClose ? '<button class="x" id="close" aria-label="閉じる">' + icon('close') + '</button>' : '') +
    '<h2 id="heading">' +
    title +
    '</h2>' +
    body
  $('dialog').hidden = false
  panel.scrollTop = 0
  if (canClose) $('close').onclick = back
}
const button = (id, label, main = false) =>
  '<button class="btn ' + (main ? 'main' : '') + '" id="' + id + '">' + label + '</button>'
function back() {
  audio('ui')
  if (state === 'error' || ((state === 'help' || state === 'reset') && modalParent === 'title')) {
    state = 'title'
    $('dialog').hidden = true
    return
  }
  if (
    state === 'help' ||
    state === 'reset' ||
    (['bag', 'map', 'book'].includes(state) && modalParent === 'pause')
  ) {
    pause()
    return
  }
  if (['pause', 'bag', 'map', 'book', 'shop'].includes(state)) play()
}
// Remember where a panel was opened from, once per visit.
function open(id, show) {
  if (state !== id) modalParent = state
  audio('ui')
  show()
}
const ui$ = menus({ get: () => ({ run }), modal, button, back, audio, toast: (t, c) => feed(t, c) })
const inventory = () => {
  $('bag').classList.remove('new')
  open('bag', () => ui$.inventory())
}
function help() {
  modalParent = state
  resumeAudio()
  audio('ui')
  const lines = [
    ['jade', '<strong>勾玉を3つ</strong>集めると鳥居の封印が解け、次の域へ進める。勾玉は<strong>名のある城郭の守り手</strong>か、<strong>迷宮の主</strong>が持つ。3域ごとに、封印を解いたその場へ将軍が降りてくる。'],
    ['book', '<strong>地図（M）</strong>は歩いた所から開けていく。アイコンを選ぶと詳細、何もない所を選ぶと目的地になる。灯した篝火へは転移できる。'],
    ['jade', '<strong>宝の地図</strong>を手に入れると、地図に<strong>赤いピン</strong>が刺さる。その場所を「真下」で深く掘れば秘宝が眠っている。秘宝は3つ・6つで揃い効果が出る。'],
    ['gate', '<strong>紫の光柱は迷宮の入口</strong>。石段は地下まで一続きで、地表から掘り抜いても入れる。最奥では主がひとつきりの<strong>神器</strong>を守る。'],
    ['eye', '<strong>千里眼（V）</strong>で周囲の拠点・埋まった宝・迷宮の隠し部屋が透けて見える。ひび割れた壁は爆弾で崩そう。'],
    ['slash', '<strong>斬撃（J）</strong>の長押しで連撃。得物は8種類あり、間合いも技も別物。<strong>控えの得物（Z）</strong>と瞬時に持ち替えられる。警告の輪が一周する前に<strong>影走り（K）</strong>で避けよう。'],
    ['hammer', '<strong>装備と鍛冶（E）</strong>で鋼と小判を使って鍛える。+5と+10で新しい特性が目覚める。行商の鍛冶場では特性を打ち直せる。'],
    ['pick', '<strong>地形をタップ</strong>して掘る。<strong>「土遁」（F）</strong>は水平、<strong>「真下」（Q）</strong>は縦穴、<strong>「浮上」（C）</strong>は地下から一気に地表へ。硬い岩は爆弾で。'],
    ['bomb', '<strong>爆弾（B）</strong>はタップで正面、長押しで狙って投げる。岩の鎧も骸骨も、吹き飛ばしてしまえば早い。'],
    ['dash', '<strong>疾走（Shift／タップで入切）</strong>で野を駆ける。街道ではさらに速い。風柱に飛び込めば高く舞い上がる。'],
    ['pill', '<strong>丸薬（H）</strong>で体力を45%回復。力尽きても失うのは小判の一割だけ。掘った穴も地図も残る。'],
  ]
  modal(
    'help',
    '遊び方',
    '<div class="help"><div class="explain">' +
      lines.map(([name, s]) => icon(name) + '<p>' + s + '</p>').join('') +
      '</div><h3>キーボード</h3><p>WASD 移動／Shift 疾走／ドラッグか矢印 視点／J 斬撃／K 影走り／L 忍術／Space 跳ぶ／B 爆弾／F 土遁／Q 真下／X 真上／C 浮上／Z 持ち替え／H 丸薬／G 調べる／V 千里眼／M 地図／N 手帖／E 装備／R 篝火へ帰還／Esc 一時停止</p></div><div class="row">' +
      button('ok', '閉じる', true) +
      '</div>',
  )
  $('ok').onclick = back
}
$('guide').onclick = help
function pause() {
  const w = run.w,
    p = w.p
  audio('ui')
  modal(
    'pause',
    '一時停止',
    '<p>第 ' +
      w.d +
      ' 域　・　討伐 ' +
      p.kills +
      ' 体　・　掘削 ' +
      Math.round(p.dug) +
      ' m³</p><div class="stack">' +
      button('go', '探索を再開', true) +
      (run.canAscend() ? button('riseHere', '浮上して真上の地表へ') : '') +
      button('recall', w.crypt ? '迷宮を出る' : '帰還地点へ戻る') +
      button('gear', '装備と鍛冶') +
      button('notes', '忍びの手帖') +
      button('manual', '遊び方') +
      button('home', 'タイトルへ') +
      '</div>' +
      '<div class="row"><button class="disk sound" aria-label="音声切替"></button><button class="disk screen" aria-label="全画面表示">' +
      icon('screen') +
      '</button></div>' +
      '<p>' +
      (storageOK ? 'このブラウザに自動保存' : '保存できません。画面を閉じると進行が失われます') +
      '</p>' +
      '<button id="reset" class="resetData">' +
      icon('reset') +
      'データを初期化</button>',
  )
  $('go').onclick = play
  if ($('riseHere')) $('riseHere').onclick = () => {
    play()
    activate('ascend')
  }
  $('recall').disabled = !!w.duel?.on
  $('recall').onclick = () => {
    if (w.crypt) flee()
    else run.surface()
    play()
  }
  $('notes').onclick = () => open('book', () => ui$.book())
  $('gear').onclick = () => inventory()
  $('home').onclick = home
  $('manual').onclick = help
  $('reset').onclick = resetPrompt
  soundIcon()
}
function resetPrompt() {
  const fromTitle = state === 'title'
  const saveData = fromTitle ? saved : run?.w
  if (!saveData) return
  modalParent = state
  modal(
    'reset',
    'データを初期化',
    '<p>第 ' +
      saveData.d +
      ' 域　／　Lv. ' +
      saveData.p.level +
      '　／　' +
      saveData.p.gold +
      ' 両</p>' +
      '<p>このブラウザの装備・成長・小判・掘った地形と、集めた神器・秘宝・図鑑をふくむ、現在の冒険の記録を消します。元には戻せません。音の設定は残ります。</p>' +
      '<div class="row">' +
      button('no', 'やめる', true) +
      button('yes', fromTitle ? '初期化する' : '初期化して出陣') +
      '</div>',
  )
  $('no').onclick = back
  $('yes').onclick = () => {
    try {
      localStorage.removeItem(key)
      localStorage.removeItem(former)
    } catch {
      $('yes').disabled = true
      $('yes').textContent = '保存先にアクセスできません'
      return
    }
    // Forget the old Run before any pagehide or modal can write it back.
    saved = run = undefined
    $('bag').classList.remove('new')
    $('titleReset').hidden = true
    clearTimeout(hintID)
    clearTimeout(toastID)
    if (fromTitle) {
      $('dialog').hidden = true
      state = 'title'
      titleInfo()
      if (!preview) requestAnimationFrame(showIsland)
    } else {
      resumeAudio()
      setWorld(create())
    }
  }
}
$('titleReset').onclick = resetPrompt
$('pause').onclick = pause
function dead() {
  const { w } = run, { p, crypt } = w
  audio('dead')
  const boss = w.enemies.find((e) => (e.girth || e.kind === 'boss') && e.hp > 0)
  modal(
    'dead',
    '力尽きた',
    `<p>${boss ? `${title(boss)}　残り体力 ${Math.ceil((100 * boss.hp) / boss.max)}%` : '闇が足元から這い上がる。'}</p>` +
      `<p>小判を ${Math.floor(p.gold * 0.1)} 両落とすが、装備・地図・掘った穴はそのまま残る。</p><div class="stack">` +
      button('again', crypt ? 'この階の入口で目を覚ます' : '篝火で目を覚ます', true) +
      (crypt ? button('flee', '地上へ逃れる') : '') +
      button('home', 'タイトルへ') +
      '</div>',
    false,
  )
  $('again').onclick = () => {
    run.revive()
    view.settle?.()
    play()
  }
  if ($('flee')) $('flee').onclick = () => {
    run.revive()
    flee()
    play()
  }
  $('home').onclick = () => {
    run.revive()
    home()
  }
}
function descend() {
  const { w } = run, { p, d, land } = w
  audio('gate')
  const rest = (kind) => land.sites.filter((s) => s.kind === kind && !done(w, s.id)).length
  const left = [['crypt', '迷宮'], ['treasure', '秘宝'], ['kodama', '木霊']].map(([k, t]) => [t, rest(k)]).filter(([, n]) => n)
  modal(
    'descend',
    '第 ' + d + ' 域 突破',
    `<p>次は <strong>${zones[zone(d + 1)]}</strong>　第 ${d + 1} 域</p>` +
      `<p>踏破 ${Math.round(explored(w) * 100)}%${left.length ? '　残る ' + left.map(([t, n]) => t + n).join('・') : '　すべてを見つけた'}</p>` +
      `<p>${(d + 1) % 3 === 0 ? '次の域では、封印を解いた瞬間に将軍が降りてくる。' : '新しい土地、新しい迷宮、新しい神器が待つ。'}<br>この域へは戻れない。</p><div class="stack">` +
      button('nextIsland', '次の領域へ', true) +
      button('stay', '残って探索を続ける') +
      '</div>',
    false,
  )
  $('nextIsland').onclick = () => {
    p.hp = Math.min(run.s.hp, p.hp + Math.ceil(run.s.hp * 0.28))
    $('dialog').hidden = true
    travel(zones[zone(d + 1)], '第 ' + (d + 1) + ' 域', () => setWorld(floor(p, d + 1)))
  }
  $('stay').onclick = () => {
    run.surface()
    play()
  }
}
function choice() {
  const p = run.w.p
  audio('level')
  modal(
    'choice',
    '秘伝を選択',
    '<p>Lv. ' +
      p.level +
      '　身につける技をひとつ選ぼう</p>' +
      p.choices[0]
        .map(
          (a, j) =>
            '<button data-art="' +
            a +
            '" class="gift" style="--rarity:#b29464">' +
            icon(arts[a][2]) +
            '<span>' +
            arts[a][0] +
            '・' +
            (p.arts[a] + 1) +
            '段<small>' +
            arts[a][1] +
            '</small></span></button>',
        )
        .join(''),
    false,
  )
  document.querySelectorAll('.gift').forEach(
    (el) =>
      (el.onclick = () => {
        const a = +el.dataset.art
        p.arts[a]++
        run.refresh()
        if (a === 2) p.hp = run.s.hp
        p.choices.shift()
        audio('ui')
        if (p.choices.length) choice()
        else play()
      }),
  )
}
$('bag').onclick = inventory
$('book').onclick = () => open('book', () => ui$.book())

// ---- 地図 ----
const hiddenKinds = new Set()
function showPin() {
  const id = pins.shift()
  if (id !== undefined) mapWindow({ pin: id })
}
function mapWindow({ pin: id, level } = {}) {
  const { w } = run, { crypt } = w
  // Level 0 is the open country; the floors below it are numbered from one.
  const shown = id !== undefined ? 0 : (level ?? crypt?.floor ?? 0)
  if (state !== 'map') modalParent = state === 'shop' ? '' : state
  audio('ui')
  const site = id !== undefined && w.land.sites[id]
  const sheets = crypt ? w.delves[crypt.site].floors : {}
  const tabs = crypt && !site ? [0, ...Object.keys(sheets).map(Number)] : []
  const legend = Object.entries(marks).map(([k, [g, name, c]]) => `<button data-kind="${k}" class="${hiddenKinds.has(k) ? 'offline' : ''}" style="--c:${c}"><i class="seal" style="--c:${c}">${g}</i>${name}</button>`).join('')
  modal(
    'map',
    site ? '宝の地図' : shown ? crypt.name : `第 ${w.d} 域　${zones[zone(w.d)]}`,
    (tabs.length ? `<div class="tabs">${tabs.map((n) => `<button data-floor="${n}" class="${n === shown ? 'on' : ''}">${n ? numerals[n] + 'ノ階' : '地上'}</button>`).join('')}</div>` : '') +
      '<div class="scroll"><canvas id="chart"></canvas>' +
      (shown ? '' : `<div class="zoom"><button id="zin" aria-label="拡大">＋</button><button id="zout" aria-label="縮小">−</button><button id="zme" aria-label="現在地">◎</button></div><em>踏破 ${Math.round(explored(w) * 100)}%</em>`) +
      '</div>' +
      (shown ? '<p class="note">？ はまだ入っていない間。赤は閉ざされた門、金は鍵の扉。</p>' : `<div id="place"></div>${site ? '' : `<div class="legend">${legend}</div>`}`),
    true,
  )
  document.querySelectorAll('[data-floor]').forEach((b) => (b.onclick = () => mapWindow({ level: Number(b.dataset.floor) })))
  if (shown) {
    const c = $('chart'), k = Math.min(2, devicePixelRatio || 1)
    c.width = c.clientWidth * k
    c.height = c.clientHeight * k
    const hall = w.land.vaults[crypt.site].hall(shown - 1), { rooms } = hall
    const x0 = Math.min(...rooms.map((r) => r.x - r.hx)), x1 = Math.max(...rooms.map((r) => r.x + r.hx))
    const z0 = Math.min(...rooms.map((r) => r.z - r.hz)), z1 = Math.max(...rooms.map((r) => r.z + r.hz))
    const scale = Math.min(c.width / (x1 - x0 + 14), c.height / (z1 - z0 + 14))
    plan(c.getContext('2d'), w, hall, sheets[shown], { x: c.width / 2 + (w.p.x - (x0 + x1) / 2) * scale, y: c.height / 2 + (w.p.z - (z0 + z1) / 2) * scale, scale, here: shown === crypt.floor })
    return
  }
  const at = w.p
  const card = (q) => {
    const go = (label, main = true) => button('aim', label, main)
    let html = '', warp = false
    if (!q) html = '<p>印を選ぶと詳しく見られる。何もない所を選ぶと、そこを目的地にできる。</p>'
    else {
      const far = Math.round(Math.hypot(q.x - at.x, q.z - at.z)), aimed = w.waypoint && Math.hypot(w.waypoint.x - q.x, w.waypoint.z - q.z) < 2
      let text = q.type === 'fire' ? (q.lit ? '解放した篝火。いつでも転移できる。' : '近づけば解放できる篝火。')
        : q.type === 'jade' ? '封印の勾玉。守り手がいる。'
          : q.type === 'gate' ? (w.open ? '封印は解けている。くぐれば次の域へ。' : '勾玉を3つ集めると封印が解ける。')
            : q.type === 'free' ? '' : q.off ? '踏破した場所。' : blurbs[q.kind]
      if (q.kind === 'crypt') {
        const u = uniques[w.land.realm * 4 + q.s.idx], got = w.p.uniques[w.land.realm * 4 + q.s.idx]
        text = `${q.s.floors}階層　主：${lords[q.s.lord].name}<br>眠る神器：${got ? u.name + '（入手済み）' : '？？？（' + arms[u.arm].name + '）'}`
      }
      warp = q.type === 'fire' && q.lit && !run.delve.wave && !w.duel?.on
      html = `<div>${site ? '<p class="gift1">埋められた秘宝の在り処に印を刺した。</p>' : ''}<strong>${q.name}</strong><small>${far >= 1000 ? (far / 1000).toFixed(1) + ' km' : far + ' m'}先</small><p>${text}</p></div><div class="row">` +
        (warp ? button('warp', 'ここへ転移', true) : '') + (aimed ? button('unaim', '目的地から外す') : go('ここを目指す', !warp)) + (site ? button('later', '閉じる') : '') + '</div>'
    }
    $('place').innerHTML = html
    if ($('later')) $('later').onclick = back
    if ($('unaim')) $('unaim').onclick = () => {
      w.waypoint = null
      audio('ui')
      card(q)
    }
    if ($('aim')) $('aim').onclick = () => {
      w.waypoint = { x: q.x, z: q.z, name: q.name }
      audio('pin')
      if (site) back()
      else card(q)
    }
    if (warp) $('warp').onclick = () => {
      if (run.warp(q.i)) {
        view.settle?.()
        play()
      } else {
        $('warp').textContent = '足場がなく転移できない'
        $('warp').disabled = true
      }
    }
  }
  chart = new Chart($('chart'), w, { player: at, onpick: (q) => (audio('ui'), card(q)), hidden: hiddenKinds })
  $('zin').onclick = () => chart.scale(1.5)
  $('zout').onclick = () => chart.scale(1 / 1.5)
  $('zme').onclick = () => Object.assign(chart, { x: at.x, z: at.z })
  document.querySelectorAll('[data-kind]').forEach((b) => (b.onclick = () => {
    const k = b.dataset.kind
    hiddenKinds[hiddenKinds.has(k) ? 'delete' : 'add'](k)
    b.classList.toggle('offline', hiddenKinds.has(k))
  }))
  if (site) {
    $('place').innerHTML = '<p>古い地図の印を写し取っている…</p>'
    chart.reveal(site, () => {
      audio('pin')
      $('panel').classList.add('thud')
      card(chart.picked)
    })
  } else card(null)
}
const blurbs = {
  camp: '妖が葛籠を囲んで騒いでいる。全員討てば中身が手に入る。',
  bounty: '名のある妖とその手下。討てば宝の地図と星鉄が手に入る。',
  cursed: '開けると妖に囲まれるが、中身は極上。',
  hokora: '近づいて祈ると、最大体力と攻撃がずっと上がる。',
  trial: '光の輪を時間内にくぐり抜ける度胸試し。',
  meteor: '落ちた星が地面に埋まっている。掘れば星鉄。',
  merchant: '丸薬・宝の地図・珍しい得物を商い、特性の打ち直しも請け負う。',
  treasure: '地図の印。光の柱の真下を深く掘ると秘宝がある。',
}
$('map').onclick = () => mapWindow()
function labels(dt, depth) {
  const { p } = run.w,
    w = innerWidth,
    h = innerHeight
  tip.clearRect(0, 0, w, h)
  if ((depth > 1.5 && !view.inside) || view.close || view.inside > 0.5) {
    const shade = tip.createRadialGradient(w * 0.5, h * 0.52, h * 0.23, w * 0.5, h * 0.5, h * 0.81)
    shade.addColorStop(0, 'rgba(12,13,49,0)')
    shade.addColorStop(1, 'rgba(12,13,49,.48)')
    tip.fillStyle = shade
    tip.fillRect(0, 0, w, h)
    // Echoes outline only nearby, occluded spaces under the rock.
    for (const [x, y, z, rx, ry, rz] of run.w.land.holes || []) {
      const dx = x - p.x,
        dy = y - p.y - 1,
        dz = z - p.z,
        l = Math.hypot(dx, dy, dz)
      const gap = l - Math.max(rx, ry, rz)
      if (gap < 0.35 || gap > 6.5) continue
      let occluded = false
      for (let j = 0.9; j < l - 1; j += 0.44)
        if (run.land.get(p.x + (dx * j) / l, p.y + 1 + (dy * j) / l, p.z + (dz * j) / l)) {
          occluded = true
          break
        }
      if (!occluded) continue
      const [u, v] = view.project({ x, y, z }, 0)
      if (u < 0 || v < 0 || u > w || v > h) continue
      const r = clamp(((rx + ry) * h * 0.076) / (l * 0.5), 18, h * 0.18)
      tip.save()
      tip.translate(u, v)
      tip.scale(1, ry / rx)
      tip.beginPath()
      for (let j = 0; j <= 60; j++) {
        const a = (j * TAU) / 60
        const m = r * (1 + 0.093 * Math.sin(5 * a + x) + 0.068 * Math.cos(3 * a - z))
        tip.lineTo(m * Math.cos(a), m * Math.sin(a))
      }
      tip.closePath()
      tip.globalAlpha = clamp((7 - gap) * 0.105, 0.09, 0.51)
      const glimmer = tip.createRadialGradient(0, 0, 0, 0, 0, r * 1.08)
      glimmer.addColorStop(0, '#19bafa00')
      glimmer.addColorStop(0.8, '#2edaf259')
      glimmer.addColorStop(1, '#83faffb0')
      tip.fillStyle = glimmer
      tip.fill()
      tip.lineWidth = 1.5
      tip.shadowColor = '#34fff6'
      tip.shadowBlur = 8
      tip.strokeStyle = '#cfffff'
      tip.setLineDash([3, 4])
      tip.stroke()
      tip.restore()
    }
  }
  beacons(w, h)
  if (
    (held.dig || pressed.KeyF || pressed.KeyX) &&
    !view.aimBomb &&
    !p.strike &&
    !p.dash &&
    !run.w.diving
  ) {
    const tilt = pressed.KeyX ? -Math.PI / 2 : (bore?.tilt ?? keyTilt)
    if (Math.abs(tilt) < 1.48) {
      const angle = p.ang + yaw
      const [cx, cy] = view.project(p, 0.85)
      const r = clamp(Math.min(w, h) * 0.27, 70, 138)
      const side = Math.sin(angle),
        back = Math.cos(angle)
      tip.save()
      tip.translate(cx + side * r, cy + back * r * 0.8)
      tip.rotate(Math.atan2(back, side))
      tip.beginPath()
      tip.moveTo(13, 0)
      tip.lineTo(-9, 10)
      tip.lineTo(-5, 0)
      tip.lineTo(-9, -10)
      tip.closePath()
      tip.lineJoin = 'round'
      tip.lineWidth = 4
      tip.strokeStyle = '#131724'
      tip.stroke()
      tip.fillStyle = '#ffda62'
      tip.fill()
      tip.restore()
    }
    const aim = run.aim(pressed.KeyX ? 'up' : 'dig', tilt)
    if (aim) {
      const [x, y] = view.project(aim, 0)
      tip.save()
      tip.translate(x, y)
      tip.beginPath()
      tip.arc(0, 0, 7, 0, TAU)
      tip.strokeStyle = '#16151d99'
      tip.lineWidth = 4
      tip.stroke()
      tip.strokeStyle = '#ffd15e'
      tip.lineWidth = 2
      tip.stroke()
      tip.restore()
    }
  }
  guides(tip, view, run)
  for (let j = popups.length - 1; j >= 0; j--) {
    const g = popups[j]
    g.t += dt
    if (g.t > 0.74) {
      popups.splice(j, 1)
      continue
    }
    const [x, y] = view.project(g, g.h),
      k = g.t / 0.74
    tip.globalAlpha = Math.min(1, (1 - k) * 3)
    tip.textAlign = 'center'
    tip.lineWidth = 4
    tip.lineJoin = 'round'
    tip.font = '900 ' + clamp(w / 53, 16, 24) * g.scale * (1 + 0.34 * Math.sin(k * 3.14)) + 'px system-ui'
    tip.fillStyle = g.color
    tip.strokeStyle = '#0a1424'
    tip.strokeText(g.txt, x, y - 56 * k)
    tip.fillText(g.txt, x, y - 56 * k)
  }
  tip.globalAlpha = 1
}
// Signs that float over the things worth walking to, plus whatever the
// second sight has just picked up through the rock.
function beacons(w, h) {
  if (view.aimBomb) return
  const { p, crypt, drops, open, gate, pings = [], land } = run.w
  const say = (text, x, y, color, size = 12) => {
    tip.font = '800 ' + size + 'px system-ui'
    tip.textAlign = 'center'
    tip.lineWidth = 3.5
    tip.lineJoin = 'round'
    tip.strokeStyle = '#100c1cdd'
    tip.strokeText(text, x, y)
    tip.fillStyle = color
    tip.fillText(text, x, y)
  }
  const far = (d) => (d >= 1000 ? (d / 1000).toFixed(1) + 'km' : Math.ceil(d) + 'm')
  const at = (q, up) => {
    const [x, y] = view.project(q, up)
    return x > 16 && x < w - 16 && y > 60 && y < h * 0.88 ? [x, y] : null
  }
  const fighting = threat(12)
  if (!crypt && !fighting) {
    const { waypoint: goal, pins: stuck = [] } = run.w
    const jade = open ? null : drops.filter((q) => q.kind === 'jade').sort((a, b) => dist(a, p) - dist(b, p))[0]
    for (const [q, text, color, up] of [
      [goal && { ...goal, y: land.macroInfo(goal.x, goal.z).h }, goal?.name, '#ff9db0', 3.4],
      [!goal && jade, '勾玉', '#ffe27a', 2.6],
      [open && gate, '鳥居', '#7dffe4', 6],
      ...drops.filter((q) => q.first).map((q) => [q, '葛籠', '#ffc965', 2]),
    ]) {
      if (!q) continue
      const d = Math.hypot(q.x - p.x, q.z - p.z), xy = d > 7 && at(q, up)
      if (!xy) continue
      tip.globalAlpha = d > 60 ? 0.85 : 1
      tip.fillStyle = color
      tip.beginPath()
      tip.moveTo(xy[0], xy[1] + 7)
      tip.lineTo(xy[0] - 5, xy[1])
      tip.lineTo(xy[0] + 5, xy[1])
      tip.fill()
      say(text + ' ' + far(d), xy[0], xy[1] - 6, color)
    }
    for (const id of stuck) {
      const s = land.sites[id]
      if (done(run.w, id)) continue
      const d = Math.hypot(s.x - p.x, s.z - p.z), deep = drops.find((q) => q.site === id)
      const xy = d < 420 && at({ x: s.x, y: Math.max(s.y, p.y - 1), z: s.z }, d < 9 ? 0.2 : 1.2)
      if (!xy) continue
      pin(tip, xy[0], xy[1], d < 9 ? 11 : 8.5, 3 + 3 * Math.sin(run.w.time * 4))
      say(d < 9 && deep ? `真下へ ${Math.max(1, Math.round(p.y - deep.y))}m` : far(d), xy[0], xy[1] + 17, '#ffd1c8')
    }
  }
  tip.globalAlpha = 1
  const signs = { chest: ['箱', '#ffc965'], secret: ['隠', '#d9b0ff'], jade: ['玉', '#ffe454'], kodama: ['木', '#b8ffc4'], relic: ['宝', '#ffd64f'], star: ['星', '#7de8ff'], key: ['鍵', '#ffc531'], potion: ['薬', '#ff8fa4'], arm: ['神', '#ff8d72'] }
  for (const q of pings) {
    let [x, y] = view.project(q, 0.8)
    if (x < 0 || y < 0 || x > w || y > h) continue
    const m = marks[q.kind], [g, c] = signs[q.kind] || (m ? [m[0], m[2]] : ['？', '#fff'])
    const k = Math.min(1, q.t), r = 13 + 3 * Math.sin(q.t * 6)
    tip.save()
    tip.globalAlpha = k
    tip.shadowColor = c
    tip.shadowBlur = 12
    tip.beginPath()
    tip.arc(x, y, r, 0, TAU)
    tip.fillStyle = '#120d22d0'
    tip.fill()
    tip.lineWidth = 2
    tip.strokeStyle = c
    tip.stroke()
    tip.shadowBlur = 0
    tip.fillStyle = c
    tip.font = "900 14px 'Hiragino Mincho ProN','Yu Mincho',serif"
    tip.textAlign = 'center'
    tip.fillText(g, x, y + 5)
    tip.restore()
    say(far(dist(q, p)), x, y + r + 13, c, 11)
  }
}
// The first hour teaches one loop: chest, map, dig, camp, labyrinth.
function lesson() {
  const { w } = run, { p } = w
  if (w.d > 1 || w.crypt) return null
  if (w.drops.some((q) => q.first === 1)) return '光る葛籠を開けよう'
  if (!Object.keys(p.relics).length && w.pins.length) return '地図のピンの真下を掘ろう'
  if (!p.tally.camps) return '妖の野営を鎮めよう'
  if (!p.tally.crypts) return '紫の光柱の足元から、迷宮へ降りよう'
  return null
}
function updateTasks() {
  const { p } = run.w, first = lesson()
  const key = (first || '') + p.errands.map((q) => q.id + ':' + q.have).join()
  const el = $('tasks')
  if (el.dataset.key === key) return
  const before = el.dataset.key
  el.dataset.key = key
  el.innerHTML = (first ? `<div class="lead"><i>導</i>${first}</div>` : '') +
    p.errands.map((q) => `<div><i>任</i>${errands[q.id].text(q.need)}　<b>${q.have}/${q.need}</b></div>`).join('')
  if (before) {
    el.classList.remove('stir')
    void el.offsetWidth
    el.classList.add('stir')
  }
}
function updateHUD(dt) {
  const { w, s } = run,
    { p, enemies } = w,
    { jade, open, boss } = w
  ui('health', p.hp + ' / ' + s.hp)
  ui('power', p.ki + ' / 100')
  ui('level', p.level)
  ui('gold', p.gold)
  const shards = $('shards')
  if (shards.dataset.count !== String(p.shards)) {
    shards.dataset.count = p.shards
    Array.from(shards.children).forEach((node, i) => node.classList.toggle('charged', p.shards > i))
  }
  const depth = run.depth()
  const rising = run.ascent
  const canAscend = run.canAscend(depth)
  $('ascend').hidden = !(canAscend || rising)
  $('ascend').classList.toggle('pressed', !!rising)
  if (!canAscend && $('hint').dataset.ascent) hint('')
  if (!shownAscentHint && canAscend && state === 'play') {
    shownAscentHint = true
    hint(coarse.matches ? '右下の「浮上」をタップで地上へ' : '<kbd>C</kbd> 浮上　天井を抜けて地上へ', 4200)
    $('hint').dataset.ascent = '1'
  }
  const { trial } = w
  $('travel').hidden = !(rising || p.boring > 0 || p.climbing || trial)
  $('travel').classList.toggle('race', !!trial)
  if (trial) {
    ui('axis', `輪 ${trial.next} / ${trial.rings.length}`)
    ui('volume', Math.max(0, trial.time).toFixed(1) + ' 秒')
  } else if (rising) {
    ui('axis', '浮上中')
    ui('volume', '↑ ' + Math.max(0, Math.round(rising.to.y - p.y)) + ' m')
  } else if (!$('travel').hidden) {
    ui(
      'axis',
      p.climbing
        ? '壁登り'
        : p.borePitch > 1.48
          ? '真下'
          : p.borePitch < -1.48
            ? '真上'
            : p.borePitch > 0
              ? '斜め下'
              : p.borePitch < 0
                ? '斜め上'
                : '水平掘り',
    )
    ui('volume', Math.round(p.dug) + ' m³')
  }
  ui('altitude', w.crypt ? (w.crypt.keys ? `鍵 ${w.crypt.keys}` : `地下 ${numerals[w.crypt.floor]}階`) : (depth >= 0.5 ? '地下 ' + Math.round(depth) : '標高 ' + Math.round(p.y)) + ' m')
  $('hp').style.width = (100 * p.hp) / s.hp + '%'
  $('ki').style.width = p.ki + '%'
  $('xp').style.width = (100 * p.xp) / nextXP(p) + '%'
  $('danger').style.opacity = p.hit * 5
  const b = enemies.find((e) => (e.girth || e.kind === 'boss' || e.chief) && e.hp > 0 && dist(e, p) < 60)
  const goalKey = jade + ':' + open + ':' + !!w.crypt + (w.crypt ? w.crypt.keys + ':' + w.crypt.beaten + w.crypt.ready : '')
  if ($('goal').dataset.key !== goalKey) {
    $('goal').dataset.key = goalKey
    $('goal').innerHTML = w.crypt
      ? w.crypt.beaten
        ? icon('gate') + '浮上して地上へ戻ろう'
        : w.crypt.last
          ? icon('jade') + (w.crypt.keys ? '封じの扉を開けろ' : '最奥の主を討て')
          : icon('down') + (w.crypt.ready ? '縦穴から次の階へ飛び降りろ' : w.crypt.keys ? '封じの扉を開けろ' : '鍵を見つけ、封じの間へ')
      : open
        ? icon('gate') + '光る鳥居をくぐれ'
        : icon('jade') + `勾玉　${Math.min(3, jade)} / 3` + (boss && jade < 3 ? '　<small>揃えば将軍が来る</small>' : '')
  }
  $('boss').hidden = !b
  if (b) {
    ui$text('boss', title(b))
    $('bossbar').firstChild.style.width = (100 * b.hp) / b.max + '%'
    ui('plates', '◆'.repeat(Math.max(0, b.armor || 0)))
  }
  ui$pill(p)
  const kit = (p.equip[0]?.name || '') + '|' + (p.spare?.name || '')
  if ($('swap').dataset.kit !== kit) {
    $('swap').dataset.kit = kit
    $('held').innerHTML = icon(itemIcon(p.equip[0]))
    $('held').style.color = hues[p.equip[0].grade]
    $('sub').innerHTML = p.spare ? icon(itemIcon(p.spare)) : ''
    $('swap').querySelector('span').textContent = p.equip[0].name
    $('swap').disabled = !p.spare
  }
  $('sense').lastElementChild.style.height = (p.senseCd / 5) * 100 + '%'
  $('use').hidden = !run.prompt
  if (run.prompt && $('use').querySelector('span').textContent !== run.prompt.label) $('use').querySelector('span').textContent = run.prompt.label
  $('sprint').classList.toggle('active', galloping)
  updateTasks()
  horizonTimer -= dt
  if (!w.crypt && (horizonTimer <= 0 || !dt)) {
    horizon($('compass'), w)
    horizonTimer = 1 / 30
  }
  $('bomb').firstChild.hidden = !p.bombCd
  $('bomb').querySelector('em').textContent = p.bombCd ? (Math.ceil(p.bombCd * 10) / 10).toFixed(1) : ''
  uiBomb(view.aimBomb)
  $('dash').firstChild.hidden = !p.cool
  $('dash').querySelector('em').textContent = p.cool ? Math.ceil(p.cool) : ''
  $('spell').firstChild.hidden = p.ki >= s.cost
  $('spell').querySelector('em').textContent = p.ki >= s.cost ? '' : s.cost - p.ki
  mapTimer -= dt
  if (mapTimer <= 0 || dt === 0) {
    radar($('map').firstChild, w, run.delve)
    mapTimer = 0.1
  }
  labels(dt, depth)
}
let horizonTimer = 0
const ui$text = (id, text) => {
  const el = $(id).firstElementChild
  if (el.textContent !== text) el.textContent = text
}
function ui$pill(p) {
  const el = $('pill').querySelector('strong'), text = p.pills + '/' + pillCap(p)
  if (el.textContent !== text) el.textContent = text
  $('pill').classList.toggle('urgent', p.pills > 0 && p.hp < run.s.hp * 0.35)
}
function uiBomb(preview) {
  const el = $('bomb').querySelector('span'),
    label = preview ? '離す' : '爆弾'
  if (el.textContent !== label) el.textContent = label
}
function startAim(e) {
  if (aiming || state !== 'play' || run.ascent) return
  resumeAudio()
  wake()
  aiming = { id: e?.pointerId ?? 'key', x: e?.clientX, y: e?.clientY, yaw: run.w.yaw, pitch: run.w.pitch }
  $('bomb').classList.add('pressed')
}
function releaseAim(id, fire) {
  if (aiming?.id !== id) return
  aiming = null
  $('bomb').classList.remove('pressed')
  if (fire && state === 'play') {
    if (run.w.p.bombCd > 0.02) toast('爆弾を準備中', '#ffdf92', 570)
    else queued.bomb = true
  }
}
$('bomb').onpointerdown = (e) => {
  if (aiming || state !== 'play') return
  e.preventDefault()
  $('bomb').setPointerCapture(e.pointerId)
  startAim(e)
}
$('bomb').onpointermove = (e) => {
  if (aiming?.id !== e.pointerId) return
  const dx = e.clientX - aiming.x,
    dy = e.clientY - aiming.y
  if (Math.hypot(dx, dy) < 4) return
  run.w.yaw = aiming.yaw + dx * (coarse.matches ? 0.012 : 0.007)
  run.w.pitch = clamp(aiming.pitch + dy * (coarse.matches ? 0.012 : 0.007), -1.43, 1.43)
}
$('bomb').onpointerup =
  $('bomb').onpointercancel =
  $('bomb').onlostpointercapture =
    (e) => releaseAim(e.pointerId, e.type === 'pointerup')
$('bomb').onclick = (e) => {
  if (e.detail === 0 && state === 'play') activate('bomb')
}
function activate(a) {
  if (run.ascent) return
  wake()
  if (a === 'ascend') {
    if (!run.canAscend()) toast('地下で使える術です', '#b6ffe9', 1200)
    else if (!run.ascend()) toast('足場がありません　一時停止から帰還できます', '#ffe69d', 2600)
    return
  }
  if (a === 'use') return interact()
  if (a === 'swap') {
    if (!run.swap()) toast('控えの得物がない　装備画面で「控えに入れる」', '#ffe0a6', 1700)
    return
  }
  if (a === 'pill') {
    if (!run.pill()) toast(run.w.p.pills ? '体力は満ちている' : '丸薬がない　行商か葛籠で手に入る', '#ffb7c4', 1300)
    return
  }
  if (a === 'sense') return void run.sense()
  if (a === 'sprint') return
  if (a === 'attack') delayedAttack = 0.22
  else if (a === 'spell' && run.w.p.ki < run.s.cost)
    toast('あと ' + (run.s.cost - run.w.p.ki) + ' 忍気　掘削で回復', '#8aeaff', 1150)
  else queued[a] = true
}
let idle = 0
function controls(dt) {
  if (run.ascent) return {}
  const x = input.x + Number(!!pressed.KeyD) - Number(!!pressed.KeyA)
  const z = input.z + Number(!!pressed.KeyS) - Number(!!pressed.KeyW)
  const w = run.w
  const turn = (Number(!!pressed.ArrowRight) - Number(!!pressed.ArrowLeft)) * dt * 2.65
  const incline = (Number(!!pressed.ArrowDown) - Number(!!pressed.ArrowUp)) * dt * 1.9
  let heading
  if (pressed.KeyF && !aiming) {
    keyTilt = clamp(keyTilt + incline, -Math.PI / 2, Math.PI / 2)
    if (turn) heading = w.p.ang - turn
  } else {
    w.yaw += turn
    w.pitch = clamp(w.pitch + incline, -1.43, 1.43)
  }
  // Only apply new drag deltas. Releasing the stick must preserve its
  // most recent heading, even after the other thumb has steered the drill.
  if (bore && bore.turn !== bore.applied) {
    heading = w.p.ang - (bore.turn - bore.applied)
    bore.applied = bore.turn
  }
  // Keep a giant in sight and lean into long turns, but never fight the
  // player's own hand on the camera.
  rested = cameraDrag?.moved || aiming || turn || incline ? 0 : rested + dt
  if (rested > 0.35) {
    const foe = w.enemies.find((e) => (e.girth || e.kind === 'boss') && e.hp > 0 && !e.under)
    if (foe) {
      const off = Math.atan2(foe.x - w.p.x, w.p.z - foe.z) - w.yaw
      const a = off - TAU * Math.round(off / TAU)
      if (Math.abs(a) > 0.3 && dist(foe, w.p) > 1.2) w.yaw += (a - Math.sign(a) * 0.3) * (1 - Math.exp(-dt * 5))
    } else if (rested > 0.9 && Math.abs(x) > 0.25 && (w.p.sprint > 0.3 || (w.crypt && coarse.matches)) && !threat()) w.yaw += x * dt * (w.crypt ? 1.25 : 0.62)
  }
  if (galloping && !Math.hypot(x, z)) {
    if ((idle += dt) > 0.5) galloping = false
  } else idle = 0
  const r = Math.max(1, Math.hypot(x, z)),
    c = Math.cos(w.yaw),
    s = Math.sin(w.yaw)
  const a = {
    x: (c * x - s * z) / r,
    z: (s * x + c * z) / r,
    attack: held.attack || pressed.KeyJ || delayedAttack > 0,
    down: held.down || pressed.KeyQ,
    up: pressed.KeyX,
    dig: held.dig || pressed.KeyF,
    sprint: galloping || pressed.ShiftLeft || pressed.ShiftRight,
    hold: held.jump || pressed.Space,
    heading,
    tilt: bore?.tilt ?? keyTilt,
    ...queued,
  }
  w.diving = !!a.down
  w.looking = !!(aiming || cameraDrag?.moved || pressed.ArrowDown || pressed.ArrowUp || a.dig)
  queued = {}
  if (a.attack && run.w.p.cd <= dt) delayedAttack = 0
  else delayedAttack -= dt
  return a
}
function stickMove(e) {
  if (e.pointerId !== stickID) return
  const x = e.clientX - origin.x,
    z = e.clientY - origin.y,
    d = Math.hypot(x, z),
    r = origin.r
  const k = Math.min(1, r / (d || 1)),
    v = d < 4 ? 0 : 1 / Math.max(d, r * 0.8)
  input.x = x * v
  input.z = z * v
  $('stick').firstChild.style.transform = 'translate(' + x * k + 'px,' + z * k + 'px)'
  if (d > 4) {
    origin.moved = true
    wake()
  }
}
function tapGround(e) {
  if (aiming || held.attack || pressed.KeyJ || run.w.p.strike > 0) return
  const tile = view.pick(e.clientX, e.clientY)
  if (tile) {
    wake()
    queued.target = tile
  } else toast('掘りたい場所に近づこう', '#fff4ce', 900)
}
for (const el of [$('stick'), $('stage')]) {
  el.onpointerdown = (e) => {
    if (state !== 'play' || run.ascent) return
    e.preventDefault()
    resumeAudio()
    const a = el === $('stick')
    if (
      !a &&
      !(
        e.pointerType === 'touch' &&
        e.clientX < innerWidth * 0.45 &&
        e.clientY > innerHeight * 0.47 &&
        stickID === null
      )
    ) {
      if (cameraDrag) return
      cameraDrag = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        yaw: run.w.yaw,
        pitch: run.w.pitch,
        moved: false,
      }
      el.setPointerCapture(e.pointerId)
      return
    }
    if (stickID !== null) return
    const b = $('stick').getBoundingClientRect()
    origin = {
      x: a ? b.x + b.width / 2 : e.clientX,
      y: a ? b.y + b.height / 2 : e.clientY,
      r: b.width * 0.34,
      moved: a,
    }
    if (!a)
      Object.assign($('stick').style, {
        left: e.clientX - b.width / 2 + 'px',
        bottom: 'auto',
        top: e.clientY - b.height / 2 + 'px',
      })
    stickID = e.pointerId
    el.setPointerCapture(stickID)
    stickMove(e)
  }
  el.onpointermove = (e) => {
    if (cameraDrag?.id === e.pointerId) {
      const a = cameraDrag,
        dx = e.clientX - a.x,
        dy = e.clientY - a.y
      if (!a.moved && Math.hypot(dx, dy) < 5) return
      a.moved = true
      const f = e.pointerType === 'touch' ? 0.009 : 0.006
      run.w.yaw = a.yaw + dx * f
      run.w.pitch = clamp(a.pitch + dy * f, -1.43, 1.43)
      wake()
    } else stickMove(e)
  }
  el.onpointerup =
    el.onlostpointercapture =
    el.onpointercancel =
      (e) => {
        if (cameraDrag?.id === e.pointerId) {
          if (!cameraDrag.moved && e.type === 'pointerup') tapGround(e)
          cameraDrag = null
        }
        if (stickID !== e.pointerId) return
        if (!origin.moved && e.type === 'pointerup') tapGround(e)
        stickID = null
        input.x = input.z = 0
        $('stick').removeAttribute('style')
        $('stick').firstChild.removeAttribute('style')
      }
}
for (const a of ['use', 'swap', 'pill', 'sense']) $(a).onclick = () => state === 'play' && !run.ascent && (resumeAudio(), activate(a))
for (const a of ['attack', 'spell', 'dash', 'jump', 'dig', 'down', 'sprint', 'ascend']) {
  const el = $(a)
  el.onpointerdown = (e) => {
    if (state !== 'play' || held[a] || run.ascent) return
    e.preventDefault()
    resumeAudio()
    el.setPointerCapture(e.pointerId)
    held[a] = true
    if (a === 'sprint') galloping = !galloping
    else if (a !== 'jump') galloping = false
    if (a === 'dig') bore = { x: e.clientX, y: e.clientY, tilt: 0, turn: 0, applied: 0 }
    activate(a)
    el.classList.add('pressed')
  }
  el.onpointermove = (e) => {
    if (!bore || a !== 'dig' || !el.hasPointerCapture(e.pointerId)) return
    // Keep ordinary thumb movement on a long press horizontal.
    const offset = (d) => Math.sign(d) * Math.max(0, Math.abs(d) - 12)
    bore.tilt = clamp(offset(e.clientY - bore.y) * 0.025, -Math.PI / 2, Math.PI / 2)
    bore.turn = offset(e.clientX - bore.x) * 0.016
  }
  el.onpointerup =
    el.onlostpointercapture =
    el.onpointercancel =
      () => {
        held[a] = false
        if (a === 'dig') bore = null
        el.classList.remove('pressed')
      }
  el.onclick = (e) => {
    if (e.detail === 0 && state === 'play') activate(a)
  }
}
addEventListener('keydown', (e) => {
  const k = e.code
  if (e.altKey || e.metaKey || e.ctrlKey) return
  if (k === 'Escape') {
    if (e.repeat) return
    if (state === 'play') pause()
    else if (!$('dialog').hidden) back()
    return
  }
  if (state === 'title' && k === 'Enter' && document.activeElement === document.body) {
    $('start').click()
    return
  }
  if ((state === 'bag' && k === 'KeyE') || (state === 'map' && k === 'KeyM') || (state === 'book' && k === 'KeyN') || (state === 'shop' && k === 'KeyG')) {
    if (!e.repeat) back()
    return
  }
  if (state !== 'play') return
  if (
    ![
      'KeyB',
      'KeyF',
      'KeyQ',
      'KeyX',
      'KeyC',
      'KeyR',
      'KeyW',
      'KeyA',
      'KeyS',
      'KeyD',
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'KeyJ',
      'KeyK',
      'KeyL',
      'Space',
      'KeyE',
      'KeyM',
      'KeyP',
      'KeyG',
      'KeyV',
      'KeyZ',
      'KeyH',
      'KeyN',
      'ShiftLeft',
      'ShiftRight',
    ].includes(k)
  )
    return
  e.preventDefault()
  if (e.repeat) return
  if (k === 'KeyB') {
    startAim()
    return
  }
  if (k === 'KeyR') {
    clearInput()
    if (run.w.crypt) toast('「浮上」で、天井を抜けて真上の地表へ出られる', '#ffe69d', 1800)
    else if (!run.w.duel?.on) run.surface()
    save()
    return
  }
  if (k === 'KeyN') {
    open('book', () => ui$.book())
    return
  }
  if (k === 'KeyE') {
    inventory()
    return
  }
  if (k === 'KeyM') {
    mapWindow()
    return
  }
  if (k === 'KeyP') {
    pause()
    return
  }
  if (run.ascent) return
  resumeAudio()
  pressed[k] = true
  wake()
  if (actionKeys[k]) {
    activate(actionKeys[k])
    $(actionKeys[k])?.classList.add('pressed')
  }
})
addEventListener('keyup', (e) => {
  if (e.code === 'KeyB') releaseAim('key', true)
  if (e.code === 'KeyF') keyTilt = 0
  pressed[e.code] = false
  if (actionKeys[e.code]) $(actionKeys[e.code])?.classList.remove('pressed')
})
document.addEventListener('contextmenu', (e) => e.preventDefault())
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (state === 'play') pause()
    audio('off')
  } else if (state !== 'title') resumeAudio()
})
addEventListener('blur', () => {
  if (state === 'play') pause()
})
addEventListener('pagehide', save)
const tick = 1 / 60
let hush = 0
function loop(now) {
  requestAnimationFrame(loop)
  if (
    state === 'title' &&
    preview &&
    view?.w === preview &&
    !document.hidden &&
    now - previewTime >= (view.software ? 122 : 32)
  ) {
    const dt = Math.min(0.2, (now - previewTime) / 1000)
    previewTime = now
    preview.time += dt
    view.draw(dt)
  }
  if (state !== 'play') return
  const dt = clamp((now - last) / 1000, 0, 0.14)
  last = now
  if (ready) {
    bank += dt
    clock += dt
    while (bank >= tick) {
      const result = run.step(tick, controls(tick))
      bank -= tick
      // Nobody studies a scroll with a club above the head.
      if (result && !(result === 'choice' && threat(20))) {
        ;({ dead, choice, descend })[result]()
        break
      }
      if (state !== 'play') break
    }
    if (clock >= 2) {
      save()
      clock = 0
    }
  } else run.w.time += dt
  view.aimBomb = !!aiming
  view.draw(dt)
  if (state !== 'play') return
  report()
  if (run.w.waypoint && Math.hypot(run.w.waypoint.x - run.w.p.x, run.w.waypoint.z - run.w.p.z) < 9) {
    run.w.waypoint = null
    feed('目的地に着いた', '#ff9db0')
  }
  audio(run.w.enemies.some((e) => e.girth || e.kind === 'boss') ? 'mood:boss' : run.w.crypt ? 'mood:crypt' : 'mood:field')
  updateHUD(dt)
  // Discoveries wait for the dust to settle before they take the screen.
  if ((pins.length || reveals.length) && !threat(18)) {
    if ((hush += dt) > 0.9) {
      hush = 0
      if (reveals.length) ui$.reveal(...reveals.shift(), play)
      else showPin()
    }
  } else hush = 0
}
requestAnimationFrame(loop)
