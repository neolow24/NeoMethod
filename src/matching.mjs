// Exact maximum-cardinality minimum-cost matching; no external dependencies.
import {compareIds,keyOf,sortedIds} from './normalization.mjs';
import {Rational,Q} from './statistics.mjs';
import {ScopeError} from './errors.mjs';
export const MAX_CLASSES=100;
const gcd=(a,b)=>{while(b){[a,b]=[b,a%b];}return a;};
const cmpPair=(a,b)=>compareIds(a.a,b.a)||compareIds(a.b,b.b);
/** Internal graph API: distinct disjoint IDs, eligible edges {a,b,gap:Rational}. */
export function solveMatching(left,right,edges){
  left=sortedIds(left);right=sortedIds(right);
  if(left.length+right.length>MAX_CLASSES)throw new ScopeError('LIMIT_EXCEEDED','classes','maximum 100 classes');
  const l=new Map(left.map((x,i)=>[x,i+1])),r=new Map(right.map((x,i)=>[x,1+left.length+i]));
  if(l.size!==left.length||r.size!==right.length||left.some(x=>r.has(x)))throw new ScopeError('INVALID_COMPARISON','graph','duplicate class');
  const ordered=[...edges].sort(cmpPair),seen=new Set();let scale=1n;
  for(const e of ordered){
    const k=keyOf(e.a,e.b);
    if(!l.has(e.a)||!r.has(e.b)||seen.has(k)||!(e.gap instanceof Rational)||e.gap.cmp(Q(0))<0)throw new ScopeError('INVALID_COMPARISON','graph','invalid edge');
    seen.add(k);scale=scale/gcd(scale,e.gap.d)*e.gap.d;
    if(scale.toString(2).length>65536)throw new ScopeError('LIMIT_EXCEEDED','distance','common denominator exceeds 65536 bits');
  }
  const N=left.length+right.length+2,S=0,T=N-1,adj=Array.from({length:N},()=>[]);
  function add(u,v,c){const a={v,c,cap:1,rev:adj[v].length},b={v:u,c:-c,cap:0,rev:adj[u].length};adj[u].push(a);adj[v].push(b);return a;}
  for(const i of l.values())add(S,i,0n);
  for(const i of r.values())add(i,T,0n);
  const C=1n<<BigInt(ordered.length);
  const refs=ordered.map((e,i)=>add(l.get(e.a),r.get(e.b),e.gap.n*(scale/e.gap.d)*C+C-(1n<<BigInt(ordered.length-1-i))));
  const potential=Array(N).fill(0n);
  // Unit-capacity successive shortest augmentations. Reduced costs nonnegative.
  for(;;){
    const d=Array(N).fill(null),used=Array(N).fill(false),prev=Array(N);d[S]=0n;
    for(let step=0;step<N;step++){
      let u=-1;for(let v=0;v<N;v++)if(!used[v]&&d[v]!==null&&(u===-1||d[v]<d[u]))u=v;
      if(u<0)break;used[u]=true;
      for(let j=0;j<adj[u].length;j++){const e=adj[u][j];if(!e.cap)continue;
        const cost=e.c+potential[u]-potential[e.v];if(cost<0n)throw new Error('negative reduced cost');
        const z=d[u]+cost;if(d[e.v]===null||z<d[e.v]){d[e.v]=z;prev[e.v]=[u,j];}
      }
    }
    if(d[T]===null)break;
    for(let i=0;i<N;i++)if(d[i]!==null)potential[i]+=d[i];
    for(let v=T;v!==S;){const [u,j]=prev[v],e=adj[u][j];e.cap=0;adj[v][e.rev].cap=1;v=u;}
  }
  return ordered.filter((_,i)=>refs[i].cap===0);
}
