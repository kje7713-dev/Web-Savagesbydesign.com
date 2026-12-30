import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(repoRoot, 'dist');
const sourcePages = path.join(repoRoot, 'site-src', 'pages');
const partials = path.join(repoRoot, 'site-src', 'partials');

const routes = {
  'index': { title: 'Savage by Design', bodyClass: '' },
  'app': { title: 'Savage by Design App', bodyClass: '' },
  'offerings': { title: 'Savage by Design — Offerings', bodyClass: '' },
  'guides': { title: 'Savage by Design — Guides', bodyClass: '' },
  'reviews': { title: 'Savage by Design — Reviews', bodyClass: '' },
  'deals': { title: 'Savage by Design — Deals', bodyClass: '' },
  'contact': { title: 'Savage by Design — Contact', bodyClass: '' },
  'privacy': { title: 'Savage by Design — Privacy Policy', bodyClass: '' },
  'terms': { title: 'Savage by Design — Terms of Service', bodyClass: '' },
  'user-guide': { title: 'Savage by Design — User Guide', bodyClass: '' },
  'pizza-chicken-pop-support': { title: 'Pizza Chicken Pop — Support', bodyClass: '' },
  'storydonkey': {
    title: 'StoryDonkey — Savage by Design',
    bodyClass: 'storydonkey-template',
    seoDescription: 'Write fiction on iPhone and iPad with StoryDonkey. Build a story recipe, outline and draft chapters with AI, read, listen and export EPUB. Free to start.',
    ogDescription: 'An AI-assisted fiction workspace that carries structure, context, and continuity from idea to finished story.',
    ogImage: 'https://savagesbydesign.com/assets/storydonkey-hero.jpg',
  },
  'storydonkey-read-and-listen': { title: 'Read and Listen to Shared Fiction | StoryDonkey', bodyClass: 'storydonkey-template storydonkey-guide-template', seoDescription: 'Read community-shared fiction on iPhone and iPad with StoryDonkey. Explore shared stories and listen to supported EPUBs with in-app narration. No subscription.', ogDescription: 'Discover shared fiction, read on iPhone and iPad, or listen to supported EPUBs with in-app narration. No subscription.', ogImage: 'https://savagesbydesign.com/assets/storydonkey-hero.jpg' },
  'ai-novel-writer-iphone': { title: "AI Novel Writer for iPhone and iPad | StoryDonkey", bodyClass: 'storydonkey-template storydonkey-guide-template', seoDescription: "Write fiction on iPhone or iPad with StoryDonkey. Build your characters, world and novel outline, draft chapters with AI, read and export EPUB.", ogDescription: "Write fiction on iPhone or iPad with StoryDonkey. Build your characters, world and novel outline, draft chapters with AI, read and export EPUB.", ogImage: 'https://savagesbydesign.com/assets/storydonkey-hero.jpg' },
  'how-to-outline-a-novel-with-ai': { title: "How to Outline a Novel with AI | StoryDonkey", bodyClass: 'storydonkey-template storydonkey-guide-template', seoDescription: "Learn a practical AI novel outlining workflow: define a recipe, build the world, connect character decisions and plot events, then turn your plan into chapters.", ogDescription: "Learn a practical AI novel outlining workflow: define a recipe, build the world, connect character decisions and plot events, then turn your plan into chapters.", ogImage: 'https://savagesbydesign.com/assets/storydonkey-hero.jpg' },
  'turn-story-into-an-audiobook': { title: "Turn Your Story into an Audiobook-Style Reading | StoryDonkey", bodyClass: 'storydonkey-template storydonkey-guide-template', seoDescription: "Learn how to listen to your own fiction with StoryDonkey\u2019s in-app AI narration on iPhone or iPad, and separately export your written book as an EPUB.", ogDescription: "Learn how to listen to your own fiction with StoryDonkey\u2019s in-app AI narration on iPhone or iPad, and separately export your written book as an EPUB.", ogImage: 'https://savagesbydesign.com/assets/storydonkey-hero.jpg' },
  'storydonkey-recipes': { title: 'Free Story Recipe Gallery | StoryDonkey', bodyClass: 'storydonkey-template storydonkey-guide-template', seoDescription: 'How to Import a Story Recipe: watch the 38-second tutorial, then copy one of six free classic plot archetypes into StoryDonkey for iPhone and iPad.', ogDescription: 'How to Import a Story Recipe: follow the 38-second tutorial and import six free editable classic plot archetypes.', ogImage: 'https://savagesbydesign.com/assets/storydonkey-hero.jpg' },
  'storydonkey-privacy': { title: 'StoryDonkey Privacy Policy', bodyClass: '' },
  'storydonkey-terms': { title: 'StoryDonkey Terms of Use', bodyClass: '' },
  'storydonkey-support': { title: 'StoryDonkey Support', bodyClass: '' },
};

