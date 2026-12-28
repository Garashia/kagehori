import { inFrame, guides } from './signals.js?v=6.1.0'
import { direct } from './encounter.js?v=6.1.0'
import { View } from './scene.js?v=6.1.0'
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
  clamp,
  dist,
  TAU,
} from './core.js?v=6.1.0'
import { icon } from './icons.js?v=6.1.0'
import { audio } from './audio.js?v=6.1.0'
const $ = (id) => document.getElementById(id),
  ui = (id, html) => {
    if ($(id).textContent !== String(html)) $(id).textContent = html
  }
document.querySelectorAll('[data-icon]').forEach((e) => (e.innerHTML = icon(e.dataset.icon)))
const key = 'kagehori.v6'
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
  popups = []
try {
  const s = JSON.parse(localStorage.getItem(key))
  if (s?.version === 6 && s.p && Array.isArray(s.strokes)) saved = s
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
    ? '第 ' + saved.d + ' 域　／　Lv. ' + saved.p.level + '　／　討伐 ' + saved.p.kills + ' 体'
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
const actionKeys = {
  KeyJ: 'attack',
  KeyK: 'dash',
  Space: 'jump',
  KeyL: 'spell',
  KeyF: 'dig',
  KeyQ: 'down',
  KeyX: 'up',
  KeyC: 'ascend',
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
function event(type, q, v, i) {
  view.effect(type, q, v, i)
  audio(
    type === 'dig'
      ? ['dirt', 'dirt', 'gem', 'gem', 'burst', 'rock', 'dirt', 'dirt', 'rock', 'crack', 'rock', 'crack', 'rock'][v] || 'dig'
      : { take: 'coin', blast: 'burst', smash: 'rock', jump: 'sail', land: 'dirt', return: 'gate', waystone: 'gate' }[type] ||
          type,
  )
  const pop = (txt, color, scale = 1) =>
    popups.push({ x: q.x, y: q.y, z: q.z, h: q.kind === 'boss' ? 2.55 : 1.62, txt, color, scale, t: 0 })
  if (type === 'text') pop(v, i)
  if (type === 'hit') pop(v + (i ? '!' : ''), i ? '#ffd14d' : '#fff9da', i ? 1.45 : 1)
  if (type === 'coin') pop('+' + v + ' 両', '#ffdb62')
  if (type === 'hurt') pop('−' + v, '#ff6359', 1.2)
  if (type === 'loot') {
    $('bag').classList.add('new')
    toast(v, i)
  }
  if (type === 'take' && q.kind === 'jade') pop('勾玉 +1', '#ffdc61')
  if (type === 'ascend') {
    clearInput()
    hint('')
    $('toast').textContent = ''
  }
  if (type === 'emerge') {
    clearInput()
    save()
  }
  if (type === 'return') toast('地表に帰還', '#9bffdc', 1300)
  if (type === 'waystone') toast('篝火を解放　' + (q.name || ''), '#ffe58f', 2500)
  if (type === 'gate') toast('封印解除　光る鳥居を目指せ', '#6ffff0', 3400)
}
function clearInput() {
  input = { x: 0, z: 0 }
  pressed = {}
  held = {}
  queued = {}
  delayedAttack = 0
  keyTilt = 0
  stickID = cameraDrag = bore = aiming = null
  if (view) view.aimBomb = false
  if (run) run.w.looking = run.w.diving = false
  $('stick').removeAttribute('style')
  $('stick').firstChild.removeAttribute('style')
  document.querySelectorAll('.pressed').forEach((n) => n.classList.remove('pressed'))
}
function setWorld(w) {
  run = new Run(w, event)
  w.diving = false
  view.title = false
  if (view.w !== w) view.setup(w)
  run.inFrame = (e, h) => inFrame(view, e, h)
  preview = null
  $('toast').textContent = ''
  popups = []
  clock = 0
  mapTimer = 0
  ready = false
  shownAscentHint = false
  $('title').hidden = true
  $('hud').hidden = false
  $('floor').innerHTML =
    '<strong>第 ' + w.d + ' 域</strong>' + zones[zone(w.d)] +
    (w.land?.widthKm ? ' <small>(' + w.land.widthKm + '×' + w.land.depthKm + 'km)</small>' : '')
  $('quest').dataset.key = ''
  resize()
  direct(run, 0)
  hint(
    w.open
      ? '光る鳥居を目指せ（地図から解放済みの篝火へ転移可）'
      : w.boss
        ? '最奥の神域で待つ獄門将軍を倒せ'
        : w.d === 1
          ? coarse.matches
            ? '疾走で遠方へ・風柱で上昇　勾玉3つを集めて鳥居へ'
            : '<kbd>WASD</kbd> 移動　<kbd>Shift</kbd> 疾走（街道加速）　<kbd>M</kbd> 広域地図・転移　<kbd>B</kbd> 爆弾'
          : '勾玉を3つ集め、遠方の鳥居を目指せ（地図から篝火へ転移可）',
    0,
  )
  if (w.boss && !w.open) audio('boss')
  save()
  if (w.p.hp <= 0) dead()
  else if (w.through) descend()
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
  setWorld(saved || preview || create())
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
  if (state === 'error' || ((state === 'help' || state === 'reset') && modalParent === 'title')) {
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
    [
      'dash',
      '<strong>「疾走」（Shift）</strong>を長押しで高速移動。舗装された街道の上ではさらに加速する。<strong>風柱</strong>に飛び込むと高く吹き上がる。',
    ],
    [
      'jade',
      '<strong>4km×6km（または6km×4km）の広大な世界</strong>に散らばる勾玉を3つ集め、遠方（約4.5〜5.1km先）の光る鳥居を目指そう。3域ごとに将軍が出現する。',
    ],
    [
      'book',
      '<strong>地図（M）</strong>で各地の篝火（転移拠点）と街道を確認できる。一度近づいて解放した篝火には、地図からいつでも転移できる。',
    ],
    [
      'bomb',
      '<strong>「爆弾」（B）をタップ</strong>で正面に投げる。押したまま狙って離すと着弾点を半径3.25m削り、敵も吹き飛ばす。最深部の盤石は掘れない。',
    ],
    [
      'pick',
      '<strong>地形をタップ</strong>して穴を開ける。<strong>「土遁」（F）</strong>は左スティックの方向へ水平掘り。縦穴は「真下」（Q）。地下の深さはその場所の地表から測る。硬岩は同じ所を3回掘るか、爆弾で崩そう。',
    ],
    [
      'ascend',
      '<strong>地下で「浮上」（C）を1回</strong>。天井をすり抜けて真上の地表へ。真上が穴なら近くの足場へ出る。忍気は不要で、掘った穴も残る。',
    ],
    [
      'jump',
      '<strong>二段跳び・壁登り・壁蹴り</strong>で断崖を越えられる。篝火の近くに戻るには、一時停止から「帰還地点へ戻る」を選ぼう。',
    ],
    [
      'slash',
      '<strong>斬撃（J）を長押し</strong>で三段斬り。正面にいる妖だけが近づき、警告の輪が一周する前に影走り（K）で避けられる。',
    ],
    [
      'spell',
      '掘削と斬撃で忍気をためて<strong>忍術（L）</strong>を発動。宝箱や敵から装備を集めて強化しよう。',
    ],
  ]
  modal(
    'help',
    '遊び方',
    '<div class="help"><div class="explain">' +
      lines.map(([name, s]) => icon(name) + '<p>' + s + '</p>').join('') +
      '</div><h3>キーボード</h3><p>WASD で移動、Shift で疾走、ドラッグか矢印で視点変更。B で爆弾（長押し照準）、クリックまたは F で掘削、Q で真下、X で真上を掘る。C で浮上、Space で跳ぶ、J で斬撃、K で影走り、L で忍術。R で篝火へ帰還、E で装備、M で広域地図・転移、Esc で一時停止。</p></div><div class="row">' +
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
      button('recall', '帰還地点へ戻る') +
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
      '<button id="reset" class="resetData">' +
      icon('reset') +
      'データを初期化</button>',
  )
  $('go').onclick = play
  if ($('riseHere')) $('riseHere').onclick = () => {
    play()
    activate('ascend')
  }
  $('recall').onclick = () => {
    run.surface()
    play()
  }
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
      '<p>このブラウザの装備・成長・小判・掘った地形を含む、現在の冒険の記録を消します。元には戻せません。音の設定は残ります。</p>' +
      '<div class="row">' +
      button('no', 'やめる', true) +
      button('yes', fromTitle ? '初期化する' : '初期化して出陣') +
      '</div>',
  )
  $('no').onclick = back
  $('yes').onclick = () => {
    try {
      localStorage.removeItem(key)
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
  const { p, d } = run.w
  audio('dead')
  modal(
    'dead',
    '力尽きた',
    '<p>第 ' +
      d +
      ' 域　／　討伐 ' +
      p.kills +
      ' 体</p><p>装備、レベル、小判を持ったまま、新しい地形の同じ領域に挑めます。</p><div class="stack">' +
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
    '第 ' + d + ' 域 突破',
    '<p>次は <strong>' +
      zones[zone(d + 1)] +
      '</strong>　第 ' +
      (d + 1) +
      ' 域</p><p>体力を28%回復して' +
      ((d + 1) % 3 === 0 ? '将軍との決戦へ。' : '次の領域へ。') +
      '</p><div class="stack">' +
      button('nextIsland', '次の領域へ', true) +
      button('stay', '地表に戻って探索') +
      '</div>',
    false,
  )
  $('nextIsland').onclick = () => {
    p.hp = Math.min(run.s.hp, p.hp + Math.ceil(run.s.hp * 0.28))
    setWorld(floor(p, d + 1))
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
    ' / 第' +
    selected.depth +
    '域</small><p>' +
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
let mapCache = null,
  mapCacheKey = ''
const mapPalettes = [
  { water: '#1a5f6b', low: '#36586e', mid: '#b55e3c', high: '#e89e64', road: '#f8e4b8', rim: '#3ed6ae' },
  { water: '#123845', low: '#1e4a52', mid: '#2f6e68', high: '#58a696', road: '#e5e9dc', rim: '#e83b64' },
  { water: '#100826', low: '#2a154f', mid: '#563082', high: '#9b64c4', road: '#f4d8b5', rim: '#4bf0f5' },
  { water: '#16b5bd', low: '#1c7c99', mid: '#d9cbb8', high: '#fff5e3', road: '#ffa638', rim: '#1d4fb8' },
]
function getMapRelief(w) {
  const k = w.d + ':' + w.seed
  if (mapCache && mapCacheKey === k) return mapCache
  const { land } = w
  const hx = land.halfX || 3000, hz = land.halfZ || 2000
  const pal = mapPalettes[land.realm ?? 0]
  const c = document.createElement('canvas')
  c.width = 240
  c.height = Math.round(240 * (hz / hx))
  const ctx = c.getContext('2d')
  const img = ctx.createImageData(c.width, c.height)
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
  const cWater = hex(pal.water), cLow = hex(pal.low), cMid = hex(pal.mid), cHigh = hex(pal.high), cRoad = hex(pal.road)
  for (let py = 0; py < c.height; py++) {
    const wz = ((py / c.height) * 2 - 1) * hz
    for (let px = 0; px < c.width; px++) {
      const wx = ((px / c.width) * 2 - 1) * hx
      const info = land.macroInfo ? land.macroInfo(wx, wz) : { h: land.surface(wx, wz), mat: 6 }
      const t = clamp((info.h + 20) / 230, 0, 1)
      let rgb
      if (info.h < 1) rgb = cWater
      else if (info.mat === 7) rgb = cRoad
      else if (t < 0.4) rgb = cLow
      else if (t < 0.72) rgb = cMid
      else rgb = cHigh
      const contour = info.h > 1 ? 0.88 + 0.16 * (Math.floor(info.h / 18) % 2) : 1
      const i = (py * c.width + px) * 4
      img.data[i] = Math.min(255, rgb[0] * contour)
      img.data[i + 1] = Math.min(255, rgb[1] * contour)
      img.data[i + 2] = Math.min(255, rgb[2] * contour)
      img.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  mapCache = c
  mapCacheKey = k
  return c
}
function mapWindow() {
  modalParent = state
  audio('ui')
  const { land, lit = [] } = run.w
  const sizeLabel = land.widthKm ? land.widthKm + '×' + land.depthKm + 'km' : ''
  const cpBtns = (land.checkpoints || [])
    .map((cp, i) => {
      const active = lit.includes(i)
      return (
        '<button class="btn ' + (active ? 'main' : '') + '" data-warp="' + i + '" ' +
        (active ? '' : 'disabled') + ' style="font-size:12px;padding:6px 10px">' +
        (active ? '転移: ' : '未解放: ') + safeText(cp.name || '篝火' + (i + 1)) + '</button>'
      )
    })
    .join('')
  modal(
    'map',
    '第 ' + run.w.d + ' 域　' + zones[zone(run.w.d)] + (sizeLabel ? ' <small style="white-space:nowrap;font-size:0.7em;opacity:0.85">(' + sizeLabel + ')</small>' : ''),
    '<canvas id="chart" width="680" height="440" style="max-width:100%;height:auto;border-radius:10px;border:1px solid #d4b47c55"></canvas>' +
      '<p style="font-size:13px"><strong>◆ 勾玉</strong>　<span style="color:#4dffde">門 鳥居</span>　<span style="color:#73ffea">● 解放済篝火</span>　<span style="color:#fff">▲ 自分</span></p>' +
      (cpBtns ? '<div class="row" style="flex-wrap:wrap;gap:6px">' + cpBtns + '</div>' : '') +
      '<div class="row">' + button('mapBack', '閉じる', true) + '</div>',
  )
  drawMap($('chart'))
  document.querySelectorAll('[data-warp]').forEach((btn) => {
    btn.onclick = () => {
      const idx = +btn.dataset.warp
      if (run.warp(idx)) {
        play()
      } else {
        btn.textContent = '転移できる足場がありません'
        btn.disabled = true
      }
    }
  })
  $('mapBack').onclick = back
}
$('map').onclick = mapWindow
function drawMap(canvas) {
  const { land, gate, drops, enemies, p, open, yaw, lit = [] } = run.w,
    ctx = canvas.getContext('2d'),
    w = canvas.width,
    h = canvas.height,
    mini = w < 400
  const hx = land.halfX || 3000, hz = land.halfZ || 2000
  const relief = getMapRelief(run.w)
  ctx.clearRect(0, 0, w, h)
  ctx.save()
  if (mini) {
    // Rotating local tactical radar covering 900m × 900m around the player!
    const viewR = 450
    const scale = w / (viewR * 2)
    ctx.translate(w * 0.5, h * 0.5)
    ctx.rotate(-yaw)
    ctx.scale(scale, scale)
    ctx.translate(-p.x, -p.z)
    ctx.drawImage(relief, -hx, -hz, hx * 2, hz * 2)
    // Roads
    ctx.strokeStyle = 'rgba(255,244,210,0.45)'
    ctx.lineWidth = 22
    for (const rd of land.roads || []) {
      ctx.beginPath(); ctx.moveTo(rd.x0, rd.z0); ctx.lineTo(rd.x1, rd.z1); ctx.stroke()
    }
    const dot = (q, col, r) => {
      ctx.fillStyle = col
      ctx.beginPath(); ctx.arc(q.x, q.z, r, 0, TAU); ctx.fill()
    }
    for (const e of enemies) if (Math.hypot(e.x - p.x, e.z - p.z) < 550) dot(e, '#ff5c5c', 18)
    for (const q of drops) if (q.kind === 'jade' && !open) dot(q, '#ffe454', 34)
    for (let i = 0; i < (land.checkpoints || []).length; i++) {
      const cp = land.checkpoints[i]
      dot(cp, lit.includes(i) ? '#70ffea' : '#aaa', 24)
    }
    dot(gate, open ? '#52ffdd' : '#ffaa44', 44)
    // Player chevron
    ctx.save(); ctx.translate(p.x, p.z); ctx.rotate(yaw)
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#030818'; ctx.lineWidth = 8
    ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(24, 24); ctx.lineTo(0, 12); ctx.lineTo(-24, 24); ctx.closePath()
    ctx.stroke(); ctx.fill(); ctx.restore()
  } else {
    // Full 4km×6km / 6km×4km world map!
    const pad = 18
    const fit = Math.min((w - pad * 2) / (hx * 2), (h - pad * 2) / (hz * 2))
    const mw = hx * 2 * fit, mh = hz * 2 * fit
    const ox = (w - mw) * 0.5, oy = (h - mh) * 0.5
    ctx.fillStyle = '#091322'
    ctx.fillRect(0, 0, w, h)
    ctx.drawImage(relief, ox, oy, mw, mh)
    const toX = (x) => ox + (x + hx) * fit
    const toY = (z) => oy + (z + hz) * fit
    // Roads
    ctx.strokeStyle = 'rgba(255,244,210,0.55)'
    ctx.lineWidth = 3.2
    for (const rd of land.roads || []) {
      ctx.beginPath(); ctx.moveTo(toX(rd.x0), toY(rd.z0)); ctx.lineTo(toX(rd.x1), toY(rd.z1)); ctx.stroke()
    }
    // Waystone Shrines & District Labels
    ctx.font = 'bold 12px system-ui'
    ctx.textAlign = 'center'
    for (let i = 0; i < (land.checkpoints || []).length; i++) {
      const cp = land.checkpoints[i], active = lit.includes(i)
      const sx = toX(cp.x), sy = toY(cp.z)
      ctx.fillStyle = active ? '#73ffea' : '#bbb'
      ctx.strokeStyle = '#091322'; ctx.lineWidth = 2.5
      ctx.beginPath(); ctx.arc(sx, sy, active ? 6 : 4.5, 0, TAU); ctx.fill(); ctx.stroke()
      if (cp.name) {
        ctx.strokeText(cp.name, sx, sy - 10)
        ctx.fillStyle = active ? '#fff8d4' : '#cbd4dc'
        ctx.fillText(cp.name, sx, sy - 10)
      }
    }
    // Magatama
    for (const q of drops) {
      if (q.kind !== 'jade' || open) continue
      const sx = toX(q.x), sy = toY(q.z)
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(0.7854)
      ctx.fillStyle = '#ffe454'; ctx.strokeStyle = '#181020'; ctx.lineWidth = 2
      ctx.fillRect(-5.5, -5.5, 11, 11); ctx.strokeRect(-5.5, -5.5, 11, 11); ctx.restore()
    }
    // Goal Torii
    const gx = toX(gate.x), gy = toY(gate.z)
    ctx.fillStyle = open ? '#4affdc' : '#ff7b42'
    ctx.strokeStyle = '#091322'; ctx.lineWidth = 2.5
    ctx.fillRect(gx - 8, gy - 6, 16, 4); ctx.strokeRect(gx - 8, gy - 6, 16, 4)
    ctx.fillRect(gx - 6, gy - 2, 4, 10); ctx.fillRect(gx + 2, gy - 2, 4, 10)
    // Player
    const px = toX(p.x), py = toY(p.z)
    ctx.save(); ctx.translate(px, py); ctx.rotate(Math.PI - p.ang)
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#091322'; ctx.lineWidth = 2
    ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(7, 7); ctx.lineTo(0, 3); ctx.lineTo(-7, 7); ctx.closePath()
    ctx.stroke(); ctx.fill(); ctx.restore()
    // 1 km Scale Bar
    const barPx = 1000 * fit
    ctx.fillStyle = '#fff'
    ctx.fillRect(ox + 14, oy + mh - 20, barPx, 4)
    ctx.strokeStyle = '#091322'; ctx.lineWidth = 3
    ctx.strokeText('1 km', ox + 14 + barPx * 0.5, oy + mh - 26)
    ctx.fillText('1 km', ox + 14 + barPx * 0.5, oy + mh - 26)
  }
  ctx.restore()
}
function labels(dt, depth) {
  const { p, enemies, open, gate, drops, boss } = run.w,
    w = innerWidth,
    h = innerHeight
  tip.clearRect(0, 0, w, h)
  if (depth > 1.5 || view.close) {
    const shade = tip.createRadialGradient(w * 0.5, h * 0.52, h * 0.23, w * 0.5, h * 0.5, h * 0.81)
    shade.addColorStop(0, 'rgba(12,13,49,0)')
    shade.addColorStop(1, 'rgba(12,13,49,.48)')
    tip.fillStyle = shade
    tip.fillRect(0, 0, w, h)
    // Echoes outline only nearby, occluded spaces under the rock.
    for (const [x, y, z, rx, ry, rz] of run.w.land.holes) {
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
  const target = open
    ? gate
    : boss
      ? enemies.find((e) => e.kind === 'boss')
      : drops.filter((q) => q.kind === 'jade').sort((a, b) => dist(a, p) - dist(b, p))[0]
  const { yaw } = run.w
  if (target && !view.aimBomb && !enemies.some((e) => e.wind > 0 || e.echo)) {
    const dx = target.x - p.x,
      dz = target.z - p.z
    const u = dx * Math.cos(yaw) + dz * Math.sin(yaw),
      v = dz * Math.cos(yaw) - dx * Math.sin(yaw)
    const dy = Math.round(target.y - p.y)
    const color = open ? '#6dffde' : boss ? '#ff8c76' : '#ffdc79'
    const [px, py] = view.project(target, 1.8)
    if ((px < 30 || px > w - 30 || py < 80 || py > h * 0.84 || Math.abs(dy) > 3) && dist(p, target) > 2) {
      const a = Math.atan2(v, u)
      const r = clamp(Math.min(w, h) * 0.28, 75, 222)
      tip.save()
      tip.translate(w / 2 + Math.cos(a) * r, h * 0.47 + Math.sin(a) * r * 0.8)
      tip.shadowColor = '#06101b'
      tip.shadowBlur = 4
      tip.lineJoin = 'round'
      tip.lineWidth = 3
      tip.strokeStyle = '#16161e'
      tip.fillStyle = color
      tip.beginPath()
      tip.moveTo(0, -7)
      tip.lineTo(6, 0)
      tip.lineTo(0, 7)
      tip.lineTo(-6, 0)
      tip.closePath()
      tip.stroke()
      tip.fill()
      const dRaw = dist(p, target)
      const label =
        dRaw >= 1000 ? (dRaw / 1000).toFixed(1) + ' km' : dRaw >= 25 ? Math.ceil(dRaw) + ' m' : Math.abs(dy) > 4 ? (dy > 0 ? '↑' : '↓') + Math.abs(dy) + 'm' : Math.ceil(dRaw) + 'm'
      tip.font = 'bold 12px system-ui'
      tip.textAlign = 'center'
      tip.strokeText(label, 0, 21)
      tip.fillText(label, 0, 21)
      tip.restore()
    }
  }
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
function updateHUD(dt) {
  const { w, s } = run,
    { p, d, boss, jade, open, enemies } = w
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
  $('travel').hidden = !(rising || p.boring > 0 || p.climbing)
  if (rising) {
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
  ui('altitude', (depth >= 0.5 ? '地下 ' + Math.round(depth) : '標高 ' + Math.round(p.y)) + ' m')
  $('hp').style.width = (100 * p.hp) / s.hp + '%'
  $('ki').style.width = p.ki + '%'
  $('xp').style.width = (100 * p.xp) / nextXP(p) + '%'
  $('danger').style.opacity = p.hit * 5
  const b = boss && enemies.find((e) => e.kind === 'boss')
  if ($('quest').dataset.key !== jade + ':' + open) {
    $('quest').dataset.key = jade + ':' + open
    $('goal').innerHTML = open
      ? icon('gate') + '光る鳥居を目指せ'
      : b
        ? '獄門将軍を倒せ'
        : icon('jade') + '勾玉を集める　' + jade + ' / 3'
    $('bossbar').hidden = !b
  }
  if (b) $('bossbar').firstChild.style.width = (100 * b.hp) / b.max + '%'
  $('bomb').firstChild.hidden = !p.bombCd
  $('bomb').querySelector('em').textContent = p.bombCd ? (Math.ceil(p.bombCd * 10) / 10).toFixed(1) : ''
  uiBomb(view.aimBomb)
  $('dash').firstChild.hidden = !p.cool
  $('dash').querySelector('em').textContent = p.cool ? Math.ceil(p.cool) : ''
  $('spell').firstChild.hidden = p.ki >= s.cost
  $('spell').querySelector('em').textContent = p.ki >= s.cost ? '' : s.cost - p.ki
  mapTimer -= dt
  if (mapTimer <= 0 || dt === 0) {
    drawMap($('map').firstChild)
    mapTimer = 0.23
  }
  labels(dt, depth)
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
  if (a === 'attack') delayedAttack = 0.22
  else if (a === 'spell' && run.w.p.ki < run.s.cost)
    toast('あと ' + (run.s.cost - run.w.p.ki) + ' 忍気　掘削で回復', '#8aeaff', 1150)
  else queued[a] = true
}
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
    sprint: held.sprint || pressed.ShiftLeft || pressed.ShiftRight,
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
for (const a of ['attack', 'spell', 'dash', 'jump', 'dig', 'down', 'sprint', 'ascend']) {
  const el = $(a)
  el.onpointerdown = (e) => {
    if (state !== 'play' || held[a] || run.ascent) return
    e.preventDefault()
    resumeAudio()
    el.setPointerCapture(e.pointerId)
    held[a] = true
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
  if ((state === 'bag' && k === 'KeyE') || (state === 'map' && k === 'KeyM')) {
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
    run.surface()
    save()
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
  view.aimBomb = !!aiming
  view.draw(dt)
  updateHUD(dt)
}
requestAnimationFrame(loop)
