import schema from './schema-data.mjs';
import {fail} from './errors.mjs';
// Deliberately narrow, fail-closed compiler for the exact Stage 2 schema vocabulary.
// A new schema keyword or type fails at compile time; not a general JSON Schema engine.
const supported=new Set(['$schema','$id','type','enum','properties','required','additionalProperties','items','minimum','maximum','minItems','maxItems','minLength','pattern']);
const types={
  object:v=>v!==null && typeof v==='object' && !Array.isArray(v),
  array:Array.isArray, integer:Number.isSafeInteger, string:v=>typeof v==='string',
  boolean:v=>typeof v==='boolean', null:v=>v===null
};
function compile(s) {
  for(const k of Object.keys(s)) if(!supported.has(k)) throw new Error('Unsupported schema keyword: '+k);
  const ts=s.type===undefined?[]:Array.isArray(s.type)?s.type:[s.type];
  if(ts.some(t=>!Object.hasOwn(types,t))) throw new Error('Unsupported schema type');
  if(s.additionalProperties!==undefined && s.additionalProperties!==false) throw new Error('Unsupported additionalProperties');
  const props=new Map(Object.entries(s.properties??{}).map(([k,v])=>[k,compile(v)]));
  const item=s.items?compile(s.items):null;
  const pattern=s.pattern?new RegExp(s.pattern,'u'):null;
  return (v,p)=>{
    if(ts.length && !ts.some(t=>types[t](v))) fail(p,'expected '+ts.join(' or '));
    if(s.enum && !s.enum.some(x=>x===v)) fail(p,'not in allowed values '+JSON.stringify(s.enum));
    if(typeof v==='number') {
      if(s.minimum!==undefined && v<s.minimum) fail(p,'below minimum '+s.minimum);
      if(s.maximum!==undefined && v>s.maximum) fail(p,'above maximum '+s.maximum);
    }
    if(typeof v==='string') {
      if(s.minLength!==undefined && [...v].length<s.minLength) fail(p,'string too short');
      if(pattern && !pattern.test(v)) fail(p,'pattern mismatch');
    }
    if(Array.isArray(v)) {
      if(s.minItems!==undefined && v.length<s.minItems) fail(p,'too few items');
      if(s.maxItems!==undefined && v.length>s.maxItems) fail(p,'too many items');
      if(item) for(let i=0;i<v.length;i++) item(v[i],p+'['+i+']');
    } else if(v!==null && typeof v==='object') {
      for(const k of s.required??[]) if(!Object.hasOwn(v,k)) fail(p+'.'+k,'required field missing');
      for(const k of Object.keys(v)) {
        if(props.has(k)) props.get(k)(v[k],p+'.'+k);
        else if(s.additionalProperties===false) fail(p+'.'+k,'unexpected field');
      }
    }
  };
}
const compiled=compile(schema);
/** Validate normalized JSON data against the bundled, unmodified v2.0 schema. */
export function validateStructure(data) {compiled(data,'$');}