const deploymentSha = process.env.SBD_DEPLOYMENT_SHA || process.env.GITHUB_SHA || 'local';
const year = new Date().getUTCFullYear();

await rm(distDir, { recursive: true, force: true });
await mkdir(distDir, { recursive: true });
await cp(path.join(repoRoot, 'sbd-brutalist', 'assets'), path.join(distDir, 'assets'), { recursive: true });
for (const documentationFile of ['README-VIDEO.md', 'VIDEO-INSTRUCTIONS.md']) {
  await rm(path.join(distDir, 'assets', 'img', documentationFile), { force: true });
}
await mkdir(path.join(distDir, 'assets', 'template-parts'), { recursive: true });
await cp(
  path.join(repoRoot, 'sbd-brutalist', 'template-parts', 'icon_ios-marketing_1024x1024_1x.png'),
  path.join(distDir, 'assets', 'template-parts', 'icon_ios-marketing_1024x1024_1x.png'),
);
// Fingerprinted asset filenames are safe with Hostinger's seven-day CSS cache.
// Keep the legacy path styled for already cached older HTML. New pages never use it.
const sharedCSS = await readFile(path.join(repoRoot, 'sbd-brutalist', 'style.css'));
const recipeCSS = await readFile(path.join(repoRoot, 'site-src', 'styles', 'storydonkey-recipes.css'));
const fingerprint = bytes => createHash('sha256').update(bytes).digest('hex').slice(0,16);
const styleName = 'style.' + fingerprint(sharedCSS) + '.css';
const recipeStyleName = 'recipe-gallery.' + fingerprint(recipeCSS) + '.css';
await writeFile(path.join(distDir, 'assets', styleName), sharedCSS);
await writeFile(path.join(distDir, 'assets', recipeStyleName), recipeCSS);
await writeFile(path.join(distDir, 'assets', 'style.css'), Buffer.concat([sharedCSS, Buffer.from('\n'), recipeCSS]));
await cp(path.join(repoRoot, 'public-root', 'app-ads.txt'), path.join(distDir, 'app-ads.txt'));
// Explicit static root discovery files; keep them outside legacy FTP public-root.
for (const filename of ['robots.txt', 'ca3a416aef600dd60e4ef6665b9a2dfa.txt']) {
  await cp(path.join(repoRoot, 'site-src', filename), path.join(distDir, filename));
}
await cp(path.join(repoRoot, 'site-src', '.htaccess'), path.join(distDir, '.htaccess'));

const header = await readFile(path.join(partials, 'header.html'), 'utf8');
const footer = await readFile(path.join(partials, 'footer.html'), 'utf8');

for (const [route, metadata] of Object.entries(routes)) {
  const body = await readFile(path.join(sourcePages, `${route}.html`), 'utf8');
  const html = `${header}\n${body}\n${footer}`
    .replaceAll('{{DEPLOYMENT_SHA}}', deploymentSha)
    .replaceAll('{{YEAR}}', String(year))
    .replaceAll('{{TITLE}}', metadata.title)
    .replaceAll('{{SEO_TAGS}}', () => metadata.seoDescription
      ? `<meta name="description" content="${metadata.seoDescription.replaceAll('&', '&amp;').replaceAll('"', '&quot;')}">
  <link rel="canonical" href="https://savagesbydesign.com/${route}/">`
      : '')
    .replaceAll('{{OG_TITLE}}', metadata.ogTitle || metadata.title)
    .replaceAll('{{OG_DESCRIPTION}}', metadata.ogDescription || metadata.title)
    .replaceAll('{{OG_URL}}', `https://savagesbydesign.com/${route === 'index' ? '' : `${route}/`}`)
    .replaceAll('{{OG_IMAGE}}', metadata.ogImage || 'https://savagesbydesign.com/assets/template-parts/icon_ios-marketing_1024x1024_1x.png')
    .replaceAll('{{BODY_CLASS}}', metadata.bodyClass)
    .replaceAll('{{STYLE_URL}}', '/assets/' + styleName)
    .replaceAll('{{PAGE_STYLES}}', route === 'storydonkey-recipes'
      ? '<link rel="stylesheet" href="/assets/' + recipeStyleName + '">'
      : '');
  const destination = route === 'index' ? distDir : path.join(distDir, route);
  await mkdir(destination, { recursive: true });
  await writeFile(path.join(destination, 'index.html'), html);
}

const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...Object.keys(routes).map(route => `  <url><loc>https://savagesbydesign.com/${route === 'index' ? '' : `${route}/`}</loc></url>`),
  '</urlset>',
].join('\n') + '\n';
await writeFile(path.join(distDir, 'sitemap.xml'), sitemap);

console.log(`Built ${Object.keys(routes).length} routes into ${path.relative(repoRoot, distDir)}/ (deployment ${deploymentSha}).`);
