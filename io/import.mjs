import {LIMIT,TABLES,SHEETS,SINGLE,insist,utf8,checkDatasetLimits,ImportError} from './contracts.mjs';
import {unwrapJSON} from './json.mjs';
import {decodeFlat,decodeEntities} from './csv.mjs';
import {decodeXlsx,validateProjection} from './xlsx.mjs';
import {prepareDataset} from '../src/index.mjs';
import {sha} from '../ai/evidence.mjs';
const KEY_FIELDS={sources:['source_id'],goals:['goal_code'],editions:['edition_id'],classes:['class_id'],students:['student_id'],forms:['form_id'],items:['item_id'],item_results:['student_id','item_id'],diagnoses:['student_id','goal_code'],teaching_hours:['class_id','goal_code'],review_plan:['class_id','goal_code']};
const tick=()=>globalThis.performance.now();
export function summarizeError(e,ctx={}){
 const path=e.path??'',match=/^\$\.([a-z_]+)(.*)$/.exec(path);let loc={file:ctx.file,...(e.location??{})};
 if(!e.location&&match&&TABLES.includes(match[1])){const [,k,rest]=match;let idx,tail=rest;
  if(rest.startsWith('[')){let quote=false,escape=false,end=-1;for(let i=1;i<rest.length;i++){const ch=rest[i];if(escape){escape=false;continue;}if(quote&&ch==='\\'){escape=true;continue;}if(ch==='"'){quote=!quote;continue;}if(ch===']'&&!quote){end=i;break;}}
   if(end>0){const ids=rest.slice(1,end);tail=rest.slice(end+1);if(/^\d+$/.test(ids))idx=Number(ids);else{try{const values=JSON.parse('['+ids+']'),fields=KEY_FIELDS[k]??[];const rs=ctx.dataset?.[k];if(Array.isArray(rs)){const candidates=rs.map((r,i)=>fields.slice(0,values.length).every((f,j)=>r[f]===values[j])?i:-1).filter(i=>i>=0);idx=/duplicate/i.test(e.reason??'')?candidates.at(-1):candidates[0];}}catch{/* path still displayed */}}}}
  if(SINGLE.has(k))idx=0;
  loc={file:ctx.format==='entities'?k+'.csv':ctx.file,sheet:ctx.format==='xlsx'?SHEETS[k]:k,row:idx===undefined?undefined:ctx.locations?.[k]?.[idx]??(ctx.format==='json'?undefined:idx+2),field:tail?.replace(/^\./,'')||k};
 }
 const reason=e.reason??e.message??'Неизвестная ошибка';
 const trans=[[/duplicate/i,'Дублирующаяся запись.'],[/unknown referenced/i,'Ссылка на отсутствующий идентификатор.'],[/required field/i,'Отсутствует обязательное поле.'],[/aggregate|rubric|score|max/i,'Несогласованные диагностические баллы или ограничения.'],[/expected|not in allowed|minimum|maximum|pattern/i,'Некорректное значение или тип.']];
 return {...loc,path,code:e.code??'IMPORT_ERROR',reason:trans.find(([r])=>r.test(reason))?.[1]??String(reason).slice(0,500),detail:String(reason).slice(0,1000),fix:'Проверьте указанное поле по словарю и шаблону. Исправьте файл и загрузите повторно.'};
}
export function checkFiles(files){
 insist(Array.isArray(files)&&files.length>0&&files.length<=LIMIT.files,'Выберите один файл либо комплект до 14 файлов.');
 let total=0;for(const f of files){const size=f.bytes?.byteLength??f.size;insist(Number.isSafeInteger(size)&&size>0&&size<=LIMIT.file,'Файл пуст или превышает 20 МиБ.',{file:f.name});total+=size;}
 insist(total<=LIMIT.total,'Общий объём файлов превышает 32 МиБ.');
}
export async function inspectFiles(files,delimiter=','){
 let context={file:files?.[0]?.name};const start=tick();
 try{
  checkFiles(files);
  const one=files.length===1,first=files[0],extension=first.name.split('.').at(-1).toLowerCase();let parsed,format;
  if(one&&extension==='xlsx'){
   insist(first.bytes[0]===0x50&&first.bytes[1]===0x4b,'Содержимое не соответствует XLSX.',{file:first.name});format='xlsx';parsed=await decodeXlsx(first.bytes,first.name);
  }else if(one&&extension==='json'){format='json';parsed=unwrapJSON(utf8(first.bytes,{file:first.name}),{file:first.name});}
  else if(one&&extension==='csv'){format='flat';const limited=decodeFlat(utf8(first.bytes,{file:first.name}),delimiter,first.name);return {...limited,status:'limited',format,file:first.name,timing:{parse_ms:tick()-start}};}
  else if(!one&&files.every(f=>f.name.endsWith('.csv')||f.name==='provenance.json')){format='entities';parsed=decodeEntities(files.map(f=>({name:f.name,text:utf8(f.bytes,{file:f.name})})),delimiter);}
  else throw new ImportError('Поддерживаются JSON, XLSX, один диагностический CSV или полный комплект CSV.',{file:first.name});
  context={...context,format,dataset:parsed.dataset,locations:parsed.locations};const parsedAt=tick();
  checkDatasetLimits(parsed.dataset);const d=parsed.dataset;
  const prior=parsed.provenance,original=await sha(d);
  // First verify original model; no invalid source_kind overwritten.
  const engine=prepareDataset(d);validateProjection(d,parsed.projection,first.name);const validated=tick();
  const a=engine.analyze(),warnings=[];
  for(const [code,q] of Object.entries(a.overall.goal_quality))for(const w of q.warnings??[])warnings.push({goal:code,reason:w});
  const editions=[...new Set(d.classes.map(c=>c.edition_id))];let comparison='insufficient_editions',planning='empty_scope',comparisonDetail=null,planningDetail=null;
  if(editions.length>=2){try{const c=engine.prepareComparison({edition_a:editions[0],edition_b:editions[1]}).compare();comparison=c.status;comparisonDetail={pair_count:c.pair_count,excluded:c.excluded_classes.length,unmatched:c.unmatched_details.length};}catch(e){comparison=e.code??'unavailable';}}
  if(d.classes.length){try{const p=engine.preparePlanning({class_ids:d.classes.map(c=>c.class_id),mode:d.classes.length===1?'class':'template'}).recommend();planning=p.status;planningDetail={stop_reason:p.stop_reason??p.reason??null,moves:p.moves?.length??0};warnings.push(...(p.status==='ok'?[]:[{reason:p.reason??p.status}]));}catch(e){planning=e.code??'unavailable';}}
  const provenance={declared_source_kind:prior.declared_source_kind,original_fingerprint:prior.original_fingerprint??original,trustedDemo:false};
  const active={...d,metadata:{...d.metadata,source_kind:'imported'}};
  const fingerprint=await sha(active);
  return {status:'ready',kind:'full',format,file:first.name,dataset:active,provenance,fingerprint,counts:Object.fromEntries(TABLES.filter(k=>!SINGLE.has(k)).map(k=>[k,d[k].length])),preview:{title:d.metadata.title,classes:d.classes.slice(0,10),goals:d.goals.slice(0,5),diagnoses:d.diagnoses.slice(0,10),analysis_status:a.status,comparison_status:comparison,planning_status:planning,comparison_detail:comparisonDetail,planning_detail:planningDetail,warnings},timing:{parse_ms:parsedAt-start,validation_ms:validated-parsedAt,preview_ms:tick()-validated,total_ms:tick()-start}};
 }catch(e){return {status:'error',error:summarizeError(e,context)};}
}
