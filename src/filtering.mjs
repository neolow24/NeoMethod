import {ScopeError} from './errors.mjs';
import {sortedIds} from './normalization.mjs';
/** AND across dimensions, OR within each; omitted means all; [] means none; unknown IDs throw. */
export function resolveScope(idx,filters={}){
  const domains={
    class_ids:new Set(idx.classes.keys()),
    languages:new Set(['ru','kk']),
    edition_ids:new Set(idx.d.editions.map(x=>x.edition_id)),
    goal_codes:new Set(idx.goals.keys()),
    periods:new Set(idx.d.classes.map(x=>x.period))
  };
  if(filters===null||typeof filters!=='object'||Array.isArray(filters)||![null,Object.prototype].includes(Object.getPrototypeOf(filters)))throw new ScopeError('INVALID_SCOPE','filters','expected plain object');
  const canonical=Object.create(null);
  for(const k of Reflect.ownKeys(filters)){
    if(typeof k!=='string'||!Object.hasOwn(domains,k))throw new ScopeError('INVALID_SCOPE',String(k),'unknown filter field');
    const desc=Object.getOwnPropertyDescriptor(filters,k);
    if(!desc.enumerable||!Object.hasOwn(desc,'value'))throw new ScopeError('INVALID_SCOPE',k,'expected data property');
    const a=desc.value;
    if(!Array.isArray(a)||Reflect.ownKeys(a).length!==a.length+1)throw new ScopeError('INVALID_SCOPE',k,'expected dense string array');
    const xs=[];
    for(let i=0;i<a.length;i++){
      const d=Object.getOwnPropertyDescriptor(a,String(i));
      if(!d||!Object.hasOwn(d,'value')||typeof d.value!=='string')throw new ScopeError('INVALID_SCOPE',k+'['+i+']','expected ID string');
      xs.push(d.value);
    }
    const unique=sortedIds(new Set(xs));
    for(const v of unique)if(!domains[k].has(v))throw new ScopeError('UNKNOWN_ID',k,JSON.stringify(v));
    canonical[k]=unique;
  }
  const sets=new Map(Object.entries(canonical).map(([k,vs])=>[k,new Set(vs)]));
  const contains=(k,v)=>!sets.has(k)||sets.get(k).has(v);
  const classes=sortedIds([...idx.classes.values()].filter(c=>contains('class_ids',c.class_id)&&contains('languages',c.language)&&contains('edition_ids',c.edition_id)&&contains('periods',c.period)).map(c=>c.class_id));
  const goals=sortedIds([...idx.goals.keys()].filter(g=>contains('goal_codes',g)));
  const state=!idx.classes.size?'empty_dataset':!classes.length||!goals.length?'empty_scope':null;
  return {class_ids:classes,goal_codes:goals,filters:Object.fromEntries(sortedIds(Object.keys(canonical)).map(k=>[k,canonical[k]])),state};
}
