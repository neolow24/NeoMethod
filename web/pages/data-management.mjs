import {el,button,section,alert,table,chip,muted,strong,select,details,pct,pp,tr} from '../components.mjs';
import {LIMIT} from '../../io/contracts.mjs';
import {checkFiles} from '../../io/import.mjs';
import {projectJSON} from '../../io/json.mjs';
import {encodeFlat,encodeEntities} from '../../io/csv.mjs';
import {encodeXlsx} from '../../io/xlsx.mjs';
import {zipStore} from '../../io/zip.mjs';
import {createReport,reportCSV,reportXlsx,reportHTML} from '../../io/reports.mjs';
export function download(name,content,type='application/octet-stream'){
 const url=URL.createObjectURL(new Blob([content],{type})),a=el('a',{href:url,download:name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function cancelImport(s){const j=s?.importJob;if(!j)return;j.ticket++;j.worker?.terminate();j.worker=null;j.status='idle';j.result=null;}
async function startImport(s,files,render){
 const j=s.importJob;cancelImport(s);const ticket=j.ticket;j.status='reading';j.names=files.map(x=>x.name);render();
 try{checkFiles(files);const loaded=await Promise.all(files.map(async f=>({name:f.name,bytes:new Uint8Array(await f.arrayBuffer())})));if(ticket!==j.ticket)return;
  j.status='validating';render();const w=new Worker(new URL('../../io/worker.mjs',import.meta.url),{type:'module'});j.worker=w;
  const fail=message=>{if(ticket!==j.ticket)return;w.terminate();j.worker=null;j.status='error';j.result={status:'error',error:{reason:message,fix:'Исправьте файл или используйте JSON.'}};render();};
  w.onmessage=e=>{if(ticket!==j.ticket)return;w.terminate();j.worker=null;j.result=e.data;j.status=e.data.status;render();};
  w.onerror=()=>fail('Локальная обработка прервана. Проверьте формат и доступную память.');
  w.postMessage({files:loaded,delimiter:j.delimiter},loaded.map(f=>f.bytes.buffer));
 }catch(e){if(ticket!==j.ticket)return;j.result={status:'error',error:{reason:e.message,...e.location,fix:'Проверьте размер и тип файла.'}};j.status='error';render();}
}
const origin=s=>s.provenance.trustedDemo?'Проверенный встроенный синтетический набор':s.provenance.declared_source_kind==='synthetic'?'Импортированный набор · заявлено синтетическое происхождение':'Импортированный набор · происхождение не подтверждено';
const contentType='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const exportProv=s=>({declared_source_kind:s.provenance.declared_source_kind,original_fingerprint:s.provenance.original_fingerprint});
export function dataManagement(s,{render,applyImport}){
 const j=s.importJob,r=j.result,busy=['reading','validating'].includes(j.status);
 const run=async fn=>{if(s.exportBusy)return;s.exportBusy=true;render();try{await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));await fn();}catch(e){s.notice='Ошибка экспорта: '+String(e.message).slice(0,250);}finally{s.exportBusy=false;render();}};
 const report=(kind)=>run(async()=>{const q=await createReport(s);if(kind==='json')download('NeoMethod-analysis.json',JSON.stringify(q,null,2),'application/json');else if(kind==='csv')download('NeoMethod-analysis.csv','\uFEFF'+reportCSV(q),'text/csv;charset=utf-8');else if(kind==='html')download('NeoMethod-analysis.html',reportHTML(q),'text/html;charset=utf-8');else download('NeoMethod-analysis.xlsx',reportXlsx(q),contentType);});
 const picker=el('input',{type:'file',id:'import-files',accept:'.json,.csv,.xlsx',multiple:true,disabled:busy,on:{change:e=>{const files=[...e.target.files];if(files.length)startImport(s,files,render);}}});
 const err=r?.error;
 const preview=r?.status==='ready'?el('div',{id:'import-preview',class:'stack'},alert('Полная проверка пройдена. Текущий набор ещё не изменён.','good'),
  el('div',{class:'import-summary'},[['Классы',r.counts.classes],['Ученики',r.counts.students],['Цели',r.counts.goals],['Парные диагностики',r.counts.diagnoses]].map(([name,n])=>el('div',{},muted(name),el('strong',{},n)))),
  el('p',{},strong(r.preview.title),'; ',r.format.toUpperCase(),' · заявленный источник: ',r.provenance.declared_source_kind??'неизвестен'),
  table(['Класс','Язык','Издание','Ожидаемый состав'],r.preview.classes.map(c=>[c.label,c.language,c.edition_id,c.expected_students??'—']),'Предпросмотр классов'),
  details('Предпросмотр диагностики · первые 10',table(['ID','Цель','Вход','Итог','Макс.'],r.preview.diagnoses.map(x=>[x.student_id,x.goal_code,x.pre_score,x.post_score,x.max_score]),'Предпросмотр диагностики')),
  el('div',{class:'inline'},chip('Анализ: '+tr(r.preview.analysis_status),'neutral'),chip('Сравнение: '+tr(r.preview.comparison_status),'neutral'),chip('Планирование: '+tr(r.preview.planning_status),'neutral')),
  r.preview.comparison_detail?muted('Пар при исходном пороге: '+r.preview.comparison_detail.pair_count+' · несопоставленных: '+r.preview.comparison_detail.unmatched):null,r.preview.planning_detail?muted('Автопереносов: '+r.preview.planning_detail.moves+' · '+tr(r.preview.planning_detail.stop_reason)):null,
  r.preview.warnings.length?details('Предупреждения ('+r.preview.warnings.length+')',el('ul',{},r.preview.warnings.map(x=>el('li',{},(x.goal??'')+' '+tr(x.reason))))):null,
  el('div',{class:'actions'},button('Активировать набор',()=>applyImport(r),'primary',{id:'import-activate'}),button('Отменить',()=>{cancelImport(s);render();},'secondary',{id:'import-discard'}))):r?.status==='limited'?el('div',{class:'stack',id:'import-limited'},alert(r.warning,'warn'),strong(r.counts.students+' наблюдаемых учеников · '+r.counts.rows+' записей · заявленный источник: '+(r.rows[0]?.source_kind??'нет данных')),table(['Цель','n','Вход','Итог','Прирост','Освоение'],r.summary.map(x=>[x.goal,x.n,pct(x.pre_pct),pct(x.post_pct),pp(x.gain_pp),pct(x.mastery_pct)]),'Ограниченный анализ CSV'),details('Первые 10 диагностик',table(['Ученик','Класс','Цель','Вход','Итог','Макс.'],r.rows.slice(0,10).map(x=>[x.student_id,x.class_id,x.goal_code,x.pre_score,x.post_score,x.max_score]),'Предпросмотр плоского CSV')),muted('Для полноценной активации загрузите полный JSON, XLSX или 13 entity-json-v1 CSV. Текущий набор сохранён.'),button('Закрыть просмотр',()=>{cancelImport(s);render();},'secondary',{id:'import-discard'})):err?el('div',{class:'stack',id:'import-error'},alert('Файл не принят. Активный набор сохранён. '+err.reason,'error'),table(['Файл','Лист / сущность','Строка','Поле'],[[err.file??'—',err.sheet??'—',err.row??'—',err.field??'—']],'Место ошибки'),el('p',{},err.fix),details('Технические сведения',el('code',{},[err.code,err.path,err.detail].filter(Boolean).join(' · '))),button('Скачать диагностику JSON',()=>download('NeoMethod-import-error.json',JSON.stringify(err,null,2),'application/json'))):null;
 return el('div',{class:'stack'},
 section('Импорт данных','Файлы проверяются на вашем устройстве. Перед активацией требуется подтверждение.',
  el('div',{class:'import-drop'},el('div',{},strong('Выберите файл или полный комплект CSV'),el('p',{class:'muted'},'JSON · XLSX · CSV | до 20 МиБ на файл, 32 МиБ суммарно.')),el('label',{class:'field',for:'import-files'},'Файлы',picker)),
  el('div',{class:'import-controls'},select('csv-delimiter','Разделитель CSV',[ [',','Запятая (,)'],[';','Точка с запятой (;)'],['\t','Табуляция']],j.delimiter,v=>{cancelImport(s);j.delimiter=v;render();}),busy?button('Отменить импорт',()=>{cancelImport(s);render();},'secondary',{id:'import-cancel'}):null),
  busy?el('div',{role:'status','aria-live':'polite',class:'import-progress'},el('span',{class:'spinner','aria-hidden':'true'}),j.status==='reading'?'Чтение файлов…':'Проверка формата, связей и готовности анализа…'):null,
  j.names?.length&&j.status!=='idle'?muted(j.names.join(', ')):null,preview,
  details('Какие форматы поддерживаются?',el('p',{},'Полный JSON или XLSX сохраняет сущности и вложенные структуры. Плоский canonical / spreadsheet-safe CSV даёт только ограниченный просмотр. Для полного CSV выберите все 13 CSV-файлов из распакованного архива и provenance.json (если есть).'),el('p',{},'Текущая схема: математика 5 класса, цели 5.1.2.14–18. Данные не сохраняются автоматически; экспортируйте проект перед закрытием страницы.'))),
 section('Шаблоны и инструкции','Заполните исходные таблицы; отсутствующие ответы и формы не выдумываются.',
  el('div',{class:'data-downloads'},...['template.json','template.xlsx','diagnostics-template.csv','FIELD-DICTIONARY.md'].map((f,i)=>el('a',{href:'./templates/'+f,download:f},['JSON · структура','XLSX · листы для заполнения','CSV · диагностика','Словарь и инструкция'][i])))),
 section('Экспорт активных данных',origin(s),s.exportBusy?el('div',{class:'import-progress',role:'status'},el('span',{class:'spinner','aria-hidden':'true'}),'Подготовка файла…'):null,el('div',{class:'actions'},
  button('Полный JSON',()=>run(()=>download('NeoMethod-project.json',projectJSON(s.data,exportProv(s)),'application/json')),'primary',{id:'export-json',disabled:s.exportBusy}),
  button('XLSX',()=>run(()=>download('NeoMethod-dataset.xlsx',encodeXlsx(s.data,exportProv(s)),contentType)),'secondary',{id:'export-xlsx',disabled:s.exportBusy}),
  button('Безопасный CSV',()=>run(()=>download('NeoMethod-diagnostics.csv','\uFEFF'+encodeFlat(s.provenance.declared_source_kind==='synthetic'?{...s.data,metadata:{...s.data.metadata,source_kind:'synthetic'}}:s.data),'text/csv;charset=utf-8')),'secondary',{id:'export-csv',disabled:s.exportBusy}),
  button('Комплект CSV (ZIP)',()=>run(()=>download('NeoMethod-entities.zip',zipStore(encodeEntities(s.data,exportProv(s))),'application/zip')),'secondary',{id:'export-entities',disabled:s.exportBusy})),
  muted('JSON и XLSX включают исходные настройки и план повторения. Временные аналитические настройки и принятый план — в отчётах. CSV безопасен для таблиц; t: — часть транспортного профиля.')),
 section('Аналитические отчёты','Текущие области обзора, сравнения и планирования; без индивидуальных ответов.',
  el('div',{class:'actions'},button('Отчёт XLSX',()=>report('xlsx'),'primary',{id:'report-xlsx',disabled:s.exportBusy}),button('JSON',()=>report('json'),'secondary',{id:'report-json',disabled:s.exportBusy}),button('CSV',()=>report('csv'),'secondary',{id:'report-csv',disabled:s.exportBusy}),button('Печатный HTML',()=>report('html'),'secondary',{id:'report-html',disabled:s.exportBusy})),muted('Включает агрегированные snapshots, методические рекомендации, ограничения, происхождение и дату формирования.')))
}
