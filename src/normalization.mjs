import {fail} from './errors.mjs';
/**
 * Copy a JSON data tree, preserving IDs/strings verbatim; reject non-JSON objects,
 * getters, symbols, sparse arrays, cycles, and unsafe integers. Freeze every copy.
 * No silent correction, filtering, case folding, coercion or key mutation.
 */
export function normalizeDataset(input) {
  const active=new Set();
  function copy(v,path,depth=0) {
    if(depth>32)fail(path,"JSON nesting too deep");
    if(v===null || typeof v==='string' || typeof v==='boolean') return v;
    if(typeof v==='number') {
      if(!Number.isSafeInteger(v)) fail(path,'expected a portable safe integer');
      return Object.is(v,-0)?0:v; // JSON -0 denotes integer zero
    }
    if(typeof v!=='object') fail(path,'expected JSON data');
    if(active.has(v)) fail(path,'cyclic input');
    active.add(v);
    let out;
    if(Array.isArray(v)) {
      const keys=Reflect.ownKeys(v);
      if(keys.length!==v.length+1 || !keys.includes('length')) fail(path,'sparse or decorated array');
      out=[];
      for(let i=0;i<v.length;i++){
        const d=Object.getOwnPropertyDescriptor(v,String(i));
        if(!d || !('value' in d) || !d.enumerable) fail(`${path}[${i}]`,'not a JSON array element');
        out.push(copy(d.value,`${path}[${i}]`,depth+1));
      }
    } else {
      const proto=Object.getPrototypeOf(v);
      if(proto!==Object.prototype && proto!==null) fail(path,'expected plain JSON object');
      out=Object.create(null);
      for(const k of Reflect.ownKeys(v)) {
        if(typeof k!=='string') fail(path,'symbol key is not JSON');
        const d=Object.getOwnPropertyDescriptor(v,k);
        if(!d.enumerable || !('value' in d)) fail(path,'not a JSON property');
        out[k]=copy(d.value,`${path}.${k}`,depth+1);
      }
    }
    active.delete(v);
    return Object.freeze(out);
  }
  return copy(input,'$');
}
/** Lexical Unicode code-point ordering: matches Python str order, not locale. */
export function compareIds(a,b) {
  if(a===b) return 0;
  const x=[...a], y=[...b];
  for(let i=0;i<Math.min(x.length,y.length);i++){
    const delta=x[i].codePointAt(0)-y[i].codePointAt(0);
    if(delta) return delta<0?-1:1;
  }
  return x.length<y.length?-1:1;
}
export const sortedIds = xs => [...xs].sort(compareIds);
export const dict = entries => Object.fromEntries(entries); // own keys, including __proto__
export const keyOf = (...ids) => JSON.stringify(ids); // collision-free tuple
