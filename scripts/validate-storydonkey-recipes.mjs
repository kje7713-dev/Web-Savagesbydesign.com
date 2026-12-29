import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { makeRecipe } from '../sbd-brutalist/assets/storydonkey-recipes/archetypes-v1.js';
// Field types transcribed from released ProjectImportExportPayload.swift at 07b205778ae806ec8976b8edfd8afa397d0a675f.
const contract={
  "ProjectPayload": {
    "id": "String?",
    "lineageID": "String?",
    "name": "String",
    "summary": "String",
    "notes": "String",
    "tags": "[String]",
    "readingLevel": "String",
    "contentRating": "String",
    "intimacyRating": "String",
    "audienceNotes": "String"
  },
  "SettingPayload": {
    "id": "String?",
    "summary": "String",
    "domains": "[String]",
    "constraints": "[String]",
    "themes": "[String]",
    "season": "String",
    "worldRules": "[String]",
    "historicalPressure": "String",
    "politicalForces": "String",
    "socialOrder": "String",
    "environmentalPressure": "String",
    "technologyLevel": "String",
    "mythicFrame": "String",
    "instructionBias": "String",
    "religiousPressure": "String",
    "economicPressure": "String",
    "taboos": "[String]",
    "institutions": "[String]",
    "dominantValues": "[String]",
    "hiddenTruths": "[String]",
    "fieldLevel": "String",
    "enabledFieldGroups": "[String]"
  },
  "CharacterPayload": {
    "id": "String",
    "name": "String",
    "roles": "[String]",
    "goals": "[String]",
    "preferences": "[String]",
    "resources": "[String]",
    "failurePatterns": "[String]",
    "fears": "[String]",
    "flaws": "[String]",
    "secrets": "[String]",
    "wounds": "[String]",
    "contradictions": "[String]",
    "needs": "[String]",
    "obsessions": "[String]",
    "attachments": "[String]",
    "notes": "String",
    "instructionBias": "String",
    "selfDeceptions": "[String]",
    "identityConflicts": "[String]",
    "moralLines": "[String]",
    "breakingPoints": "[String]",
    "virtues": "[String]",
    "publicMask": "String",
    "privateLogic": "String",
    "speechStyle": "String",
    "arcStart": "String",
    "arcEnd": "String",
    "coreLie": "String",
    "coreTruth": "String",
    "reputation": "String",
    "status": "String",
    "fieldLevel": "String",
    "enabledFieldGroups": "[String]"
  },
  "StorySparkPayload": {
    "id": "String",
    "title": "String",
    "situation": "String",
    "stakes": "String",
    "twist": "String",
    "urgency": "String",
    "threat": "String",
    "opportunity": "String",
    "complication": "String",
    "clock": "String",
    "triggerEvent": "String",
    "initialImbalance": "String",
    "falseResolution": "String",
    "reversalPotential": "String",
    "fieldLevel": "String",
    "enabledFieldGroups": "[String]"
  },
  "AftertastePayload": {
    "id": "String",
    "label": "String",
    "note": "String",
    "emotionalResidue": "String",
    "endingTexture": "String",
    "desiredAmbiguityLevel": "String",
    "readerQuestionLeftOpen": "String",
    "lastImageFeeling": "String",
    "fieldLevel": "String",
    "enabledFieldGroups": "[String]",
    "readerReaction": "String?",
    "emotionalProfile": "[String]?",
    "endingCharacteristics": "[String]?",
    "avoid": "[String]?"
  },
  "RelationshipPayload": {
    "id": "String",
    "name": "String",
    "sourceCharacterID": "String",
    "targetCharacterID": "String",
    "relationshipType": "String",
    "tension": "String",
    "loyalty": "String",
    "fear": "String",
    "desire": "String",
    "dependency": "String",
    "history": "String",
    "powerBalance": "String",
    "resentment": "String",
    "misunderstanding": "String",
    "unspokenTruth": "String",
    "whatEachWantsFromTheOther": "String",
    "whatWouldBreakIt": "String",
    "whatWouldTransformIt": "String",
    "notes": "String",
    "fieldLevel": "String",
    "enabledFieldGroups": "[String]"
  },
  "ThemeQuestionPayload": {
    "id": "String",
    "question": "String",
    "coreTension": "String",
    "valueConflict": "String",
    "moralFaultLine": "String",
    "endingTruth": "String",
    "notes": "String",
    "fieldLevel": "String",
    "enabledFieldGroups": "[String]"
  },
  "MotifPayload": {
    "id": "String",
    "label": "String",
    "category": "String",
    "meaning": "String",
    "examples": "[String]",
    "notes": "String",
    "fieldLevel": "String",
    "enabledFieldGroups": "[String]"
  },
  "StoryArcPayload": {
    "id": "String?", "localProjectID": "String", "lineageID": "String?", "templateID": "String?", "customizationsData": "String?", "beats": "[Beat]"
  },
  "StoryArcBeatPayload": {
    "id": "String?", "position": "Int", "role": "String", "label": "String", "details": "String"
  },
  "PromptPackPayload": {
    "id": "String?",
    "localProjectID": "String",
    "lineageID": "String?",
    "name": "String",
    "selectedCharacterIDs": "[String]",
    "selectedStorySparkID": "String?",
    "selectedAftertasteID": "String?",
    "notes": "String?",
    "instructionBias": "String?",
    "storyNonNegotiables": "[String]?",
    "creativeDirection": "[String:String]?",
    "includeProjectSetting": "Bool",
    "selectedRelationshipIDs": "[String]",
    "selectedThemeQuestionIDs": "[String]",
    "selectedMotifIDs": "[String]"
  }
};
function validateShape(name,obj){
  const fields=contract[name];
  assert(Object.keys(obj).every(k=>k in fields),'unexpected '+name+' field');
  for(const [k,raw] of Object.entries(fields)){
    const type=raw.replace(/\?$/,'');
    if(!(k in obj)&&raw.endsWith('?'))continue;
    const value=obj[k];
    assert(type==='String'?typeof value==='string':type==='[String]'?Array.isArray(value)&&value.every(x=>typeof x==='string'):type==='Bool'?typeof value==='boolean':type==='Int'?Number.isInteger(value):type==='[Beat]'?Array.isArray(value):type==='[String:String]'?value&&typeof value==='object'&&!Array.isArray(value)&&Object.values(value).every(v=>typeof v==='string'):false,name+'.'+k+' invalid type '+type);
  }
}
const groups={characters:'CharacterPayload',storySparks:'StorySparkPayload',aftertastes:'AftertastePayload',relationships:'RelationshipPayload',themeQuestions:'ThemeQuestionPayload',motifs:'MotifPayload'};
const refArrays={selectedCharacterIDs:'characters',selectedRelationshipIDs:'relationships',selectedThemeQuestionIDs:'themeQuestions',selectedMotifIDs:'motifs'};
const refSingles={selectedStorySparkID:'storySparks',selectedAftertasteID:'aftertastes'};
const allIDs=new Set();
const v4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function fresh(id){assert(v4.test(id),'not fresh UUID');assert(!allIDs.has(id),'duplicate across copies');allIDs.add(id);}
const roles = {
  '001':['setup','inciting_incident','first_plot_point','rising_action','midpoint','crisis','climax','resolution'],
  '002':['ordinary_world','call_to_adventure','refusal_of_call','meeting_mentor','crossing_threshold','tests_allies_enemies','approach_inmost_cave','ordeal','reward','road_back','resurrection','return_with_elixir'],
  '003':['the_crime','investigation_begins','first_suspect','rising_tension','key_revelation','false_solution','real_clue','confrontation','resolution'],
  '005':['you','need','go','search','find','take','return','change']
};
// Catalog labels paired with the exact released roles above (07b20577).
const labels={
 '001':['Setup','Inciting Incident','First Plot Point','Rising Action','Midpoint','Crisis','Climax','Resolution'],
 '002':['Ordinary World','Call to Adventure','Refusal of the Call','Meeting the Mentor','Crossing the Threshold','Tests, Allies, Enemies','Approach to the Inmost Cave','Ordeal','Reward','The Road Back','Resurrection','Return with the Elixir'],
 '003':['The Crime / Hook','Investigation Begins','First Suspect / Red Herring','Rising Tension','Key Witness / Revelation','False Solution','Real Clue Surfaces','Confrontation','Resolution / Reveal'],
 '005':['You','Need','Go','Search','Find','Take','Return','Change']
};
const shapes={'quest':'002','homecoming':'005','forbidden-love':'001','revenge':'001','investigation':'003','rise-fall':'001'};

