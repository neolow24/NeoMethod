import {contextProvenance,originWarning} from '../ai/provenance.mjs';
import {canonical,sha,buildEvidence} from '../ai/evidence.mjs';
import {describe} from '../ai/context.mjs';
import {localMethodologist,renderModel,LIMITATIONS} from '../ai/methodologist.mjs';
import {workbookFromTables} from './xlsx.mjs';
import {csvEncode} from './csv.mjs';
const safe=value=>value===null||value===undefined?'':typeof value==='string'?'t:'+value:typeof value==='number'?value:typeof value==='boolean'?'t:'+(value?'да':'нет'):'t:'+canonical(value);
const pick=(o,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(o,k)).map(k=>[k,o[k]]));
const statKeys=['status','n','expected','observed_roster','coverage_pct','observed_coverage_pct','pre_pct','post_pct','gain_pp','mastered','not_mastered','mastery_pct','student_goal_mastery_pct'];
export async function acceptedReport(s){
 if(!s.plan.accepted||s.plan.accepted.plan_state!=='accepted')throw Error('Нет принятого плана.');
 const snapshot=structuredClone(s.plan.accepted),descriptor=describe(s,'accepted'),data=s.data,provenance=s.provenance;
 const datasetFingerprint=await sha(data);
 const context={dataset_fingerprint:datasetFingerprint,descriptor,snapshot,provenance:contextProvenance(data.metadata.source_kind,datasetFingerprint,provenance,'accepted')};
 return {format:'neomethod-accepted-plan-v2',generated_at:new Date().toISOString(),dataset_title:data.metadata.title,source_kind:data.metadata.source_kind,declared_source_kind:provenance.declared_source_kind,context_fingerprint:await sha(context),...context,implemented:false};
}
export async function createReport(s){
 // Capture all snapshots synchronously before awaiting cryptographic fingerprints.
 const dataset=s.data,provenance=s.provenance,a=s.analysis(),d=describe(s,'overview');const {students,individual,...analysis}=a;
 let comparison=null,planning=null,accepted=null;
 try{comparison={descriptor:describe(s,'comparison'),snapshot:s.comparison().compare(s.compare.caliper)};}catch(e){comparison={status:'unavailable',reason:e.code??'INVALID_SCOPE'};}
 try{planning={descriptor:describe(s,'planning'),snapshot:s.getPlanner().recommend()};}catch(e){planning={status:'unavailable',reason:e.code??'INVALID_SCOPE'};}
 if(s.plan.accepted)accepted=await acceptedReport(s);
 const fingerprint=await sha(dataset);const contexts=[['overview',d,analysis],['comparison',comparison.descriptor,comparison.snapshot],['planning',planning.descriptor,planning.snapshot]].filter(x=>x[1]&&x[2]);const method=[];
 for(const [type,descriptor,snapshot] of contexts){try{const e=await buildEvidence(descriptor,snapshot,fingerprint,provenance),r=renderModel(e,localMethodologist(e),'explain',45);method.push({context:type,fingerprint:e.fingerprint,interpretation:r.interpretation,recommendations:r.recommendations,limitations:r.limitations,facts:r.facts});}catch{method.push({context:type,status:'unavailable'});}}
 return {format:'neomethod-analysis-report-v2',generated_at:new Date().toISOString(),dataset:{id:dataset.metadata.dataset_id,title:dataset.metadata.title,source_kind:dataset.metadata.source_kind,declared_source_kind:provenance.declared_source_kind,fingerprint,provenance:contextProvenance(dataset.metadata.source_kind,fingerprint,provenance)},analysis,comparison,planning,accepted,method,limitations:[originWarning(contextProvenance(dataset.metadata.source_kind,fingerprint,provenance)),...Object.values(LIMITATIONS)]};
}
const scalar=v=>v===null||v===undefined?'':typeof v==='object'&&Object.hasOwn(v,'decimal')?v.decimal:typeof v==='object'?canonical(v):v;
const stats=r=>statKeys.map(k=>scalar(r[k]));
export function reportTables(r){
 const a=r.analysis,o=a.overall,c=r.comparison.snapshot,p=r.planning.snapshot;
 const rows=[['Контекст','Настройки / область'],['Набор',r.dataset.title],['Источник',r.dataset.source_kind],['Заявленный источник',r.dataset.declared_source_kind??'неизвестно'],['Получение',r.dataset.provenance.acquisition],['Доверие',r.dataset.provenance.trust],['Облако',r.dataset.provenance.cloud_eligible?'допустимо с согласием':'нет'],['Дата UTC',r.generated_at],['SHA-256',r.dataset.fingerprint],['Область анализа',canonical(a.scope)],['Настройки',canonical(a.settings)],['Сравнение',c?canonical(r.comparison.descriptor):r.comparison.reason],['Планирование',p?canonical(r.planning.descriptor):r.planning.reason],['Статус сравнения',c?.status??'unavailable'],['Статус плана',p?.status??'unavailable']];
 const head=['Статус','n','Ожид.','Списочный состав','Покрытие %','Покрытие состава %','Вход %','Итог %','Прирост п.п.','Освоили','Не освоили','Освоение %','Ученико-цели %'];
 const tables={'Контекст':rows,'Обзор':[['Область',...head],['Полные наблюдения',...stats(o.overall)]],
 'Цели':[['Код',...head,'Предупреждения','Дефицит п.п.'],...Object.entries(o.goals).map(([k,v])=>[k,...stats(v),canonical(o.goal_quality[k]?.warnings??[]),scalar(o.goal_quality[k]?.deficit_pp)])],
 'Классы':[['Класс','Цель',...head],...Object.entries(a.classes).flatMap(([id,v])=>Object.entries(v.goals).map(([g,s])=>[id,g,...stats(s)]))],
 'Фактические часы':[['Класс','Цель','Акад. часы'],...(a.actual_hours??[]).map(h=>[h.class_id,h.goal_code,h.actual_hours])],
 'Пары':[['Класс A','Класс B','Язык','n A','n B','Вход A %','Вход B %','Прирост A п.п.','Прирост B п.п.','B−A п.п.','Вес','Факт. часы A','Факт. часы B'],...(c?.pairs??[]).map(x=>[x.a,x.b,x.language,x.a_stats.n,x.b_stats.n,scalar(x.a_stats.pre_pct),scalar(x.b_stats.pre_pct),scalar(x.a_stats.gain_pp),scalar(x.b_stats.gain_pp),scalar(x.contrast_pp),x.weight,canonical(x.actual_hours_a),canonical(x.actual_hours_b)])],
 'Взвешенное сравнение':[['Группа','Пар','n A','n B','Вес','Прирост A п.п.','Прирост B п.п.','B−A п.п.'],...(c?[['Все',c],...Object.entries(c.by_language)].map(([k,x])=>[k,x.pair_count,x.n_a,x.n_b,x.weight_sum,scalar(x.a_gain_pp),scalar(x.b_gain_pp),scalar(x.contrast_pp)]):[])],
 'Отклонения':[['Класс A / класс','Класс B','Статус','Причины'],...(c?.eligible_edges??[]).filter(x=>x.status!=='selected').map(x=>[x.a,x.b,x.status,canonical(x.reasons)]),...(c?.excluded_classes??[]).map(x=>[x.class_id,'',x.reason,'']),...(c?.unmatched_details??[]).map(x=>[x.class_id,'',x.reason,canonical(x.reasons??[])])],
 'План':[['Цель','До ч/класс','Рекоменд. ч/класс','Принят ч/класс'],...Object.entries(p?.before??{}).map(([k,v])=>[k,v,p.after?.[k]??'',r.accepted?.snapshot.accepted_plan?.[k]??'']),['Бюджет',p?.total_before??'',p?.total_after??'',r.accepted?.snapshot.total_after??'']],
 'Переносы':[['Статус','Донор','Получатель','Донор %','Получатель %','Обоснование'],...(p?.moves??[]).map(x=>['Рекомендация',x.donor,x.recipient,scalar(x.donor_mastery_pct),scalar(x.recipient_mastery_pct),x.justification??'Автоматический выбор по приоритету и риску']),...(r.accepted?.snapshot.moves??[]).map(x=>['Принят',x.donor,x.recipient,scalar(x.donor_mastery_pct),scalar(x.recipient_mastery_pct),x.justification??''])],
 'Рекомендации':[['Контекст','Рекомендация / ограничение'],...r.method.flatMap(x=>[...(x.interpretation??[]),...(x.recommendations??[]),...(x.limitations??[])].map(text=>[x.context,text])),...r.limitations.map(x=>['Общие ограничения',x])]};
 return tables;
}
export const reportXlsx=r=>workbookFromTables(reportTables(r));
export function reportCSV(r){const rows=[['Раздел','Строка','Поле','Значение']];for(const [name,t] of Object.entries(reportTables(r)))for(let i=1;i<t.length;i++)for(let j=0;j<t[0].length;j++)rows.push([safe(name),i,safe(t[0][j]),safe(t[i][j])]);return csvEncode(rows);}
export function acceptedTables(r){const p=r.snapshot;return {'Контекст':[['Поле','Значение'],['Набор',r.dataset_title],['Происхождение',r.source_kind],['Заявленный источник',r.declared_source_kind??''],['Получение',r.provenance.acquisition],['Доверие',r.provenance.trust],['Облако','нет'],['Дата UTC',r.generated_at],['Контекст SHA-256',r.context_fingerprint],['Dataset SHA-256',r.dataset_fingerprint],['Область',canonical(p.scope)],['Принятие',p.acceptance_scope],['Внедрён','Нет'],['Настройки',canonical(p.settings)]],'План':[['Цель','До','Принято','Границы'],...Object.entries(p.before??{}).map(([g,v])=>[g,v,p.accepted_plan[g],canonical(p.bounds?.[g]??{})]),['Итого',p.total_before,p.total_after,'академические часы на класс']],'История':[['Событие','Донор','Получатель','Обоснование','До ч/кл.','После ч/кл.','Предупреждения'],...(p.history??[]).map(h=>[h.type,h.operation?.donor??'',h.operation?.recipient??'',h.operation?.justification??'',h.operation?.total_before??'',h.operation?.total_after??'',canonical(h.operation?.warnings??[])])],'Ограничения':[['Ограничение'],[originWarning(r.provenance)],...Object.values(LIMITATIONS).map(x=>[x])]};}
export const acceptedXlsx=r=>workbookFromTables(acceptedTables(r));
const escapeHTML=v=>String(v??'—').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
export function reportHTML(r){
 const h=escapeHTML,sections=Object.entries(reportTables(r)).map(([name,t])=>'<section><h2>'+h(name)+'</h2><table><thead><tr>'+t[0].map(x=>'<th scope="col">'+h(x)+'</th>').join('')+'</tr></thead><tbody>'+t.slice(1).map(row=>'<tr>'+row.map(v=>'<td>'+h(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></section>').join('');
 return '<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><title>NeoMethod AI — аналитический отчёт</title><style>@page{size:A4 landscape;margin:12mm}*{box-sizing:border-box}body{font:13px/1.45 Arial,sans-serif;color:#172b49;max-width:1350px;margin:32px auto;padding:0 16px}h1{font-size:25px;margin:0 0 8px}h2{font-size:17px;margin:24px 0 8px;break-after:avoid}p{margin:4px 0 14px}table{border-collapse:collapse;width:100%;table-layout:auto;font-size:11px}th,td{border:1px solid #c4cedc;padding:5px;vertical-align:top;overflow-wrap:anywhere}th{background:#e9f0fa;color:#172b49;text-align:left}thead{display:table-header-group}tr{break-inside:avoid}section{margin-bottom:16px}@media print{body{margin:0;padding:0;color:#152c49}h2{break-after:avoid}th{print-color-adjust:exact;-webkit-print-color-adjust:exact}table{font-size:9px}td,th{padding:3px}}</style></head><body><header><h1>NeoMethod AI · Аналитический отчёт</h1><p>'+h(r.dataset.title)+'</p><p>Источник: '+h(r.dataset.source_kind)+'; заявленное происхождение: '+h(r.dataset.declared_source_kind??'неизвестно')+' · '+h(r.generated_at)+'</p><p>'+h(originWarning(r.dataset.provenance))+'</p><p>Наблюдаемые результаты не доказывают причинную эффективность учебника; рекомендация не означает внедрение.</p></header>'+sections+'<footer>N TEAM · NeoMethod AI</footer></body></html>';
}
