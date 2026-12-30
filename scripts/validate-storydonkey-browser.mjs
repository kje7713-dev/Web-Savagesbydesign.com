// Browser regression test for the generated StoryDonkey guides.
// Runs against a loopback-only server and the preinstalled Ubuntu runner Chrome.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const root = path.resolve('dist');
const output = path.join(process.env.RUNNER_TEMP || tmpdir(), 'storydonkey-browser-layouts');
await mkdir(output, { recursive: true });
const profile = await mkdtemp(path.join(tmpdir(), 'sd-browser-'));
const contentTypes = { '.js': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.mp4': 'video/mp4' };
const routes = [
  ['ai-novel-writer-iphone', 'AI novel writer for iPhone and iPad'],
  ['how-to-outline-a-novel-with-ai', 'How to outline a novel with AI'],
  ['turn-story-into-an-audiobook', 'Turn your story into an audiobook-style listening experience'],
];
const requested = [];
const server = createServer(async (req, res) => {
  try {
    let pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    requested.push(pathname);
    // Recreate the exact mobile cache issue: a long-lived OLD shared stylesheet
    // with no recipe selectors, loaded before navigating to the new HTML.
    if(pathname==='/__stale-style-seed'){
      res.writeHead(200, {'Content-Type':'text/html; charset=utf-8'}).end('<!doctype html><html><head><link rel="stylesheet" href="/assets/style.css"></head><body>Old shared stylesheet seed</body></html>');return;
    }
    if(pathname==='/assets/style.css'){
      const legacy = (await readFile(path.join(root,'assets','style.css'),'utf8')).split('/* StoryDonkey original recipe gallery */')[0];
      assert(!legacy.includes('.sd-recipe-grid'));
      res.writeHead(200, {'Content-Type':'text/css; charset=utf-8','Cache-Control':'public, max-age=604800'}).end(legacy);return;
    }
    if (pathname.endsWith('/')) pathname += 'index.html';
    const local = path.resolve(root, '.' + pathname);
    if (!local.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
    const data = await readFile(local);
    const contentType=contentTypes[path.extname(local)] || 'application/octet-stream';
    if(path.extname(local)==='.mp4'){
      // Chrome and iOS use byte ranges for seekable native MP4 playback.
      const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
      if(range){const start=Number(range[1]);const end=Math.min(range[2]?Number(range[2]):data.length-1,data.length-1);if(start>end||start<0){res.writeHead(416,{'Content-Range':'bytes */'+data.length}).end();return;}
        res.writeHead(206,{'Content-Type':contentType,'Accept-Ranges':'bytes','Content-Range':`bytes ${start}-${end}/${data.length}`,'Content-Length':end-start+1}).end(data.subarray(start,end+1));return;}
      res.writeHead(200,{'Content-Type':contentType,'Accept-Ranges':'bytes','Content-Length':data.length}).end(data);return;
    }
    res.writeHead(200, { 'Content-Type': contentType }).end(data);
  } catch { res.writeHead(404).end(); }
});
await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
const base = 'http://127.0.0.1:' + server.address().port;
const chrome = spawn(process.env.CHROME_BIN || 'google-chrome', [
  '--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu',
  '--disable-background-networking', '--remote-debugging-port=0',
  '--user-data-dir=' + profile, 'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'], detached: true });
const chromeExited = new Promise(resolve => chrome.once('close', resolve));
let chromeError = '';
chrome.stderr.on('data', chunk => { chromeError = (chromeError + chunk).slice(-4000); });
let launchError;
chrome.on('error', error => { launchError = error; });
let socket;
let shuttingDown = false;
const pending = new Map();
let seq = 0;
function send(method, params = {}) {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(method + ' timed out')); }, 15000);
    pending.set(id, { resolve, reject, timer });
    socket.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (response.exceptionDetails) throw new Error(response.exceptionDetails.text || 'Page evaluation error');
  return response.result.value;
}
async function until(predicate, label) {
  for (let i = 0; i < 100; i++) {
    try { if (await predicate()) return; }
    catch (error) { if (!/Cannot find context|Execution context was destroyed|Inspected target navigated/i.test(String(error))) throw error; }
    await delay(100);
  }
  throw new Error('Timed out: ' + label);
}
// Only browser startup has the longer window. Page and playback assertions
// retain their original deadlines. Poll readiness, never retry launching Chrome.
async function waitForDevTools() {
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    if (launchError) throw launchError;
    if (chrome.exitCode !== null || chrome.signalCode !== null) throw new Error('Chrome exited before DevTools readiness: ' + chromeError);
    try {
      const port = Number((await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]);
      if (Number.isInteger(port) && port > 0 && port <= 65535) {
        const response = await fetch('http://127.0.0.1:' + port + '/json/version', { redirect: 'error', signal: AbortSignal.timeout(1000) });
        if (response.ok) {
          const info = await response.json();
          if (typeof info.webSocketDebuggerUrl === 'string' && info.webSocketDebuggerUrl.startsWith('ws://127.0.0.1:' + port + '/')) return port;
        }
      }
    } catch { /* Chrome may still be writing the file or opening its loopback port. */ }
    await delay(200);
  }
  throw new Error('Timed out after 45s waiting for Chrome DevTools readiness. Chrome stderr tail: ' + (chromeError || '(none)'));
}
// Chrome is spawned in its own Linux process group; terminate all children,
// including a browser that never opened the DevTools socket.
function signalChromeGroup(signal) {
  if (!Number.isInteger(chrome.pid) || chrome.pid <= 0) return;
  try { process.kill(-chrome.pid, signal); }
  catch (error) { if (error.code !== 'ESRCH') throw error; }
}
const measurements = [];
try {
  const port = await waitForDevTools();
  const targetResponse = await fetch('http://127.0.0.1:' + port + '/json/new?about%3Ablank', { method: 'PUT', redirect: 'error', signal: AbortSignal.timeout(10000) });
  assert(targetResponse.ok, 'Could not create browser test page');
  const target = await targetResponse.json();
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Timed out opening Chrome DevTools WebSocket')), 10000);
    socket.addEventListener('open', () => { clearTimeout(timeout); resolve(); }, { once: true });
    socket.addEventListener('error', error => { clearTimeout(timeout); reject(error); }, { once: true });
  });
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    const entry = pending.get(message.id);
    if (!entry) return;
    clearTimeout(entry.timer); pending.delete(message.id);
    if (message.error) entry.reject(new Error(JSON.stringify(message.error)));
    else entry.resolve(message.result);
  });
  socket.addEventListener('close', () => {
    if (!shuttingDown) for (const entry of pending.values()) { clearTimeout(entry.timer); entry.reject(new Error('Chrome connection closed')); }
  });
  await send('Page.enable');
  // Contrast between the actual computed foreground and nearest opaque background.
  const contrastExpression = selector => "(()=>{const lum=rgb=>{const c=rgb.match(/\\d+(?:\\.\\d+)?/g).slice(0,3).map(v=>+v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2]};return [...document.querySelectorAll("+JSON.stringify(selector)+")].map(el=>{const foreground=getComputedStyle(el).color;let e=el,bg='rgb(255,255,255)';while(e){const c=getComputedStyle(e).backgroundColor;if(c!=='rgba(0, 0, 0, 0)'&&c!=='transparent'){bg=c;break}e=e.parentElement}const a=lum(foreground),b=lum(bg);return {label:el.textContent.trim().slice(0,60),foreground,background:bg,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)}})})()";
  function verifyContrast(items, route) {
    assert(items.length > 0, route + ' contrast selectors not found');
    assert(items.every(item => item.ratio >= 4.5), route + ' insufficient link contrast: ' + JSON.stringify(items.filter(item => item.ratio < 4.5)));
  }

  async function verifySalesHero(view,width,height,mobile) {
    const sales=await evaluate(`(()=>{const hero=document.querySelector('.storydonkey-sales-hero'),cta=hero.querySelector('.btn-primary'),note=hero.querySelector('.storydonkey-note'),proof=hero.querySelector('.storydonkey-sales-proof img'),rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,right:r.right,top:r.top,bottom:r.bottom,height:r.height,width:r.width}},sections=[...document.querySelectorAll('.storydonkey-page > section')];const outside=[...hero.querySelectorAll('h1,p,a,figure')].filter(e=>{const r=rect(e);return r.width>0&&(r.x<0||r.right>innerWidth+1)}).map(e=>e.textContent.trim().slice(0,60));return {viewportWidth:innerWidth,viewportHeight:innerHeight,heading:hero.querySelector('h1').textContent.trim(),kicker:hero.querySelector('.kicker').textContent.trim(),cta:rect(cta),ctaText:cta.textContent.trim(),ctaHref:cta.getAttribute('href'),note:rect(note),noteText:note.textContent.trim(),proof:rect(proof),proofLoaded:proof.complete&&proof.naturalWidth===720,scrollWidth:document.documentElement.scrollWidth,outside,links:[...hero.querySelectorAll('.storydonkey-sales-links a')].map(a=>({href:a.getAttribute('href'),height:rect(a).height})),primaryColor:getComputedStyle(cta).color,priceBeforeWalkthrough:sections.indexOf(document.querySelector('.storydonkey-beta'))<sections.indexOf(document.querySelector('#recipe-to-book')),proofBeforeWalkthrough:sections.indexOf(hero)<sections.indexOf(document.querySelector('#recipe-to-book')),canonical:document.querySelector('link[rel=canonical]').href};})()`);
    assert.equal(sales.viewportWidth,width);assert.equal(sales.viewportHeight,height);
    assert.equal(sales.heading,'What if you finally wrote it?');assert.equal(sales.kicker,'That story you keep thinking about?');
    assert.equal(sales.ctaText,'Try StoryDonkey free');assert.equal(sales.ctaHref,'https://apps.apple.com/us/app/id6761960007');assert(sales.cta.height>=44&&sales.cta.top>=0&&sales.cta.bottom<=height);
    assert(sales.note.bottom<=height&&sales.noteText.includes('10 introductory credits for new accounts.')&&sales.noteText.includes('No subscription.')&&sales.noteText.includes('Optional one-time credit packs.'));
    assert(sales.proofLoaded&&sales.outside.length===0&&sales.scrollWidth<=width+1);
    assert(sales.priceBeforeWalkthrough&&sales.proofBeforeWalkthrough&&sales.canonical==='https://savagesbydesign.com/storydonkey/');
    assert.deepEqual(sales.links.map(a=>a.href),['#how-it-works','/storydonkey-recipes/','#recipe-to-book','/storydonkey-read-and-listen/']);assert(sales.links.every(a=>a.height>=44));
    assert(mobile?sales.proof.top>sales.cta.bottom:sales.proof.x>sales.cta.right);
    const salesContrast=await evaluate(contrastExpression('.storydonkey-sales-hero .btn-primary,.storydonkey-sales-links a'));
    verifyContrast(salesContrast,'StoryDonkey sales hero');
    verifyContrast(await evaluate(contrastExpression('.site-footer a')),'StoryDonkey landing footer');
    const salesShot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true});
    await writeFile(path.join(output,'storydonkey-sales-'+view+'-hero.png'),Buffer.from(salesShot.data,'base64'));
    return {sales,salesContrast};
  }
  async function verifyReaderHero(view,width,height,mobile) {
    const data=await evaluate(`(()=>{const hero=document.querySelector('.storydonkey-reader-hero'),cta=hero.querySelector('.btn-primary'),note=hero.querySelector('.storydonkey-note'),proof=hero.querySelector('.storydonkey-sales-proof img'),rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};const elements=[...document.querySelectorAll('.storydonkey-reader-page h1,.storydonkey-reader-page h2,.storydonkey-reader-page p,.storydonkey-reader-page a,.storydonkey-reader-page figure,.storydonkey-reader-page li')];const outside=elements.filter(e=>{const r=rect(e);return r.width>0&&(r.x<0||r.right>innerWidth+1)}).map(e=>e.textContent.trim().slice(0,60));const textOutside=elements.filter(e=>{const range=document.createRange();range.selectNodeContents(e);return [...range.getClientRects()].some(r=>r.width>0&&(r.x<-1||r.right>innerWidth+1))}).map(e=>e.textContent.trim().slice(0,60));return {width:innerWidth,height:innerHeight,heading:hero.querySelector('h1').textContent.trim(),cta:rect(cta),label:cta.textContent.trim(),href:cta.getAttribute('href'),note:rect(note),noteText:note.textContent.trim(),proof:rect(proof),proofSrc:proof.getAttribute('src'),proofLoaded:proof.complete&&proof.naturalWidth===720&&proof.naturalHeight===736,links:[...hero.querySelectorAll('.storydonkey-sales-links a')].map(a=>({href:a.getAttribute('href'),height:rect(a).height})),outside,textOutside,scrollWidth:document.documentElement.scrollWidth,canonical:document.querySelector('link[rel=canonical]').href,primaryCount:hero.querySelectorAll('.btn-primary').length};})()`);
    assert.equal(data.width,width);assert.equal(data.height,height);assert.equal(data.heading,'Looking for your next read or listen?');assert.equal(data.label,'Get StoryDonkey free');assert.equal(data.href,'https://apps.apple.com/us/app/id6761960007');assert.equal(data.primaryCount,1);
    assert(data.cta.height>=44&&data.cta.top>=0&&data.cta.bottom<=height,'reader CTA not fully visible');
    assert(data.note.bottom<=height&&data.noteText.includes('No subscription. No per-title payment for shared stories.')&&data.noteText.includes('Credits are for AI-powered story creation.'),'reader offer not fully visible');
    assert(data.proofSrc==='/assets/storydonkey-demo/guide-narration.jpg'&&data.proofLoaded,'reader screenshot missing');
    assert(data.scrollWidth<=width+1&&!data.outside.length&&!data.textOutside.length,'reader horizontal clipping: '+JSON.stringify([data.outside,data.textOutside]));
    assert.equal(data.canonical,'https://savagesbydesign.com/storydonkey-read-and-listen/');
    assert.deepEqual(data.links.map(x=>x.href),['#read-listen','/storydonkey/']);assert(data.links.every(x=>x.height>=44));
    assert(mobile?data.proof.top>data.cta.bottom:data.proof.x>data.cta.right);
    const contrast=await evaluate(contrastExpression('.storydonkey-reader-hero .btn-primary,.storydonkey-reader-hero .storydonkey-sales-links a,.storydonkey-reader-cta a,.site-footer a'));
    verifyContrast(contrast,'StoryDonkey reader page');
    const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true});
    await writeFile(path.join(output,'storydonkey-reader-'+view+'-hero.png'),Buffer.from(shot.data,'base64'));
    measurements.push({route:'storydonkey-read-and-listen',view,data,contrast});
    return data;
  }
  for (const [view, width, height, mobile] of [['desktop', 1440, 900, false], ['mobile', 390, 844, true]]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, mobile, deviceScaleFactor: 1, screenWidth: width, screenHeight: height });
    for (const [route, heading] of routes) {
      const url = base + '/' + route + '/';
      const nav = await send('Page.navigate', { url });
      assert(!nav.errorText, nav.errorText);
      await until(async () => await evaluate("location.href === " + JSON.stringify(url) + " && document.readyState === 'complete'"), route + ' load');
      const data = await evaluate(`(() => {
        const bound = el => { const r = el.getBoundingClientRect(); return { x:r.x, right:r.right, y:r.y, bottom:r.bottom, width:r.width, height:r.height }; };
        const check = [...document.querySelectorAll('.sd-guide-page h1,.sd-guide-page h2,.sd-guide-page p,.sd-guide-page li,.sd-guide-page a,.sd-guide-page figure')];
        const outside = check.filter(el => { const r=el.getBoundingClientRect(); return r.width > 0 && (r.x < -1 || r.right > innerWidth + 1); }).map(el=>el.textContent.trim().slice(0,60));
        const textOutside = [...document.querySelectorAll('.sd-guide-page h1,.sd-guide-page h2,.sd-guide-page p,.sd-guide-page li,.sd-guide-page a')].filter(el => {
          const range=document.createRange(); range.selectNodeContents(el);
          return [...range.getClientRects()].some(r=>r.width>0&&(r.x < -1 || r.right > innerWidth+1));
        }).map(el=>el.textContent.trim().slice(0,60));
        const hero = document.querySelector('.sd-guide-hero');
        const primary = hero.querySelector('a.btn-primary');
        const secondary = hero.querySelector('a.btn-ghost');
        const img = hero.querySelector('img');
        return { width:innerWidth, scrollWidth:document.documentElement.scrollWidth, heading:document.querySelector('h1').textContent.trim(),
          outside, textOutside, primary:bound(primary), secondary:bound(secondary), primaryHref:primary.getAttribute('href'),
          secondaryHref:secondary.getAttribute('href'), logoLoaded:img.complete && img.naturalWidth > 0,
          mainWidth:document.querySelector('.sd-guide-content').getBoundingClientRect().width,
          mainTop:document.querySelector('.sd-guide-content').getBoundingClientRect().top,
          asideTop:document.querySelector('.sd-guide-aside').getBoundingClientRect().top,
          footer:bound(document.querySelector('.sd-guide-cta')), canonical:document.querySelector('link[rel=canonical]').href };
      })()`);
      const contrast = await evaluate(contrastExpression('.sd-guide-hero .btn,.sd-guide-cta a,.site-footer a'));
      measurements.push({ route, view, contrast, ...data });
      console.log(JSON.stringify({ route, view, ...data }));
      const shot = await send('Page.captureScreenshot', { format:'png', captureBeyondViewport:false, fromSurface:true });
      await writeFile(path.join(output, route + '-' + view + '-hero.png'), Buffer.from(shot.data, 'base64'));
      await evaluate("document.querySelector('.sd-guide-content').scrollIntoView({block:'start'}); true");
      await delay(150);
      const bodyShot = await send('Page.captureScreenshot', { format:'png', captureBeyondViewport:false, fromSurface:true });
      await writeFile(path.join(output, route + '-' + view + '-body.png'), Buffer.from(bodyShot.data, 'base64'));
      await evaluate("document.querySelector('.sd-guide-aside img').scrollIntoView({block:'center'}); true");
      await until(async () => await evaluate("(()=>{const i=document.querySelector('.sd-guide-aside img');return i.complete&&i.naturalWidth>0})()"), route + ' app preview image');
      await evaluate("document.querySelector('.sd-guide-cta').scrollIntoView({block:'start'}); true");
      await delay(150);
      const ctaShot = await send('Page.captureScreenshot', { format:'png', captureBeyondViewport:false, fromSurface:true });
      await writeFile(path.join(output, route + '-' + view + '-cta.png'), Buffer.from(ctaShot.data, 'base64'));
      await evaluate("scrollTo(0,document.documentElement.scrollHeight); true");
      await delay(100);
      const footerShot = await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true});
      await writeFile(path.join(output,route+'-'+view+'-footer.png'),Buffer.from(footerShot.data,'base64'));
      verifyContrast(contrast, route);
      assert.equal(data.width, width, route + ' ' + view + ' effective viewport');
      assert.equal(data.heading, heading, route + ' H1');
      assert(data.scrollWidth <= width + 1 && !data.outside.length && !data.textOutside.length, route + ' horizontal clipping: ' + JSON.stringify([data.outside, data.textOutside]));
      assert(data.primary.height >= 44 && data.secondary.height >= 44, route + ' CTA touch target');
      assert(data.primary.y >= 0 && data.primary.bottom <= height, route + ' primary CTA should be visible above fold');
      assert.equal(data.primaryHref, 'https://apps.apple.com/us/app/id6761960007');
      assert.equal(data.secondaryHref, '/storydonkey/#story-starter');
      assert(data.logoLoaded, route + ' wordmark image');
      assert(data.mainWidth >= (mobile ? 300 : 500), route + ' article width too narrow');
      assert(mobile ? data.asideTop > data.mainTop : Math.abs(data.asideTop-data.mainTop) <= 1, route + ' responsive article layout');
      assert.equal(data.canonical, 'https://savagesbydesign.com/' + route + '/');
    }
    // Exercise the exact gallery copy entry point in both viewports.
    const seedURL=base+'/__stale-style-seed';
    await send('Page.navigate',{url:seedURL});
    await until(async()=>await evaluate("location.href === "+JSON.stringify(seedURL)+" && document.readyState === 'complete'"),'cache old shared stylesheet');
    assert(await evaluate("document.styleSheets[0].href.endsWith('/assets/style.css')"),'old stylesheet seeded');
    const requestStart=requested.length;
    const galleryURL=base+'/storydonkey-recipes/';
    const galleryNav=await send('Page.navigate',{url:galleryURL});
    assert(!galleryNav.errorText,galleryNav.errorText);
    await until(async()=>await evaluate("location.href === "+JSON.stringify(galleryURL)+" && document.readyState === 'complete' && [...document.querySelectorAll('[data-copy-recipe]')].every(b=>!b.disabled)"),'gallery load');
    const gallery=await evaluate(`(()=>{const buttons=[...document.querySelectorAll('[data-copy-recipe]')];return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,buttons:buttons.map(b=>({height:b.getBoundingClientRect().height,width:b.getBoundingClientRect().width})),cards:[...document.querySelectorAll('.sd-recipe-card')].map(c=>({x:c.getBoundingClientRect().x,y:c.getBoundingClientRect().y,right:c.getBoundingClientRect().right})),canonical:document.querySelector('link[rel=canonical]').href};})()`);
    assert(gallery.width===width&&gallery.scrollWidth<=width+1&&gallery.buttons.length===6&&gallery.buttons.every(x=>x.height>=44));
    assert(gallery.cards.length===6&&gallery.cards.every(x=>x.x>=-1&&x.right<=width+1));assert(gallery.cards[3].y>gallery.cards[0].y);
    assert(mobile?gallery.cards[1].y>gallery.cards[0].y:Math.abs(gallery.cards[1].y-gallery.cards[0].y)<1);
    assert.equal(gallery.canonical,'https://savagesbydesign.com/storydonkey-recipes/');
    const styleProof=await evaluate(`(()=>{const titles=[...document.querySelectorAll('.sd-recipe-card h3')];return {sheets:[...document.styleSheets].map(s=>new URL(s.href).pathname),grid:getComputedStyle(document.querySelector('.sd-recipe-grid')).display,card:getComputedStyle(document.querySelector('.sd-recipe-card')).borderTopWidth,headings:titles.map(h=>h.textContent),labels:[...document.querySelectorAll('.sd-recipe-cover>p')].map(p=>({display:getComputedStyle(p).display,margin:getComputedStyle(p).marginBottom})),cover:getComputedStyle(document.querySelector('.sd-recipe-cover')).backgroundColor,titleColor:getComputedStyle(titles[0]).color};})()`);
    assert.equal(styleProof.sheets.length,2);
    assert(styleProof.sheets.some(x=>/^\/assets\/style\.[0-9a-f]{16}\.css$/.test(x)));
    assert(styleProof.sheets.some(x=>/^\/assets\/recipe-gallery\.[0-9a-f]{16}\.css$/.test(x)));
    assert(!requested.slice(requestStart).includes('/assets/style.css'),'gallery requested stale unversioned CSS');
    assert.equal(styleProof.grid,'grid');assert.equal(styleProof.card,'2px');
    assert.equal(styleProof.headings.length,6);
    assert.equal(new Set(styleProof.headings).size,6);
    assert(styleProof.labels.every(x=>x.display==='block'&&parseFloat(x.margin)>=10));
    assert.equal(styleProof.cover,'rgb(21, 35, 46)');
    assert.equal(styleProof.titleColor,'rgb(255, 255, 255)');

    const heroShot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true});
    await writeFile(path.join(output,'recipe-gallery-'+view+'-hero.png'),Buffer.from(heroShot.data,'base64'));
    await evaluate("document.querySelector('#recipes').scrollIntoView({block:'start'});true");
    await delay(150);
    const galleryShot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true});
    await writeFile(path.join(output,'recipe-gallery-'+view+'-cards.png'),Buffer.from(galleryShot.data,'base64'));
    await evaluate("document.querySelectorAll('.sd-recipe-card')[3].scrollIntoView({block:'start'});true");
    await delay(150);
    const secondRow=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true});
    await writeFile(path.join(output,'recipe-gallery-'+view+'-second-row.png'),Buffer.from(secondRow.data,'base64'));
    // Browser permission API allows testing the genuine Clipboard API on loopback.
    await send('Browser.grantPermissions',{origin:base,permissions:['clipboardReadWrite','clipboardSanitizedWrite']});
    const click=async (selector, input='mouse')=>{
      await evaluate("document.querySelector("+JSON.stringify(selector)+").scrollIntoView({block:'center',behavior:'instant'});true");
      let xy;
      await until(async()=>{xy=await evaluate("(()=>{const b=document.querySelector("+JSON.stringify(selector)+");for(const r of b.getClientRects()){const x=r.x+r.width/2,y=r.y+r.height/2;if(x>=0&&y>=0&&x<innerWidth&&y<innerHeight&&b.contains(document.elementFromPoint(x,y)))return {x,y};}return null;})()");return !!xy;},'visible hit target '+selector);
      if(input==='touch'){
        console.log(JSON.stringify({selector,input,xy,viewport:await evaluate("({innerWidth,innerHeight,scrollWidth:document.documentElement.scrollWidth,scale:visualViewport.scale,offsetLeft:visualViewport.offsetLeft,offsetTop:visualViewport.offsetTop})")}));
        await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:xy.x,y:xy.y}]});
        await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      }else{
        await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:xy.x,y:xy.y});
        await send('Input.dispatchMouseEvent',{type:'mousePressed',x:xy.x,y:xy.y,button:'left',clickCount:1});
        await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:xy.x,y:xy.y,button:'left',clickCount:1});
      }
    };
    const tutorialVideoPath='/assets/storydonkey-recipes/recipe-import-tutorial.3bdbf24781c0667a.mp4';
    const rangeResponse=await fetch(base+tutorialVideoPath,{headers:{Range:'bytes=0-1023'}});
    assert.equal(rangeResponse.status,206);assert.equal(rangeResponse.headers.get('content-type'),'video/mp4');
    assert.equal(rangeResponse.headers.get('content-range'),'bytes 0-1023/4424218');
    assert.equal((await rangeResponse.arrayBuffer()).byteLength,1024);
    await click('a[href="#how-to-import"]');
    await until(async()=>await evaluate("location.hash==='#how-to-import'"),'tutorial jump from gallery hero');
    const tutorial=await evaluate(`(()=>{const s=document.querySelector('#how-to-import'), v=s.querySelector('video'), steps=s.querySelector('.sd-recipe-tutorial-steps'),r=v.getBoundingClientRect(),t=steps.getBoundingClientRect();return {heading:s.querySelector('h2').textContent,video:{x:r.x,right:r.right,width:r.width,height:r.height,top:r.top,paused:v.paused,controls:v.controls,preload:v.preload,autoplay:v.autoplay,playsInline:v.playsInline,currentTime:v.currentTime},steps:{left:t.left,right:t.right,top:t.top},columns:getComputedStyle(s.querySelector('.sd-recipe-tutorial')).gridTemplateColumns,stepsCount:s.querySelectorAll('ol li').length,scrollWidth:document.documentElement.scrollWidth};})()`);
    assert.equal(tutorial.heading,'How to Import a Story Recipe');assert.equal(tutorial.stepsCount,4);assert(tutorial.video.controls&&tutorial.video.playsInline&&tutorial.video.paused&&!tutorial.video.autoplay&&tutorial.video.currentTime===0&&tutorial.video.preload==='none');
    assert(tutorial.scrollWidth<=width+1&&tutorial.video.x>=0&&tutorial.video.right<=width+1&&tutorial.steps.right<=width+1);
    assert(Math.abs(tutorial.video.height/tutorial.video.width-16/9)<0.05);
    assert(mobile?tutorial.steps.top>tutorial.video.top:tutorial.steps.left>tutorial.video.right);
    await evaluate("document.querySelector('#how-to-import').scrollIntoView({block:'start'});true");await delay(150);
    const tutorialShot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true});
    await writeFile(path.join(output,'recipe-import-tutorial-'+view+'.png'),Buffer.from(tutorialShot.data,'base64'));
    // Click the native player’s visible lower-left Play button (not its poster).
    const videoXY=await evaluate("(()=>{const v=document.querySelector('#how-to-import video');v.scrollIntoView({block:'center'});const r=v.getBoundingClientRect();return {x:r.x+27,y:r.bottom-51}})()");
    await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:videoXY.x,y:videoXY.y});
    await send('Input.dispatchMouseEvent',{type:'mousePressed',x:videoXY.x,y:videoXY.y,button:'left',clickCount:1});
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:videoXY.x,y:videoXY.y,button:'left',clickCount:1});
    await until(async()=>await evaluate("(()=>{const v=document.querySelector('#how-to-import video');return !v.paused&&v.currentTime>0&&v.readyState>=2})()"),'native tutorial playback');
    const playback=await evaluate("(()=>{const v=document.querySelector('#how-to-import video');return {width:v.videoWidth,height:v.videoHeight,duration:v.duration,currentTime:v.currentTime,error:v.error}})()");
    assert.equal(playback.width,1080);assert.equal(playback.height,1920);assert(Math.abs(playback.duration-37.733333)<0.05&&!playback.error);
    const playingShot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true});
    await writeFile(path.join(output,'recipe-import-tutorial-'+view+'-playing.png'),Buffer.from(playingShot.data,'base64'));
    await evaluate("document.querySelector('#how-to-import video').pause();true");
    measurements.push({route:'storydonkey-recipes#how-to-import',view,tutorial,playback,range206:true});
    const copied=[];
    for(const key of ['quest','homecoming','forbidden-love','revenge','investigation','rise-fall','quest']){
      await click('[data-copy-recipe="'+key+'"]');
      await until(async()=>await evaluate("document.querySelector('[data-copy-recipe="+key+"]').textContent.startsWith('Copied!')"),'clipboard success');
      copied.push(JSON.parse(await evaluate("navigator.clipboard.readText()")));
      assert.equal(copied.at(-1).schema,'cathedralos.project_schema');assert.equal(copied.at(-1).storyArcs.length,1);assert.equal(copied.at(-1).outlines.length,0);
    }
    assert.notEqual(copied[0].characters[0].id,copied[6].characters[0].id);
    assert.equal(copied[0].project.name,copied[6].project.name);assert.notEqual(copied[0].storyArcs[0].id,copied[6].storyArcs[0].id);assert.notEqual(copied[0].storyArcs[0].beats[0].id,copied[6].storyArcs[0].beats[0].id);
    await evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>Promise.reject(Error('blocked'))}});true");
    await click('[data-copy-recipe="homecoming"]');
    await until(async()=>await evaluate("!document.querySelector('[data-recipe-fallback]').hidden"),'manual copy fallback');
    const fallback=await evaluate("(()=>{const t=document.querySelector('#recipe-json');return {value:t.value,start:t.selectionStart,end:t.selectionEnd,active:document.activeElement===t}})()");
    assert(fallback.active && fallback.start===0&&fallback.end===fallback.value.length);
    const manual=JSON.parse(fallback.value);assert.equal(manual.project.name,copied[1].project.name);assert.notEqual(manual.characters[0].id,copied[1].characters[0].id);
    await evaluate("document.querySelector('[data-recipe-fallback]').scrollIntoView({block:'start'});true");
    const fallbackShot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true});
    await writeFile(path.join(output,'recipe-gallery-'+view+'-fallback.png'),Buffer.from(fallbackShot.data,'base64'));
    // With external CSS unavailable, native heading and paragraph blocks
    // remain separate and every copy control retains a 48px minimum.
    const noCSS=await evaluate(`(()=>{for(const sheet of document.styleSheets)sheet.disabled=true;const cards=[...document.querySelectorAll('.sd-recipe-card')];return cards.map(c=>({headingCount:c.querySelectorAll('h3').length,labelDisplay:getComputedStyle(c.querySelector('header p')).display,headingDisplay:getComputedStyle(c.querySelector('header h3')).display,buttonHeight:c.querySelector('button').getBoundingClientRect().height}));})()`);
    assert(noCSS.every(c=>c.headingCount===1&&c.labelDisplay==='block'&&c.headingDisplay==='block'&&c.buttonHeight>=48));
    await evaluate("document.querySelector('#recipes').scrollIntoView({block:'start'});true");
    const noCSSShot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true});
    await writeFile(path.join(output,'recipe-gallery-'+view+'-no-css.png'),Buffer.from(noCSSShot.data,'base64'));
    measurements.push({route:'storydonkey-recipes',view,clipboard:true,manualFallback:true,staleCache:styleProof,noCSS,...gallery});

    // Exercise the new walkthrough from the outline guide and landing-page hero.
    const walkthroughVideoPath='/assets/storydonkey-demo/recipe-to-book.2816062d7cfb9761.mp4';
    const walkthroughRange=await fetch(base+walkthroughVideoPath,{headers:{Range:'bytes=0-1023'}});
    assert.equal(walkthroughRange.status,206);assert.equal(walkthroughRange.headers.get('content-type'),'video/mp4');
    assert.equal(walkthroughRange.headers.get('content-range'),'bytes 0-1023/12727287');
    assert.equal((await walkthroughRange.arrayBuffer()).byteLength,1024);
    const outlineURL=base+'/how-to-outline-a-novel-with-ai/';
    await send('Page.navigate',{url:outlineURL});
    await until(async()=>await evaluate("location.href === "+JSON.stringify(outlineURL)+" && document.readyState === 'complete'"),'outline guide recipe links');
    assert.equal(await evaluate("document.querySelector('.sd-guide-recipe-links a:first-of-type').getAttribute('href')"),'/storydonkey-recipes/');
    await click('.sd-guide-recipe-links a[href="/storydonkey/#recipe-to-book"]');
    const walkthroughURL=base+'/storydonkey/#recipe-to-book';
    await until(async()=>await evaluate("location.href === "+JSON.stringify(walkthroughURL)+" && document.readyState === 'complete'"),'outline link opens walkthrough');
    const landingURL=base+'/storydonkey/';
    await send('Page.navigate',{url:landingURL});
    await until(async()=>await evaluate("location.href === "+JSON.stringify(landingURL)+" && document.readyState === 'complete'"),'landing hero walkthrough link');
    assert.equal(await evaluate("document.querySelector('.storydonkey-hero .btn-primary').getAttribute('href')"),'https://apps.apple.com/us/app/id6761960007');
    assert.equal(await evaluate("document.querySelector('.storydonkey-hero a[href=\"/storydonkey-recipes/\"]')?.getAttribute('href')"),'/storydonkey-recipes/');
    const {sales,salesContrast}=await verifySalesHero(view,width,height,mobile);
    await evaluate("document.querySelector('.storydonkey-sales-proof').scrollIntoView({block:'center'});true");await delay(150);
    const salesProofShot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true});
    await writeFile(path.join(output,'storydonkey-sales-'+view+'-proof.png'),Buffer.from(salesProofShot.data,'base64'));
    await evaluate("document.querySelector('.storydonkey-beta').scrollIntoView({block:'start'});true");await delay(150);
    const pricePacks=await evaluate(`[...document.querySelectorAll('.storydonkey-price-packs div')].map(d=>({credits:d.querySelector('dt').textContent,price:d.querySelector('dd').textContent,width:d.getBoundingClientRect().width,right:d.getBoundingClientRect().right}))`);
    assert.deepEqual(pricePacks.map(d=>[d.credits,d.price]),[['20 credits','$0.99'],['60 credits','$2.99'],['150 credits','$6.99'],['400 credits','$16.99']]);assert(pricePacks.every(d=>d.width>0&&d.right<=width+1));
    verifyContrast(await evaluate(contrastExpression('.storydonkey-sales-pricing .btn')),'StoryDonkey pricing CTA');
    const salesPriceShot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true});
    await writeFile(path.join(output,'storydonkey-sales-'+view+'-pricing.png'),Buffer.from(salesPriceShot.data,'base64'));
    measurements.push({route:'storydonkey-sales',view,sales,contrast:salesContrast});
    await evaluate("scrollTo(0,0);true");
    await click('.storydonkey-sales-links a[href="/storydonkey-read-and-listen/"]');
    const readerURL=base+'/storydonkey-read-and-listen/';
    await until(async()=>await evaluate("location.href === "+JSON.stringify(readerURL)+" && document.readyState === 'complete'"),'writer reader-entry link opens reader landing');
    await verifyReaderHero(view,width,height,mobile);
    await evaluate("document.querySelector('.storydonkey-reader-shared img').scrollIntoView({block:'center'});true");
    await until(async()=>await evaluate("(()=>{const i=document.querySelector('.storydonkey-reader-shared img');return i.complete&&i.naturalWidth===590&&i.naturalHeight===1280})()"),'existing shared screen loaded');
    const readerSharedShot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true});
    await writeFile(path.join(output,'storydonkey-reader-'+view+'-shared.png'),Buffer.from(readerSharedShot.data,'base64'));
    await evaluate("document.querySelector('.storydonkey-reader-narration').scrollIntoView({block:'start'});true");await delay(150);
    const readerNarrationShot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true});
    await writeFile(path.join(output,'storydonkey-reader-'+view+'-narration.png'),Buffer.from(readerNarrationShot.data,'base64'));
    await send('Page.navigate',{url:landingURL});
    await until(async()=>await evaluate("location.href === "+JSON.stringify(landingURL)+" && document.readyState === 'complete'"),'return to writer landing');
    await evaluate("scrollTo(0,0);true");
    await click('.storydonkey-sales-links a[href="#recipe-to-book"]');
    await until(async()=>await evaluate("location.hash === '#recipe-to-book'"),'landing hero opens walkthrough');
    const walkthrough=await evaluate(`(()=>{const s=document.querySelector('#recipe-to-book'),v=s.querySelector('video'),steps=s.querySelector('.storydonkey-walkthrough-steps'),r=v.getBoundingClientRect(),t=steps.getBoundingClientRect();return {heading:s.querySelector('h2').textContent,video:{x:r.x,right:r.right,width:r.width,height:r.height,top:r.top,paused:v.paused,controls:v.controls,preload:v.preload,autoplay:v.autoplay,playsInline:v.playsInline,currentTime:v.currentTime},steps:{left:t.left,right:t.right,top:t.top},stepsCount:s.querySelectorAll('ol li').length,scrollWidth:document.documentElement.scrollWidth};})()`);
    assert.equal(walkthrough.heading,'From recipe to book.');assert.equal(walkthrough.stepsCount,6);assert(walkthrough.video.controls&&walkthrough.video.playsInline&&walkthrough.video.paused&&!walkthrough.video.autoplay&&walkthrough.video.currentTime===0&&walkthrough.video.preload==='none');
    assert(walkthrough.scrollWidth<=width+1&&walkthrough.video.x>=0&&walkthrough.video.right<=width+1&&walkthrough.steps.right<=width+1);
    assert(Math.abs(walkthrough.video.height/walkthrough.video.width-16/9)<0.05);
    assert(mobile?walkthrough.steps.top>walkthrough.video.top:walkthrough.steps.left>walkthrough.video.right);
    const walkthroughContrast=await evaluate(contrastExpression('.storydonkey-walkthrough a,.storydonkey-sales-links a'));
    verifyContrast(walkthroughContrast,'recipe-to-book walkthrough');
    await evaluate("document.querySelector('#recipe-to-book').scrollIntoView({block:'start'});true");await delay(150);
    const walkthroughShot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true});
    await writeFile(path.join(output,'recipe-to-book-'+view+'.png'),Buffer.from(walkthroughShot.data,'base64'));
    const walkthroughXY=await evaluate("(()=>{const v=document.querySelector('#recipe-to-book video');v.scrollIntoView({block:'center'});const r=v.getBoundingClientRect();return {x:r.x+27,y:r.bottom-51}})()");
    await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:walkthroughXY.x,y:walkthroughXY.y});
    await send('Input.dispatchMouseEvent',{type:'mousePressed',x:walkthroughXY.x,y:walkthroughXY.y,button:'left',clickCount:1});
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:walkthroughXY.x,y:walkthroughXY.y,button:'left',clickCount:1});
    await until(async()=>await evaluate("(()=>{const v=document.querySelector('#recipe-to-book video');return !v.paused&&v.currentTime>0&&v.readyState>=2})()"),'native walkthrough playback');
    const walkthroughPlayback=await evaluate("(()=>{const v=document.querySelector('#recipe-to-book video');return {width:v.videoWidth,height:v.videoHeight,duration:v.duration,currentTime:v.currentTime,error:v.error}})()");
    assert.equal(walkthroughPlayback.width,1080);assert.equal(walkthroughPlayback.height,1920);assert(Math.abs(walkthroughPlayback.duration-135.533333)<0.05&&!walkthroughPlayback.error);
    const walkPlayingShot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true});
    await writeFile(path.join(output,'recipe-to-book-'+view+'-playing.png'),Buffer.from(walkPlayingShot.data,'base64'));
    await evaluate("document.querySelector('#recipe-to-book video').pause();true");
    await evaluate("document.querySelector('.storydonkey-walkthrough-steps').scrollIntoView({block:'start'});true");await delay(150);
    const walkStepsShot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true});
    await writeFile(path.join(output,'recipe-to-book-'+view+'-steps.png'),Buffer.from(walkStepsShot.data,'base64'));
    measurements.push({route:'storydonkey#recipe-to-book',view,walkthrough,playback:walkthroughPlayback,range206:true,contrast:walkthroughContrast,outlineJump:true,heroJump:true});

    // The public homepage and shared footer now provide direct discoverability.
    const homeURL=base+'/';
    await send('Page.navigate',{url:homeURL});
    await until(async()=>await evaluate("location.href === "+JSON.stringify(homeURL)+" && document.readyState === 'complete'"),'homepage product discovery');
    await evaluate("document.querySelector('.storydonkey-home-card').scrollIntoView({block:'center',behavior:'instant'});true");
    const homeCard=await evaluate(`(()=>{const c=document.querySelector('.storydonkey-home-card'),a=c.querySelector('a'),cr=c.getBoundingClientRect(),ar=a.getBoundingClientRect(),heading=c.querySelector('h2');return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,heading:heading.textContent.trim(),href:a.getAttribute('href'),card:{x:cr.x,right:cr.right},link:{x:ar.x,right:ar.right,height:ar.height},footerHref:document.querySelector('.site-footer a[href="/storydonkey/"]').getAttribute('href'),textClipped:[...c.querySelectorAll('p,h2,a')].some(el=>{const r=document.createRange();r.selectNodeContents(el);return [...r.getClientRects()].some(b=>b.width>0&&(b.x<0||b.right>innerWidth+1));})};})()`);
    assert.equal(homeCard.width,width,'homepage effective viewport');
    assert(homeCard.scrollWidth<=width+1,'homepage horizontal overflow');
    assert.equal(homeCard.heading,'StoryDonkey');
    assert.equal(homeCard.href,'/storydonkey/');assert.equal(homeCard.footerHref,'/storydonkey/');
    assert(homeCard.card.x>=0&&homeCard.card.right<=width+1&&homeCard.link.x>=0&&homeCard.link.right<=width+1&&homeCard.link.height>=44&&!homeCard.textClipped,'homepage product CTA layout/touch size');
    const homeContrast=await evaluate(contrastExpression('.storydonkey-home-card a,.site-footer a[href="/storydonkey/"]'));
    verifyContrast(homeContrast,'homepage StoryDonkey links');
    const homeShot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true});
    await writeFile(path.join(output,'storydonkey-home-card-'+view+'.png'),Buffer.from(homeShot.data,'base64'));
    if(mobile)await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
    await click('.storydonkey-home-card a',mobile?'touch':'mouse');
    try{
      await until(async()=>await evaluate("location.pathname === '/storydonkey/'"),'homepage CTA navigates to StoryDonkey path');
      await until(async()=>await evaluate("document.readyState === 'complete' && !!document.querySelector('.storydonkey-hero')"),'StoryDonkey page ready from homepage CTA');
    }catch(error){ console.log('Homepage click state: '+JSON.stringify(await evaluate("({href:location.href,readyState:document.readyState,scale:visualViewport.scale})")));throw error; }
    const meta=await evaluate("(()=>({canonical:[...document.querySelectorAll('link[rel=canonical]')].map(x=>x.href),description:[...document.querySelectorAll('meta[name=description]')].map(x=>x.content)}))()");
    assert.deepEqual(meta.canonical,['https://savagesbydesign.com/storydonkey/']);
    assert.equal(meta.description.length,1);assert(meta.description[0].includes('iPhone and iPad')&&meta.description[0].includes('export EPUB'));
    await send('Page.navigate',{url:homeURL});
    await until(async()=>await evaluate("location.href === "+JSON.stringify(homeURL)+" && document.readyState === 'complete'"),'homepage footer discovery');
    await click('.site-footer a[href="/storydonkey/"]',mobile?'touch':'mouse');
    try{
      await until(async()=>await evaluate("location.pathname === '/storydonkey/'"),'footer link navigates to StoryDonkey path');
      await until(async()=>await evaluate("document.readyState === 'complete' && !!document.querySelector('.storydonkey-hero')"),'StoryDonkey page ready from footer');
    }catch(error){ console.log('Footer click state: '+JSON.stringify(await evaluate("({href:location.href,readyState:document.readyState,scale:visualViewport.scale})")));throw error; }
    if(mobile)await send('Emulation.setTouchEmulationEnabled',{enabled:false});
    measurements.push({route:'homepage -> storydonkey',view,homeCard,meta,contrast:homeContrast,homeClick:true,footerClick:true});

    const kitURL=base+'/storydonkey/#story-starter';
    const kitNav=await send('Page.navigate',{url:kitURL});
    assert(!kitNav.errorText,kitNav.errorText);
    await until(async()=>await evaluate("location.href === "+JSON.stringify(kitURL)+" && document.readyState === 'complete'"),'recipe starter');
    await evaluate("document.getElementById('story-starter').scrollIntoView({block:'start'}); true");
    await delay(150);
    const kitContrast=await evaluate(contrastExpression('#story-starter a'));
    verifyContrast(kitContrast,'story recipe signup');
    measurements.push({route:'storydonkey/#story-starter',view,contrast:kitContrast});
    const kitShot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true});
    await writeFile(path.join(output,'story-recipe-starter-'+view+'.png'),Buffer.from(kitShot.data,'base64'));
  }
  // Small iPhone viewport: one focused landing-page test, not another full
  // guide/video suite. Both CTA and complete free-credit offer must be visible.
  await send('Emulation.setDeviceMetricsOverride', { width:320,height:568,mobile:true,deviceScaleFactor:1,screenWidth:320,screenHeight:568 });
  const smallLandingURL=base+'/storydonkey/';
  await send('Page.navigate',{url:smallLandingURL});
  await until(async()=>await evaluate("location.href === "+JSON.stringify(smallLandingURL)+" && document.readyState === 'complete'"),'compact sales landing');
  const compact=await verifySalesHero('compact',320,568,true);
  measurements.push({route:'storydonkey-sales',view:'compact',sales:compact.sales,contrast:compact.salesContrast});
  const smallReaderURL=base+'/storydonkey-read-and-listen/';
  await send('Page.navigate',{url:smallReaderURL});
  await until(async()=>await evaluate("location.href === "+JSON.stringify(smallReaderURL)+" && document.readyState === 'complete'"),'compact reader landing');
  await verifyReaderHero('compact',320,568,true);
  console.log('Browser verified StoryDonkey writer and reader pages at 320x568, 390x844 and 1440x900 and full guide/gallery/walkthrough regressions at the larger viewports.');
} finally {
  await writeFile(path.join(output, 'measurements.json'), JSON.stringify(measurements, null, 2));
  shuttingDown = true;
  if (socket) socket.close();
  signalChromeGroup('SIGTERM');
  await Promise.race([chromeExited, delay(2000)]);
  signalChromeGroup('SIGKILL');
  await Promise.race([chromeExited, delay(2000)]);
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
  await rm(profile, { recursive: true, force: true });
}
