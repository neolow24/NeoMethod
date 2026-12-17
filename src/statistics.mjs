import {coverage} from './coverage.mjs';
/** Internal reduced rationals using BigInt; wire uses decimal-string numerator/denominator. */
export class Rational {
  constructor(n,d=1n) {
    n=BigInt(n);d=BigInt(d);
    if(d===0n) throw new RangeError('zero rational denominator');
    if(d<0n){n=-n;d=-d;}
    let a=n<0n?-n:n,b=d;
    while(b){const t=a%b;a=b;b=t;}
    this.n=n/a;this.d=d/a;Object.freeze(this);
  }
  add(x){return new Rational(this.n*x.d+x.n*this.d,this.d*x.d);}
  sub(x){return new Rational(this.n*x.d-x.n*this.d,this.d*x.d);}
  divInt(n){return new Rational(this.n,this.d*BigInt(n));}
  mulInt(n){return new Rational(this.n*BigInt(n),this.d);}
  abs(){return this.n<0n?new Rational(-this.n,this.d):this;}
  cmp(x){const v=this.n*x.d-x.n*this.d;return v<0n?-1:v>0n?1:0;}
  /** Approximation for presentation only. Guard against Infinity/Infinity for large fractions. */
  decimal(){
    const n=Number(this.n),d=Number(this.d);
    if(Number.isFinite(n)&&Number.isFinite(d))return n/d;
    const a=(this.n<0n?-this.n:this.n).toString(),b=this.d.toString();
    const al=Math.min(a.length,17),bl=Math.min(b.length,17);
    const r=Number(a.slice(0,al))/Number(b.slice(0,bl))*10**(a.length-al-b.length+bl);
    return this.n<0n?-r:r;
  }
  toJSON(){return {numerator:String(this.n),denominator:String(this.d),decimal:this.decimal()};}
}
export const Q=n=>new Rational(n);
export const percent=(n,d)=>d===0||d===null?null:new Rational(100n*BigInt(n),BigInt(d));
export const normalizeScore=(score,max)=>new Rational(100n*BigInt(score),BigInt(max));
export function average(xs){return xs.length?xs.reduce((a,b)=>a.add(b),Q(0)).divInt(xs.length):null;}
export const mastered=(score,theta)=>score.cmp(Q(theta))>=0;
/** Each observation is {pre,post}, both exact percentages, same valid pair. */
export function summarize(obs,expected,roster,theta,status=null){
  const n=obs.length, k=obs.filter(o=>mastered(o.post,theta)).length, preK=obs.filter(o=>mastered(o.pre,theta)).length;
  const pre=average(obs.map(o=>o.pre)),post=average(obs.map(o=>o.post));
  return {status:status??(n?'ok':'no_diagnostics'),n,expected,observed_roster:roster,
    ...coverage(n,expected,roster,status,percent),
    pre_pct:pre,post_pct:post,gain_pp:n?post.sub(pre):null,
    mastered:k,not_mastered:n-k,pre_mastered:preK,mastery_pct:percent(k,n),pre_mastery_pct:percent(preK,n)};
}
/** Wire conversion does not expose BigInt or internal mutable structures. */
export function toWire(x){
  if(x instanceof Rational){
    const wire=x.toJSON();
    if(!Number.isFinite(wire.decimal))throw new RangeError('nonfinite result');
    return wire;
  }
  if(Array.isArray(x))return x.map(toWire);
  if(x!==null&&typeof x==='object')return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,toWire(v)]));
  if(typeof x==='number'&&!Number.isFinite(x))throw new RangeError('nonfinite result');
  return x;
}
