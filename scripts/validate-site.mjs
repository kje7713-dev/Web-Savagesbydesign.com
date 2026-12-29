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
if (failures.length) {
  console.error(failures.map((failure) => `- ${failure}`).join('\n'));
  process.exit(1);
}
console.log(`Validated ${Object.keys(routes).length} routes, app-ads.txt, deployment markers, static markers, and local links.`);
