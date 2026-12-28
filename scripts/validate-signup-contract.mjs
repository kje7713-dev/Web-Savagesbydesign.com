import { readFile } from 'node:fs/promises';

// Keep the existing npm validation entry point. The public beta form has
// been retired in favor of direct App Store downloads.
const appStoreURL = 'https://apps.apple.com/us/app/id6761960007';
const landing = await readFile('site-src/pages/storydonkey.html', 'utf8');
const support = await readFile('site-src/pages/storydonkey-support.html', 'utf8');
const builtLanding = await readFile('dist/storydonkey/index.html', 'utf8');
const builtSupport = await readFile('dist/storydonkey-support/index.html', 'utf8');
const failures = [];
for (const [name, html, minimumLinks] of [
  ['landing source', landing, 2], ['support source', support, 1],
  ['built landing', builtLanding, 2], ['built support', builtSupport, 1],
]) {
  const links = html.split('href="' + appStoreURL + '"').length - 1;
  if (links < minimumLinks) failures.push(name + ': missing direct App Store link');
  for (const marker of ['Join the beta', 'COMING TO IOS', 'EARLY ACCESS', 'data-signup-backend=', 'storydonkey-beta-signup.js', '/wp-admin/', 'admin-post.php', 'wp_nonce', 'sbd_beta_token']) {
    if (html.includes(marker)) failures.push(name + ': obsolete marker ' + marker);
  }
}
for (const marker of ['10 introductory credits', 'Purchased credits do not expire', 'no subscription', 'EPUB', 'id="download"', 'id="beta"']) {
  if (!builtLanding.includes(marker)) failures.push('built landing missing: ' + marker);
}
if (!builtSupport.includes('/storydonkey/#download')) failures.push('built support missing download section link');
const signupURL = 'https://preview.mailerlite.io/forms/2889899/208059738662897569/share';
const builtPrivacy = await readFile('dist/storydonkey-privacy/index.html', 'utf8');
for (const marker of ['href="' + signupURL + '"', 'FREE STORY RECIPE STARTER KIT', 'three-page fillable', 'Get the free recipe kit', 'confirm your email address', 'Creating an app account does not subscribe you', 'href="/storydonkey-privacy/"']) {
  if (!builtLanding.includes(marker)) failures.push('built landing missing opt-in marker: ' + marker);
}
for (const marker of ['MailerLite', 'do not automatically subscribe you', 'unsubscribe link in each email']) {
  if (!builtPrivacy.includes(marker)) failures.push('built privacy missing signup disclosure: ' + marker);
}
const pdf = await readFile('dist/assets/storydonkey-story-starter.pdf');
if (pdf.subarray(0, 5).toString() !== '%PDF-') failures.push('missing or invalid recipe kit PDF');
if (failures.length) {
  console.error(failures.map(failure => '- ' + failure).join('\n'));
  process.exit(1);
}
console.log('Validated StoryDonkey direct-download launch and voluntary newsletter signup.');
