import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { makeRecipe } from '../sbd-brutalist/assets/storydonkey-recipes/gallery.js';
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
    assert(type==='String'?typeof value==='string':type==='[String]'?Array.isArray(value)&&value.every(x=>typeof x==='string'):type==='Bool'?typeof value==='boolean':type==='[String:String]'?value&&typeof value==='object'&&!Array.isArray(value)&&Object.values(value).every(v=>typeof v==='string'):false,name+'.'+k+' invalid type '+type);
  }
}
const groups={characters:'CharacterPayload',storySparks:'StorySparkPayload',aftertastes:'AftertastePayload',relationships:'RelationshipPayload',themeQuestions:'ThemeQuestionPayload',motifs:'MotifPayload'};
const refArrays={selectedCharacterIDs:'characters',selectedRelationshipIDs:'relationships',selectedThemeQuestionIDs:'themeQuestions',selectedMotifIDs:'motifs'};
const refSingles={selectedStorySparkID:'storySparks',selectedAftertasteID:'aftertastes'};
const allIDs=new Set();
function validate(raw){
 assert(!/[^\x00-\x7f]/.test(raw),'not ASCII JSON');
 const p=JSON.parse(raw);
 assert.deepEqual(Object.keys(p).sort(),['schema','version','project','setting','characters','storySparks','aftertastes','relationships','themeQuestions','motifs','storyArcs','outlines','promptPacks'].sort());
 assert.equal(p.schema,'cathedralos.project_schema');assert.equal(p.version,1);
 validateShape('ProjectPayload',p.project);validateShape('SettingPayload',p.setting);
 assert(p.project.name.trim()&&!/^\(fill:/i.test(p.project.name)&&p.project.summary.trim());
 assert(!('id'in p.project)&&!('lineageID'in p.project)&&!('id'in p.setting));
 assert(['basic','advanced','literary'].includes(p.setting.fieldLevel));
 assert.deepEqual(p.storyArcs,[]);assert.deepEqual(p.outlines,[]);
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
 assert(!allIDs.has(pack.localProjectID));allIDs.add(pack.localProjectID);
 for(const [key,group]of Object.entries(refArrays))assert.deepEqual(new Set(pack[key]),ids[group]);
 for(const [key,group]of Object.entries(refSingles))assert(ids[group].has(pack[key]));
 return p;
}
for(const key of ['forecast','winter','receipts']){
 const original=await readFile(new URL('../sbd-brutalist/assets/storydonkey-recipes/'+key+'.json',import.meta.url),'utf8');
 const template=JSON.parse(original);
 const a=validate(makeRecipe(template,randomUUID));const b=validate(makeRecipe(template,randomUUID));
 assert.equal(JSON.stringify(template),JSON.stringify(JSON.parse(original)),'mutated template');
 assert.equal(a.project.name,b.project.name);
 const bad=structuredClone(template);bad.relationships[0].sourceCharacterID='unknown';assert.throws(()=>makeRecipe(bad,randomUUID),/Unresolved/);
 console.log(a.project.name+': two full independent payloads, zero mirrored released validator warnings');
}
console.log('All six copies decoded against the released field contract; UUIDs are nonoverlapping and all selections resolve. Native Swift decoder not executed in this environment.');
