import { access, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(repoRoot, 'dist');
const routes = {
  '': 'TAKE CHARGE',
  app: 'Welcome to Savage By Design',
  offerings: 'What We Offer',
  guides: 'Training Guides',
  reviews: 'Gear Reviews',
  deals: 'Training Gear Deals',
  contact: 'Get In Touch',
  privacy: 'Privacy Policy',
  terms: 'Terms of Service',
  'user-guide': 'User Guide',
  'pizza-chicken-pop-support': 'Pizza Chicken Pop Support',
  storydonkey: 'StoryDonkey',
  'storydonkey-read-and-listen': 'Looking for your',
  'ai-novel-writer-iphone': "AI novel writer for iPhone and iPad",
  'how-to-outline-a-novel-with-ai': "How to outline a novel with AI",
  'turn-story-into-an-audiobook': "Turn your story into an audiobook-style listening experience",
  'storydonkey-recipes': 'Free Story Recipe Gallery',
  'storydonkey-privacy': 'StoryDonkey Privacy Policy',
  'storydonkey-terms': 'StoryDonkey Terms of Use',
  'storydonkey-support': 'StoryDonkey Support',
};
const failures = [];
const exists = async (file) => access(file).then(() => true).catch(() => false);

for (const [route, expected] of Object.entries(routes)) {
  const file = path.join(distDir, route, 'index.html');
  if (!(await exists(file))) {
    failures.push(`missing route: /${route}/`);
    continue;
  }
  const html = await readFile(file, 'utf8');
  const styles = [...html.matchAll(/<link rel="stylesheet" href="(\/assets\/[^"]+)">/g)].map(match => match[1]);
  const expectedStyles = route === 'storydonkey-recipes' ? ['style','recipe-gallery'] : ['style'];
  if (styles.length !== expectedStyles.length) failures.push(route + ' unexpected stylesheets');
  for (const [i, style] of styles.entries()) {
    const match = /^\/assets\/(style|recipe-gallery)\.([0-9a-f]{16})\.css$/.exec(style);
    if (!match || match[1] !== expectedStyles[i]) { failures.push(route + ' unversioned or unexpected CSS ' + style); continue; }
    try {
      const actual = createHash('sha256').update(await readFile(path.join(distDir, style.slice(1)))).digest('hex').slice(0,16);
      if (actual !== match[2]) failures.push(route + ' wrong stylesheet fingerprint ' + style);
    } catch { failures.push(route + ' missing stylesheet ' + style); }
  }
  if (!html.includes(expected)) failures.push(`/${route || ''}/ missing expected text: ${expected}`);
  if (!html.includes('name="sbd-deployment" content="') || html.includes('content=""')) {
    failures.push(`/${route || ''}/ missing deployment marker`);
  }
  for (const marker of ['<?php', 'wp_', '/wp-admin/', '/wp-content/themes/', '{{']) {
    if (html.includes(marker)) failures.push(`/${route || ''}/ contains forbidden marker: ${marker}`);
  }
}

const appAds = path.join(distDir, 'app-ads.txt');
if (!(await exists(appAds))) failures.push('missing /app-ads.txt');
else if ((await readFile(appAds, 'utf8')).trim() !== 'google.com, pub-9428188855756038, DIRECT, f08c47fec0942fa0') failures.push('app-ads.txt content changed');

const staticHtaccess = path.join(distDir, '.htaccess');
if (!(await exists(staticHtaccess))) failures.push('missing static .htaccess');
else {
  const htaccess = await readFile(staticHtaccess, 'utf8');
  for (const marker of ['DirectoryIndex index.html', 'RewriteEngine On', 'RewriteRule ^storydonkey-privacy/?$ /storydonkey-privacy-static.html']) {
    if (!htaccess.includes(marker)) failures.push(`static .htaccess missing: ${marker}`);
  }
}

const localTargets = new Set(Object.keys(routes).map((route) => `/${route ? `${route}/` : ''}`));
const htmlFiles = [];
async function collect(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) await collect(file);
    else if (entry.name.endsWith('.html')) htmlFiles.push(file);
  }
}
if (await exists(distDir)) await collect(distDir);
for (const file of htmlFiles) {
  const html = await readFile(file, 'utf8');
  for (const match of html.matchAll(/(?:href|src|action)="(\/[^"#?]*)/g)) {
    const target = match[1];
    if (target.startsWith('/assets/') || target === '/app-ads.txt' || target.startsWith('/storydonkey/#')) continue;
    const normalized = target.endsWith('/') ? target : `${target}/`;
    if (!localTargets.has(normalized)) failures.push(`${path.relative(distDir, file)} links to unknown route: ${target}`);
  }
}

// The existing live site had no robots file; add sitemap discovery without crawl restrictions.
const discoveryFiles = [
  ['robots.txt', 'Sitemap: https://savagesbydesign.com/sitemap.xml\n'],
  ['ca3a416aef600dd60e4ef6665b9a2dfa.txt', 'ca3a416aef600dd60e4ef6665b9a2dfa'],
];
for (const [filename, expected] of discoveryFiles) {
  const file = path.join(distDir, filename);
  if (!(await exists(file))) failures.push('missing /' + filename);
  else if ((await readFile(file, 'utf8')) !== expected) failures.push('/' + filename + ' has unexpected bytes');
}

const searchRoutes = ["ai-novel-writer-iphone", "how-to-outline-a-novel-with-ai", "turn-story-into-an-audiobook", "storydonkey-recipes"];
const sitemap = await readFile(path.join(distDir, 'sitemap.xml'), 'utf8');
for (const route of searchRoutes) {
  const rendered = await readFile(path.join(distDir,route,'index.html'),'utf8');
  const canonical = `https://savagesbydesign.com/${route}/`;
  for (const expected of [`<link rel="canonical" href="${canonical}">`, 'name="description" content="', 'href="https://apps.apple.com/us/app/id6761960007"', 'href="/storydonkey/#story-starter"', '<h1>']) {
    if (!rendered.includes(expected)) failures.push(`${route} missing ${expected}`);
  }
  if (!sitemap.includes(`<loc>${canonical}</loc>`)) failures.push(`sitemap missing ${route}`);
}
// Homepage discovery and canonical metadata for the primary product page.
const landing = await readFile(path.join(distDir,'storydonkey','index.html'),'utf8');
const home = await readFile(path.join(distDir,'index.html'),'utf8');
const homeCard = home.match(/<section class="section card storydonkey-home-card"[^>]*>[\s\S]*?<\/section>/)?.[0] ?? '';
const homeFooter = home.match(/<footer\b[^>]*>[\s\S]*?<\/footer>/)?.[0] ?? '';
if (!homeCard.includes('href="/storydonkey/">Explore StoryDonkey</a>') || !homeFooter.includes('href="/storydonkey/">StoryDonkey</a>')) failures.push('Homepage product and footer links missing');
for (const [label, pattern] of [
  ['landing canonical', /<link rel="canonical" href="https:\/\/savagesbydesign\.com\/storydonkey\/">/g],
  ['landing description', /<meta name="description" content="[^"]{80,180}">/g]
]) if ([...landing.matchAll(pattern)].length !== 1) failures.push(label + ' should appear exactly once');
if (!sitemap.includes('<loc>https://savagesbydesign.com/storydonkey/</loc>')) failures.push('sitemap missing landing');
// The product landing remains sales-first; educational material follows the offer.
const salesHero=landing.match(/<section class="storydonkey-hero storydonkey-sales-hero"[^>]*>[\s\S]*?<\/section>/)?.[0]??'';
for(const expected of ['That story you keep thinking about?','What if you <span>finally wrote it?</span>','href="https://apps.apple.com/us/app/id6761960007">Try StoryDonkey free</a>','10 introductory credits for new accounts.','Optional one-time credit packs. No subscription.','/assets/storydonkey-demo/guide-outline.jpg','href="#how-it-works"','href="/storydonkey-recipes/"','href="#recipe-to-book"']) if(!salesHero.includes(expected)) failures.push('Sales hero missing '+expected);
if(landing.indexOf('id="beta"')<0||landing.indexOf('id="recipe-to-book"')<landing.indexOf('id="beta"')) failures.push('Purchase offer must precede walkthrough');
// Reader entry point is a separate conversion path; writer CTA and routes stay intact.
const reader=await readFile(path.join(distDir,'storydonkey-read-and-listen','index.html'),'utf8');
if(!salesHero.includes('href="/storydonkey-read-and-listen/">Read &amp; listen</a>')) failures.push('Reader link missing from writer hero');
for(const [label,pattern] of [
  ['reader canonical', /<link rel="canonical" href="https:\/\/savagesbydesign\.com\/storydonkey-read-and-listen\/">/g],
  ['reader description', /<meta name="description" content="[^"]{80,180}">/g]
]) if([...reader.matchAll(pattern)].length!==1) failures.push(label+' should appear exactly once');
if(!sitemap.includes('<loc>https://savagesbydesign.com/storydonkey-read-and-listen/</loc>')) failures.push('sitemap missing reader entry');
for(const expected of ['Looking for your <span>next read or listen?</span>','href="https://apps.apple.com/us/app/id6761960007">Get StoryDonkey free</a>','No subscription. No per-title payment for shared stories.','Credits are for AI-powered story creation.','supported EPUBs','on-device Apple','Kokoro on-device narration after an initial model download.','not a downloadable audiobook file.','/assets/storydonkey-demo/guide-narration.jpg','/assets/storydonkey-demo/story-share.jpg','href="/storydonkey/">Write your own story</a>','href="/storydonkey-support/"']) if(!reader.includes(expected)) failures.push('Reader entry missing '+expected);
for(const asset of ['/assets/storydonkey-demo/guide-narration.jpg','/assets/storydonkey-demo/story-share.jpg']) if(!(await exists(path.join(distDir,asset.slice(1))))) failures.push('Reader existing screenshot missing '+asset);
// Recipe-to-book walkthrough: exact approved media and reachable cross-links.
const outlineGuide = await readFile(path.join(distDir,'how-to-outline-a-novel-with-ai','index.html'),'utf8');
const walkthroughVideo = '/assets/storydonkey-demo/recipe-to-book.2816062d7cfb9761.mp4';
const walkthroughPoster = '/assets/storydonkey-demo/recipe-to-book-poster.7082dba60859bcca.jpg';
for (const [url, size, hash] of [
  [walkthroughVideo,12727287,'2816062d7cfb9761b9ba8b587da96c00b4110c53b9697b2f105b4a70f068c33c'],
  [walkthroughPoster,44706,'7082dba60859bccaec08c01b3748eba5431aaac5911cafbde3b0e54614d36817']
]) {
  const bytes=await readFile(path.join(distDir,url.slice(1)));
  if(bytes.length!==size||createHash('sha256').update(bytes).digest('hex')!==hash)failures.push('Walkthrough asset differs from approved bytes: '+url);
  if(!landing.includes(url))failures.push('Landing missing walkthrough asset '+url);
}
const player=landing.match(/<section class="storydonkey-walkthrough" id="recipe-to-book"[\s\S]*?<\/section>/)?.[0] ?? '';
const video=player.match(/<video\b[^>]*>/)?.[0]??'';
if(!/\bcontrols\b/.test(video)||!/\bplaysinline\b/.test(video)||!/preload="none"/.test(video)||/\bautoplay\b/.test(video))failures.push('Walkthrough video not click-to-play');
for(const expected of ['From recipe to book.','Silent with on-screen captions','type="video/mp4"','Make the Outline','standard credits','href="/storydonkey-recipes/"','href="/storydonkey-recipes/#how-to-import"','https://apps.apple.com/us/app/id6761960007'])if(!player.includes(expected))failures.push('Walkthrough missing '+expected);
if(!landing.includes('href="#recipe-to-book"'))failures.push('Landing missing walkthrough jump link');
const recipeAdvice=outlineGuide.match(/<p class="sd-guide-recipe-links">[\s\S]*?<\/p>/)?.[0]??'';
for(const expected of ['href="/storydonkey-recipes/"','href="/storydonkey/#recipe-to-book"'])if(!recipeAdvice.includes(expected))failures.push('Outline recipe advice missing '+expected);
if (failures.length) {
  console.error(failures.map((failure) => `- ${failure}`).join('\n'));
  process.exit(1);
}
console.log(`Validated ${Object.keys(routes).length} routes, app-ads.txt, deployment markers, static markers, and local links.`);
