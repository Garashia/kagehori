import { View } from './scene.js?v=2'
import {
  Run,
  create,
  floor,
  stats,
  nextXP,
  zone,
  zones,
  arts,
  traits,
  grades,
  hues,
  attr,
  slots,
  value,
  price,
  sell,
  loc,
  N,
  idx,
  clamp,
  dist,
  yaw,
  TAU,
} from './core.js'
import { icon } from './icons.js'
import { audio } from './audio.js'
const $ = (id) => document.getElementById(id),
  ui = (id, html) => {
    if ($(id).textContent !== String(html)) $(id).textContent = html
  }
document.querySelectorAll('[data-icon]').forEach((e) => (e.innerHTML = icon(e.dataset.icon)))
const key = 'kagehori.v1'
let state = 'title',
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
  popups = []
try {
  const s = JSON.parse(localStorage.getItem(key))
  if (s?.version === 1 && s.p && s.tiles.length === N * N) saved = s
  sound = localStorage.getItem(key + '.sound') !== 'off'
} catch {
  storageOK = false
}
function save() {
  if (!run) return
  saved = run.w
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
  $('start').querySelector('span').textContent = saved ? '続きから' : '潜入開始'
  $('record').textContent = saved
    ? '地下 ' + saved.d + ' 階　／　Lv. ' + saved.p.level + '　／　討伐 ' + saved.p.kills + ' 体'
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
const actionIcons = ['slash', 'armor', 'charm']
const safeText = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const coarse = matchMedia('(pointer:coarse)')
const actionKeys = { KeyJ: 'attack', KeyK: 'dash', Space: 'dash', KeyL: 'spell' }
let mapTimer = 0,
  delayedAttack = 0,
  last = 0,
  bank = 0,
  ready = false
function resize() {
  if (view) view.resize()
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
  if (ms) hintID = setTimeout(() => ($('hint').textContent = ''), ms)
}
function event(type, q, v, i) {
  view.effect(type, q, v, i)
  audio(type === 'take' ? 'coin' : type === 'blast' || type === 'smash' ? 'dig' : type)
  const pop = (txt, color, scale = 1) =>
    popups.push({ x: q.x, z: q.z, h: q.kind === 'boss' ? 2.55 : 1.62, txt, color, scale, t: 0 })
  if (type === 'text') pop(v, i)
  if (type === 'hit') pop(v + (i ? '!' : ''), i ? '#ffd14d' : '#fff9da', i ? 1.45 : 1)
  if (type === 'coin') pop('+' + v + ' 両', '#ffdb62')
  if (type === 'hurt') pop('−' + v, '#ff6359', 1.2)
  if (type === 'loot') {
    $('bag').classList.add('new')
    toast(v, i)
  }
  if (type === 'take' && q.kind === 'jade') pop('勾玉 +1', '#ffdc61')
  if (type === 'gate') toast('封印解除　鳥居へ戻れ', '#6ffff0', 3400)
}
function clearInput() {
  input = { x: 0, z: 0 }
  pressed = {}
  held = {}
  queued = {}
  delayedAttack = 0
  stickID = null
  $('stick').removeAttribute('style')
  $('stick').firstChild.removeAttribute('style')
  document.querySelectorAll('.pressed').forEach((n) => n.classList.remove('pressed'))
}
function setWorld(w) {
  run = new Run(w, event)
  view.setup(w)
  popups = []
  clock = 0
  mapTimer = 0
  ready = false
  $('title').hidden = true
  $('hud').hidden = false
  $('floor').innerHTML = '<strong>地下 ' + w.d + ' 階</strong>' + zones[zone(w.d)]
  $('quest').dataset.key = ''
  resize()
  const tutorial = w.d === 1 && w.time < 5
  hint(
    tutorial
      ? coarse.matches
        ? '左で移動・掘削　右の斬撃を長押し'
        : '<kbd>WASD</kbd> 移動・掘削　<kbd>J</kbd> 長押しで三段斬り'
      : w.open
        ? '光る鳥居へ戻れ'
        : w.boss
          ? '赤い予告を影走りで避けろ'
          : '金色の勾玉を3つ集めろ',
    0,
  )
  if (w.boss && !w.open) audio('boss')
  save()
  if (w.p.hp <= 0) dead()
  else if (w.p.choices.length) choice()
  else play()
}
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
  setWorld(saved || create())
}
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
}
function modal(id, title, body, canClose = true) {
  clearInput()
  state = id
  audio('pause')
  save()
  const panel = $('panel')
  panel.className = id === 'bag' ? 'bagView' : ''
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
  if (state === 'error' || (state === 'help' && modalParent === 'title')) {
    state = 'title'
    $('dialog').hidden = true
    return
  }
  if (
    state === 'help' ||
    state === 'reset' ||
    ((state === 'bag' || state === 'map') && modalParent === 'pause')
  ) {
    pause()
    return
  }
  if (['pause', 'bag', 'map'].includes(state)) play()
}
function help() {
  modalParent = state
  resumeAudio()
  audio('ui')
  const lines = [
    ['jade', '<strong>金色の勾玉を4つのうち3つ</strong>集め、光る鳥居へ。3階ごとに将軍が待ち受ける。'],
    [
      'pick',
      '<strong>左スティックで移動・掘削</strong>。土壁は進むだけで掘れる。金は小判、青い結晶は回復、赤い結晶は周囲を爆破。',
    ],
    ['slash', '<strong>斬撃は長押し</strong>で近くの敵に三段斬り。三段目は周囲を一掃する。'],
    [
      'dash',
      '<strong>影走り</strong>は進行方向へ無敵で突進。赤い攻撃予告から逃げたり、壁を掘り抜いて敵を斬ったりできる。',
    ],
    ['spell', '掘削と斬撃で青い忍気をため、<strong>忍術</strong>で周囲の敵と岩を吹き飛ばす。'],
    [
      'bag',
      '宝箱は近づくと開く。<strong>袋</strong>で装備を交換・強化。倒れても装備と成長を引き継ぎ、同じ階に再挑戦。',
    ],
  ]
  modal(
    'help',
    '遊び方',
    '<div class="help"><div class="explain">' +
      lines.map(([name, s]) => icon(name) + '<p>' + s + '</p>').join('') +
      '</div><h3>キーボード</h3><p>WASD / 矢印で移動、J で斬撃、K / Space で影走り、L で忍術。E で装備、M で地図、Esc で一時停止。</p></div><div class="row">' +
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
    '<p>地下 ' +
      w.d +
      ' 階　・　討伐 ' +
      p.kills +
      ' 体　・　掘削 ' +
      p.dug +
      ' 回</p><div class="stack">' +
      button('go', '探索を再開', true) +
      button('gear', '装備・強化') +
      button('manual', '遊び方') +
      button('home', 'タイトルへ') +
      '</div>' +
      '<div class="row"><button class="disk sound" aria-label="音声切替"></button><button class="disk screen" aria-label="全画面表示">' +
      icon('screen') +
      '</button></div>' +
      '<p>' +
      (storageOK ? 'このブラウザに自動保存' : '保存できません。画面を閉じると進行が失われます') +
      '</p>' +
      '<button id="reset" style="font-size:12px;color:#acb7c3;padding:8px">最初から遊ぶ</button>',
  )
  $('go').onclick = play
  $('gear').onclick = () => inventory()
  $('home').onclick = home
  $('manual').onclick = help
  $('reset').onclick = () => {
    modal(
      'reset',
      '最初から遊ぶ',
      '<p>地下 ' +
        w.d +
        ' 階までの装備・レベル・進行を消して、1階から新しく始めますか？</p><div class="row">' +
        button('no', 'やめる', true) +
        button('yes', '消して開始') +
        '</div>',
    )
    $('no').onclick = back
    $('yes').onclick = () => {
      $('bag').classList.remove('new')
      setWorld(create())
    }
  }
  soundIcon()
}
$('pause').onclick = pause
function dead() {
  const { p, d } = run.w
  audio('dead')
  modal(
    'dead',
    '力尽きた',
    '<p>地下 ' +
      d +
      ' 階　／　討伐 ' +
      p.kills +
      ' 体</p><p>装備、レベル、小判を持ったまま、新しい地形の同じ階に挑めます。</p><div class="stack">' +
      button('again', 'もう一度挑む', true) +
      button('home', 'タイトルへ') +
      '</div>',
    false,
  )
  $('again').onclick = () => {
    p.hp = run.s.hp
    p.ki = 100
    setWorld(floor(p, d))
  }
  $('home').onclick = home
}
function descend() {
  const { p, d } = run.w
  audio('gate')
  modal(
    'descend',
    '地下 ' + d + ' 階 突破',
    '<p>次は <strong>' +
      zones[zone(d + 1)] +
      '</strong>　地下 ' +
      (d + 1) +
      ' 階</p><p>体力を28%回復して' +
      ((d + 1) % 3 === 0 ? '将軍との決戦へ。' : '次の階へ。') +
      '</p><div class="stack">' +
      button('down', 'さらに深く', true) +
      button('stay', 'この階を探る') +
      '</div>',
    false,
  )
  $('down').onclick = () => {
    p.hp = Math.min(run.s.hp, p.hp + Math.ceil(run.s.hp * 0.28))
    setWorld(floor(p, d + 1))
  }
  $('stay').onclick = () => {
    p.z = run.w.gate.z + 1.72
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
const itemName = (it) => safeText(it.name) + (it.plus ? ' +' + it.plus : '')
function inventory(selected) {
  if (state !== 'bag') modalParent = state
  $('bag').classList.remove('new')
  audio('ui')
  const { p } = run.w,
    s = run.s
  selected ??= p.bag[0] || p.equip[0]
  const equipped = p.equip[selected.slot] === selected,
    current = p.equip[selected.slot]
  const scroll = $('pile')?.scrollTop || 0
  function tile(it, k) {
    if (!it)
      return (
        '<button style="--rarity:#8797a5" disabled>' + icon(actionIcons[k]) + slots[k] + 'なし</button>'
      )
    return (
      '<button class="' +
      (it === selected ? 'on' : '') +
      '" style="--rarity:' +
      hues[it.grade] +
      '" data-item="' +
      k +
      '">' +
      icon(actionIcons[it.slot]) +
      itemName(it) +
      '<small>' +
      attr[it.slot] +
      ' +' +
      value(it) +
      '</small></button>'
    )
  }
  const diff = value(selected) - (current ? value(current) : 0),
    cost = price(selected)
  const strong =
    '<strong style="color:' +
    hues[selected.grade] +
    '">' +
    grades[selected.grade] +
    '　' +
    itemName(selected) +
    '</strong>'
  const boosts = selected.mods.map((n) => traits[n][1]).join(' ／ ')
  const status =
    '<div class="heroStat"><strong>Lv.' +
    p.level +
    '</strong> 攻撃 ' +
    s.atk +
    '　体力 ' +
    s.hp +
    '　忍術 ' +
    s.spell +
    icon('coin') +
    ' ' +
    p.gold +
    '</div>'
  const rankList = p.arts
    .map((a, j) => (a ? arts[j][0] + ' ' + a + '段' : ''))
    .filter(Boolean)
    .join(' ／ ')
  const outside = '<div class="gear">' + p.equip.map(tile).join('') + '</div>'
  const compare =
    !equipped && current?.mods.length
      ? '<p>外れる効果　' + current.mods.map((n) => traits[n][1]).join(' ／ ') + '</p>'
      : ''
  const info =
    '<div class="item" style="--rarity:' +
    hues[selected.grade] +
    '">' +
    strong +
    '<small>' +
    slots[selected.slot] +
    ' / 地下' +
    selected.depth +
    '階</small><p>' +
    attr[selected.slot] +
    ' +' +
    value(selected) +
    (equipped ? '　装備中' : '　装備時 ' + (diff > 0 ? '+' : '') + diff) +
    '</p>' +
    (boosts ? '<p style="color:' + hues[selected.grade] + '">' + boosts + '</p>' : '') +
    compare +
    '<div class="row">' +
    (!equipped ? button('equip', '装備', true) : '') +
    button('forge', selected.plus < 5 ? '強化 ' + cost + ' 両' : '強化済み', equipped) +
    (!equipped ? button('sell', '換金 +' + sell(selected)) : '') +
    '</div></div>'
  modal(
    'bag',
    '装備・強化',
    status +
      outside +
      info +
      '<h3>道具袋　' +
      p.bag.length +
      ' / 24</h3>' +
      (p.bag.length
        ? '<div class="gear pile" id="pile">' + p.bag.map((it, i) => tile(it, 3 + i)).join('') + '</div>'
        : '<p>妖や宝箱から装備を手に入れよう。</p>') +
      '<p style="font-size:12px">満杯時に拾った装備は自動換金。伝説は枠を超えて保管。</p>' +
      (rankList ? '<p>' + rankList + '</p>' : '') +
      '<div class="row">' +
      button('bagBack', '閉じる') +
      '</div>',
  )
  if ($('pile')) $('pile').scrollTop = scroll
  document
    .querySelectorAll('[data-item]')
    .forEach((b) => (b.onclick = () => inventory([...p.equip, ...p.bag][+b.dataset.item])))
  $('forge').disabled = selected.plus >= 5 || p.gold < cost
  $('forge').onclick = () => {
    p.gold -= cost
    selected.plus++
    audio('coin')
    run.refresh()
    inventory(selected)
  }
  $('bagBack').onclick = back
  if (!equipped) {
    $('equip').onclick = () => {
      p.equip[selected.slot] = selected
      p.bag.splice(p.bag.indexOf(selected), 1, ...(current ? [current] : []))
      run.refresh()
      inventory(selected)
    }
    $('sell').onclick = () => {
      if (!$('sell').dataset.confirm) {
        $('sell').textContent = '換金する？'
        $('sell').dataset.confirm = 'yes'
        return
      }
      p.gold += sell(selected)
      p.bag.splice(p.bag.indexOf(selected), 1)
      audio('coin')
      inventory()
    }
  }
}
$('bag').onclick = () => inventory()
function mapWindow() {
  modalParent = state
  audio('ui')
  modal(
    'map',
    '地下 ' + run.w.d + ' 階　地図',
    '<canvas id="chart" width="600" height="600"></canvas><p><strong>◆ 勾玉</strong>　<span style="color:#ffa253">■ 宝箱</span>　<span style="color:#4dffde">門 鳥居</span>　<span style="color:#ff6960">● 妖</span>　白 自分</p><div class="row">' +
      button('mapBack', '閉じる', true) +
      '</div>',
  )
  drawMap($('chart'))
  $('mapBack').onclick = back
}
$('map').onclick = mapWindow
function drawMap(canvas) {
  const { tiles, gate, drops, enemies, p, open } = run.w,
    ctx = canvas.getContext('2d'),
    sz = canvas.width
  ctx.clearRect(0, 0, sz, sz)
  ctx.save()
  ctx.translate(sz * 0.5, sz * 0.5)
  ctx.rotate(yaw)
  ctx.scale(sz / 55, sz / 55)
  for (let i = 0; i < N * N; i++) {
    const { x, z } = loc(i)
    ctx.fillStyle = ['#516071', '#242933', '#755632', '#136787', '#a84238', '#111a25'][tiles[i]]
    ctx.fillRect(x - 1, z - 1, 2, 2)
  }
  function dot(q, c, r, shape = 'circle') {
    ctx.save()
    ctx.translate(q.x, q.z)
    ctx.rotate(-yaw)
    ctx.fillStyle = c
    ctx.strokeStyle = '#071326'
    ctx.lineWidth = 0.45
    ctx.beginPath()
    if (shape === 'circle') ctx.arc(0, 0, r, 0, TAU)
    else {
      if (shape === 'jade') ctx.rotate(0.7854)
      ctx.rect(-r, -r, r * 2, r * 2)
    }
    ctx.fill()
    ctx.stroke()
    ctx.restore()
  }
  for (const e of enemies) dot(e, e.elite ? '#f591ff' : '#ff5c5c', e.kind === 'boss' ? 2 : 0.91)
  for (const q of drops) {
    if (q.kind === 'jade' && !open) dot(q, '#ffe454', 1.5, 'jade')
    if (q.kind === 'chest') dot(q, '#ff9734', 1.1, 'chest')
    if (q.kind === 'potion') dot(q, '#95ffae', 0.73)
  }
  ctx.save()
  ctx.translate(gate.x, gate.z)
  ctx.rotate(-yaw)
  ctx.fillStyle = open ? '#52ffdd' : '#6bb8b2'
  ctx.fillRect(-2.45, -1.5, 4.9, 0.65)
  ctx.fillRect(-2, -0.17, 4, 0.45)
  for (let x of [-1.3, 1.3]) ctx.fillRect(x - 0.29, -1, 0.58, 3.1)
  ctx.restore()
  dot(p, '#fff', 1.37)
  ctx.restore()
}
function labels(dt) {
  const { p, enemies, open, gate, drops, boss } = run.w,
    w = innerWidth,
    h = innerHeight
  tip.clearRect(0, 0, w, h)
  const target = open
    ? gate
    : boss
      ? enemies.find((e) => e.kind === 'boss')
      : drops.filter((q) => q.kind === 'jade').sort((a, b) => dist(a, p) - dist(b, p))[0]
  if (target) {
    const [x, y] = view.project(target, 1)
    if (x < 30 || x > w - 30 || y < 84 || y > h - 82) {
      const [u, v] = view.project(p, 0.64)
      const a = Math.atan2(y - v, x - u)
      const r = clamp(Math.min(w, h) * 0.177, 69, 135)
      tip.save()
      tip.translate(u + Math.cos(a) * r, v + Math.sin(a) * r)
      tip.rotate(a)
      tip.fillStyle = open ? '#5ffff0' : boss ? '#ff695b' : '#ffe273'
      tip.strokeStyle = '#141727'
      tip.lineWidth = 2
      tip.beginPath()
      tip.moveTo(11, 0)
      tip.lineTo(-6, -8)
      tip.lineTo(-3, 0)
      tip.lineTo(-6, 8)
      tip.closePath()
      tip.stroke()
      tip.fill()
      tip.restore()
    }
  }
  for (const e of enemies) {
    if (dist(p, e) > 12 || e.kind === 'boss' || (e.hp === e.max && !e.elite)) continue
    const [x, y] = view.project(e, e.elite ? 2.13 : 1.66),
      len = clamp(w / 24, 30, 62)
    tip.fillStyle = '#040c18'
    tip.fillRect(x - len * 0.5 - 1, y - 1, len + 2, 6)
    tip.fillStyle = e.elite ? '#d689ff' : '#ff563e'
    tip.fillRect(x - len * 0.5, y, (len * e.hp) / e.max, 4)
  }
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
function updateHUD(dt) {
  const { w, s } = run,
    { p, d, boss, jade, open, enemies } = w
  ui('health', p.hp + ' / ' + s.hp)
  ui('power', p.ki + ' / 100')
  ui('level', p.level)
  ui('gold', p.gold)
  $('hp').style.width = (100 * p.hp) / s.hp + '%'
  $('ki').style.width = p.ki + '%'
  $('xp').style.width = (100 * p.xp) / nextXP(p) + '%'
  $('danger').style.opacity = p.hit * 5
  const b = boss && enemies.find((e) => e.kind === 'boss')
  if ($('quest').dataset.key !== jade + ':' + open) {
    $('quest').dataset.key = jade + ':' + open
    $('goal').innerHTML = open
      ? icon('gate') + '光る鳥居へ戻れ'
      : b
        ? '獄門将軍を倒せ'
        : icon('jade') + '勾玉を集める　' + jade + ' / 3'
    $('bossbar').hidden = !b
  }
  if (b) $('bossbar').firstChild.style.width = (100 * b.hp) / b.max + '%'
  $('dash').firstChild.hidden = !p.cool
  $('dash').querySelector('em').textContent = p.cool ? Math.ceil(p.cool) : ''
  $('spell').firstChild.hidden = p.ki >= s.cost
  $('spell').querySelector('em').textContent = p.ki >= s.cost ? '' : s.cost - p.ki
  mapTimer -= dt
  if (mapTimer <= 0 || dt === 0) {
    drawMap($('map').firstChild)
    mapTimer = 0.11
  }
  labels(dt)
}
function activate(a) {
  wake()
  if (a === 'attack') delayedAttack = 0.22
  else if (a === 'spell' && run.w.p.ki < run.s.cost)
    toast('あと ' + (run.s.cost - run.w.p.ki) + ' 忍気　掘削で回復', '#8aeaff', 1150)
  else queued[a] = true
}
function controls(dt) {
  const x =
    input.x + Number(!!(pressed.KeyD || pressed.ArrowRight)) - Number(!!(pressed.KeyA || pressed.ArrowLeft))
  const z =
    input.z + Number(!!(pressed.KeyS || pressed.ArrowDown)) - Number(!!(pressed.KeyW || pressed.ArrowUp))
  const r = Math.max(1, Math.hypot(x, z)),
    c = Math.cos(yaw),
    s = Math.sin(yaw)
  const a = {
    x: (c * x + s * z) / r,
    z: (c * z - s * x) / r,
    attack: held.attack || pressed.KeyJ || delayedAttack > 0,
    ...queued,
  }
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
  if (d > 4) wake()
}
for (const el of [$('stick'), $('stage')]) {
  el.onpointerdown = (e) => {
    if (state !== 'play' || stickID !== null) return
    e.preventDefault()
    resumeAudio()
    const b = $('stick').getBoundingClientRect(),
      a = el === $('stick')
    origin = {
      x: a ? b.x + b.width / 2 : e.clientX,
      y: a ? b.y + b.height / 2 : e.clientY,
      r: b.width * 0.34,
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
  el.onpointermove = stickMove
  el.onpointerup =
    el.onlostpointercapture =
    el.onpointercancel =
      (e) => {
        if (stickID !== e.pointerId) return
        stickID = null
        input.x = input.z = 0
        $('stick').removeAttribute('style')
        $('stick').firstChild.removeAttribute('style')
      }
}
for (const a of ['attack', 'spell', 'dash']) {
  const el = $(a)
  el.onpointerdown = (e) => {
    if (state !== 'play') return
    e.preventDefault()
    resumeAudio()
    el.setPointerCapture(e.pointerId)
    held[a] = true
    activate(a)
    el.classList.add('pressed')
  }
  el.onpointerup =
    el.onlostpointercapture =
    el.onpointercancel =
      () => {
        held[a] = false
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
  if ((state === 'bag' && k === 'KeyE') || (state === 'map' && k === 'KeyM')) {
    if (!e.repeat) back()
    return
  }
  if (state !== 'play') return
  if (
    ![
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
    ].includes(k)
  )
    return
  e.preventDefault()
  if (e.repeat) return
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
  resumeAudio()
  pressed[k] = true
  wake()
  if (actionKeys[k]) {
    activate(actionKeys[k])
    $(actionKeys[k]).classList.add('pressed')
  }
})
addEventListener('keyup', (e) => {
  pressed[e.code] = false
  if (actionKeys[e.code]) $(actionKeys[e.code]).classList.remove('pressed')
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
function loop(now) {
  requestAnimationFrame(loop)
  if (state !== 'play') return
  const dt = clamp((now - last) / 1000, 0, 0.1)
  last = now
  if (ready) {
    bank += dt
    clock += dt
    while (bank >= tick) {
      const result = run.step(tick, controls(tick))
      bank -= tick
      if (result) {
        ;({ dead, choice, descend })[result]()
        break
      }
    }
    if (clock >= 2) {
      save()
      clock = 0
    }
  } else run.w.time += dt
  view.draw(dt)
  updateHUD(dt)
}
requestAnimationFrame(loop)
