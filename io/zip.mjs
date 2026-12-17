import {LIMIT,insist,utf8,isIntegerToken} from './contracts.mjs';
const table=Uint32Array.from({length:256},(_,i)=>{for(let j=0;j<8;j++)i=i&1?0xedb88320^(i>>>1):i>>>1;return i>>>0;});
export function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=table[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
const MAX_RATIO=300;
const allowed=name=>/^(?:\[Content_Types\]\.xml|_rels\/\.rels|docProps\/[A-Za-z0-9_.-]+\.xml|xl\/(?:workbook\.xml|metadata\.xml|styles\.xml|sharedStrings\.xml|theme\/[A-Za-z0-9_.-]+\.xml|featurePropertyBag\/[A-Za-z0-9_.-]+\.xml|_rels\/workbook\.xml\.rels|worksheets\/sheet[0-9]+\.xml))$/.test(name);
async function inflateBounded(bytes,size,method,loc){
 if(method===0){insist(bytes.length===size,'Неверный размер ZIP-записи.',loc);return bytes;}
 insist(typeof DecompressionStream==='function','Этот браузер не поддерживает безопасную распаковку XLSX. Используйте JSON или актуальный браузер.',loc);
 let reader;try{reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();}catch{insist(false,'Не поддерживается DEFLATE ZIP в текущем браузере.',loc);}
 try{const out=new Uint8Array(size);let used=0;for(;;){const {value,done}=await reader.read();if(done)break;insist(used+value.length<=size,'ZIP: фактический размер превышает заявленный.',loc);out.set(value,used);used+=value.length;}insist(used===size,'ZIP: фактический размер отличается от заявленного.',loc);return out;}finally{await reader.cancel().catch(()=>{});}
}
function extraSafe(bytes,v,start,len,loc){let j=start;while(j<start+len){insist(j+4<=start+len,'Повреждённое дополнительное поле ZIP.',loc);const tag=v.getUint16(j,true),n=v.getUint16(j+2,true);insist(tag!==1&&j+4+n<=start+len,'ZIP64 или повреждённое дополнительное поле запрещено.',loc);j+=4+n;}}
function xmlSafe(name,xml,counts,loc){
 insist(!/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(xml),'DTD и внешние сущности XML запрещены.',loc);
 insist(!/\bTargetMode\s*=/i.test(xml)&&!((name.endsWith('.rels')||name==='[Content_Types].xml')&&/(?:vbaProject|macroEnabled|externalLink|oleObject|activeX)/i.test(name==='[Content_Types].xml'?(xml.match(/<(?:[\w.-]+:)?Override(?=[\s/>])[^>]*>/gi)??[]).join(' '):xml)),'Внешние связи и активное содержимое запрещены.',loc);
 if(name.endsWith('.rels'))insist(!/Target\s*=\s*['"](?:[a-z]+:|\/\/|[^'"]*&)/i.test(xml),'Внешний адрес в связях XLSX запрещён.',loc);
 if(/^xl\/worksheets\//.test(name)){
  insist(!/<(?:[\w.-]+:)?f(?:[\s/>])/i.test(xml),'Формулы запрещены; замените их подтверждёнными значениями вручную.',loc);
  let r=0;for(const m of xml.matchAll(/<(?:[\w.-]+:)?row(?=[\s/>])[^>]*>/g)){r++;const rr=/\br\s*=\s*['"]([^'"]+)['"]/.exec(m[0])?.[1];if(rr)insist(/^[1-9]\d*$/.test(rr)&&Number(rr)<=LIMIT.rows,'Номер строки превышает предел.',loc);}insist(r<=LIMIT.rows,'Слишком много строк XLSX.',loc);
  const coordinates=new Set();
  for(const m of xml.matchAll(/<(?:[\w.-]+:)?c(?=[\s/>])[^>]*>/g)){counts.cells++;const coordinate=/\br\s*=\s*['"]([^'"]+)['"]/.exec(m[0])?.[1];if(coordinate){insist(/^[A-Z]{1,3}[1-9]\d*$/i.test(coordinate)&&!coordinates.has(coordinate.toUpperCase()),'Некорректная или повторяющаяся координата ячейки.',loc);coordinates.add(coordinate.toUpperCase());}}
  insist(!/<!--|<!\[CDATA\[/i.test(xml),'Комментарии/CDATA в листах не поддерживаются.',loc);
  let cells=0;
  for(const m of xml.matchAll(/<(?:[\w.-]+:)?c(?=[\s/>])([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:[\w.-]+:)?c\s*>)/g)){
   cells++;const attrs=m[1],body=m[2]??'',types=[...attrs.matchAll(/(?:^|\s)t\s*=\s*['"]([^'"]+)['"]/g)];insist(types.length<=1&&/\br\s*=\s*['"][A-Z]+[1-9]\d*['"]/i.test(attrs),'Некорректная ячейка.',loc);
   const t=types[0]?.[1]??'n',vs=[...body.matchAll(/<(?:[\w.-]+:)?v\s*>([\s\S]*?)<\/(?:[\w.-]+:)?v\s*>/g)];
   if(['n','s','b'].includes(t)){insist(vs.length<=1&&[...body.matchAll(/<(?:[\w.-]+:)?v(?=[\s/>])/g)].length===vs.length,'Некорректное числовое поле XLSX.',loc);if(vs.length)insist(isIntegerToken(vs[0][1])&&(t==='n'||Number(vs[0][1])>=0)&&(t!=='b'||['0','1'].includes(vs[0][1])),'Числовая ячейка должна содержать точное целое число.',loc);}
  }
  insist(cells===coordinates.size,'Некорректная структура ячеек XLSX.',loc);
  insist(counts.cells<=LIMIT.cells,'Слишком много ячеек XLSX.',loc);
  for(const m of xml.matchAll(/\b(?:r|ref)\s*=\s*['"]([^'"]+)['"]/g)){for(const q of m[1].matchAll(/([A-Z]{1,5})([0-9]{1,12})/gi)){let col=0;for(const c of q[1].toUpperCase())col=26*col+c.charCodeAt(0)-64;insist(col<=128&&Number(q[2])<=LIMIT.rows,'Координаты ячеек превышают предел.',loc);}}
 }
}
// Validates entire ZIP before handing it to SheetJS; only OOXML data parts supported.
export async function inspectXlsx(bytes,file='XLSX'){
 const loc={file};insist(bytes instanceof Uint8Array&&bytes.length>=22&&bytes.length<=LIMIT.file,'Некорректный размер XLSX.',loc);
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),u16=o=>v.getUint16(o,true),u32=o=>v.getUint32(o,true);
 let e=-1;for(let j=bytes.length-22;j>=Math.max(0,bytes.length-65557);j--)if(u32(j)===0x06054b50&&j+22+u16(j+20)===bytes.length){e=j;break;}
 insist(e>=0,'Повреждённый ZIP: отсутствует конец каталога.',loc);
 const n=u16(e+10),size=u32(e+12),offset=u32(e+16);insist(u16(e+4)===0&&u16(e+6)===0&&u16(e+8)===n&&n>0&&n<=LIMIT.entries&&offset+size===e,'Недопустимый ZIP-каталог, ZIP64 или многотомный архив.',loc);
 let p=offset,total=0;const seen=new Set(),spans=[],entries=[];let sheets=0;
 for(let i=0;i<n;i++){
  insist(p+46<=e&&u32(p)===0x02014b50,'Повреждённый центральный каталог.',loc);
  const flags=u16(p+8),method=u16(p+10),crc=u32(p+16),c=u32(p+20),u=u32(p+24),nl=u16(p+28),xl=u16(p+30),cl=u16(p+32),o=u32(p+42),next=p+46+nl+xl+cl;
  insist(next<=e&&u16(p+34)===0&&(flags&~0x80e)===0&&[0,8].includes(method),'Шифрованный, многотомный или неподдерживаемый ZIP.',loc);
  const name=utf8(bytes.subarray(p+46,p+46+nl),loc),where={file,sheet:name};insist(allowed(name)&&!seen.has(name),'Запрещённая или повторяющаяся часть XLSX.',where);seen.add(name);
  if(name.startsWith('xl/worksheets/'))sheets++;
  extraSafe(bytes,v,p+46+nl,xl,where);
  total+=u;insist(u<=LIMIT.part&&total<=LIMIT.unpacked&&(u===0||c>0&&u/c<=MAX_RATIO),'Предел распакованного размера или коэффициента сжатия превышен.',where);
  insist(o+30<=offset&&u32(o)===0x04034b50&&u16(o+6)===flags&&u16(o+8)===method,'Повреждённый локальный заголовок ZIP.',where);
  const ln=u16(o+26),lx=u16(o+28),start=o+30+ln+lx,end=start+c;insist(end<=offset&&ln===nl&&utf8(bytes.subarray(o+30,o+30+ln),where)===name,'Несовпадение имени или размера ZIP.',where);extraSafe(bytes,v,o+30+ln,lx,where);
  let boundary=end;
  if(flags&8){if(end+4<=offset&&u32(end)===0x08074b50)boundary+=4;insist(boundary+12<=offset&&u32(boundary)===crc&&u32(boundary+4)===c&&u32(boundary+8)===u,'Повреждённый ZIP descriptor.',where);boundary+=12;}
  else insist(u32(o+14)===crc&&u32(o+18)===c&&u32(o+22)===u,'Размер или CRC локальной записи не совпадает.',where);
  spans.push([o,boundary]);entries.push({name,method,crc,c,u,start,end,where});p=next;
 }
 insist(p===e&&sheets>0&&sheets<=LIMIT.sheets&&seen.has('[Content_Types].xml')&&seen.has('xl/workbook.xml')&&seen.has('_rels/.rels')&&seen.has('xl/_rels/workbook.xml.rels'),'Некорректная структура книги.',loc);
 spans.sort((a,b)=>a[0]-b[0]);let pos=0;for(const [a,b] of spans){insist(a===pos,'Перекрывающиеся или скрытые локальные записи ZIP.',loc);pos=b;}insist(pos===offset,'Лишние данные между ZIP-записями.',loc);
 const counts={cells:0};
 for(const x of entries){const raw=await inflateBounded(bytes.subarray(x.start,x.end),x.u,x.method,x.where);insist(crc32(raw)===x.crc,'Контрольная сумма ZIP не совпадает.',x.where);xmlSafe(x.name,utf8(raw,x.where),counts,x.where);}
 return {entries:n,sheets,unpacked_bytes:total,cells:counts.cells};
}
// Deterministic ZIP STORE for the exported bundle. UTF-8, no executable contents.
export function zipStore(files){
 const enc=new TextEncoder(),parts=[],central=[];let offset=0,csize=0;
 for(const [name,content] of Object.entries(files)){
  const nb=enc.encode(name),b=typeof content==='string'?enc.encode(content):content,crc=crc32(b),l=new Uint8Array(30+nb.length),v=new DataView(l.buffer);
  v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint32(14,crc,true);v.setUint32(18,b.length,true);v.setUint32(22,b.length,true);v.setUint16(26,nb.length,true);l.set(nb,30);
  const c=new Uint8Array(46+nb.length),w=new DataView(c.buffer);w.setUint32(0,0x02014b50,true);w.setUint16(4,20,true);w.setUint16(6,20,true);w.setUint16(8,0x800,true);w.setUint32(16,crc,true);w.setUint32(20,b.length,true);w.setUint32(24,b.length,true);w.setUint16(28,nb.length,true);w.setUint32(42,offset,true);c.set(nb,46);central.push(c);csize+=c.length;parts.push(l,b);offset+=l.length+b.length;
 }
 const end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,central.length,true);v.setUint16(10,central.length,true);v.setUint32(12,csize,true);v.setUint32(16,offset,true);
 const out=new Uint8Array(offset+csize+22);let p=0;for(const b of [...parts,...central,end]){out.set(b,p);p+=b.length;}return out;
}
