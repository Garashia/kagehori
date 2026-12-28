// The satchel, the pedlar's stall with its forge, and the notebook.
import {
  stats, value, temper, affords, forge, retrait, reforge, scrap, pillCap, roll, traits, arts, grades, hues, attr, slots, PLUS, zones, zone,
} from './core.js?v=7.0.0'
import { arms, armIds, uniques, lairOf } from './arsenal.js?v=7.0.0'
import { relics, sets, kodamaGifts, owned, boostText, errands } from './relics.js?v=7.0.0'
import { kinds, lords, order, ranks, insight } from './bestiary.js?v=7.0.0'
import { lairs, marks, done, flag } from './wilds.js?v=7.0.0'
import { icon } from './icons.js?v=7.0.0'

const safe = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const $ = (id) => document.getElementById(id)
export const itemName = (it) => safe(it.name) + (it.plus ? ' +' + it.plus : '')
export const itemIcon = (it) => (it.slot ? ['', 'armor', 'charm'][it.slot] : it.arm || 'katana')
const glyph = (text, color = '#ffc965', off = false) => `<i class="seal${off ? ' off' : ''}" style="--c:${color}">${text}</i>`
const wallet = (p) =>
  `<span class="wallet">${icon('coin')}<b>${p.gold}</b>${icon('steel')}<b>${p.mats.steel}</b>鋼 ${icon('star')}<b>${p.mats.star}</b>星鉄</span>`
const bill = (c) => [c.gold && c.gold + '両', c.steel && '鋼' + c.steel, c.star && '星鉄' + c.star].filter(Boolean).join('・')

