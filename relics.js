// Everything worth hunting for: buried relics, wandering kodama and the
// standing orders in the notebook. Pure data plus a few small tallies.

// boost: [stat, amount]. mark: the single character stamped on its emblem.
const set = (n, list) => list.map(([name, mark, stat, amount, lore]) => ({ name, mark, set: n, boost: [stat, amount], lore }))
export const relics = [
  ...set(0, [
    ['鬼の盃', '盃', 'hp', 8, '赤鬼たちが車座で回した大盃。底にまだ酒の匂いが残る。'],
    ['石工の墨壺', '墨', 'dig', 0.06, '大段丘を切り出した石工の名が、七つ彫られている。'],
    ['緋色の採石歌', '歌', 'atk', 3, '掘り手の拍子歌を写した巻物。口ずさむと腕が軽い。'],
    ['欠けた金鑿', '鑿', 'gold', 8, '刃は欠けたが、金脈を指して微かに震える。'],
    ['夕凪の硯', '硯', 'spell', 4, '水道跡に沈んでいた硯。墨は決して乾かない。'],
    ['鬼瓦の片角', '瓦', 'hp', 10, '大神殿の棟を睨んでいた鬼瓦。片角だけが見つかった。'],
  ]),
  ...set(1, [
    ['天狗の一本歯', '歯', 'speed', 3, '断崖を駆けた下駄の歯。片方しかないのに倒れない。'],
    ['翠玉の鈴', '鈴', 'crit', 1.5, '鳴らすと鳥が黙る。姫が戦に出る兄へ持たせたもの。'],
    ['城主の茶杓', '杓', 'spell', 4, '落城の朝、最後の茶を点てた竹の茶杓。'],
    ['霧隠れの帯', '帯', 'hp', 9, '締めると輪郭がぼやける。忍の里の古い細工。'],
    ['紅葉の兵糧袋', '糧', 'atk', 3, '櫓に籠もった十二人が、三月分けあった袋。'],
    ['石垣の人形', '垣', 'hp', 10, '人柱のかわりに埋められた小さな石の人形。'],
  ]),
  ...set(2, [
    ['星読みの渾天儀', '儀', 'crit', 1.5, '外環の天文台が最後に測った夜空で止まっている。'],
    ['紫晶の眼', '眼', 'spell', 5, '覗くと、岩の向こうの空洞が透けて見える。'],
    ['落星の羅針', '針', 'speed', 3, '北を指さない。落ちた星のほうを指す。'],
    ['日蝕の面', '面', 'atk', 4, '日が隠れる間だけ、神になれた者の面。'],
    ['環守りの鍵束', '鍵', 'gold', 8, 'どの扉にも合わない。扉のほうが失われたのだ。'],
    ['月琴の弦', '弦', 'hp', 10, '一本だけ残った弦。弾くと遺跡の環が応える。'],
  ]),
  ...set(3, [
    ['群青の魚符', '魚', 'gold', 10, '鏡海を渡る許し。裏に潮の満ち引きが刻まれる。'],
    ['白磁の水差し', '磁', 'hp', 11, '傾けても水が尽きない。ただし少し塩辛い。'],
    ['珊瑚の櫛', '櫛', 'crit', 1.5, '海の宮の姫が、陸へ上がる日に置いていった。'],
    ['潮騒の貝', '貝', 'spell', 5, '耳に当てると、自分の足音が先に聞こえる。'],
    ['陽冠の金箔', '箔', 'atk', 4, '尖塔の頂を覆っていた箔。夜でも温かい。'],
    ['龍の逆鱗', '鱗', 'hp', 12, '触れれば怒るという一枚。いまは静かに眠る。'],
  ]),
]
// Two thresholds per collection. The second one always changes how you move.
export const sets = [
  { name: '鬼の宴', at3: '爆弾の装填時間 −35%', at6: '爆弾を続けて3つまで投げられる' },
  { name: '天狗の旅支度', at3: '疾走の速さ +15%', at6: '三段跳びができる' },
  { name: '星読みの道具', at3: '千里眼の届く範囲 2倍', at6: '忍気が自然に回復する' },
  { name: '龍宮の土産', at3: '得られる小判 +50%', at6: '影走りを続けて2回使える' },
]
export const kodamaGifts = [
  [5, '最大体力 +15', { hp: 15 }],
  [12, '攻撃 +6%', { atk: 6 }],
  [20, '丸薬の携帯数 +2', { pills: 2 }],
  [35, '最大体力 +30', { hp: 30 }],
  [50, '会心率 +6%', { crit: 6 }],
  [80, '攻撃・忍術 +12%', { atk: 12, spell: 12 }],
]

