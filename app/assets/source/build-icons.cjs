// Draws the app icon and writes the PNGs in assets/. Run after changing it:
//   node assets/source/build-icons.cjs   (needs Playwright's Chromium; E2E_CHROMIUM=path)
// The mark: a saved photo print with a ribbon bookmark, in the app's paper, ink and rose.
/* global __dirname */
const path = require('path');
const { chromium } = require('playwright');

const OUT = path.join(__dirname, '..');
const INK = '#211C18';
const PAPER = '#FBF7EE';
const ROSE = '#C4485C';

// Centred in a 1024 box; `k` scales it (Android masks the adaptive icon, so its
// mark stays within the middle 60%).
const mark = (k) => `
  <g transform="translate(512 512) scale(${k}) translate(-512 -512)">
    <g transform="rotate(-9 512 540)">
      <rect x="232" y="232" width="520" height="600" rx="22" fill="#8F8474"/>
    </g>
    <g transform="rotate(5 512 540)">
      <rect x="262" y="236" width="520" height="600" rx="22" fill="#000" opacity=".22" transform="translate(6 14)"/>
      <rect x="262" y="236" width="520" height="600" rx="22" fill="${PAPER}"/>
      <clipPath id="photo"><rect x="300" y="274" width="444" height="414" rx="8"/></clipPath>
      <g clip-path="url(#photo)">
        <rect x="300" y="274" width="444" height="414" fill="#E9C9A0"/>
        <circle cx="420" cy="414" r="62" fill="${PAPER}"/>
        <path d="M250 700 L470 470 L600 604 L664 540 L820 700 Z" fill="#3F6F68"/>
        <path d="M250 700 L250 640 L380 566 L560 700 Z" fill="#27433F"/>
      </g>
      <rect x="300" y="742" width="230" height="26" rx="13" fill="#B9AF9E"/>
      <path d="M596 196 h108 v282 l-54 -46 l-54 46 z" fill="#000" opacity=".22" transform="translate(5 10)"/>
      <path d="M596 196 h108 v282 l-54 -46 l-54 46 z" fill="${ROSE}"/>
    </g>
  </g>`;

// One colour for Android's themed icons: the print's outline and the ribbon.
const mono = (k) => `
  <g transform="translate(512 512) scale(${k}) translate(-512 -512) rotate(5 512 540)" fill="#fff">
    <path fill-rule="evenodd" d="M284 236 h476 a22 22 0 0 1 22 22 v556 a22 22 0 0 1 -22 22 h-476 a22 22 0 0 1 -22 -22 v-556 a22 22 0 0 1 22 -22 z
      M306 280 v408 h432 v-408 h-34 v198 l-54 -46 l-54 46 v-198 z"/>
    <path d="M306 688 L470 510 L590 634 L650 574 L738 664 V700 H306 Z"/>
  </g>`;

const svg = (body, bg) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="100%" height="100%">${bg ? `<rect width="1024" height="1024" fill="${bg}"/>` : ''}${body}</svg>`;

const FILES = [
  ['icon.png', 1024, svg(mark(1.12), INK)],
  ['android-icon-background.png', 512, svg('', INK)],
  ['android-icon-foreground.png', 512, svg(mark(0.7))],
  ['android-icon-monochrome.png', 432, svg(mono(0.7))],
  ['favicon.png', 48, svg(mark(1.2), INK)],
];

(async () => {
  const browser = await chromium.launch(process.env.E2E_CHROMIUM ? { executablePath: process.env.E2E_CHROMIUM } : {});
  for (const [name, size, body] of FILES) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(`<style>*{margin:0}body{width:${size}px;height:${size}px;background:transparent}</style>${body}`);
    await page.screenshot({ path: path.join(OUT, name), omitBackground: true });
    await page.close();
  }
  await browser.close();
})();
