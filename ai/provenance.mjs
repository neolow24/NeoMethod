export const DEMO_FINGERPRINT='d1369cb28655a0935da2a96c05d275212d379eb3c00c6ee5dc1f9018aee7455a';
export function contextProvenance(source,fingerprint,p={},context='overview'){
 const verified=source==='synthetic'&&p.trustedDemo===true&&fingerprint===DEMO_FINGERPRINT;
 return {acquisition:verified?'builtin':source==='imported'?'imported':'unverified',declared_origin:source==='synthetic'||p.declared_source_kind==='synthetic'?'synthetic':p.declared_source_kind==='imported'?'user_supplied':'unknown',trust:verified?'verified_builtin':'untrusted',cloud_eligible:verified&&context!=='accepted'};
}
export const originWarning=p=>p.declared_origin==='synthetic'?'Синтетические данные (в том числе повторно импортированные) не являются результатами исследования школ.':p.declared_origin==='user_supplied'?'Пользовательское происхождение заявлено, но не проверено.':'Происхождение неизвестно; выводы требуют проверки.';
export const originLabel=p=>p.declared_origin==='synthetic'?(p.acquisition==='builtin'?'Синтетические данные':'Импорт · синтетические данные'):p.declared_origin==='user_supplied'?'Импорт · пользовательское происхождение':'Происхождение неизвестно';
