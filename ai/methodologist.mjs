import {originWarning} from './provenance.mjs';
import {Rational} from '../src/statistics.mjs';
import {validateEvidence,METRICS} from './evidence.mjs';
import {INTENTS,DURATIONS} from './context.mjs';
export const INTERPRETATIONS={
 overview:'Доля освоенных ученико-целей отличается от среднего итогового балла. Проблемные цели определяются по дефициту освоения, с учётом качества выборки.',
 goal:'Сопоставьте долю достигших индивидуального порога с целевой долей. Если цель проблемная, это основание для дополнительной диагностики, а не доказательство конкретной ошибки.',
 comparison:'Пары сравниваются по языку, периоду, совместимости диагностик, покрытию и входной дистанции. Взвешенные приросты описывают наблюдаемые различия; разнонаправленные результаты языковых групп требуют отдельного анализа.',
 sensitivity:'Изменение допустимой входной дистанции меняет состав допустимых пар. Сравнивайте не только прирост, но и состав групп и количество пар.',
 planning:'Рекомендация учитывает дефицит освоения, надёжность данных и границы часов. Донор выбирается с низким риском, получатель — с высоким допустимым приоритетом. Проверьте допустимость и бюджет.',
 accepted:'Это явно принятый методистом снимок, а не фактическое внедрение в школе. Ручные изменения не обязательно соответствуют автоматическому приоритету.'
};
export const RECOMMENDATIONS={
 diagnose:'Проведите короткую входную проверку по выбранной цели; попросите ученика объяснить ход решения.',
 differentiate:'Разделите упражнения по уровню: сначала опора на образец, затем самостоятельное решение и объяснение.',
 formative:'Используйте мини-проверку в конце занятия, затем уточните план по фактическим ответам.',
 compare_conditions:'Соберите сведения о методике преподавания, фактических часах и диагностических формах отдельно по языкам.',
 collect_more:'Уточните ожидаемый состав, пропуски диагностики и исходные распределения; расширьте число классов.',
 review_plan:'Проверьте минимумы, максимумы, блокировки и бюджет; обсудите предложенный перенос с преподавателями.',
 fractions:'Проверьте гипотезу о затруднениях при приведении к общему знаменателю: сравните дроби на числовой прямой, затем через общий знаменатель и обратную проверку.',
 reduction:'Попросите найти общий делитель числителя и знаменателя, затем проверить равенство исходной и сокращённой дробей.',
 denominator:'Предложите преобразовать дробь к заданному знаменателю и объяснить, почему её значение не изменилось.',
 same_denominator:'Проверьте, сохраняется ли знаменатель при сложении и вычитании дробей с одинаковым знаменателем.',
 different_denominator:'Отработайте общий знаменатель, затем сложение или вычитание и сокращение результата.'
};
const topic={'5.1.2.14':'reduction','5.1.2.15':'denominator','5.1.2.16':'fractions','5.1.2.17':'same_denominator','5.1.2.18':'different_denominator'};
export const LIMITATIONS={
 source:'Синтетический набор не является результатом исследования школ. Импортированный источник также требует проверки происхождения.',
 causal:'Наблюдаемая разница не доказывает причинное влияние учебника. Возможны различия преподавателей, методик, часов и исходных распределений.',
 measurement:'Психометрическая эквивалентность диагностик не доказана; малые выборки и пропуски ограничивают выводы.',
 forecast:'Перераспределение часов не гарантирует прирост; параметры — настройки прототипа, не государственные нормативы.',
 errors:'Индивидуальные ответы не анализируются помощником: типичные ошибки — педагогические гипотезы, не наблюдаемые ошибки.',
 scope:'При пустом или ненадёжном срезе не делайте уверенных выводов; соберите недостающие данные.'
};
export const FOLLOW_UP={diagnostic:'Какие данные нужны для более надёжной оценки?',practice:'Какие упражнения предложить для повторения?',lesson:'Как организовать занятие повторения?',limitations:'Какие ограничения есть у анализа?'};
const uniq=x=>[...new Set(x)];
export function allowed(e,intent){
 const goals=e.scope.goal_codes??[];
 const target=goals.length===1?topic[goals[0]]:null;
 const recommendations=uniq(['diagnose','differentiate','formative','collect_more',...(target?[target]:[]),...(['comparison','sensitivity'].includes(e.context)?['compare_conditions']:[]),...(['planning','accepted'].includes(e.context)?['review_plan']:[])]);
 return {recommendations,interpretations:[e.context],limitations:Object.keys(LIMITATIONS),followups:Object.keys(FOLLOW_UP),lesson: intent==='lesson'&&goals.length===1?'repeat':'none'};
}
export function responseSchema(e,intent,duration){
 const a=allowed(e,intent),ids=e.facts.map(x=>x.evidence_id),en=values=>({type:'string',enum:values}),arr=(values,max)=>({type:'array',items:en(values),maxItems:max});
 const properties={schema_version:en(['1.0']),context_fingerprint:en([e.fingerprint]),summary:en([intent]),findings:arr(ids,Math.max(30,e.anchors.length)),evidence_refs:arr(ids,Math.max(30,e.anchors.length)),interpretation:arr(a.interpretations,1),pedagogical_recommendations:arr(a.recommendations,a.recommendations.length),lesson_plan:en([a.lesson]),limitations:arr(a.limitations,a.limitations.length),follow_up_questions:arr(a.followups,a.followups.length)};
 // All properties required; no arbitrary prose, numbers, units, or scope may come from a model.
 return {type:'object',additionalProperties:false,properties,required:Object.keys(properties)};
}
export function validateResponse(r,e,intent,duration){
 validateEvidence(e);
 if(!INTENTS.includes(intent)||!DURATIONS.includes(duration))throw Error('INVALID_INTENT');
 const schema=responseSchema(e,intent,duration);
 if(!r||typeof r!=='object'||Array.isArray(r)||Object.keys(r).sort().join()!==schema.required.slice().sort().join())throw Error('RESPONSE_SCHEMA');
 for(const [key,rule] of Object.entries(schema.properties)){
  const v=r[key];if(rule.type==='string'){if(!rule.enum.includes(v))throw Error('RESPONSE_'+key);}
  else if(!Array.isArray(v)||v.length>rule.maxItems||new Set(v).size!==v.length||v.some(x=>!rule.items.enum.includes(x)))throw Error('RESPONSE_'+key);
 }
 if(!r.findings.length||e.anchors.some(id=>!r.findings.includes(id))||r.evidence_refs.length!==r.findings.length||r.findings.some(id=>!r.evidence_refs.includes(id))||!r.interpretation.includes(e.context)||Object.keys(LIMITATIONS).some(id=>!r.limitations.includes(id))||!r.pedagogical_recommendations.length)throw Error('INCOMPLETE_EVIDENCE');
 return structuredClone(r);
}
export function localMethodologist(e,intent='explain',duration=45){
 const a=allowed(e,intent);
 const r={schema_version:'1.0',context_fingerprint:e.fingerprint,summary:intent,findings:[...e.anchors],evidence_refs:[...e.anchors],interpretation:a.interpretations,pedagogical_recommendations:a.recommendations,lesson_plan:a.lesson,limitations:a.limitations,follow_up_questions:a.followups};
 return validateResponse(r,e,intent,duration);
}
function compare(a,b){const left=a[0]*b[1],right=b[0]*a[1];return left===right?'=':left>right?'>':'<';}
const fraction=q=>q.d===1n?String(q.n):q.n+'/'+q.d;
export function practiceExamples(code){
 const q=(n,d)=>new Rational(BigInt(n),BigInt(d));
 if(code==='5.1.2.16')return [[[[3,4],[5,6]],'3/4 ? 5/6'],[[[5,8],[2,3]],'5/8 ? 2/3'],[[[7,3],[9,4]],'2 1/3 ? 2 1/4'],[[[4,6],[2,3]],'4/6 ? 2/3']].map(([[a,b],question])=>({question,answer:compare(a,b)}));
 if(code==='5.1.2.14')return [[6,8],[9,12],[12,18]].map(([n,d])=>({question:'Сократите '+n+'/'+d,answer:fraction(q(n,d))}));
 if(code==='5.1.2.15')return [[2,3,12],[3,5,20],[5,8,24]].map(([n,d,target])=>({question:n+'/'+d+' = ?/'+target,answer:String(q(n,d).mulInt(target).n)}));
 if(code==='5.1.2.17'||code==='5.1.2.18'){
 const pairs=code==='5.1.2.17'?[[1,5,2,5,'+'],[4,7,2,7,'−']]:[[1,3,1,4,'+'],[5,6,1,4,'−']];
 return pairs.map(([a,b,c,d,op])=>({question:a+'/'+b+' '+op+' '+c+'/'+d,answer:fraction(op==='+'?q(a,b).add(q(c,d)):q(a,b).sub(q(c,d)))}));
 }return [];
}
export function lessonPlan(e,duration){
 if(!DURATIONS.includes(duration)||e.scope.goal_codes.length!==1)throw Error('LESSON_SCOPE');
 const code=e.scope.goal_codes[0];
 // Explicit minutes, not academic-hour conversion. Allocate residual to practice.
 const stages=code==='5.1.2.16'?[['Краткая диагностика: сравнение дробей',5],['Общий знаменатель и числовая прямая',10],['Практика: сравнение дробей и смешанных чисел',duration-25],['Формирующее оценивание: объяснение решения',5],['Итоговая мини-диагностика',5]]:[['Краткая диагностика',5],['Объяснение с образцом',10],['Дифференцированная практика',duration-25],['Формирующее оценивание',5],['Итоговая мини-диагностика',5]];
 const samples=practiceExamples(code);
 return {goal_code:code,duration_minutes:duration,objective:'Уточнить понимание выбранной цели и отработать объяснение решения.',stages:stages.map(([activity,minutes])=>({activity,minutes})),examples:samples};
}
export function factText(f){
 const v=f.value;
 const unit={percent:'%',pp:' п. п.',student:' уч.',class:' кл.',goal:' целей',edition:' изд.',pair:v===1?' пара':v>=2&&v<=4?' пары':' пар',academic_hour:' акад. ч',academic_hour_per_class:' акад. ч/класс',weight:'',score:''}[f.unit]??'';
 const numeric=typeof v==='number'||(v&&typeof v==='object'&&'decimal'in v);
 const value=v===null?'Нет данных':numeric?(f.metric.includes('gain_pp')||f.metric==='contrast_pp'?(typeof v==='number'?v:v.decimal)>0?'+':'':'')+new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(typeof v==='number'?v:v.decimal)+unit:typeof v==='boolean'?(v?'Да':'Нет'):Array.isArray(v)?v.length?v.map(x=>Array.isArray(x)?x.join(' ↔ '):x).join(', '):'Нет':v;
 return METRICS[f.metric][0]+': '+value;
}
export function renderModel(e,r,intent,duration){
 const valid=validateResponse(r,e,intent,duration),map=new Map(e.facts.map(x=>[x.evidence_id,x]));
 return {facts:valid.findings.map(id=>map.get(id)),interpretation:valid.interpretation.map(id=>INTERPRETATIONS[id]),recommendations:valid.pedagogical_recommendations.map(id=>RECOMMENDATIONS[id]),limitations:[originWarning(e.provenance),...valid.limitations.map(id=>LIMITATIONS[id])],followups:valid.follow_up_questions.map(id=>FOLLOW_UP[id]),lesson:valid.lesson_plan==='repeat'?lessonPlan(e,duration):null,practice:intent==='practice'&&e.scope.goal_codes.length===1?practiceExamples(e.scope.goal_codes[0]):[]};
}
