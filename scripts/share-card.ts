import { chromium } from "playwright";

// Reuse the site's headline, artwork and fonts in link previews.
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
  });
  await page.goto(new URL("../site/index.html", import.meta.url).href);
  await page.addStyleTag({
    content: `
    :root {scrollbar-gutter:auto}
    nav, .intro button, .hint, .story-text, #shortcuts, footer, figcaption, .intro p {display:none}
    header {height:auto; justify-content:center; margin-top:26px}
    .brand {font-size:28px; letter-spacing:-1px}
    .brand img {width:44px;height:44px}
    .intro {padding-top:18px}
    h1 {font-size:70px}
    .stories {margin-top:40px}
    section {padding:0}
    figure {margin:0;width:100%}
  `,
  });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: "site/share.png" });
} finally {
  await browser.close();
}
