import {requireData} from './errors.mjs';
const percentages=['theta_pct','target_mastery_pct','caliper_pp','min_coverage_pct','donor_margin_pp'];
const counts=['min_n','repeat_budget','max_transfers'];
/** Settings are schema-required integers. No coercion or replacement by defaults. */
export function validateSettings(s) {
  requireData(s!==null && typeof s==='object' && !Array.isArray(s),'$.settings','expected object');
  requireData(Reflect.ownKeys(s).length===8,'$.settings','expected eight settings');
  for(const k of [...percentages,...counts]) {const d=Object.getOwnPropertyDescriptor(s,k);requireData(!!d&&d.enumerable&&Object.hasOwn(d,'value'),'$.settings.'+k,'expected own data property');}
  for(const k of percentages) requireData(Number.isSafeInteger(s[k]) && s[k]>=0 && s[k]<=100,'$.settings.'+k,'expected integer 0–100');
  for(const k of counts) requireData(Number.isSafeInteger(s[k]) && s[k]>=(k==='min_n'?1:0),'$.settings.'+k,'expected nonnegative integer (min_n positive)');
}

import {ScopeError} from './errors.mjs';
/** Only analytical settings can be overridden; plan constraints remain dataset properties. */
export function effectiveSettings(base,overrides={}){
  const allowed=new Set(['theta_pct','target_mastery_pct','caliper_pp','min_coverage_pct','min_n']);
  if(!overrides||typeof overrides!=='object'||![null,Object.prototype].includes(Object.getPrototypeOf(overrides)))throw new ScopeError('INVALID_SETTINGS','settings','expected plain object');
  const result={...base};
  for(const k of Reflect.ownKeys(overrides)){
    const d=Object.getOwnPropertyDescriptor(overrides,k);
    if(!allowed.has(k)||!d.enumerable||!Object.hasOwn(d,'value')||!Number.isSafeInteger(d.value)||d.value<(k==='min_n'?1:0)||(k!=='min_n'&&d.value>100))throw new ScopeError('INVALID_SETTINGS',String(k),'invalid analytical override');
    result[k]=d.value;
  }
  return Object.freeze(result);
}