export function owned(p, n) {
  let count = 0
  for (let i = 0; i < 6; i++) if (p.relics?.[n * 6 + i]) count++
  return count
}
const blank = () => ({ hp: 0, atk: 0, spell: 0, crit: 0, speed: 0, gold: 0, dig: 0, pills: 0 })
export function boons(p) {
  const sum = blank()
  for (const id in p.relics || {}) {
    const r = relics[id]
    if (r) sum[r.boost[0]] += r.boost[1]
  }
  for (const [n, , gift] of kodamaGifts) {
    if ((p.kodama || 0) < n) break
    for (const k in gift) sum[k] += gift[k]
  }
  sum.hp += (p.prayers || 0) * 6
  sum.atk += (p.prayers || 0) * 1
  sum.set = [0, 1, 2, 3].map((n) => owned(p, n))
  return sum
}
const units = {
  hp: ['最大体力 +', ''], atk: ['攻撃 +', '%'], spell: ['忍術 +', '%'], crit: ['会心率 +', '%'],
  speed: ['移動速度 +', '%'], gold: ['小判 +', '%'], dig: ['掘る半径 +', 'm'],
}
export const boostText = ({ boost: [k, n] }) => units[k][0] + n + units[k][1]

// Short errands with a visible counter. Three are always open, so there is
// something to finish on the way to whatever caught the player's eye.
export const errands = [
  { key: 'kill', need: [12, 20], text: (n) => `妖を ${n} 体討つ`, gold: 40, steel: 3 },
  { key: 'camp', need: [1, 2], text: (n) => `妖の野営を ${n} か所鎮める`, gold: 50, steel: 4 },
  { key: 'dig', need: [1, 1], text: () => '地図の宝を掘り当てる', gold: 60, steel: 4, star: 1 },
  { key: 'crypt', need: [1, 1], text: () => '迷宮の主を討つ', gold: 90, steel: 5, star: 2 },
  { key: 'kodama', need: [2, 3], text: (n) => `迷い木霊を ${n} 体見つける`, gold: 40, steel: 3 },
  { key: 'pot', need: [12, 20], text: (n) => `壺や木箱を ${n} 個壊す`, gold: 30, steel: 3 },
  { key: 'boom', need: [5, 8], text: (n) => `爆発で妖を ${n} 体討つ`, gold: 45, steel: 3 },
  { key: 'smash', need: [4, 7], text: (n) => `壁や敵に ${n} 回激突させる`, gold: 45, steel: 3 },
  { key: 'find', need: [5, 8], text: (n) => `新しい場所を ${n} か所見つける`, gold: 40, steel: 3 },
  { key: 'bounty', need: [1, 1], text: () => '賞金首を1体討つ', gold: 90, steel: 5, star: 1 },
  { key: 'chest', need: [3, 5], text: (n) => `葛籠を ${n} 個開ける`, gold: 35, steel: 3 },
  { key: 'trial', need: [1, 1], text: () => '風渡りの試練を越える', gold: 60, steel: 4 },
]
export function draft(p, random = Math.random) {
  p.errands ??= []
  while (p.errands.length < 3) {
    const free = errands.map((_, i) => i).filter((i) => !p.errands.some((e) => e.id === i) && i !== p.lastErrand)
    const id = free[Math.floor(random() * free.length)]
    const [a, b] = errands[id].need
    p.errands.push({ id, need: a + Math.floor(random() * (b - a + 1)), have: 0 })
  }
  return p.errands
}