function validate(raw,key){
 assert(!/[^\x00-\x7f]/.test(raw),'not ASCII JSON');
 const p=JSON.parse(raw);
 assert.deepEqual(Object.keys(p).sort(),['schema','version','project','setting','characters','storySparks','aftertastes','relationships','themeQuestions','motifs','storyArcs','outlines','promptPacks'].sort());
 assert.equal(p.schema,'cathedralos.project_schema');assert.equal(p.version,1);
 validateShape('ProjectPayload',p.project);validateShape('SettingPayload',p.setting);
 assert(p.project.name.trim()&&!/^\(fill:/i.test(p.project.name)&&p.project.summary.trim());
 assert(!('id'in p.project)&&!('lineageID'in p.project)&&!('id'in p.setting));
 assert(['basic','advanced','literary'].includes(p.setting.fieldLevel));
 assert.deepEqual(p.outlines,[]);
 assert.equal(p.storyArcs.length,1);
 const arc=p.storyArcs[0];validateShape('StoryArcPayload',arc);
 assert(!('lineageID'in arc)&&!('customizationsData'in arc));
 assert.equal(arc.templateID,'A0000001-0000-0000-0000-000000000'+shapes[key]);
 assert.deepEqual(arc.beats.map(b=>b.role),roles[shapes[key]]);
 assert.deepEqual(arc.beats.map(b=>b.label),labels[shapes[key]]);
 fresh(arc.id);fresh(arc.localProjectID);
 for(const [i,b] of arc.beats.entries()){validateShape('StoryArcBeatPayload',b);fresh(b.id);assert.equal(b.position,i);assert(b.label.trim()&&b.details.trim());}
 // Released suggestionsReady: recognized catalog template, one eligible recipe,
 // local outline created by app. User can customize shape or select another recipe.
 assert.equal(p.characters.length,3);assert.equal(p.relationships.length,3);
 assert(p.setting.summary.trim()&&p.setting.worldRules.length>=3);
 assert.equal(p.aftertastes.length,2);assert(p.storySparks[0].stakes.trim());
 assert(p.characters.every(c=>c.goals.length&&c.fears.length&&c.resources.length));
 assert(p.themeQuestions.length>=2&&p.motifs.length>=3);
 const ids={};
 for(const [group,name] of Object.entries(groups)){
   assert(p[group].length>0);ids[group]=new Set();
   for(const obj of p[group]){
     validateShape(name,obj);
     assert(['basic','advanced','literary'].includes(obj.fieldLevel));
     if(group==='characters')assert(obj.name.trim()&&!/^\(fill:/i.test(obj.name));
     assert(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(obj.id));
     assert(!allIDs.has(obj.id),'UUID conflict');allIDs.add(obj.id);ids[group].add(obj.id);
   }
 }
 for(const r of p.relationships)assert(ids.characters.has(r.sourceCharacterID)&&ids.characters.has(r.targetCharacterID));
 assert.equal(p.promptPacks.length,1);
 const pack=p.promptPacks[0];validateShape('PromptPackPayload',pack);assert(!('id'in pack)&&!('lineageID'in pack));
 fresh(pack.localProjectID);assert(pack.includeProjectSetting&&pack.storyNonNegotiables.length>=3&&pack.creativeDirection.genre&&pack.creativeDirection.canonicalFictionalFacts&&pack.instructionBias);
 for(const [key,group]of Object.entries(refArrays))assert.deepEqual(new Set(pack[key]),ids[group]);
 for(const [key,group]of Object.entries(refSingles))assert(ids[group].has(pack[key]));
 return p;
}
const galleryHTML=await readFile(new URL('../dist/storydonkey-recipes/index.html',import.meta.url),'utf8');
assert(galleryHTML.includes('/assets/storydonkey-recipes/archetypes-v1.js'));
const tutorialFiles = [
 ['recipe-import-tutorial.3bdbf24781c0667a.mp4','3bdbf24781c0667ad0c2397e89fa7bfa115eabb175466fc00487194b0ba5617d',4424218],
 ['recipe-import-tutorial-poster.a1f6ca61d7d47e79b.jpg','a1f6ca61d7d47e79b7bbebb3fb9f890e033ab194cab4976299c5a302eeaaf7c4',64734]
];
for(const [filename,sha256,size] of tutorialFiles){
 const asset=await readFile(new URL('../dist/assets/storydonkey-recipes/'+filename,import.meta.url));
 assert.equal(asset.length,size);
 assert.equal(createHash('sha256').update(asset).digest('hex'),sha256);
 assert(galleryHTML.includes('/assets/storydonkey-recipes/'+filename));
}
const video=galleryHTML.match(/<video\b[^>]*>/)?.[0];
assert(video&&/\bcontrols\b/.test(video)&&/\bplaysinline\b/.test(video)&&/preload="none"/.test(video)&&!/\bautoplay\b/.test(video));
for(const text of ['href="#how-to-import"','id="import-title">How to Import a Story Recipe','38-second tutorial','Silent with on-screen captions','type="video/mp4"','Tap Validate','tap Import Project','href="#recipes"','https://apps.apple.com/us/app/id6761960007','standard credits'])assert(galleryHTML.includes(text),'missing tutorial text '+text);
console.log('Exact approved tutorial and poster bytes, native click-to-play markup, and written import steps verified.');

assert.deepEqual([...galleryHTML.matchAll(/data-copy-recipe="([^"]+)"/g)].map(m=>m[1]),Object.keys(shapes));
for(const key of Object.keys(shapes)){
 const original=await readFile(new URL('../sbd-brutalist/assets/storydonkey-recipes/'+key+'.json',import.meta.url),'utf8');
 const template=JSON.parse(original);
 assert.equal(original,await readFile(new URL('../dist/assets/storydonkey-recipes/'+key+'.json',import.meta.url),'utf8'));
 assert(galleryHTML.includes('<h3>'+template.project.name+'</h3>'));
 const a=validate(makeRecipe(template,randomUUID),key);const b=validate(makeRecipe(template,randomUUID),key);
 assert.equal(JSON.stringify(template),JSON.stringify(JSON.parse(original)),'mutated template');
 assert.equal(a.project.name,b.project.name);
 const bad=structuredClone(template);bad.relationships[0].sourceCharacterID='unknown';assert.throws(()=>makeRecipe(bad,randomUUID),/Unresolved/);
 console.log(a.project.name+': two full independent payloads, zero mirrored released validator warnings');
}
console.log('All twelve copies decoded against the released field contract; UUIDs (including Story Shape, beats and local references) are nonoverlapping, all selections resolve, and every recipe has a recognized outline-ready shape with exact ordered catalog roles. Native Swift decoder not executed in this environment.');
