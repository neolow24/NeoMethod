import {validateChatResponse,chatHistory} from './generative.mjs';
import {localMethodologist,validateResponse} from './methodologist.mjs';
export class Session {
 constructor(){this.history=[];this.active=null;this.seq=0;}
 cancel(){this.seq++;this.active?.abort();this.active=null;}
 async ask({e,intent,duration,provider='local',remote,question='',generative=false,fallback=true}){
  this.cancel();const sequence=this.seq,controller=new AbortController();this.active=controller;
  let mode=provider,reason=null,response,history=generative?chatHistory(this.history,e):[];
  try{
   if(provider==='local')response=localMethodologist(e,intent,duration);
   else {try{if(!e.provenance?.cloud_eligible)throw Object.assign(Error("Local only"),{code:"LOCAL_ONLY"});const received=await remote({e,intent,duration,provider,signal:controller.signal,question,history,generative});try{response=generative?validateChatResponse(received,e,question,history,duration).raw:validateResponse(received,e,intent,duration);}catch(e){throw Object.assign(Error('Unverified response'),{code:e.code||'UNVERIFIED_RESPONSE'});}}
    catch(error){if(controller.signal.aborted||sequence!==this.seq)return null;if(!fallback)throw error;mode='local';reason=error.code??'CLOUD_UNAVAILABLE';response=localMethodologist(e,intent,duration);}}
   if(sequence!==this.seq||controller.signal.aborted)return null;
   const entry={e,response,question,intent,duration,mode,requested:provider,reason,generative:generative&&mode===provider,dialogHistory:generative&&mode===provider?history:[]};this.history.unshift(entry);if(this.history.length>12)this.history.pop();return entry;
  }finally{if(sequence===this.seq)this.active=null;}
 }
}
