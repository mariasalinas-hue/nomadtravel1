// Genera ícono (1024) y pantallas de inicio (2732) de iOS a partir del monograma Nomad.
// Uso: node mobile/scripts/make-brand-assets.cjs   (requiere Playwright/Chromium)
// Cuando exista el logo oficial, reemplazar MARK por el SVG oficial y volver a correr.
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const root = path.resolve(__dirname, '..');
const MARK = '<path d="M19 45V19h4.2l17.6 18.4V19H45v26h-4.2L23.2 26.6V45H19z" fill="#fff"/>';
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="1024" height="1024"><rect width="64" height="64" fill="#2E442A"/>${MARK}</svg>`;
const splash = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2732 2732" width="2732" height="2732"><rect width="2732" height="2732" fill="#F7F8F6"/>
<g transform="translate(1238 1150) scale(4)"><rect width="64" height="64" rx="16" fill="#2E442A"/>${MARK}</g>
<text x="1366" y="1540" text-anchor="middle" font-family="Montserrat, Helvetica, Arial, sans-serif" font-weight="700" font-size="64" letter-spacing="22" fill="#2E442A">NOMAD</text>
<text x="1366" y="1600" text-anchor="middle" font-family="Montserrat, Helvetica, Arial, sans-serif" font-weight="500" font-size="26" letter-spacing="12" fill="#9AA097">TRAVEL SOCIETY</text></svg>`;
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  const render = async (svg, size, out) => {
    await p.setViewportSize({ width: size, height: size });
    await p.setContent(`<html><body style="margin:0">${svg}</body></html>`);
    await p.screenshot({ path: out, omitBackground: false });
  };
  const xc = path.join(root, 'ios/App/App/Assets.xcassets');
  fs.mkdirSync(path.join(root, 'resources'), { recursive: true });
  await render(icon, 1024, path.join(root, 'resources/icon-1024.png'));
  await render(splash, 2732, path.join(root, 'resources/splash-2732.png'));
  fs.copyFileSync(path.join(root, 'resources/icon-1024.png'), path.join(xc, 'AppIcon.appiconset/AppIcon-512@2x.png'));
  for (const f of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png'])
    fs.copyFileSync(path.join(root, 'resources/splash-2732.png'), path.join(xc, 'Splash.imageset', f));
  // Íconos web (preview / "Agregar a inicio")
  await render(icon.replace('width="1024" height="1024"', 'width="180" height="180"'), 180, path.join(root, 'public/brand/icon-180.png'));
  await render(icon.replace('width="1024" height="1024"', 'width="512" height="512"'), 512, path.join(root, 'public/brand/icon-512.png'));
  await b.close();
  console.log('✓ Ícono y splash generados');
})();
