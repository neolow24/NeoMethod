import {PUBLIC_CONFIG} from './public-config.mjs';
const err=(code,status=0)=>Object.assign(new Error(code),{code,status});
const bytes=s=>new TextEncoder().encode(s).length;
async function readJson(response,limit){
 const reader=response.body?.getReader();
 if(!reader)throw err('INVALID_JSON');
 const decoder=new TextDecoder('utf-8',{fatal:true}); let n=0,value='';
 try{
  for(;;){
   const chunk=await reader.read(); if(chunk.done)break;
   n+=chunk.value.length;
   if(n>limit){await reader.cancel();throw err('RESPONSE_TOO_LARGE')}
   value+=decoder.decode(chunk.value,{stream:true});
  }
  return JSON.parse(value+decoder.decode());
 }catch(e){if(e.code==='RESPONSE_TOO_LARGE'||e.name==='TimeoutError'||e.name==='AbortError')throw e;throw err('INVALID_JSON')}
 finally{reader.releaseLock()}
}
// Only a short-lived in-memory guest, never written to browser storage.
export function createPublicClient(config,fetcher=fetch){
 const base=config.supabaseUrl?.replace(/\/$/,'')??'',key=config.publishableKey??'';
 const enabled=/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(base)&&/^sb_publishable_[A-Za-z0-9_-]+$/.test(key);
 const endpoint=base+'/functions/v1/neomethod-ai';
 let session=null,pending=null;
 async function request(url,options,limit=32768){
  try{
   const r=await fetcher(url,{...options,redirect:'error',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
   let body;
   try{body=await readJson(r,limit)}catch(e){if(r.ok)throw e}
   if(!r.ok){
    const code=typeof body?.error==='string'&&/^[A-Z_]{1,60}$/.test(body.error)?body.error:null;
    const failure=r.status===429?(code==='GATEWAY_LIMIT'?code:'RATE_LIMIT'):
     r.status===401||r.status===403?'GATEWAY_AUTH':code??(r.status>=500?'SERVICE_UNAVAILABLE':'CLOUD_UNAVAILABLE');
    throw err(failure,r.status);
   }
   return body;
  }catch(e){
   if(typeof e.code==='string')throw e;
   throw err(e.name==='TimeoutError'?'TIMEOUT':e.name==='AbortError'?'CANCELLED':'NETWORK');
  }
 }
 async function authorize(){
  const headers={'Content-Type':'application/json',apikey:key};
  const auth=(path,data)=>request(base+'/auth/v1/'+path,{method:'POST',headers,body:JSON.stringify(data),signal:AbortSignal.timeout(12000)},65536);
  let v;
  if(session?.refresh_token){
   try{v=await auth('token?grant_type=refresh_token',{refresh_token:session.refresh_token})}
   catch(e){
    // A transport failure does not mean a new identity is needed.
    if(![400,401,403].includes(e.status))throw e;
    session=null;
   }
  }
  if(!v)v=await auth('signup',{data:{}});
  if(!v?.access_token||!v?.refresh_token||typeof v.access_token!=='string'||typeof v.refresh_token!=='string')throw err('GATEWAY_AUTH');
  session={access_token:v.access_token,refresh_token:v.refresh_token,expires:Date.now()+Math.max(0,Number(v.expires_in??3600)-30)*1000};
  return session.access_token;
 }
 async function token(){
  if(!enabled)throw err('CLOUD_UNAVAILABLE');
  if(session?.expires>Date.now())return session.access_token;
  if(!pending)pending=authorize().finally(()=>{pending=null});
  return pending;
 }
 return {enabled,
  async status(){
   if(!enabled)throw err('CLOUD_UNAVAILABLE');
   return request(endpoint,{method:'GET',headers:{apikey:key},signal:AbortSignal.timeout(12000)});
  },
  async chat(payload,signal){
   const body=JSON.stringify(payload);
   if(bytes(body)>48*1024)throw err('REQUEST_TOO_LARGE');
   for(let attempt=0;attempt<2;attempt++){
    if(signal?.aborted)throw err('CANCELLED');
    const jwt=await token();
    if(signal?.aborted)throw err('CANCELLED');
    try{return await request(endpoint,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+jwt,'Content-Type':'application/json'},body,
     signal:AbortSignal.any([signal,AbortSignal.timeout(75000)].filter(Boolean))},128*1024)}
    catch(e){
     // The edge checks the guest before reservation. Never retry a billable attempt.
     if(e.status!==401||e.code!=='GATEWAY_AUTH')throw e;
     if(session?.access_token===jwt)session.expires=0;
     if(attempt)throw e;
    }
   }
  }
 };
}
export const publicClient=createPublicClient(PUBLIC_CONFIG,fetch);
