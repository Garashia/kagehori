// One table drives every yokai: how far it sees, how it winds up, what it
// drops and what the notebook says about it once the ninja has met it.
export const kinds = {
  oni: {
    name: '赤鬼', hp: 58, speed: 2.1, sight: 15, reach: 1.66, wind: 0.68, cd: 1, radius: 2.08, dmg: 12, xp: 15,
    lore: '棍棒を担ぐ山の荒くれ。振り上げてから打ち下ろすまでが長い。',
  },
  bat: {
    name: '夜叉蝙蝠', hp: 28, speed: 2.9, sight: 15, reach: 1.66, wind: 0.68, cd: 1, radius: 2.08, dmg: 8, xp: 12, fly: true,
    lore: '群れで舞い、頭上から急降下する。岩片を投げれば一撃で落ちることも。',
  },
  mushroom: {
    name: '毒茸', hp: 46, speed: 1.5, sight: 16, reach: 8, wind: 0.8, cd: 1.78, rest: 0.84, radius: 0.84, dmg: 11, xp: 14, ranged: true, keep: 5.45,
    lore: '胞子の弾を吐く。目を離した弾は霧になって消える。',
  },
  bone: {
    name: '骸骨武者', hp: 50, speed: 2.5, sight: 16, reach: 2.05, wind: 0.6, cd: 1.1, radius: 2.4, dmg: 13, xp: 18,
    lore: '一度崩れても骨を継いで起き上がる。崩れた骨を叩くか、重い一撃や爆発で砕け。',
  },
  wisp: {
    name: '鬼火', hp: 30, speed: 2.3, sight: 17, reach: 9, wind: 0.75, cd: 2, rest: 0.7, radius: 0.8, dmg: 9, xp: 14, ranged: true, fly: true, keep: 6,
    lore: '死ぬと弾けて周りの妖を巻き込む。密集した群れの中で割るとよい。',
  },
  golem: {
    name: '岩坊主', hp: 120, speed: 1.35, sight: 14, reach: 2.5, wind: 0.95, cd: 1.6, radius: 3.1, dmg: 20, xp: 30, armor: 3, tall: 1.9,
    lore: '岩の鎧が刃を弾く。爆弾・大槌・三段目の斬撃・岩片で鎧を剥がせ。',
  },
  weasel: {
    name: '鎌鼬', hp: 34, speed: 4.6, sight: 18, reach: 6.2, wind: 0.5, cd: 1.7, radius: 1.3, dmg: 10, xp: 16, lunge: 19, keep: 4.6,
    lore: '身を沈めたら跳んでくる合図。横へ避ければ背中ががら空きになる。',
  },
  mole: {
    name: '土竜', hp: 62, speed: 5.4, sight: 17, reach: 1.7, wind: 0.72, cd: 0.9, radius: 2.1, dmg: 15, xp: 20,
    lore: '土の下を泳いで足元から飛び出す。近くで爆弾か「真下」を使えば引きずり出せる。',
  },
  mimic: {
    name: '化け葛籠', hp: 90, speed: 3.3, sight: 14, reach: 1.8, wind: 0.55, cd: 0.9, radius: 2.2, dmg: 17, xp: 34,
    lore: '宝箱のふりをする。蓋の隙間から舌が覗いていたら用心。中身は本物より良い。',
  },
  spider: {
    name: '土蜘蛛', hp: 54, speed: 3.1, sight: 17, reach: 8.5, wind: 0.7, cd: 1.9, rest: 0.7, radius: 0.9, dmg: 8, xp: 18, ranged: true, keep: 4.4,
    lore: '粘る糸玉で足を鈍らせてから群がる。糸は影走りで振りほどける。',
  },
  tengu: {
    name: '烏天狗', hp: 52, speed: 3.4, sight: 19, reach: 7.4, wind: 0.62, cd: 1.6, radius: 1.4, dmg: 13, xp: 21, fly: true, lunge: 17, keep: 5.2,
    lore: '羽ばたいて間合いを測り、一直線に突く。空を飛ぶ敵には弓がよく効く。',
  },
}
// The five masters of the labyrinths, plus the general who answers the seals.
export const lords = {
  mole: {
    name: '大土竜・もぐら大将', scale: 2.9, girth: 1.5, hp: 1, armor: 0, minion: 'mole',
    cycle: ['burrow', 'slam', 'charge', 'rain'], fury: ['burrow', 'charge', 'slam', 'summon', 'rain'],
    lore: '迷宮を掘った張本人。突進を柱や壁にぶつけさせると目を回す。',
  },
  bone: {
    name: 'がしゃ髑髏', scale: 2.7, girth: 1.4, hp: 1.05, minion: 'bone',
    cycle: ['slam', 'volley', 'leap', 'summon'], fury: ['leap', 'slam', 'volley', 'ring', 'summon'],
    lore: '戦場に残された骨の寄せ集め。跳ぶ前に影が落ちる場所を見よ。',
  },
  spider: {
    name: '絡新婦', scale: 2.8, girth: 1.6, hp: 0.95, minion: 'spider',
    cycle: ['volley', 'leap', 'rain', 'summon'], fury: ['rain', 'volley', 'leap', 'ring', 'summon'],
    lore: '糸の雨を降らせる蜘蛛の女王。子蜘蛛は岩片と丸薬の種になる。',
  },
  golem: {
    name: '磐座の主', scale: 2.3, girth: 1.6, hp: 1.15, armor: 6, minion: 'golem',
    cycle: ['slam', 'ring', 'charge', 'rain'], fury: ['slam', 'rain', 'charge', 'ring'],
    lore: '社の岩そのものが歩き出した。まず鎧を砕かねば刃は通らない。',
  },
  tengu: {
    name: '大天狗・風早', scale: 2.4, girth: 1.3, hp: 1.05, minion: 'tengu',
    cycle: ['charge', 'volley', 'leap', 'ring'], fury: ['charge', 'charge', 'rain', 'volley', 'leap'],
    lore: '風を畳んで懐にしまう古い天狗。翼を休める瞬間だけ隙がある。',
  },
}
export const order = ['oni', 'bat', 'mushroom', 'weasel', 'mole', 'bone', 'spider', 'wisp', 'tengu', 'golem', 'mimic']
// Which yokai live where. Later cycles stir the neighbouring realms together.
export const fauna = [
  ['oni', 'bat', 'mushroom', 'weasel', 'mole'],
  ['oni', 'tengu', 'weasel', 'spider', 'bat'],
  ['wisp', 'bone', 'golem', 'mole', 'bat'],
  ['bone', 'spider', 'tengu', 'wisp', 'golem'],
]
export const affixes = {
  fire: ['炎の', '倒すと爆ぜる'],
  steel: ['鋼の', '岩の鎧をまとう'],
  swift: ['疾風の', '動きと攻撃が速い'],
}
export const ranks = [10, 40, 120]
// The more often a species has been studied, the harder the ninja hits it.
export const insight = (n) => ranks.filter((r) => n >= r).length

export function vigour(kind, d, elite = false) {
  const pressure = Math.max(0, d - 3) / (d + 6)
  return Math.round((kinds[kind]?.hp ?? 58) * (1 + pressure * 1.15) * (1 + (d - 1) * 0.42) * (elite ? 2.3 : 1))
}
export function hatch(kind, at, d, { elite = false, affix, random = Math.random, ...extra } = {}) {
  const k = kinds[kind]
  const hp = vigour(kind, d, elite)
  const e = {
    x: at.x, y: at.y, z: at.z, kind, hp, max: hp, elite, ang: random() * 6.283, cd: 0.6 + random(),
    wind: 0, stun: 0, flash: 0, grounded: true, vx: 0, vy: 0, vz: 0, ...extra,
  }
  if (elite && affix) e.affix = affix
  if (k?.armor) e.armor = k.armor
  if (affix === 'steel') e.armor = (e.armor || 0) + 2
  if (kind === 'mole') e.under = true
  return e
}