export function menus({ get, modal, button, back, audio, toast }) {
  const total = (p, it) => {
    // What the whole outfit would be worth with this piece in its place.
    const e = p.equip.slice()
    e[it.slot] = it
    return stats({ ...p, equip: e })
  }
  const verdict = (p, it) => {
    const a = stats(p), b = total(p, it)
    return [['攻撃', b.atk - a.atk], ['体力', b.hp - a.hp], ['忍術', b.spell - a.spell]]
      .filter(([, n]) => n)
      .map(([k, n]) => `<span class="${n > 0 ? 'up' : 'dn'}">${k} ${n > 0 ? '+' : ''}${n}</span>`)
      .join('　')
  }
  const describe = (it) => {
    const a = it.slot === 0 && arms[it.arm], u = uniques[it.uid]
    return (
      (a ? `<p class="kindline"><strong>${a.name}</strong>　攻撃速度：${a.speed}</p><p>${a.tip}</p>` : '') +
      (u ? `<p class="gift1">${u.gift}</p><p class="lore">${u.lore}</p>` : '') +
      it.mods.map((n) => `<p class="trait"><b>${traits[n][0]}</b>${traits[n][1]}</p>`).join('')
    )
  }

  // ---- 装備 ----
  function inventory(selected) {
    const { run } = get(), { p } = run.w, s = run.s
    selected ??= p.bag[0] || p.equip[0]
    const worn = p.equip.includes(selected), spare = p.spare === selected
    const scroll = $('pile')?.scrollTop || 0
    const all = [...p.equip, p.spare, ...p.bag]
    const tile = (it, k, label) =>
      it
        ? `<button class="${it === selected ? 'on' : ''}" style="--rarity:${hues[it.grade]}" data-item="${k}">${icon(itemIcon(it))}<span>${itemName(it)}</span><small>${label || attr[it.slot] + ' ' + value(it)}</small></button>`
        : `<button style="--rarity:#8797a5" disabled>${icon(k === 3 ? 'swap' : ['katana', 'armor', 'charm'][k])}<span>${k === 3 ? '控えの得物' : slots[k] + 'なし'}</span></button>`
    const cost = temper(selected), full = selected.plus >= PLUS
    const next = selected.plus < 5 ? 5 : 10
    const held = selected.uid !== undefined
    const body =
      `<div class="heroStat"><strong>Lv.${p.level}</strong><span>攻撃 <b>${s.atk}</b></span><span>体力 <b>${s.hp}</b></span><span>忍術 <b>${s.spell}</b></span><span>会心 <b>${Math.round(s.crit * 100)}%</b></span></div>${wallet(p)}` +
      '<div class="bagGrid"><div>' +
      `<div class="gear four">${tile(p.equip[0], 0)}${tile(p.spare, 3, 'Z で持ち替え')}${tile(p.equip[1], 1)}${tile(p.equip[2], 2)}</div>` +
      `<h3>道具袋　${p.bag.length} / 24</h3>` +
      (p.bag.length ? `<div class="gear pile" id="pile">${p.bag.map((it, i) => tile(it, 4 + i)).join('')}</div>` : '<p>妖や葛籠、行商から装備を手に入れよう。</p>') +
      '</div>' +
      `<div class="item" style="--rarity:${hues[selected.grade]}"><div class="name"><em>${grades[selected.grade]}</em>${itemName(selected)}</div><small>${slots[selected.slot] === '刀' ? '得物' : slots[selected.slot]}　第${selected.depth}域　${attr[selected.slot]} ${value(selected)}${worn ? '　装備中' : spare ? '　控え' : ''}</small>` +
      (!worn ? `<p class="delta">装備すると　${verdict(p, selected) || '変化なし'}</p>` : '') +
      describe(selected) +
      '<div class="row">' +
      (!worn && !spare ? button('equip', '装備', true) : '') +
      (!worn && !spare && selected.slot === 0 ? button('stow', '控えに入れる') : '') +
      (spare ? button('swapNow', '持ち替える', true) : '') +
      `<button class="btn" id="forge">${icon('hammer')}<span>${full ? '鍛え上げた' : '鍛える'}<small>${full ? '' : bill(cost)}</small></span></button>` +
      (!worn && !spare && !held ? button('scrap', '鋳潰す　鋼+' + scrap(selected)) : '') +
      '</div>' +
      (full ? '' : `<p class="note">+${next} で新しい特性が目覚める</p>`) +
      '</div></div>'
    modal('bag', '装備と鍛冶', body)
    if ($('pile')) $('pile').scrollTop = scroll
    document.querySelectorAll('[data-item]').forEach((b) => (b.onclick = () => (audio('ui'), inventory(all[+b.dataset.item]))))
    $('forge').disabled = full || !affords(p, cost)
    $('forge').onclick = () => {
      const out = forge(p, selected)
      if (!out) return
      audio('forge')
      run.refresh()
      inventory(selected)
      const box = document.querySelector('.item')
      box.classList.add('struck')
      if (out.woke !== null) {
        audio('loot')
        box.insertAdjacentHTML('afterbegin', `<div class="woke">特性「${traits[out.woke][0]}」が目覚めた</div>`)
      }
    }
    const pull = (it) => p.bag.splice(p.bag.indexOf(it), 1)
    if ($('equip')) $('equip').onclick = () => {
      const old = p.equip[selected.slot]
      p.equip[selected.slot] = selected
      pull(selected)
      if (old) p.bag.unshift(old)
      run.refresh()
      audio('equip')
      inventory(selected)
    }
    if ($('stow')) $('stow').onclick = () => {
      pull(selected)
      if (p.spare) p.bag.unshift(p.spare)
      p.spare = selected
      audio('equip')
      inventory(selected)
    }
    if ($('swapNow')) $('swapNow').onclick = () => {
      run.swap()
      inventory(p.equip[0])
    }
    if ($('scrap')) $('scrap').onclick = () => {
      if (selected.grade > 1 && !$('scrap').dataset.sure) {
        $('scrap').dataset.sure = 1
        $('scrap').textContent = '本当に鋳潰す？'
        return
      }
      p.mats.steel += scrap(selected)
      pull(selected)
      audio('forge')
      inventory()
    }
  }

  // ---- 行商と鍛冶場 ----
  function shelf(w, site) {
    w.stock ??= {}
    return (w.stock[site.id] ??= {
      map: 1,
      steel: 3,
      goods: [0, 1, 2].map((i) => {
        const it = i < 2 ? roll(w.d, i ? 2 : 1, 0, armIds[1 + ((site.id * 3 + i * 4 + w.d) % 7)]) : roll(w.d, 2, 1 + (site.id % 2))
        return { it, cost: 40 + it.grade * 55 + w.d * 16 }
      }),
    })
  }
  let tab = 'buy'
  function shop(site, picked) {
    const { run } = get(), { w } = run, { p } = w, stock = shelf(w, site)
    const pills = 14 + w.d * 5, chart = 70 + w.d * 25, ore = 26 + w.d * 8
    const left = w.land.sites.some((q) => q.kind === 'treasure' && !done(w, q.id) && !w.pins.includes(q.id))
    const row = (id, art, name, text, cost, ok) =>
      `<button class="ware" data-buy="${id}" ${ok && p.gold >= cost ? '' : 'disabled'}>${art}<span>${name}<small>${text}</small></span><b>${ok ? cost + ' 両' : '売切'}</b></button>`
    let body = `<p class="speech">${tab === 'buy' ? '「へい旦那、命と小判は使いどころが肝心でさァ」' : '「星鉄ひとつで、刀の性根を入れ替えてみせやしょう」'}</p>${wallet(p)}` +
      `<div class="tabs"><button data-tab="buy" class="${tab === 'buy' ? 'on' : ''}">品物</button><button data-tab="recast" class="${tab === 'recast' ? 'on' : ''}">打ち直し</button></div>`
    if (tab === 'buy') {
      body += '<div class="wares">' +
        row('pill', glyph('薬', '#ff8fa4'), '丸薬', `体力を45%回復（所持 ${p.pills}/${pillCap(p)}）`, pills, p.pills < pillCap(p)) +
        row('map', glyph('図', '#ffd64f'), '宝の地図', '秘宝の埋まる場所に印がつく', chart, stock.map > 0 && left) +
        row('steel', glyph('鋼', '#b8d0ec'), '鋼 4つ', `鍛冶に使う（残り ${stock.steel}）`, ore, stock.steel > 0) +
        stock.goods.map((q, i) => row('g' + i, `<i class="seal" style="--c:${hues[q.it.grade]}">${icon(itemIcon(q.it))}</i>`, `<em style="color:${hues[q.it.grade]}">${itemName(q.it)}</em>`, (q.it.slot ? slots[q.it.slot] : arms[q.it.arm].name) + '　' + attr[q.it.slot] + ' ' + value(q.it) + '　' + q.it.mods.map((m) => traits[m][0]).join('・'), q.cost, !q.sold)).join('') +
        '</div>'
    } else {
      const list = [...p.equip, p.spare, ...p.bag].filter((it) => it?.mods.length)
      picked ??= list[0]
      body += list.length
        ? `<div class="gear pile" id="pile">${list.map((it, i) => `<button class="${it === picked ? 'on' : ''}" style="--rarity:${hues[it.grade]}" data-re="${i}"><span>${itemName(it)}</span><small>${it.mods.length} 特性</small></button>`).join('')}</div>` +
          `<div class="item" style="--rarity:${hues[picked.grade]}"><div class="name">${itemName(picked)}</div><p>ひとつ選ぶと、その特性が別のものに変わる（星鉄 1）</p><div class="wares">${picked.mods.map((m, i) => `<button class="ware" data-mod="${i}" ${affords(p, reforge) ? '' : 'disabled'}>${glyph(traits[m][0][0], hues[picked.grade])}<span>${traits[m][0]}<small>${traits[m][1]}</small></span><b>打ち直す</b></button>`).join('')}</div></div>`
        : '<p>特性のある装備をまだ持っていない。</p>'
    }
    modal('shop', '行商・狸の権兵衛', body)
    document.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => ((tab = b.dataset.tab), audio('ui'), shop(site))))
    document.querySelectorAll('[data-buy]').forEach((b) => (b.onclick = () => {
      const id = b.dataset.buy
      if (id === 'pill') (p.gold -= pills), p.pills++
      if (id === 'steel') (p.gold -= ore), (p.mats.steel += 4), stock.steel--
      if (id === 'map') {
        p.gold -= chart
        stock.map--
        audio('coin')
        return run.chart()
      }
      if (id[0] === 'g') {
        const q = stock.goods[+id[1]]
        p.gold -= q.cost
        q.sold = true
        run.stash(q.it)
      }
      audio('coin')
      shop(site)
    }))
    const list = [...p.equip, p.spare, ...p.bag].filter((it) => it?.mods.length)
    document.querySelectorAll('[data-re]').forEach((b) => (b.onclick = () => (audio('ui'), shop(site, list[+b.dataset.re]))))
    document.querySelectorAll('[data-mod]').forEach((b) => (b.onclick = () => {
      const got = retrait(p, picked, +b.dataset.mod)
      if (got === null) return
      audio('forge')
      run.refresh()
      shop(site, picked)
      toast('「' + traits[got][0] + '」に打ち直した', '#ffe27a')
    }))
  }

  // ---- 手帖 ----
  let page = 'task'
  const pages = [['task', '任務'], ['arm', '神器'], ['relic', '秘宝'], ['beast', '図鑑'], ['land', '踏破']]
  const meter = (n, all) => `<div class="bar"><i style="width:${Math.min(100, (100 * n) / all)}%"></i><span>${n} / ${all}</span></div>`
  function book(to) {
    if (to) page = to
    const { run } = get(), { w } = run, { p } = w
    let body = `<div class="tabs">${pages.map(([k, t]) => `<button data-page="${k}" class="${k === page ? 'on' : ''}">${t}</button>`).join('')}</div>`
    if (page === 'task') {
      body += '<div class="wares">' + p.errands.map((q) => {
        const e = errands[q.id]
        return `<div class="ware">${glyph('任')}<span>${e.text(q.need)}<small>報酬　${e.gold + 14 * w.d}両・鋼${e.steel}${e.star ? '・星鉄' + e.star : ''}</small></span>${meter(q.have, q.need)}</div>`
      }).join('') + `</div><p class="note">果たした任務 ${p.tally.errands}　／　鎮めた野営 ${p.tally.camps}　／　制覇した迷宮 ${p.tally.crypts}　／　討伐 ${p.kills}</p>` +
        '<h3>身につけた秘伝</h3><p>' + (p.arts.map((a, j) => (a ? `${arts[j][0]} ${a}段` : '')).filter(Boolean).join('　／　') || 'まだない。レベルが上がると選べる。') + '</p>'
    }
    if (page === 'arm') {
      const n = Object.keys(p.uniques).length
      body += `<p>迷宮の主が守る、世にひとつの得物。</p>${meter(n, uniques.length)}<div class="cards">` + uniques.map((u, i) => {
        const lair = lairs[lairOf(i)][i % 4]
        return p.uniques[i]
          ? `<div class="card got" style="--c:${hues[4]}">${glyph(u.mark, hues[4])}<strong>${u.name}</strong><small>${arms[u.arm].name}</small><p>${u.gift}</p><p class="lore">${u.lore}</p></div>`
          : `<div class="card">${glyph('？', '#6f7a8c', true)}<strong>未発見</strong><small>${zones[lairOf(i)]}「${lair.name}」の奥</small></div>`
      }).join('') + '</div>'
    }
    if (page === 'relic') {
      const n = Object.keys(p.relics).length
      body += `<p>宝の地図が示す場所を、深く掘ると見つかる。</p>${meter(n, relics.length)}` + sets.map((s, k) => {
        const c = owned(p, k)
        return `<section class="album"><h3>${s.name}　<small>${zones[k]}　${c}/6</small></h3><div class="six">${relics.map((r, i) => r.set === k ? `<button data-relic="${i}" ${p.relics[i] ? '' : 'disabled'}>${glyph(p.relics[i] ? r.mark : '？', p.relics[i] ? '#ffd64f' : '#6f7a8c', !p.relics[i])}<small>${p.relics[i] ? r.name : '？？？'}</small></button>` : '').join('')}</div>` +
          `<p class="${c >= 3 ? 'on' : 'offline'}">3つ　${s.at3}</p><p class="${c >= 6 ? 'on' : 'offline'}">6つ　${s.at6}</p></section>`
      }).join('') + '<p id="relicNote" class="lore">集めた秘宝を選ぶと、由来が読める。</p>'
    }
    if (page === 'beast') {
      body += '<p>討つほど弱点が見え、与えるダメージが増える（1段ごとに +8%）。</p><div class="cards">' + order.map((k) => {
        const n = p.book[k] || 0, rank = insight(n), goal = ranks[rank]
        return n
          ? `<div class="card got" style="--c:#ff8a66">${glyph('〇一二三'[rank], '#ff8a66')}<strong>${kinds[k].name}</strong><small>討伐 ${n}${goal ? '　次の段まで ' + (goal - n) : '　極めた'}</small><p>${kinds[k].lore}</p></div>`
          : `<div class="card">${glyph('？', '#6f7a8c', true)}<strong>？？？</strong><small>まだ出会っていない</small></div>`
      }).join('') + Object.entries(lords).map(([k, l]) => {
        const n = p.book['lord:' + k] || 0
        return n
          ? `<div class="card got" style="--c:#e07bff">${glyph('主', '#e07bff')}<strong>${l.name}</strong><small>迷宮の主　討伐 ${n}</small><p>${l.lore}</p></div>`
          : `<div class="card">${glyph('主', '#6f7a8c', true)}<strong>？？？</strong><small>迷宮の主</small></div>`
      }).join('') + '</div>'
    }
    if (page === 'land') {
      const sites = w.land.sites
      const tally = Object.entries(marks).map(([k, [g, name, c]]) => {
        const all = sites.filter((s) => s.kind === k)
        if (!all.length || k === 'merchant') return ''
        const n = all.filter((s) => done(w, s.id)).length, met = all.filter((s) => flag(w, s.id) & 1 || w.pins.includes(s.id)).length
        return `<div class="ware">${glyph(g, c)}<span>${name}<small>見つけた数 ${Math.max(met, n)}</small></span>${meter(n, all.length)}</div>`
      }).join('')
      const gift = kodamaGifts.find(([n]) => p.kodama < n)
      const wood = sites.filter((s) => s.kind === 'kodama')
      body += `<h3>第 ${w.d} 域　${zones[zone(w.d)]}</h3><div class="wares">${tally}` +
        `<div class="ware">${glyph('木', '#b8ffc4')}<span>迷い木霊<small>${gift ? `通算 ${gift[0]} 体で「${gift[1]}」` : 'すべての贈り物を受け取った'}</small></span>${meter(wood.filter((s) => done(w, s.id)).length, wood.length)}</div></div>` +
        `<p class="note">木霊 通算 ${p.kodama} 体　／　祈った祠 ${p.prayers}（1か所ごとに体力+6・攻撃+1%）</p>`
    }
    modal('book', '忍びの手帖', body)
    document.querySelectorAll('[data-page]').forEach((b) => (b.onclick = () => (audio('ui'), book(b.dataset.page))))
    document.querySelectorAll('[data-relic]').forEach((b) => (b.onclick = () => {
      const r = relics[+b.dataset.relic]
      audio('ui')
      $('relicNote').innerHTML = `<strong>${r.name}</strong>　${boostText(r)}<br>${r.lore}`
      $('relicNote').scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    }))
  }

  // ---- A named arm comes to light ----
  function reveal(it, again, next) {
    const u = uniques[it.uid], { run } = get(), { p } = run.w
    modal(
      'reveal',
      again ? '神器がふたたび応えた' : '神器を手に入れた',
      `<div class="unveil" style="--c:${hues[4]}"><i class="crest">${u.mark}</i><strong>${u.name}</strong><small>${arms[u.arm].name}　攻撃 ${value(it)}</small><p class="gift1">${u.gift}</p><p class="lore">${u.lore}</p><p>${arms[u.arm].tip}</p></div><div class="stack">` +
        (p.equip[0] === it ? '' : button('wear', '装備する', true)) +
        button('later', p.equip[0] === it ? '先へ進む' : 'しまっておく') +
        '</div>',
      false,
    )
    if ($('wear')) $('wear').onclick = () => {
      const old = p.equip[0]
      p.equip[0] = it
      if (p.spare === it) p.spare = old
      else {
        p.bag.splice(p.bag.indexOf(it), 1)
        if (!p.spare) p.spare = old
        else p.bag.unshift(old)
      }
      run.refresh()
      audio('equip')
      next()
    }
    $('later').onclick = next
  }
  return { inventory, shop, book, reveal, back }
}
