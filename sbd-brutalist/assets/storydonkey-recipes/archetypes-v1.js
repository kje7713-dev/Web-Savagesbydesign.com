// StoryDonkey's released v1 import preserves UUIDs in regular imports.
// Templates use symbolic IDs only; every copy generates fresh UUIDs and repairs references.
const entityGroups = ['characters','storySparks','aftertastes','relationships','themeQuestions','motifs'];
const referenceArrays = {selectedCharacterIDs:'characters',selectedRelationshipIDs:'relationships',selectedThemeQuestionIDs:'themeQuestions',selectedMotifIDs:'motifs'};
const referenceSingles = {selectedStorySparkID:'storySparks',selectedAftertasteID:'aftertastes'};
export function makeRecipe(template, uuid = () => crypto.randomUUID()) {
  const result=JSON.parse(JSON.stringify(template));
  if(result.schema!=='cathedralos.project_schema'||result.version!==1||result.storyArcs.length!==1||result.outlines.length||result.promptPacks.length!==1) throw Error('Invalid starter recipe');
  const seen = new Set();
  const maps={};
  function ref(group,id) {
    const next=maps[group].get(id);
    if(!next) throw Error('Unresolved template reference');
    return next;
  }
  for(const group of entityGroups) {
    maps[group]=new Map();
    for(const item of result[group]) {
      if(typeof item.id!=='string'||!item.id||maps[group].has(item.id)) throw Error('Duplicate or missing template ID');
      const fresh=uuid();
      if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(fresh)||seen.has(fresh)) throw Error('Invalid fresh ID');
      seen.add(fresh);
      maps[group].set(item.id,fresh); item.id=fresh;
    }
  }
  for(const r of result.relationships) {
    r.sourceCharacterID=ref('characters',r.sourceCharacterID);
    r.targetCharacterID=ref('characters',r.targetCharacterID);
  }
  delete result.project.id; delete result.project.lineageID;
  if(result.setting) {delete result.setting.id;delete result.setting.lineageID;}
  for(const p of result.promptPacks) {
    delete p.id; delete p.lineageID;
    p.localProjectID=uuid();
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(p.localProjectID)||seen.has(p.localProjectID)) throw Error('Invalid fresh local reference');
    seen.add(p.localProjectID);
    for(const [key,group] of Object.entries(referenceArrays)) p[key]=p[key].map(id=>ref(group,id));
    for(const [key,group] of Object.entries(referenceSingles)) p[key]=ref(group,p[key]);
  }
  // Arc and beat IDs belong to this particular import; catalog template IDs are shared.
  const arc=result.storyArcs[0];
  const freshID=()=>{const id=uuid();if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)||seen.has(id))throw Error('Invalid fresh arc ID');seen.add(id);return id;};
  arc.id=freshID();arc.localProjectID=freshID();delete arc.lineageID;
  for(const beat of arc.beats)beat.id=freshID();
  // ASCII-only JSON text: escape every UTF-16 code unit outside ASCII.
  return JSON.stringify(result,null,2).replace(/[^\x00-\x7f]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
}
const keys=["quest", "homecoming", "forbidden-love", "revenge", "investigation", "rise-fall"];
async function setup() {
  const gallery=document.querySelector('[data-recipe-gallery]');
  if(!gallery) return;
  const status=gallery.querySelector('[data-recipe-status]');
  const fallback=gallery.querySelector('[data-recipe-fallback]');
  const textarea=fallback.querySelector('textarea');
  const buttons=[...gallery.querySelectorAll('[data-copy-recipe]')];
  const templates=new Map();
  const showFallback=(value)=>{
    textarea.value=value; fallback.hidden=false;
    status.textContent='Clipboard unavailable. Select and copy the JSON below, then paste it into StoryDonkey.';
    textarea.focus(); textarea.select(); textarea.setSelectionRange(0,textarea.value.length);
  };
  fallback.querySelector('button').addEventListener('click',()=>{textarea.focus();textarea.select();textarea.setSelectionRange(0,textarea.value.length);});
  for(const button of buttons) {
    button.addEventListener('click',async()=>{
      let value;
      try {value=makeRecipe(templates.get(button.dataset.copyRecipe));}
      catch {status.textContent='Could not create a safe fresh copy. Reload this page over HTTPS and try again.';return;}
      for(const other of buttons) other.textContent='Copy recipe JSON';
      fallback.hidden=true;
      textarea.value='';
      try {
        if(!navigator.clipboard?.writeText) throw Error('Clipboard unavailable');
        await navigator.clipboard.writeText(value);
        button.textContent='Copied! Paste in StoryDonkey';
        status.textContent='Recipe copied! Open StoryDonkey > My Stories > ellipsis > Import Project, paste, Validate and Import Project.';
      } catch {button.textContent='Select and copy JSON below';showFallback(value);}
    });
  }
  try {
    await Promise.all(keys.map(async key=>{
      const response=await fetch('/assets/storydonkey-recipes/'+key+'.json');
      if(!response.ok)throw Error('Recipe unavailable');
      templates.set(key,await response.json());
    }));
    for(const b of buttons) b.disabled=false;
    status.textContent='Choose a recipe to copy its import-ready JSON.';
  } catch {status.textContent='Recipes could not load. Refresh the page to try again.';}
}
if(typeof document!=='undefined') setup();
