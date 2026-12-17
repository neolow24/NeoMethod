import schema from '../src/schema-data.mjs';
export const LIMIT=Object.freeze({file:20*1024*1024,total:32*1024*1024,unpacked:64*1024*1024,part:24*1024*1024,entries:128,sheets:16,rows:100001,cells:600000,entities:100000,field:32767,id:256,depth:32,nodes:2000000,files:14,classes:100,goals:5});
export const TABLES=Object.freeze(Object.keys(schema.properties));
export const SINGLE=new Set(['metadata','settings']);
export const FIELDS=Object.fromEntries(TABLES.map(k=>[k,Object.keys((schema.properties[k].items??schema.properties[k]).properties).sort()]));
export const TYPES=Object.fromEntries(TABLES.map(k=>[k,(schema.properties[k].items??schema.properties[k]).properties]));
export const SHEETS=Object.freeze({metadata:'Metadata',settings:'Settings',sources:'Sources',goals:'Goals',editions:'Editions',classes:'Classes',students:'Students',forms:'Forms',items:'Items',item_results:'ItemResults',diagnoses:'Pairs',teaching_hours:'TeachingHours',review_plan:'ReviewPlan'});
export class ImportError extends Error{
 constructor(reason,location={}){super(reason);this.name='ImportError';this.location=location;}
}
export const insist=(ok,reason,location)=>{if(!ok)throw new ImportError(reason,location);};
export function safeString(s,loc={}){insist(typeof s==='string'&&s.length<=LIMIT.field,'Слишком длинное текстовое поле.',loc);insist(!/[\uD800-\uDFFF]/u.test(s)&&!/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/u.test(s),'Некорректная Unicode-строка или управляющий символ.',loc);return s;}
export function utf8(bytes,loc={}){try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{throw new ImportError('Файл должен быть корректным UTF-8.',loc);}}
export function checkTree(value,loc={}){
 let n=0;
 const visit=(v,d)=>{insist(++n<=LIMIT.nodes&&d<=LIMIT.depth,'Слишком сложная структура данных.',loc);if(typeof v==='string')safeString(v,loc);else if(typeof v==='number')insist(Number.isSafeInteger(v),'Требуется безопасное целое число.',loc);else if(v!==null&&typeof v==='object'){if(Array.isArray(v)){insist(v.length<=LIMIT.entities,'Слишком много записей.',loc);for(const x of v)visit(x,d+1);}else for(const k of Object.keys(v)){safeString(k,loc);visit(v[k],d+1);}}};
 visit(value,0);return value;
}
export function checkDatasetLimits(d){checkTree(d);if(!d||typeof d!=='object')return;let total=0;for(const k of TABLES)if(Array.isArray(d[k]))total+=d[k].length;insist(total<=LIMIT.entities,'Слишком много сущностей в одном наборе.');insist(!Array.isArray(d.classes)||d.classes.length<=LIMIT.classes,'Поддерживается не более '+LIMIT.classes+' классов.');
 for(const k of TABLES){const rows=SINGLE.has(k)?[d[k]]:Array.isArray(d[k])?d[k]:[];for(let i=0;i<rows.length;i++){const row=rows[i];if(!row||typeof row!=='object')continue;for(const f of FIELDS[k]){if(!Object.hasOwn(row,f))continue;const v=row[f],loc={sheet:k,row:i+2,field:f};if(typeof v==='string'&&(f.endsWith('_id')||f==='goal_code'))insist(v.length<=LIMIT.id,'Идентификатор превышает технический предел 256 символов.',loc);const serialized=JSON.stringify(v);insist(serialized!==undefined&&serialized.length+2<=LIMIT.field,'Значение не помещается в обратимый CSV/XLSX-транспорт (32767 символов).',loc);}}}
}
export const rowLocation=(file,sheet,row,field)=>({file,sheet,row,field});
export function isIntegerToken(v){if(typeof v!=='string'||! /^(?:0|-?[1-9][0-9]*)$/.test(v))return false;const d=v[0]==='-'?v.slice(1):v;return d.length<16||d.length===16&&d<='9007199254740991';}
export function integer(v,loc){insist(isIntegerToken(v),'Ожидается целое число без пробелов, формул или экспоненты.',loc);return Number(v);}
