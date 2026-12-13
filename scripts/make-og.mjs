// Renders public/og.png (the link preview image) from scripts/og-template.html.
// Needs Playwright: npm i -D playwright && npx playwright install chromium
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.goto(`file://${here('./og-template.html')}`);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: here('../public/og.png') });
await browser.close();
console.log('wrote public/og.png');
