import {PUBLIC_CONFIG} from './public-config.mjs';
const err=code=>Object.assign(new Error(code),{code});
export function createPublicClient(config,fetcher=fetch,storage=null){
 const base=config.supabaseUrl?.replace(/\/$/,'')??'',key=config.publishableKey??'';
 const enabled=/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(base)&&/^sb_publishable_[A-Za-z0-9_-]+$/.test(key);
 const endpoint=base+'/functions/v1/neomethod-ai',storageKey='neomethod-guest:'+base;
 let session=null,pending=null;
 const request=async(url,options)=>{
  const r=await fetcher(url,{...options,redirect:'error',cache:'no-store'});
  let body;try{body=await r.json()}catch{throw err('INVALID_JSON')}
  if(!r.ok)throw err(r.status===429?'RATE_LIMIT':r.status===401?'GATEWAY_AUTH':body.error??'CLOUD_UNAVAILABLE');
  return body;
 };
 function load(){try{session=JSON.parse(storage?.getItem(storageKey)??'null')}catch{}}
 function save(v){session={access_token:v.access_token,refresh_token:v.refresh_token,expires_at:Date.now()+Math.max(0,Number(v.expires_in??3600)-30)*1000};try{storage?.setItem(storageKey,JSON.stringify(session))}catch{}}
 async function token(){
  if(!enabled)throw err('CLOUD_UNAVAILABLE');
  if(!session)load();
  if(session?.access_token&&session.expires_at>Date.now())return session.access_token;
  if(pending)return pending;
  pending=(async()=>{
   const headers={'Content-Type':'application/json',apikey:key};
   let v;
   if(session?.refresh_token){try{v=await request(base+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers,body:JSON.stringify({refresh_token:session.refresh_token}),signal:AbortSignal.timeout(8000)})}catch{session=null}}
   if(!v)v=await request(base+'/auth/v1/signup',{method:'POST',headers,body:JSON.stringify({data:{}}),signal:AbortSignal.timeout(8000)});
   if(typeof v.access_token!=='string'||typeof v.refresh_token!=='string')throw err('GATEWAY_AUTH');
   save(v);return session.access_token;
  })();try{return await pending}finally{pending=null}
 }
 return {enabled,async status(){if(!enabled)throw err('CLOUD_UNAVAILABLE');return request(endpoint,{method:'GET',headers:{apikey:key},signal:AbortSignal.timeout(5000)})},async chat(payload,signal){const jwt=await token();if(signal?.aborted)throw err('CANCELLED');return request(endpoint,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+jwt,'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.any([signal,AbortSignal.timeout(55000)].filter(Boolean))})}};
}
// Guest credentials are memory-only; do not persist tokens or user data.
export const publicClient=createPublicClient(PUBLIC_CONFIG,fetch);
