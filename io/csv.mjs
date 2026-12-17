import {FIELDS,TABLES,SINGLE,LIMIT,insist,ImportError,safeString,integer,rowLocation} from './contracts.mjs';
import {parseJSON,readProvenance} from './json.mjs';
import {normalizeScore,summarize,toWire} from '../src/statistics.mjs';
export const FLAT=['dataset_id','student_id','class_id','class_label','language','goal_code','edition_id','actual_hours','pre_score','post_score','max_score','pre_form_id','post_form_id','blueprint_id','source_kind'];
const NUM=new Set(['actual_hours','pre_score','post_score','max_score']);
export function parseCSV(text,delimiter=',',file='CSV'){
 insist([',',';','\t'].includes(delimiter),'Недопустимый разделитель.',{file});
 text=text.replace(/^\uFEFF/,'');const rows=[];let row=[],cell='',state=0,physical=1,start=1,cells=0;
 const loc=()=>({file,row:start,field:row.length+1});
 const add=c=>{cell+=c;insist(cell.length<=LIMIT.field,'Слишком длинная ячейка.',loc());};
 const col=()=>{row.push(safeString(cell,loc()));cell='';state=0;insist(++cells<=LIMIT.cells&&row.length<=128,'Слишком много ячеек.',loc());};
 const end=()=>{col();rows.push({cells:row,line:start});row=[];insist(rows.length<=LIMIT.rows,'Слишком много строк.',loc());};
 for(let i=0;i<text.length;i++){const c=text[i];
  if(state===1){if(c==='"'){if(text[i+1]==='"'){add('"');i++;}else state=2;}else{add(c);if(c==='\n')physical++;else if(c==='\r'&&text[i+1]!=='\n')physical++;}continue;}
  if(c===delimiter){col();continue;}
  if(c==='\r'||c==='\n'){end();if(c==='\r'&&text[i+1]==='\n')i++;physical++;start=physical;continue;}
  if(state===2)throw new ImportError('Лишний символ после закрывающей кавычки.',loc());
  if(c==='"'){insist(state===0&&cell==='','Кавычка внутри неэкранированной ячейки.',loc());state=1;}
  else{state=3;add(c);}
 }
 insist(state!==1,'Незакрытая кавычка.',loc());if(row.length||cell.length||state!==0)end();
 insist(rows.length,'Пустой CSV.',{file});return rows;
}
export function csvEncode(rows,delimiter=','){return rows.map(r=>r.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(delimiter)).join('\r\n')+'\r\n';}
function header(rows,fields,file){const h=rows[0].cells;insist(h.length===fields.length&&new Set(h).size===h.length&&fields.every(k=>h.includes(k)),'Неверные, лишние, повторяющиеся или отсутствующие заголовки.',{file,row:1,field:'header'});return h;}
function records(rows,fields,file,decode){
 const h=header(rows,['__profile',...fields],file),out=[];
 for(const row of rows.slice(1)){insist(row.cells.length===h.length,'Число ячеек отличается от заголовка.',{file,row:row.line});const r=Object.fromEntries(h.map((k,i)=>[k,row.cells[i]]));out.push(decode(r,row.line));}
 return out;
}
const key=(...v)=>JSON.stringify(v);
export function decodeFlat(text,delimiter,file){
 const parsed=parseCSV(text,delimiter,file);
 const rows=records(parsed,FLAT,file,(r,line)=>{
  const p=r.__profile;insist(['canonical','spreadsheet-safe'].includes(p),'Неизвестный профиль CSV.',{file,row:line,field:'__profile'});
  return Object.fromEntries(FLAT.map(k=>{const loc={file,row:line,field:k};let v=r[k];if(NUM.has(k))v=integer(v,loc);else if(p==='spreadsheet-safe'){insist(v.startsWith('t:'),'Отсутствует обязательный префикс t:.',loc);v=v.slice(2);}return [k,v];}));
 });
 const profiles=new Set(parsed.slice(1).map(r=>r.cells[parsed[0].cells.indexOf('__profile')]));insist(profiles.size<=1,'Нельзя смешивать профили CSV.',{file});
 const seen=new Set(),classes=new Map(),students=new Map(),hours=new Map(),datasets=new Set(),groups=new Map();
 for(let i=0;i<rows.length;i++){
  const r=rows[i],loc={file,row:parsed[i+1].line};
  for(const k of FLAT.filter(x=>!NUM.has(x)))insist(r[k].length>0,'Обязательное текстовое поле пустое.',{...loc,field:k});
  insist(/^5\.1\.2\.(14|15|16|17|18)$/.test(r.goal_code)&&['ru','kk'].includes(r.language)&&['synthetic','imported'].includes(r.source_kind),'Неподдерживаемый код цели, язык или происхождение.',loc);
  insist(r.max_score>0&&r.pre_score>=0&&r.post_score>=0&&r.pre_score<=r.max_score&&r.post_score<=r.max_score&&r.actual_hours>=0,'Балл, максимум или часы вне допустимого диапазона.',loc);
  const k=key(r.student_id,r.goal_code);insist(!seen.has(k),'Повторная диагностика ученика по цели.',loc);seen.add(k);
  const cc=key(r.class_label,r.language,r.edition_id,r.pre_form_id,r.post_form_id,r.blueprint_id);insist(!classes.has(r.class_id)||classes.get(r.class_id)===cc,'Несогласованные сведения о классе.',loc);classes.set(r.class_id,cc);
  insist(!students.has(r.student_id)||students.get(r.student_id)===r.class_id,'Ученик указан в разных классах.',loc);students.set(r.student_id,r.class_id);
  const hk=key(r.class_id,r.goal_code);insist(!hours.has(hk)||hours.get(hk)===r.actual_hours,'Несогласованные фактические часы.',loc);hours.set(hk,r.actual_hours);
  datasets.add(key(r.dataset_id,r.source_kind));insist(datasets.size<=1,'CSV должен содержать один набор и один источник.',loc);
  if(!groups.has(r.goal_code))groups.set(r.goal_code,[]);groups.get(r.goal_code).push({pre:normalizeScore(r.pre_score,r.max_score),post:normalizeScore(r.post_score,r.max_score)});
 }
 return {kind:'limited',profile:[...profiles][0]??'empty',rows,summary:[...groups].sort().map(([goal,obs])=>({goal,...toWire(summarize(obs,null,null,70))})),counts:{rows:rows.length,students:students.size,classes:classes.size},warning:'Только наблюдаемые парные записи; порог 70% для предварительного просмотра. Состав, покрытие, задания, формы и планы не подтверждены. Сравнение изданий и оптимизатор недоступны.'};
}
export function flatten(d){
 const stu=new Map(d.students.map(r=>[r.student_id,r])),cls=new Map(d.classes.map(r=>[r.class_id,r])),frm=new Map(d.forms.map(r=>[r.form_id,r])),hrs=new Map(d.teaching_hours.map(r=>[key(r.class_id,r.goal_code),r.actual_hours]));
 return d.diagnoses.map(r=>{const c=cls.get(stu.get(r.student_id).class_id);return {dataset_id:d.metadata.dataset_id,student_id:r.student_id,class_id:c.class_id,class_label:c.label,language:c.language,goal_code:r.goal_code,edition_id:c.edition_id,actual_hours:hrs.get(key(c.class_id,r.goal_code)),pre_score:r.pre_score,post_score:r.post_score,max_score:r.max_score,pre_form_id:c.pre_form_id,post_form_id:c.post_form_id,blueprint_id:frm.get(c.pre_form_id).blueprint_id,source_kind:d.metadata.source_kind};});
}
export function encodeFlat(d,profile='spreadsheet-safe'){insist(['spreadsheet-safe','canonical'].includes(profile),'Неизвестный профиль.');return csvEncode([['__profile',...FLAT],...flatten(d).map(r=>[profile,...FLAT.map(k=>NUM.has(k)||profile==='canonical'?r[k]:'t:'+r[k])])]);}
export function encodeEntities(d,provenance){const out=Object.fromEntries(TABLES.map(k=>[k+'.csv',csvEncode([['__profile',...FIELDS[k]],...(SINGLE.has(k)?[d[k]]:d[k]).map(r=>['entity-json-v1',...FIELDS[k].map(f=>'j:'+JSON.stringify(r[f]))])])]));out['provenance.json']=JSON.stringify(readProvenance(provenance,d.metadata.source_kind),null,2);return out;}
export function decodeEntities(files,delimiter){
 const by=new Map(files.map(f=>[f.name,f]));insist(by.size===files.length,'Повторяющиеся имена файлов CSV.');
 insist(TABLES.every(k=>by.has(k+'.csv'))&&[...by.keys()].every(k=>TABLES.some(t=>k===t+'.csv')||k==='provenance.json'),'Требуются все 13 таблиц CSV с исходными именами (и необязательный provenance.json).');
 const d={},locations={};
 for(const k of TABLES){const file=k+'.csv',parsed=parseCSV(by.get(file).text,delimiter,file);locations[k]=parsed.slice(1).map(r=>r.line);
  const rows=records(parsed,FIELDS[k],file,(r,line)=>{insist(r.__profile==='entity-json-v1','Ожидается entity-json-v1.',{file,row:line});return Object.fromEntries(FIELDS[k].map(f=>{const loc={file,row:line,field:f};insist(r[f].startsWith('j:'),'Ожидается j:JSON.',loc);return [f,parseJSON(r[f].slice(2),loc)];}));});
  insist(!SINGLE.has(k)||rows.length===1,'Лист должен содержать ровно одну строку данных.',{file});d[k]=SINGLE.has(k)?rows[0]:rows;
 }
 return {dataset:d,locations,provenance:readProvenance(by.has('provenance.json')?parseJSON(by.get('provenance.json').text,{file:'provenance.json'}):undefined,d.metadata.source_kind)};
}
