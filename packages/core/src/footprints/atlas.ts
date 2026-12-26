import references from '../assets/postcards/rights-review/cards.js'

// 坐标为画面宽高的百分比，按钮由各端原生控件绘制。
export const ATLAS_REGIONS = [
  { id: 'asia', name: '亚洲', x: 75, y: 32 },
  { id: 'europe', name: '欧洲', x: 52, y: 24 },
  { id: 'africa', name: '非洲', x: 54, y: 55 },
  { id: 'north', name: '北美洲', x: 21, y: 29 },
  { id: 'south', name: '南美洲', x: 34, y: 66 },
  { id: 'oceania', name: '大洋洲', x: 85, y: 77 },
  { id: 'stories', name: '故事', x: 12, y: 79 },
] as const

type RegionId = typeof ATLAS_REGIONS[number]['id']
const storyIds = new Set(references.map(({ id }) => id))

// 作品灵感地单列。旅行算法的绕路分组与地图展示无关。
export const atlasRegionOf = (id: string): RegionId | undefined => {
  if (storyIds.has(id)) return 'stories'
  if (/^(china|japan|india|jordan|singapore|cambodia|turkey-goreme)(-|$)/.test(id)) return 'asia'
  if (/^(france|united-kingdom|italy|greece|turkey-istanbul)-/.test(id)) return 'europe'
  if (/^(egypt|morocco|south-africa|namibia)-/.test(id)) return 'africa'
  if (/^(united-states|canada|mexico)-/.test(id)) return 'north'
  if (/^(peru|brazil)-/.test(id)) return 'south'
  if (/^(australia|new-zealand)-/.test(id)) return 'oceania'
}

const illustration = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="800" height="400" viewBox="0 0 800 400">
<defs>
 <linearGradient id="sea" x2=".24" y2="1">
  <stop stop-color="#f8f4de"/><stop offset=".42" stop-color="#dbe6d9"/><stop offset="1" stop-color="#bcd7d8"/>
 </linearGradient>
 <linearGradient id="land" x2=".1" y2="1">
  <stop stop-color="#adbda7"/><stop offset=".44" stop-color="#cbcf9e"/><stop offset=".65" stop-color="#f1d8a8"/><stop offset="1" stop-color="#c3c79a"/>
 </linearGradient>
 <pattern id="grid" width="80" height="80" patternUnits="userSpaceOnUse">
  <path d="M0 80V0H80" fill="none" stroke="#657f78" opacity=".22" stroke-dasharray="3 4"/>
 </pattern>
 <pattern id="ripples" width="137" height="89" patternUnits="userSpaceOnUse">
  <path d="M4 24q6 5 12 0t12 0t12 0M81 74q6 4 12 0t12 0" fill="none" stroke="#fbfaf1" stroke-width="2.5" opacity=".7"/>
 </pattern>
 <path id="shore" d="
  M31 73l23-14 30-2 22-10 10 8 18-7 9 6 19-5 26 11 2 10-16 12 2 9 22 7 3-8-7-11 12-7 13 11 21 5 8 20-16 6-5-7-23 9 13-1-4 9-14 4-5 12-14 11 3 16-11-9-19-2-5 16 9 10 8-8 11 2-3 12 17 12 12 2 7 12-16-5-11-11-15-2-20-11-11-23-9-6 5 17-10-12-9-13-3-18-10-23-13-7-7-18-8-6-13 7-12-4-22 11 10-15-18-1Z
  M120 34l32-10 24 6-12 10-18-2-14 8ZM168 40l25-13 13 4-9 10 15 17-22-3Z
  M211 25l32-12 27 4 38-4 29 12-16 16-31 10-19 16-13 15-7-4-7-20-14-12 1-9Z
  M213 212l13-13 11 5 22 1 19 13 8 12 24 7 17 10-5 19-13 9-10 30-24 21-16 28 1 23-18-7-7-26 7-41-2-22-17-11-16-25-6-11Z
  M183 171l24 3 7 5-24-1ZM213 182l14-1 9 6-20-1Z
  M327 68l15-6 12 5-9 7-15-1ZM367 89l5-7-2-12 8 2 11 20-5 6-15 1ZM360 87l-5 7 6 3 5-11Z
  M365 108l12-3-1-8 14 1 21-17-4-5-17 3 12-20 24-19 21 11-10 9-3 14 11-9 6-11 28 3 13-11 6 6 19-8 34-2 26-12 22 7 23 1 18 11 29-3 15 6 16-5 29 1 31 4 17 7-12 8-26 3-11 10 6 5-28 13-17 16-6-4 9-19 16-9-23 1-9 10-16 0 7 13-5 13-18 14 2 10-5 0-9-11-10 5 5 12-10 15-20 3-5 10 6 15-7 10-9-8-10-19-6-4 4 17-11-7 L569 163 555 199 549 202 540 169 528 153 505 145 502 150 521 161 511 172 496 182 481 154 466 144 465 132 449 130 438 120 425 124 421 120 424 130 417 129 409 113 398 107 400 115 411 127 407 132 395 122 390 112 372 114 368 125 352 126 352 108Z
  M391 138l30-5 6 10 12-3 18 8 6-4 10 7 25 43 18-1-10 19-15 14-7 33-15 15-11 24-23 5-12-21-6-21 3-20-14-12-1-17-27-3-16 4-21-21 2-23 14-22Z
  M500 249l9-9 4 7-11 29-8-3ZM694 135l9-14 5 2-2 16-17 11-9-4ZM672 163l-4 11-5-1 3-10ZM687 180l9 4-1 26-11-7 6-8Z
  M602 199l6 3 12 19 5 7-5 6-12-15ZM603 217l11 11 12 8-1 10-9-8ZM628 244l34 6 11 5-45-5ZM642 225l13-13 13 10-7 17-13-2ZM671 225l15-9-8 13 7 10-13-5ZM700 226l9-3 14 7 21 2 11 13-15-3-17 3-14-12Z
  M630 285l20-12 10-12 12 5 13-11 14 11 7-17 8 12 2 12 15 21-3 25-18 12-14 2-13-17-25 1-20 7-9-16Z
  M696 342l11 3-2 9-9-3ZM771 335l5-15 8 11-3 9-12 2ZM752 357l13-14 7 3-15 16Z"/>
