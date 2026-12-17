import * as XLSX from '../vendor/xlsx.mjs';
import {TABLES,FIELDS,TYPES,SINGLE,SHEETS,LIMIT,insist,safeString,ImportError} from './contracts.mjs';
import {parseJSON,readProvenance} from './json.mjs';
import {FLAT,flatten} from './csv.mjs';
import {inspectXlsx} from './zip.mjs';
export const XLSX_PROFILE='xlsx-typed-v2';
const enc=v=>typeof v==='string'?(v===''||/^(?:j:|t:)/.test(v)?'t:'+v:v):v===null||typeof v==='object'||typeof v==='number'&&Math.abs(v)>999999999999999?'j:'+JSON.stringify(v):v;
function dec(v,s,v2,loc){
 if(typeof v==='string'){
  if(v2&&v.startsWith('t:'))return v.slice(2);
  const types=Array.isArray(s.type)?s.type:[s.type],nested=types.includes('array')||types.includes('object')||types.includes('null')||v2&&types.includes('integer');
  if(v.startsWith('j:')&&(nested||!v2&&v==='j:""'))return parseJSON(v.slice(2),loc);
 }
 return v;
}
function readSheet(w,name,fields,file,decode){
 const ws=w.Sheets[name];insist(ws&&ws['!ref'],'Лист отсутствует или не имеет заголовка.',{file,sheet:name});
 let range;try{range=XLSX.utils.decode_range(ws['!ref']);}catch{throw new ImportError('Неверный диапазон листа.',{file,sheet:name});}
 insist(range.s.r===0&&range.s.c===0&&range.e.c<128&&range.e.r<LIMIT.rows,'Недопустимый диапазон листа.',{file,sheet:name});
 for(const key of Object.keys(ws)){if(key.startsWith('!'))continue;const q=XLSX.utils.decode_cell(key);insist(q.r>=0&&q.c>=0&&q.r<=range.e.r&&q.c<=range.e.c,'Ячейка вне заявленного диапазона.',{file,sheet:name,field:key});}
 const cell=(r,c)=>{const loc={file,sheet:name,row:r+1,field:fields[c]??c+1},x=ws[XLSX.utils.encode_cell({r,c})];if(!x||x.t==='z')return undefined;insist(!x.f&&!x.F&&x.t!=='e'&&x.t!=='d'&&!(x.v instanceof Date),'Формулы, ошибки Excel и даты запрещены.',loc);insist(['s','str','n','b'].includes(x.t),'Неподдерживаемый тип ячейки.',loc);if(typeof x.v==='string')safeString(x.v,loc);return x.v;};
 const head=Array.from({length:range.e.c+1},(_,c)=>cell(0,c));insist(head.length===fields.length&&new Set(head).size===head.length&&fields.every(k=>head.includes(k)),'Неверные, лишние, повторяющиеся или отсутствующие заголовки.',{file,sheet:name,row:1,field:'header'});
 const rows=[],lines=[];
 for(let r=1;r<=range.e.r;r++){const vals=head.map((_,c)=>cell(r,c));if(vals.every(v=>v===undefined))continue;
  rows.push(Object.fromEntries(head.map((f,c)=>{const loc={file,sheet:name,row:r+1,field:f};insist(vals[c]!==undefined,'Обязательная ячейка отсутствует. Для пустой строки используйте t:, для null — j:null.',loc);return [f,decode(vals[c],f,loc)];})));lines.push(r+1);
 }
 return {rows,lines};
}
export async function decodeXlsx(bytes,file){
 const security=await inspectXlsx(bytes,file);
 let w;try{w=XLSX.read(bytes,{type:'array',cellDates:true,cellFormula:true,cellHTML:false,cellStyles:false,bookVBA:false,dense:false});}catch(e){throw new ImportError('Не удалось прочитать книгу XLSX: '+String(e.message).slice(0,300),{file});}
 insist(w.SheetNames.length<=LIMIT.sheets&&new Set(w.SheetNames).size===w.SheetNames.length&&w.SheetNames.every(x=>[...Object.values(SHEETS),'Diagnostics','ImportGuide'].includes(x)),'Неожиданный или повторяющийся лист.',{file});
 const guide=w.Sheets.ImportGuide;let v2=false,prov;
 if(guide){const {rows}=readSheet(w,'ImportGuide',['key','value'],file,v=>v);const m=new Map(rows.map(r=>[r.key,r.value]));insist(m.size===rows.length&&m.get('profile')===XLSX_PROFILE,'Неизвестный профиль книги.',{file,sheet:'ImportGuide'});v2=true;if(m.has('provenance'))prov=parseJSON(m.get('provenance'),{file,sheet:'ImportGuide',field:'provenance'});}
 const dataset={},locations={};
 for(const k of TABLES){const {rows,lines}=readSheet(w,SHEETS[k],FIELDS[k],file,(v,f,loc)=>dec(v,TYPES[k][f],v2,loc));insist(!SINGLE.has(k)||rows.length===1,'Ожидается ровно одна строка.',{file,sheet:SHEETS[k]});dataset[k]=SINGLE.has(k)?rows[0]:rows;locations[k]=lines;}
 let projection=null;
 if(w.Sheets.Diagnostics){const {rows}=readSheet(w,'Diagnostics',FLAT,file,(v,f,loc)=>dec(v,['actual_hours','pre_score','post_score','max_score'].includes(f)?{type:'integer'}:{type:'string'},v2,loc));if(rows.length||!v2)projection=rows;}
 else insist(v2,'Отсутствует лист Diagnostics старого профиля.',{file});
 return {dataset,locations,projection,security,provenance:readProvenance(prov,dataset.metadata.source_kind)};
}
export function validateProjection(d,rows,file){if(rows===null||rows===undefined)return;const sort=rs=>rs.map(r=>JSON.stringify(FLAT.map(f=>r[f]))).sort();const a=sort(flatten(d)),b=sort(rows);insist(a.length===b.length&&a.every((v,i)=>v===b[i]),'Лист Diagnostics противоречит Pairs и связанным таблицам. Очистите производный лист (профиль v2) или согласуйте записи.',{file,sheet:'Diagnostics'});}
function add(w,name,fields,rows,{nested=true}={}){
 const aoa=[fields,...rows.map(r=>fields.map(f=>nested?enc(r[f]):r[f]))],ws=XLSX.utils.aoa_to_sheet(aoa);
 ws['!cols']=fields.map(f=>({wch:['parts','attempts','note','comparability_note','label_ru','label_kk','title','value'].includes(f)?46:Math.min(30,Math.max(14,f.length+3))}));
 if(rows.length)ws['!autofilter']={ref:ws['!ref']};
 XLSX.utils.book_append_sheet(w,ws,name);
}
export function encodeXlsx(d,provenance,{template=false}={}){
 const w=XLSX.utils.book_new();
 const guide=[{key:'profile',value:XLSX_PROFILE},{key:'provenance',value:JSON.stringify(readProvenance(provenance,d.metadata.source_kind))},{key:'instructions',value:'Заполняйте все сущности; ID — текст. j:JSON для частей/ответов и null. t: для пустой строки и литералов j:/t:. Не используйте формулы. Diagnostics — производный лист, можно оставить только заголовок.'},{key:'scope',value:'Математика, 5 класс, цели 5.1.2.14–18. Подробности: FIELD-DICTIONARY.md.'}];
 add(w,'ImportGuide',['key','value'],guide,{nested:false});add(w,'Diagnostics',FLAT,template?[]:flatten(d));
 for(const k of TABLES)add(w,SHEETS[k],FIELDS[k],SINGLE.has(k)?[d[k]]:d[k]);
 return new Uint8Array(XLSX.write(w,{bookType:'xlsx',type:'array',compression:true,bookSST:false}));
}
export function workbookFromTables(tables){const w=XLSX.utils.book_new();for(const [name,rows] of Object.entries(tables)){const ws=XLSX.utils.aoa_to_sheet(rows);ws['!cols']=(rows[0]??[]).map(x=>({wch:Math.max(14,Math.min(55,String(x).length+4))}));XLSX.utils.book_append_sheet(w,ws,name);}return new Uint8Array(XLSX.write(w,{bookType:'xlsx',type:'array',compression:true}));}
