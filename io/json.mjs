import {LIMIT,insist,ImportError,safeString,checkTree,isIntegerToken} from './contracts.mjs';
// Bounded lexical check before JSON.parse: reject duplicate object keys even if escaped,
// reject excessive depth and invalid UTF-16 rather than accepting last-key-wins.
export function parseJSON(text,loc={}){
 insist(typeof text==='string'&&text.length<=LIMIT.total,'Слишком большой JSON.',loc);
 text=text.replace(/^\uFEFF/,'');let p=0,n=0;
 const ws=()=>{while(p<text.length&&/[\u0020\t\r\n]/.test(text[p]))p++;};
 const err=reason=>{throw new ImportError(reason+' (символ '+(p+1)+')',loc);};
 function str(){if(text[p]!=='"')err('Ожидается строка JSON');const start=p++;let end=false;while(p<text.length){const c=text[p++];if(c==='"'){end=true;break;}if(c==='\\')p++;}if(!end)err('Незакрытая строка JSON');let x;try{x=JSON.parse(text.slice(start,p));}catch{err('Некорректная строка JSON');}return safeString(x,loc);}
 function val(d){ws();if(++n>LIMIT.nodes||d>LIMIT.depth)err('Слишком сложный JSON');const c=text[p];
  if(c==='"'){str();return;}
  if(c==='{'||c==='['){const obj=c==='{',close=obj?'}':']',keys=new Set();p++;ws();if(text[p]===close){p++;return;}let count=0;while(true){if(++count>LIMIT.entities)err('Слишком много записей');if(obj){ws();const k=str();if(keys.has(k))err('Повторяющееся поле '+k);keys.add(k);ws();if(text[p++]!==':')err('Ожидается двоеточие');}val(d+1);ws();const sep=text[p++];if(sep===close)return;if(sep!==',')err('Неверный разделитель JSON');}}
  const m=/^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)/.exec(text.slice(p,p+128));if(!m)err('Некорректное значение JSON');if(/^[0-9-]/.test(m[0])&&!isIntegerToken(m[0]))err('Требуется точное целое число без дробной части или экспоненты');p+=m[0].length;
 }
 val(0);ws();if(p!==text.length)err('Лишние символы JSON');
 try{return checkTree(JSON.parse(text),loc);}catch(e){if(e instanceof ImportError)throw e;throw new ImportError('Некорректный JSON.',loc);}
}
export const FORMAT='neomethod-project-v1';
export function readProvenance(p,source){
 if(p===undefined)return {declared_source_kind:source??null,original_fingerprint:null};
 insist(p&&typeof p==='object'&&!Array.isArray(p)&&Object.keys(p).sort().join(',')==='declared_source_kind,original_fingerprint','Некорректный блок происхождения.');
 insist(['synthetic','imported',null].includes(p.declared_source_kind)&& (p.original_fingerprint===null||typeof p.original_fingerprint==='string'&&/^[0-9a-f]{64}$/.test(p.original_fingerprint)),'Некорректные метаданные происхождения.');
 // An explicit synthetic declaration is never converted into a claim of real data.
 return {declared_source_kind:source==='synthetic'?'synthetic':p.declared_source_kind,original_fingerprint:p.original_fingerprint};
}
export function unwrapJSON(text,loc){
 const value=parseJSON(text,loc);
 if(value?.format===FORMAT){insist(Object.keys(value).sort().join(',')==='dataset,format,provenance','Неизвестные поля проекта.',loc);return {dataset:value.dataset,provenance:readProvenance(value.provenance,value.dataset?.metadata?.source_kind)};}
 return {dataset:value,provenance:readProvenance(undefined,value?.metadata?.source_kind)};
}
export function projectJSON(dataset,provenance){return JSON.stringify({format:FORMAT,dataset,provenance:readProvenance({declared_source_kind:provenance.declared_source_kind,original_fingerprint:provenance.original_fingerprint},dataset.metadata.source_kind)},null,2)+'\n';}
