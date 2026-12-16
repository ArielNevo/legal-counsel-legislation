// The sharing picture: node art/og.mjs -> docs/media/og.jpg (1200x630)
import { createRequire } from "node:module"; import os from "node:os"; import path from "node:path"; import { fileURLToPath } from "node:url";
const { chromium } = createRequire(path.join(os.homedir(), ".cache/ariel-site/x.js"))("playwright-core");
const b = await chromium.launch({channel: "chrome", args: ["--allow-file-access-from-files"]}), p = await b.newPage({viewport: {width: 1200, height: 630}});
await p.goto(new URL("og.html", import.meta.url).href, {waitUntil: "networkidle"}); await p.evaluate(() => document.fonts.ready);
await p.screenshot({path: fileURLToPath(new URL("../docs/media/og.jpg", import.meta.url)), type: "jpeg", quality: 84}); await b.close();