</defs>
<rect width="800" height="400" fill="url(#sea)"/>
<path d="M0 10Q150 102 276 44T630 49T800 42V0H0ZM0 282Q260 413 480 322T800 298V400H0Z" fill="#fff8e7" opacity=".31"/>
<rect width="800" height="400" fill="url(#grid)"/>
<rect width="800" height="400" fill="url(#ripples)"/>
<use xlink:href="#shore" stroke="#fcf8de" stroke-width="7" stroke-linejoin="round" opacity=".76"/>
<use xlink:href="#shore" fill="url(#land)" stroke="#9d9e78" stroke-width="1.65" stroke-linejoin="round"/>
<g fill="none" stroke="#887e61" stroke-linecap="round" stroke-width="1.8" opacity=".46">
 <path d="m98 102 9-14 10 14 6-9 8 15m-27-9 3-4 10 13M231 251l6-15 8 13 6-7 5 12m-8 28 6 9-3 17M568 147l8-11 7 11 5-7 8 13 7-5 5 9M442 235l8-13 11 15"/>
</g>
<path d="M278 188Q291 139 366 126M505 265Q565 343 654 303M134 304Q186 315 231 285" stroke-dasharray="5 9" stroke-width="2.4" stroke-linecap="round" fill="none" stroke="#947257" opacity=".75"/>
<g stroke="#9c7760" stroke-width="2" stroke-linejoin="round">
 <path d="M300 144l42-11-21 31-5-13Z" fill="#fffae4"/><path d="m316 151 26-18-20 23-1 8Z" fill="#dba982"/>
 <path d="M63 264q16-8 32 2 18-12 31-6l5 30q-16-4-34 4-18-7-34 0Z" fill="#c58363"/>
 <path d="M66 258q15-4 29 5 12-10 28-10l4 30q-15-1-30 8-16-8-30-4Z" fill="#fff5dd"/><path d="m95 263 2 28m13-33 1 20 3-4 5 2-1-21" fill="#c58363"/>
</g>
<g transform="translate(550 348) rotate(14)" stroke="#7c8e81" stroke-width="1.5" fill="none">
 <circle r="22"/><circle r="27" stroke-dasharray="2 5"/>
 <path d="M0-38 7-6 30 0 7 6 0 38-7 6-30 0-7-6Z" fill="#fbf4dd"/>
 <path d="M0-38 0 0-7-6Z M7-6 0 0 30 0Z M7 6 0 38 0 0Z M-7 6 0 0-30 0Z" fill="#ac7557" stroke="none"/>
</g>
</svg>`

export const ATLAS_MAP_SRC = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(illustration)
