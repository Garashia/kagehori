// A little set of monochrome emblems for the HUD.
const paths = {
  ascend: '<path fill="currentColor" stroke="none" d="M24 2 39 18 27 13 26 37 22 37 21 13 9 18Z"/><path d="M5 22h10M33 22h10M7 28h8m18 0h8M10 35q12 16 28 0" stroke-width="3.5"/>',
  reset: '<path d="M6 8v12h12M7 19a17 17 0 1 1 1.8 15" stroke-width="4"/>',
  bomb: '<path d="M28 13q1-9 8-5M37 3l1 3m7 3-4 .4m0 5-2-3m5-7-4 2M21 17l2-5 8 3-2 5"/><circle cx="19" cy="30" r="14" stroke="none" fill="currentColor"/><path d="M10 30q1-6 7-8" stroke="#803414" stroke-width="3.5"/>',
  shard:
    '<path fill="currentColor" stroke="none" d="M24 3 37 25 24 45 11 25z"/><path stroke="#fff8" fill="none" d="M24 7v31M15 24l9-3 9 3"/>',
  drill:
    '<path d="M8 12Q31 2 42 14L17 23 36 25 21 35l5 5-9 4-4-13 13-4-18-3 22-11-22 2Z" fill="currentColor" stroke-width="1.3"/><path d="M4 8Q1 21 10 30m32-9-3 9-8 8" stroke-width="1.8"/>',

  jump: '<path fill="currentColor" stroke="none" d="M5 27 24 4l19 23-14-6-5 21-5-21z"/><path d="M10 32l-3 8m9-9-1 5m23-4 3 8m-9-9 1 5"/>',
  down: '<path d="M24 4v26m-9-10 9 10 9-10M4 29h7l8 12h10l8-12h7M7 16l2 4m32-4-2 4"/>',

  star: '<path fill="currentColor" fill-rule="evenodd" stroke="none" d="M33 1Q30 19 18 19L5 16Q19 25 19 34L16 44Q25 30 34 30L46 33Q31 22 31 15ZM24 20a4 4 0 1 0 .01 0"/>',
  sound:
    '<path d="M6 18h8l10-8v28l-10-8H6Z" fill="currentColor"/><path d="M30 16q8 8 0 16M35 10q14 14 0 28"/>',
  mute: '<path d="M6 18h8l10-8v28l-10-8H6Z" fill="currentColor"/><path d="m31 19 10 10m-10 0 10-10"/>',
  screen: '<path d="M8 19V8h11m10 0h11v11m0 10v11H29m-10 0H8V29"/>',
  pause: '<path fill="currentColor" d="M13 10h6v28h-6zm16 0h6v28h-6Z"/>',
  book: '<path d="M24 14q-8-6-19-5v26q10-1 19 5 9-6 19-5V9q-11-1-19 5v26M11 18l7 2m-7 5 7 2m12-7 7-2m-7 9 7-2"/>',
  bag: '<path d="M13 17 9 23 6 33q0 8 18 8t18-8l-3-10-5-6M16 13 12 6l12 2 12-2-5 7zm-3 2h22m-11 1-7 10m7-10 6 7"/><circle cx="26" cy="29" r="4"/>',
  spell:
    '<path fill="currentColor" fill-rule="evenodd" stroke="none" d="M26 1C31 13 16 17 20 26Q24 21 31 18L33 9C35 18 44 22 42 31Q40 45 24 46 4 45 6 29Q6 23 15 13Q13 20 15 21C14 11 25 8 26 1M24 43Q35 42 30 29Q28 34 24 33Q21 32 22 28Q12 39 24 43Z"/>',
  dash: '<path fill="currentColor" stroke="none" d="M8 8h14l12 16-19 16H1l21-16Zm21 0h8l10 16-17 16h-8l17-16ZM1 14l12 1 3 4L1 18Zm1 8h14l-4 4H1Zm-2 8 9-1-5 4H0Z"/>',
  slash:
    '<path fill="currentColor" stroke="none" d="M14 28Q30 17 44 3Q42 17 19 33Zm-5-1 3-4 13 14-4 3ZM3 42l9-11 4 5-10 9Z"/><path d="M5 28Q14 14 31 11" stroke-width="1.6"/>',
  pick: '<path d="M6 41 32 15m-19-3q21-9 24 22L27 20Z"/>',
  heart: '<path fill="currentColor" d="M24 41Q-7 17 10 9q9-4 14 5 5-9 14-5 17 8-14 32Z"/>',
  coin: '<ellipse cx="24" cy="24" rx="15" ry="21" transform="rotate(35 24 24)" fill="#fadc64" stroke="#ae6a16"/><path d="m17 34 14-20m-18 13 10 7m-6-12 10 7m-6-12 10 7m-7-12 10 7" stroke="#b97c23"/>',
  jade: '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M12 43Q37 45 41 22A17 17 0 1 0 19 37Q26 38 12 43M23 14a6 6 0 1 0 .1 0"/>',
  close: '<path d="m12 12 24 24m-24 0 24-24"/>',
  armor: '<path d="m16 6-11 8 5 11 4-3v19h20V22l4 3 5-11-11-8-8 6Zm0 0 17 23m-3-18-10 13m-6 5h20v5H14"/>',
  charm: '<path d="m24 4 13 18-13 19-13-19ZM24 15l5 7-5 7-5-7Zm0 26v4"/>',
  gate: '<path d="M4 8q19 3 40 0M7 13h34M6 21h36M15 14l-2 27m20-27 2 27M24 13v8" stroke-width="4"/>',
}
export function icon(name) {
  return (
    '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3.1" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">' +
    paths[name] +
    '</svg>'
  )
}
