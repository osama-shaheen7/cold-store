/*
 * منطق البرنامج النقي (src/logic.js) — نسخة 1.0.18
 * -----------------------------------------------
 * كل الحسابات اللي فلوس العميل بتتوقف عليها: دورات الشهر من تاريخ الدخول
 * (مفيش يوم بيتحسب في دورتين، ومفيش فترة سماح)، الصرف FIFO من الأقدم،
 * الوزن بالطن، مبلغ الفاتورة بالقرش، ومصاريف التعتيق والتنزيل مبلغ إجمالي
 * بيظهر في شهر الدخول بس (داخل إجمالي الفاتورة، وخارج المستحق للتلاجة).
 * مفيش هنا أي حاجة من الشاشة: لا document ولا localStorage ولا حفظ.
 *
 * الملف بيتحمّل بطريقتين:
 *  - في البرنامج (src/index.html): <script src="logic.js"> فبتتحول كل الدوال
 *    لعواميد عالمية بنفس الأسماء، وباقي كود الصفحة بينادي عليها زي ما كان.
 *  - في الاختبارات: require('../src/logic.js') فبيرجع object بالدوال.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  for (var k in api) { if (Object.prototype.hasOwnProperty.call(api, k)) root[k] = api[k]; }
  root.COLD_CORE = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
'use strict';
/* ================= حسابات نقية (تتختبر لوحدها) ================= */
var MONTHS=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
var DAYS=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
var AR='٠١٢٣٤٥٦٧٨٩', FA='۰۱۲۳۴۵۶۷۸۹';
/* حدود واقعية: أي قيمة براها تعتبر بيانات فاسدة أو غلطة إدخال، مش مبلغ يطلع Infinity */
var LIM={kg:1000,cartons:1000000,price:1000000,handling:100000,handlingAmount:100000000,amount:1000000000000,
  seq:1000000000,name:120,store:100,companies:500,types:500,grades:200,
  cons:50000,issues:50000,lines:500,prices:20000,issued:10000,backupBytes:26214400};
function map0(){return Object.create(null);} /* خريطة من غير prototype: «constructor» و«__proto__» مفاتيح عادية */
function toAr(s){return String(s).replace(/[0-9]/g,function(d){return AR[+d];}).replace(/\./g,'٫');}
function fromDigits(s){return String(s).replace(/[٠-٩]/g,function(d){return String(AR.indexOf(d));}).replace(/[۰-۹]/g,function(d){return String(FA.indexOf(d));}).replace(/٫/g,'.');}
/* رقم عشري صريح بس: 0x64 و1e3 وInfinity مش أعداد عندنا، لا في الإدخال ولا في الاسترجاع */
function num(v){
  if(v===null||v===undefined||typeof v==='boolean'||typeof v==='object')return NaN;
  var s=fromDigits(String(v)).replace(/[٬\s]/g,'').trim();
  /* الفاصلة: فاصل آلاف بس لو الشكل 1,000 أو 1,000.50، ولو 21,4 أو 280,50 فهي علامة عشرية */
  if(/^[+-]?\d{1,3}(,\d{3})+(\.\d*)?$/.test(s))s=s.replace(/,/g,'');
  else if(/^[+-]?\d+,\d+$/.test(s))s=s.replace(',','.');
  else if(s.indexOf(',')>=0)return NaN;
  if(!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(s))return NaN;
  var n=Number(s);return isFinite(n)?n:NaN;
}
function n0(v){var n=num(v);return isFinite(n)?n:0;}
function expandExp(s){
  var m=/^([+-]?)(\d+)(?:\.(\d+))?[eE]([+-]?\d+)$/.exec(s);if(!m)return s;
  var digits=m[2]+(m[3]||''),point=m[2].length+(+m[4]),out;
  if(point<=0)out='0.'+Array(1-point).join('0')+digits;
  else if(point>=digits.length)out=digits+Array(point-digits.length+1).join('0');
  else out=digits.slice(0,point)+'.'+digits.slice(point);
  return m[1]+out;
}
function fmt(n,dec,arabic){
  if(n===null||n===undefined||typeof n!=='number'||!isFinite(n))return '';
  var s;
  if(Math.abs(n)>=1e21)s=expandExp(String(n)); /* مفيش 1e+21 في وش العميل */
  else s=n.toFixed(dec==null?2:dec);
  if(s.indexOf('.')>-1){s=s.replace(/0+$/,'').replace(/\.$/,'');}
  if(s==='-0')s='0';
  var p=s.split('.'); p[0]=p[0].replace(/\B(?=(\d{3})+(?!\d))/g,',');
  var out=p.join('.');
  return arabic===false?out:toAr(out);
}
/* عرض الرقم زي ما هو بالظبط (من غير تدوير يخبي كسور): سعر 280.5 يفضل 280.5 */
function fmtExact(n,arabic){
  if(n===null||n===undefined||typeof n!=='number'||!isFinite(n))return '';
  var s=expandExp(String(n));
  if(s.indexOf('.')>-1)s=s.replace(/0+$/,'').replace(/\.$/,'');
  if(s==='-0')s='0';
  var p=s.split('.');p[0]=p[0].replace(/\B(?=(\d{3})+(?!\d))/g,',');
  var out=p.join('.');
  return arabic===false?out:toAr(out);
}
/* ===== تقريب قرش عشري دقيق =====
   الحساب بالعشري الصحيح (BigInt) مش float، فالنصف بالظبط بيطلع لفوق دايماً:
   255 كرتونة × 12.25 كجم × 300 جنيه/طن = 937.125 → 937.13 مش 937.12 */
function decParts(v){
  var s=fromDigits(String(v==null?'':v)).replace(/[٬\s]/g,'').trim();
  /* نفس قاعدة num(): 1,000 فاصل آلاف و21,4 علامة عشرية */
  if(/^[+-]?\d{1,3}(,\d{3})+(\.\d*)?$/.test(s))s=s.replace(/,/g,'');
  else if(/^[+-]?\d+,\d+$/.test(s))s=s.replace(',','.');
  else if(s.indexOf(',')>=0)return null;
  s=expandExp(s);
  var m=/^([+-]?)(\d+)(?:\.(\d*))?$/.exec(s);
  if(!m)return null;
  return {neg:m[1]==='-',digits:(m[2]+(m[3]||'')).replace(/^0+(?=\d)/,''),scale:(m[3]||'').length};
}
/* قروش = حاصل ضرب العوامل × 10^mulPow، مقربة لأقرب قرش (النصف لفوق) */
function piastersOf(factors,mulPow){
  var parts=[],i,p;
  for(i=0;i<factors.length;i++){p=decParts(factors[i]);if(!p)return NaN;parts.push(p);}
  if(typeof BigInt==='undefined'){
    var prod=1;for(i=0;i<factors.length;i++)prod*=n0(factors[i]);
    return Math.round(prod*Math.pow(10,mulPow)+1e-9);
  }
  var prodB=BigInt(1),scale=0,neg=false;
  for(i=0;i<parts.length;i++){prodB*=BigInt(parts[i].digits);scale+=parts[i].scale;if(parts[i].neg)neg=!neg;}
  var exp=mulPow-scale,q;
  if(exp>=0)q=prodB*BigInt('1'+Array(exp+1).join('0'));
  else{
    var div=BigInt('1'+Array(-exp+1).join('0'));
    q=prodB/div;
    if((prodB%div)*BigInt(2)>=div)q+=BigInt(1); /* النصف بالظبط يطلع لفوق */
  }
  var n=Number(q);
  return neg?-n:n;
}
/* مبلغ تخزين سطر: كراتين × كجم / 1000 × سعر الطن، بالقرش الدقيق */
function linePiasters(cartons,kg,price){return piastersOf([cartons,kg,price],-1);}
function lineAmount(cartons,kg,price){var p=linePiasters(cartons,kg,price);return isFinite(p)?p/100:NaN;}
/* مصاريف تعتيق وتنزيل الجديدة مبلغ مقطوع: يكتب 5000 تتحسب 5000.
   البيانات القديمة المتسجلة بسعر للكرتونة تفضل مقروءة بنفس مبلغها:
   handlingRate القديم × عدد الكراتين، لحد ما الرسالة تتعدل وتتحفظ كمبلغ. */
function handlingPiasters(rate,cartons){return piastersOf([rate,cartons],2);}
function handlingAmount(rate,cartons){var p=handlingPiasters(rate,cartons);return isFinite(p)?p/100:NaN;}
function handlingOf(c){
  if(!c)return null;
  if(c.handlingAmount!==undefined&&c.handlingAmount!==''&&num(c.handlingAmount)!==0){
    var amount=num(c.handlingAmount);
    if(!(amount>0)||amount>LIM.handlingAmount)return {bad:true,mode:'lump',amount:NaN,piasters:NaN};
    var p=piastersOf([amount],2);
    return {mode:'lump',amount:isFinite(p)?p/100:NaN,piasters:p};
  }
  if(c.handlingRate===undefined||c.handlingRate===''||num(c.handlingRate)===0)return null;
  var rate=num(c.handlingRate);
  if(!(rate>0)||rate>LIM.handling)return {bad:true,mode:'rate',rate:rate,amount:NaN,piasters:NaN};
  var rp=handlingPiasters(rate,c.cartons);
  return {mode:'rate',rate:rate,amount:isFinite(rp)?rp/100:NaN,piasters:rp};
}
/* مجموع مبالغ مقربة للقرش أصلاً، من غير ما float يزود أو ينقص قرش */
function sumMoney(list){
  var total=0;
  (list||[]).forEach(function(v){var p=piastersOf([v],2);if(isFinite(p))total+=p;});
  return total/100;
}
function fnv1a(str){
  var h1=2166136261,h2=42424242;
  for(var i=0;i<str.length;i++){
    var c=str.charCodeAt(i);
    h1=Math.imul(h1^c,16777619);h2=Math.imul(h2+c,1597334677);
  }
  return (h1>>>0).toString(16)+'-'+(h2>>>0).toString(16);
}
function pad2(n){return (n<10?'0':'')+n;}
function iso(d){return d.getFullYear()+'-'+pad2(d.getMonth()+1)+'-'+pad2(d.getDate());}
function isoToday(){return iso(new Date());}
function validISODate(s){
  if(typeof s!=='string')return false;
  var m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(s); if(!m)return false;
  var y=+m[1],mo=+m[2],d=+m[3];
  return mo>=1&&mo<=12&&d>=1&&d<=lastDayNum(y,mo);
}
/* تاريخ مخزّن لازم يبقى في سنة معقولة، مش سنة 1200 ولا 9999 تكسر الدورات */
function auditDate(s,minY,maxY){
  if(!validISODate(s))return false;
  var y=+s.slice(0,4);
  return y>=(minY||2000)&&y<=(maxY||2100);
}
function parseISO(s){
  if(!validISODate(s))return null;
  var p=s.split('-'),d=new Date(+p[0],+p[1]-1,+p[2]);
  return isNaN(d.getTime())?null:d;
}
function addDaysISO(s,n){var d=parseISO(s);if(!d)return '';d.setDate(d.getDate()+n);return iso(d);}
function lastDayNum(y,m){return new Date(y,m,0).getDate();}
function lastDayISO(y,m){return y+'-'+pad2(m)+'-'+pad2(lastDayNum(y,m));}
function dateLong(s){var d=parseISO(s);if(!d)return '';return DAYS[d.getDay()]+' '+d.getDate()+' '+MONTHS[d.getMonth()]+' '+d.getFullYear();}
function dateLongAr(s){var d=parseISO(s);if(!d)return '';return DAYS[d.getDay()]+' '+toAr(d.getDate())+' '+MONTHS[d.getMonth()]+' '+toAr(d.getFullYear());} /* للورق المطبوع بس */
function dateShort(s){var d=parseISO(s);if(!d)return '';return d.getDate()+'/'+(d.getMonth()+1);}
function dateFull(s){var d=parseISO(s);if(!d)return '';return d.getDate()+' / '+(d.getMonth()+1)+' / '+d.getFullYear()+' م.';}
/* عرض تاريخ الورقة بس: اليوم أول عنصر في اتجاه يمين-لشمال فيظهر على اليمين ويتقرأ الأول */
function sheetDateShort(s){var d=parseISO(s);if(!d)return '';return '<span class="pdate"><span>'+toAr(d.getDate())+'</span><span class="sep">/</span><span>'+toAr(d.getMonth()+1)+'</span></span>';}
function sheetDateFull(s){var d=parseISO(s);if(!d)return '';return '<span class="pdate"><span>'+toAr(d.getDate())+'</span><span class="sep">/</span><span>'+toAr(d.getMonth()+1)+'</span><span class="sep">/</span><span>'+toAr(d.getFullYear())+'</span><span class="sep">م.</span></span>';}
function dmy(s){var d=parseISO(s);if(!d)return '';return d.getDate()+'/'+(d.getMonth()+1)+'/'+d.getFullYear();}
/* تاريخ الشاشة: أرقام لاتينية زي باقي أرقام الشاشة، واليوم على اليمين ويتقرأ الأول */
function screenDateFull(s){var d=parseISO(s);if(!d)return '';return '<span class="pdate"><span>'+d.getDate()+'</span><span class="sep">/</span><span>'+(d.getMonth()+1)+'</span><span class="sep">/</span><span>'+d.getFullYear()+'</span></span>';}
/* تاريخ الإنتاج: اليوم اختياري. شهر وسنة بس يتخزن YYYY-MM ويظهر شهر/سنة،
   وتاريخ كامل YYYY-MM-DD زي ما هو (البيانات القديمة شغالة). */
function validProdDate(s){
  if(typeof s!=='string')return false;
  var m=/^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(s); if(!m)return false;
  var y=+m[1],mo=+m[2];
  if(y<1950||y>2100||mo<1||mo>12)return false;
  return m[3]===undefined||(+m[3]>=1&&+m[3]<=lastDayNum(y,mo));
}
function parseProdEntry(day,month,year){
  var ds=String(day==null?'':day).trim(),ms=String(month==null?'':month).trim(),ys=String(year==null?'':year).trim();
  if(!ds&&!ms&&!ys)return '';
  var m=num(ms),y=num(ys);
  if(!ms||!ys||!isFinite(m)||!isFinite(y)||Math.floor(m)!==m||Math.floor(y)!==y)return null;
  if(y>=0&&y<100)y+=2000;
  if(y<1950||y>2100||m<1||m>12)return null;
  if(!ds)return y+'-'+pad2(m);
  var d=num(ds);
  if(!isFinite(d)||Math.floor(d)!==d||d<1||d>lastDayNum(y,m))return null;
  return y+'-'+pad2(m)+'-'+pad2(d);
}
function prodDateLong(s){
  if(!validProdDate(s))return '';
  var p=s.split('-');
  if(p.length===2)return MONTHS[+p[1]-1]+' '+p[0];
  return dateLong(s);
}
function screenProdDate(s){
  if(!validProdDate(s))return '';
  var p=s.split('-');
  if(p.length===2)return '<span class="pdate"><span>'+(+p[1])+'</span><span class="sep">/</span><span>'+p[0]+'</span></span>';
  return screenDateFull(s);
}
function sheetProdDate(s){
  if(!validProdDate(s))return '';
  var p=s.split('-');
  if(p.length===2)return '<span class="pdate"><span>'+toAr(+p[1])+'</span><span class="sep">/</span><span>'+toAr(p[0])+'</span><span class="sep">م.</span></span>';
  return sheetDateFull(s);
}
/* تاريخ الدخول بيتكتب يوم/شهر/سنة صراحة، مش خانة متصفح ترتيبها شهر/يوم على ويندوز فتلخبط اليوم القديم */
function parseEntryDate(day,month,year){
  var d=num(day),m=num(month),y=num(year);
  if(!isFinite(d)||!isFinite(m)||!isFinite(y))return '';
  if(Math.floor(d)!==d||Math.floor(m)!==m||Math.floor(y)!==y)return '';
  if(y>=0&&y<100)y+=2000;
  if(y<2000||y>2100)return '';
  var iso=y+'-'+pad2(m)+'-'+pad2(d);
  return validISODate(iso)?iso:'';
}
/* دورة الشهر M لرسالة دخلت في entry:
   مفيش يوم يتحسب في دورتين. الدورة بتقفل يوم، واللي بعدها تبدأ اللي بعده.
   من = اليوم اللي بعد قفل الدورة اللي قبلها: نفس يوم الدخول في M،
        ولو M أقصر من يوم الدخول يبقى أول الشهر اللي بعده
        (31 يناير: دورة فبراير تبدأ 1 مارس، مش 28 فبراير).
   الى = نفس اليوم من الشهر اللي بعده ناقص يوم، ولو الشهر اللي بعده
        أقصر تقفل على آخر يوم فيه (31 يناير تخلص 28 فبراير).
   بتتحسب من تاريخ الدخول كل مرة، مش متسلسلة، فبترجع ليوم الدخول
   أول ما الشهر يسمح (31 مارس). */
function cycleRange(entry,y,m){
  if(!auditDate(entry)||Math.floor(y)!==y||Math.floor(m)!==m||y<2000||y>2101||m<1||m>12)return null;
  var d=parseISO(entry); if(!d)return null;
  var day=d.getDate(), from;
  if(day>lastDayNum(y,m)){
    var fy=m===12?y+1:y, fm=m===12?1:m+1;
    from=fy+'-'+pad2(fm)+'-01';
  }else{
    from=y+'-'+pad2(m)+'-'+pad2(day);
  }
  var ny=m===12?y+1:y, nm=m===12?1:m+1, last=lastDayNum(ny,nm), to;
  if(day>last){ to=ny+'-'+pad2(nm)+'-'+pad2(last); }
  else{ to=addDaysISO(ny+'-'+pad2(nm)+'-'+pad2(day),-1); }
  return {from:from,to:to};
}
function pk(t,g){return JSON.stringify([t,g]);} /* مفتاح مبيتصادمش لو الاسم فيه || */
/* طوابير FIFO لكل نوع ومقاس: مؤشر بيتحرك لقدام بس، فالصرف كله بيتحسب
   في مرور واحد بدل إعادة مسح كل الرسايل مع كل سطر صرف (نفس النتيجة بالظبط). */
function fifoQueues(cons){
  var q=map0();
  cons.forEach(function(c){
    var k=pk(c.type,c.grade);
    if(!q[k])q[k]={list:[],i:0};
    q[k].list.push(c);
  });
  return q;
}
/* خصم need كرتونة FIFO من رسايل دخلت لغاية يوم الصرف. بيرجع الباقي اللي متخصمش
   والطن والدفعات اللي اتاخدت منها (لأوزان كل رسالة لوحدها). */
function fifoTake(q,rem,type,grade,date,need){
  var tons=0,lots=[],qq=q[pk(type,grade)];
  if(qq)while(need>0&&qq.i<qq.list.length){
    var c=qq.list[qq.i];
    if(c.date>date)break; /* الصرف ميخصمش من رسالة لسه مدخلتش، واللي بعدها أحدث منها */
    var a=rem[c.id];
    if(!(a>0)){qq.i++;continue;}
    var take=Math.min(a,need);rem[c.id]=a-take;need-=take;
    tons+=take*n0(c.kg)/1000;lots.push({take:take,kg:n0(c.kg)});
    if(!(rem[c.id]>0))qq.i++;
  }
  return {need:need,tons:tons,lots:lots};
}
function cmpEv(a,b){return a.date===b.date?((a.seq||0)-(b.seq||0)):(a.date<b.date?-1:1);}
function consOf(st,cid){return st.cons.filter(function(c){return c.company===cid;}).sort(cmpEv);}
function issuesOf(st,cid){return st.issues.filter(function(i){return i.company===cid&&!i.noIssue;}).sort(cmpEv);}
/* الباقي لكل رسالة FIFO. mode: 'before' رسايل وصرف قبل cutoff بس | 'atStart' رسايل لغاية cutoff وصرف قبله بس | 'through' رسايل وصرف لغاية cutoff | 'all' الكل */
function remainRows(st,cid,cutoff,mode){
  var cons=consOf(st,cid).filter(function(c){
    if(mode==='before')return c.date<cutoff;
    if(mode==='atStart'||mode==='through')return c.date<=cutoff;
    return true;
  });
  var rem=map0(); cons.forEach(function(c){rem[c.id]=n0(c.cartons);});
  var queues=fifoQueues(cons);
  issuesOf(st,cid).forEach(function(is){
    if(mode==='through'){if(!(is.date<=cutoff))return;}
    else if(mode!=='all'&&!(is.date<cutoff))return;
    (is.lines||[]).forEach(function(ln){
      var need=n0(ln.cartons); if(need<=0)return;
      fifoTake(queues,rem,ln.type,ln.grade,is.date,need);
    });
  });
  return cons.map(function(c){return {c:c,rem:rem[c.id]};});
}
function pairOrder(st,t,g){
  var ti=st.types.map(function(x){return x.name;}).indexOf(t); if(ti<0)ti=999;
  var gi=st.grades.indexOf(g); if(gi<0)gi=999;
  return ti*1000+gi;
}
function agg(st,rows){
  var m=map0(),out=[];
  rows.forEach(function(r){
    if(!(r.rem>0))return;
    var c=r.c,key=pk(c.type,c.grade);
    if(!m[key]){m[key]={type:c.type,grade:c.grade,cartons:0,tons:0,kg:n0(c.kg),kgMin:n0(c.kg),kgMax:n0(c.kg),prodDates:[]};out.push(m[key]);}
    if(n0(c.kg)<m[key].kgMin)m[key].kgMin=n0(c.kg);
    if(n0(c.kg)>m[key].kgMax)m[key].kgMax=n0(c.kg);
    m[key].kg=m[key].kgMin===m[key].kgMax?m[key].kgMin:null; /* أوزان مختلفة: مفيش وزن واحد يمثل الكل */
    if(c.prodDate&&m[key].prodDates.indexOf(c.prodDate)<0)m[key].prodDates.push(c.prodDate);
    m[key].cartons+=r.rem; m[key].tons+=r.rem*n0(c.kg)/1000;
  });
  out.sort(function(a,b){var d=pairOrder(st,a.type,a.grade)-pairOrder(st,b.type,b.grade);return d||(a.type<b.type?-1:a.type>b.type?1:0);});
  return out;
}
function stockBefore(st,cid,date){return agg(st,remainRows(st,cid,date,'before'));}
/* رصيد الشاشة لحد النهاردة بس: حركة تاريخها لسه ما جاش (دخول أو صرف) متغيّرش رصيد النهاردة */
function balanceOf(st,cid,asOf){
  var a=agg(st,remainRows(st,cid,asOf||isoToday(),'through')),cart=0,ton=0;
  a.forEach(function(x){cart+=x.cartons;ton+=x.tons;});
  return {cartons:cart,tons:ton,rows:a};
}
/* الموجود في التلاجة: كل رسالة سطر لوحدها (مش متجمعة بالنوع والمقاس)،
   الباقي لكل رسالة بعد الصرف FIFO، واللي باقيها صفر متظهرش.
   الترتيب: النوع والمقاس، وجواهم الأقدم دخولًا الأول. */
function stockRows(st,cid,asOf){
  var out=remainRows(st,cid,asOf||isoToday(),'through')
    .filter(function(r){return r.rem>0;})
    .map(function(r){var c=r.c;return {id:c.id,type:c.type,grade:c.grade,date:c.date,
      prodDate:c.prodDate||'',cartons:r.rem,kg:n0(c.kg),tons:r.rem*n0(c.kg)/1000,seq:c.seq||0};});
  out.sort(function(a,b){
    var d=pairOrder(st,a.type,a.grade)-pairOrder(st,b.type,b.grade);
    if(d)return d;
    if(a.type!==b.type)return a.type<b.type?-1:1;
    if(a.date!==b.date)return a.date<b.date?-1:1;
    return a.seq-b.seq;
  });
  return out;
}
/* وارد يوم معين (النهاردة افتراضيًا): اللي دخل في اليوم ده بس،
   مش الموجود كله، ومش بيقل بالصرف اللي حصل في نفس اليوم. */
function incomingOf(st,cid,date){
  var d=date||isoToday();
  var rows=consOf(st,cid).filter(function(c){return c.date===d;})
    .map(function(c){return {c:c,rem:n0(c.cartons)};});
  var a=agg(st,rows),cart=0,ton=0;
  a.forEach(function(x){cart+=x.cartons;ton+=x.tons;});
  return {date:d,cartons:cart,tons:ton,rows:a};
}
/* الرصيد مينفعش يبقى سالب في أي يوم — إعادة حساب من الأول */
function validate(st){
  var bad=null;
  st.companies.forEach(function(co){
    if(bad)return;
    var bal=map0(),events=[];
    consOf(st,co.id).forEach(function(c){events.push({date:c.date,seq:c.seq||0,kind:0,key:pk(c.type,c.grade),type:c.type,grade:c.grade,d:n0(c.cartons)});});
    issuesOf(st,co.id).forEach(function(is){(is.lines||[]).forEach(function(l){
      events.push({date:is.date,seq:is.seq||0,kind:1,key:pk(l.type,l.grade),type:l.type,grade:l.grade,d:-n0(l.cartons)});
    });});
    events.sort(function(a,b){return a.date===b.date?(a.kind-b.kind||a.seq-b.seq):(a.date<b.date?-1:1);});
    for(var i=0;i<events.length;i++){
      var e=events[i]; bal[e.key]=(bal[e.key]||0)+e.d;
      if(bal[e.key]<0){bad={company:co.id,date:e.date,type:e.type,grade:e.grade};return;}
    }
  });
  return bad;
}
/* أقصى صرف في يوم معين من غير ما أي يوم بعده يبقى سالب */
function maxIssue(st,cid,date,type,grade){
  var key=pk(type,grade),arr=0,iss=0,best=Infinity;
  var dates=map0();
  consOf(st,cid).forEach(function(c){if(pk(c.type,c.grade)===key)dates[c.date]=1;});
  issuesOf(st,cid).forEach(function(is){(is.lines||[]).forEach(function(l){if(pk(l.type,l.grade)===key)dates[is.date]=1;});});
  dates[date]=1;
  Object.keys(dates).sort().forEach(function(d){
    consOf(st,cid).forEach(function(c){if(c.date===d&&pk(c.type,c.grade)===key)arr+=n0(c.cartons);});
    if(d!==date)issuesOf(st,cid).forEach(function(is){if(is.date===d)(is.lines||[]).forEach(function(l){if(pk(l.type,l.grade)===key)iss+=n0(l.cartons);});});
    if(d>=date)best=Math.min(best,arr-iss);
  });
  return best===Infinity?0:Math.max(0,best);
}
/* طن آخر اليوم من رسايل الشركة والمقاس ده بالذات (FIFO)،
   مش من أول رسالة بنفس النوع عند أي شركة أو مقاس تاني */
function endTonsFor(row,out){
  var need=Math.max(0,n0(out)),tons=0;
  (row.lots||[]).forEach(function(lot){
    var take=Math.min(lot.cartons,need);need-=take;
    tons+=(lot.cartons-take)*lot.kg/1000;
  });
  return tons;
}
function dailyData(st,cid,date){
  var map=map0(),order=[];
  function row(type,grade){
    var k=pk(type,grade);
    if(!map[k]){map[k]={type:type,grade:grade,open:0,openT:0,inC:0,inT:0,out:'',max:0,kg:0,lots:[]};order.push(map[k]);}
    return map[k];
  }
  /* الرسايل الموجودة قبل صرف اليوم: دخول لغاية اليوم، وصرف قبل اليوم بس */
  remainRows(st,cid,date,'atStart').forEach(function(r){
    if(!(r.rem>0))return;
    var o=row(r.c.type,r.c.grade);
    o.lots.push({cartons:r.rem,kg:n0(r.c.kg),date:r.c.date});
    if(r.c.date<date){o.open+=r.rem;o.openT+=r.rem*n0(r.c.kg)/1000;}
    else{o.inC+=r.rem;o.inT+=r.rem*n0(r.c.kg)/1000;}
  });
  /* دخول نفس اليوم اللي اتصرف منه قبل كده في نفس اليوم لسه بيتحسب وارد */
  st.cons.forEach(function(c){
    if(c.company!==cid||c.date!==date)return;
    var o=row(c.type,c.grade),already=0;
    o.lots.forEach(function(l){if(l.date===date)already+=l.cartons;});
    if(already<n0(c.cartons)){ /* جزء اتصرف في تسجيل نفس اليوم */
      var missing=n0(c.cartons)-already;
      o.inC+=missing;o.inT+=missing*n0(c.kg)/1000;
      o.lots.push({cartons:missing,kg:n0(c.kg),date:date});
    }
  });
  var issue=null;
  st.issues.forEach(function(i){if(i.company===cid&&i.date===date)issue=i;});
  if(issue&&!issue.noIssue)(issue.lines||[]).forEach(function(l){row(l.type,l.grade).out=String(n0(l.cartons)||'');});
  order.sort(function(a,b){var d=pairOrder(st,a.type,a.grade)-pairOrder(st,b.type,b.grade);return d||(a.type<b.type?-1:a.type>b.type?1:0);});
  order.forEach(function(o){
    o.lots.sort(function(a,b){return a.date<b.date?-1:a.date>b.date?1:0;});
    o.kg=o.lots.length?o.lots[o.lots.length-1].kg:0;
    o.endT=endTonsFor(o,n0(o.out));
    o.max=maxIssue(st,cid,date,o.type,o.grade);
  });
  return {rows:order,issue:issue,date:date,cid:cid};
}
function priceKey(cid,y,m){return cid+'|'+y+'-'+pad2(m);}
/* فاتورة شهر M: صف لكل رسالة كميتها أول دورتها في M أكبر من صفر.
   العدد أول الدورة = كمية الدورة (الموجود أول الدورة) مش المتبقي.
   النوع بس، من غير المقاس. السعر لكل فاتورة، وتعديل السطر لكل فاتورة لوحدها. */
function invoiceData(st,cid,y,m){
  var monthEnd=lastDayISO(y,m);
  var priceRaw=st.price?st.price[priceKey(cid,y,m)]:undefined;
  var pp=num(priceRaw);
  var price=(isFinite(pp)&&pp>0&&pp<=LIM.price)?pp:0; /* سعر فاضي أو سالب أو ضخم = صفر، وبيتمنع من الطباعة تحت */
  var lines=[];
  /* العدد أول دورة كل رسالة بمرور FIFO واحد: الصرف بيتحرك لقدام مع بداية
     كل دورة بدل إعادة حساب الباقي من الأول لكل رسالة (نفس الأرقام، أسرع بكتير).
     الصرف قبل بداية الدورة بس هو اللي يخصم، ومن رسايل دخلت لغاية يوم الصرف. */
  var allCons=consOf(st,cid),cartAtStart=map0();
  (function(){
    var rem=map0();allCons.forEach(function(c){rem[c.id]=n0(c.cartons);});
    var queues=fifoQueues(allCons),issues=issuesOf(st,cid),ii=0;
    var targets=[];
    allCons.forEach(function(c){
      if(c.date>monthEnd)return;
      var cy=cycleRange(c.date,y,m); if(!cy)return;
      targets.push({c:c,cy:cy});
    });
    targets.sort(function(a,b){return a.cy.from<b.cy.from?-1:a.cy.from>b.cy.from?1:0;});
    targets.forEach(function(t){
      while(ii<issues.length&&issues[ii].date<t.cy.from){
        var is=issues[ii++];
        (is.lines||[]).forEach(function(ln){
          var need=n0(ln.cartons); if(need>0)fifoTake(queues,rem,ln.type,ln.grade,is.date,need);
        });
      }
      cartAtStart[t.c.id]=rem[t.c.id];
    });
  })();
  allCons.forEach(function(c){
    if(c.date>monthEnd)return;
    var cy=cycleRange(c.date,y,m); if(!cy)return;
    var cart=cartAtStart[c.id]||0;
    if(!(cart>0))return;
    /* مفيش فترة إعفاء: أي رسالة تدخل تتحسب دورتها كاملة مهما خرجت بدري،
       حتى لو طلعت تاني يوم. (تأكيد العميل 2026-12-28) */
    var tons=cart*n0(c.kg)/1000;
    var ov=st.linePrice?st.linePrice[priceKey(cid,y,m)+'|'+c.id]:undefined;
    var pr=num(ov); if(!isFinite(pr)||pr<0||pr>LIM.price)pr=price;
    var pias=linePiasters(cart,c.kg,pr);
    lines.push({i:lines.length+1,cid:c.id,type:c.type,grade:c.grade,kg:n0(c.kg),cartons:cart,tons:tons,
      from:cy.from,to:cy.to,price:pr,override:(ov==null||ov==='')?null:ov,
      amount:isFinite(pias)?pias/100:NaN});
  });
  var types=map0(),tons=0,storageP=0;
  lines.forEach(function(l){types[l.type]=1;tons+=l.tons;storageP+=linePiasters(l.cartons,l.kg,l.price);});
  /* مصاريف التعتيق والتنزيل مبلغ مقطوع في فاتورة شهر الدخول بس.
     الرسايل القديمة بسعر كرتونة بتتحسب بمبلغها القديم نفسه.
     بتزود إجمالي الفاتورة، ومبتدخلش في المستحق للثلاجة. */
  var handlingLines=[],handlingP=0,handlingBad=false;
  allCons.forEach(function(c){
    if(c.date.slice(0,7)!==y+'-'+pad2(m))return;
    var h=handlingOf(c);if(!h)return;
    if(h.bad||!isFinite(h.piasters)){handlingBad=true;return;}
    handlingLines.push({cid:c.id,type:c.type,grade:c.grade,date:c.date,cartons:n0(c.cartons),
      mode:h.mode,rate:h.mode==='rate'?h.rate:null,amount:h.amount});
    handlingP+=h.piasters;
  });
  var storage=storageP/100,handling=handlingP/100;
  /* «حتى تاريخ» على الورقة = تاريخ الفاتورة اللي فوق نفسه (آخر يوم في شهر الفاتورة)،
     زي ما أسامة وضّح 2026-12-28: التاريخ اللي تحت زي اللي فوق، مش يوم الطباعة. */
  var until=monthEnd;
  return {cid:cid,y:y,m:m,date:monthEnd,until:until,lines:lines,nTypes:Object.keys(types).length,
    tons:tons,storage:storage,handling:handling,handlingLines:handlingLines,handlingBad:handlingBad,
    amount:(storageP+handlingP)/100,due:storage,price:price,priceRaw:(priceRaw==null?'':String(priceRaw))};
}
/* منع طباعة/إصدار كشف غلط: فاضي، أو من غير سعر، أو بسعر سالب.
   بيرجع رسالة بالعربي أو null لو الكشف صالح للطباعة. */
function invoicePrintProblem(inv){
  if(!inv)return 'مفيش كشف أصلاً.';
  var nums=[inv.amount,inv.due,inv.handling,inv.tons];
  for(var q=0;q<nums.length;q++)
    if(typeof nums[q]!=='number'||!isFinite(nums[q])||nums[q]<0||nums[q]>LIM.amount)
      return 'فيه مبلغ مش معقول في الكشف — راجع الأعداد والأسعار قبل الطباعة.';
  if(inv.handlingBad)return 'مبلغ مصاريف التعتيق والتنزيل مكتوب غلط أو ضخم — صلّحه قبل الطباعة.';
  var hasLines=!!(inv.lines&&inv.lines.length);
  var hasHandling=(inv.handling||0)>0&&(inv.handlingLines||[]).length>0;
  if(!hasLines&&!hasHandling)return 'مفيش بنود في الكشف ده — مينفعش يتطبع فاضي.';
  var praw=String(inv.priceRaw==null?'':inv.priceRaw).trim();
  if(praw!==''){var p=num(praw);if(!isFinite(p)||p<0||p>LIM.price)return 'سعر الطن مكتوب غلط أو بالسالب أو ضخم — صلّحه قبل الطباعة.';}
  if(hasLines){
    for(var i=0;i<inv.lines.length;i++){
      var l=inv.lines[i];
      if(!isFinite(l.amount)||!isFinite(l.tons)||!isFinite(l.kg)||!isFinite(l.cartons)
        ||l.amount<0||l.amount>LIM.amount||l.kg<=0||l.kg>LIM.kg||l.cartons<=0||l.cartons>LIM.cartons)
        return 'فيه سطر بأعداد مش معقولة في الكشف — راجعه قبل الطباعة.';
      if(l.override!=null&&String(l.override).trim()!==''){
        var o=num(l.override);
        if(!isFinite(o)||o<0||o>LIM.price)return 'سعر الطن في سطر «'+l.type+'» مكتوب غلط أو بالسالب أو ضخم — صلّحه قبل الطباعة.';
      }
      if(!(l.price>0)||l.price>LIM.price)return 'اكتب سعر الطن قبل الطباعة — الكشف كده هيطلع بصفر.';
    }
  }
  if(!(inv.amount>0))return 'إجمالي الكشف صفر — راجع سعر الطن قبل الطباعة.';
  return null;
}
/* جدول الصرف بالتفصيل لفترة: كل يوم لوحده، وكل نوع-صنف ومقاس لوحده،
   وبعده ملخص الفترة لكل نوع، وفي الآخر الإجمالي. الطن FIFO من الرسايل بالأقدم. */
/* وزن الكرتونة لشركة ونوع ومقاس في تاريخ معين: أحدث وارد لغاية التاريخ ده،
   فالوارد اللي لسه هييجي في المستقبل ميغيّرش طن فترة قديمة */
function kgAsOf(st,cid,type,grade,date){
  var best=null;
  consOf(st,cid).forEach(function(c){
    if(c.type===type&&c.grade===grade&&c.date<=date&&n0(c.kg)>0)best=c;
  });
  if(best)return n0(best.kg);
  var t=(st.types||[]).filter(function(x){return x.name===type;})[0];
  return t?n0(t.kg):0;
}
function issueReportData(st,cid,from,to){
  /* طن الصرف من الرسايل نفسها FIFO بالأقدم، بوزن كل رسالة لوحدها،
     مش بوزن أحدث وارد — رسالتين لنفس النوع والمقاس بأوزان مختلفة
     الصرف بيطلع من الأقدم الأول زي الرصيد والفاتورة بالظبط.
     بنوزّع كل الصرف من الأول عشان صرف فترة قديمة يخصم من رسايله الصح. */
  var cons=consOf(st,cid),rem=map0();
  cons.forEach(function(c){rem[c.id]=n0(c.cartons);});
  var queues=fifoQueues(cons);
  var days=[],summary=map0(),order=[],totalCartons=0,totalTons=0;
  issuesOf(st,cid).forEach(function(is){
    var inRange=is.date>=from&&is.date<=to;
    var day=inRange?{date:is.date,lines:[],cartons:0,tons:0}:null;
    (is.lines||[]).forEach(function(l){
      var cart=n0(l.cartons),kgMin=null,kgMax=null,key=pk(l.type,l.grade);
      var taken=fifoTake(queues,rem,l.type,l.grade,is.date,cart);
      var need=taken.need,tons=taken.tons;
      taken.lots.forEach(function(lot){
        if(kgMin===null||lot.kg<kgMin)kgMin=lot.kg;
        if(kgMax===null||lot.kg>kgMax)kgMax=lot.kg;
      });
      if(need>0){ /* صرف أكبر من الموجود (بيانات مش سليمة): الباقي بوزن أحدث وارد لغاية اليوم */
        var kgF=kgAsOf(st,cid,l.type,l.grade,is.date);
        tons+=need*kgF/1000;
        if(kgF>0){if(kgMin===null||kgF<kgMin)kgMin=kgF;if(kgMax===null||kgF>kgMax)kgMax=kgF;}
      }
      if(!day)return;
      var kg=(kgMin!==null&&kgMin===kgMax)?kgMin:null;
      day.lines.push({type:l.type,grade:l.grade,cartons:cart,kg:kg,kgMin:kgMin,kgMax:kgMax,tons:tons});
      day.cartons+=cart;day.tons+=tons;
      if(!summary[key]){summary[key]={type:l.type,grade:l.grade,cartons:0,kg:null,kgMin:null,kgMax:null,tons:0};order.push(summary[key]);}
      var sm=summary[key];
      sm.cartons+=cart;sm.tons+=tons;
      if(kgMin!==null&&(sm.kgMin===null||kgMin<sm.kgMin))sm.kgMin=kgMin;
      if(kgMax!==null&&(sm.kgMax===null||kgMax>sm.kgMax))sm.kgMax=kgMax;
      sm.kg=(sm.kgMin!==null&&sm.kgMin===sm.kgMax)?sm.kgMin:null;
    });
    if(day&&day.lines.length){days.push(day);totalCartons+=day.cartons;totalTons+=day.tons;}
  });
  order.sort(function(a,b){var d=pairOrder(st,a.type,a.grade)-pairOrder(st,b.type,b.grade);return d||(a.type<b.type?-1:a.type>b.type?1:0);});
  return {from:from,to:to,days:days,summary:order,totalCartons:totalCartons,totalTons:totalTons};
}
function reportRange(mode,from,to){
  var today=isoToday(),now=new Date();
  if(mode==='custom'&&parseISO(from)&&parseISO(to)&&from<=to)
    return {from:from,to:to,label:'مدة محددة',labelAr:'مدة محددة'};
  if(mode==='week'){
    var wf=parseISO(from)?from:addDaysISO(today,-6),wt=parseISO(to)?to:today;
    if(wf>wt){var tmp=wf;wf=wt;wt=tmp;} /* رابط معدل يدوياً بتواريخ معكوسة يتصحح بدل تقرير فاضي */
    /* العنوان على قد المدة الفعلية: رابط معدل يدوياً بمدة غير 7 أيام ميكتبش «آخر 7 أيام» */
    var ndays=Math.round((parseISO(wt)-parseISO(wf))/86400000)+1;
    if(ndays===7)return {from:wf,to:wt,label:'آخر 7 أيام',labelAr:'آخر ٧ أيام'};
    return {from:wf,to:wt,label:'مدة '+ndays+' يوم',labelAr:'مدة '+toAr(ndays)+' يوم'};
  }
  var base=parseISO(from)||now,y=base.getFullYear(),m=base.getMonth()+1;
  return {from:parseISO(from)?from:y+'-'+pad2(m)+'-01',
    to:parseISO(to)?to:lastDayISO(y,m),
    label:'شهر '+MONTHS[m-1]+' '+y,labelAr:'شهر '+MONTHS[m-1]+' '+toAr(y)};
}
/* إعادة تسمية نوع: الاسم الجديد مينفعش يكون اسم نوع تاني موجود (في القايمة أو في رسايل/صرف قديم)،
   لأن الدمج بيغيّر FIFO وممكن يغيّر مبلغ كشف. التسمية لاسم جديد فريد بتغيّر الاسم في كل حتة مع بعض. */
function renameType(st,oldName,newName){
  var val=String(newName==null?'':newName).trim();
  if(!val)return {ok:false,error:'اسم النوع مينفعش يبقى فاضي.'};
  if(val.length>LIM.name)return {ok:false,error:'اسم النوع طويل قوي.'};
  if(val===oldName)return {ok:true};
  var dup=false;
  (st.types||[]).forEach(function(t){if(t.name===val&&t.name!==oldName)dup=true;});
  (st.cons||[]).forEach(function(c){if(c.type===val)dup=true;});
  (st.issues||[]).forEach(function(is){(is.lines||[]).forEach(function(l){if(l.type===val)dup=true;});});
  if(dup)return {ok:false,error:'فيه نوع تاني اسمه «'+val+'» أصلاً — الدمج هيغيّر الحسابات، فالتسمية اترفضت.'};
  (st.types||[]).forEach(function(t){if(t.name===oldName)t.name=val;});
  (st.cons||[]).forEach(function(c){if(c.type===oldName)c.type=val;});
  (st.issues||[]).forEach(function(is){(is.lines||[]).forEach(function(l){if(l.type===oldName)l.type=val;});});
  return {ok:true};
}
/* محاولة حفظ واحدة في localStorage: بترجع نجاح/فشل صريح،
   عشان مفيش رسالة نجاح تتقال والبيانات مش متخزنة فعلاً (مساحة مليانة مثلاً). */
function tryPersist(storage,key,value){
  try{storage.setItem(key,value);return {ok:true};}
  catch(e){return {ok:false,error:(e&&e.name)||'save-failed'};}
}
/* حارس ضغطة واحدة: أول استدعاء بس اللي يعدي، فالدبل كليك على زرار الحفظ
   مبيعملش رسالتين بنفس البيانات. بيتحط عند لحظة التنفيذ بعد التحقق،
   فالغلط في الإدخال مبيستهلكوش. */
function onceGuard(){
  var used=false;
  var guard=function(){if(used)return false;used=true;return true;};
  /* الحفظ فشل: الحارس يتصفر عشان نفس الزرار يشتغل تاني بعد تصليح الحفظ */
  guard.reset=function(){used=false;};
  return guard;
}
/* سجل كشف مطبوع/مصدّر كامل: الشهر والمبلغ وتاريخ الطباعة وسعر الطن ولقطة السطور،
   عشان أي تغيير رجعي بعده يبقى معروف هو بيغيّر ايه عن اللي مع العميل. */
function issuedRecord(inv,atISO,companyName,storeName){
  return {at:atISO,amount:inv.amount,due:inv.due,handling:inv.handling||0,price:inv.price,tons:inv.tons,nTypes:inv.nTypes,
    company:companyName||'',store:storeName||'',
    lines:(inv.lines||[]).map(function(l){
      return {cid:l.cid,type:l.type,kg:l.kg,cartons:l.cartons,tons:l.tons,
        from:l.from,to:l.to,price:l.price,amount:l.amount};
    }),
    handlingLines:(inv.handlingLines||[]).map(function(x){
      return {cid:x.cid,type:x.type,date:x.date,cartons:x.cartons,mode:x.mode||'rate',
        rate:x.mode==='lump'?null:x.rate,amount:x.amount};
    })};
}
/* إعادة طباعة بنفس المبلغ متحركش تاريخ التسليم الأول؛ مبلغ مختلف يبقى تسليم
   جديد بتاريخه، والقديم يتحفظ في history (أحدث 100 بس). */
function mergeIssuedRecord(prev,rec){
  if(prev&&Math.abs(num(rec.amount)-num(prev.amount))<0.005){
    rec.at=prev.at;
    if(prev.history&&prev.history.length)rec.history=prev.history;
    else delete rec.history;
  }else if(prev){
    rec.history=(prev.history||[]).concat([{at:prev.at,amount:prev.amount}]).slice(-100);
  }
  return rec;
}
function issuedRecOf(st,cid,y,m){return (st.issued||{})[priceKey(cid,y,m)]||null;}
/* هل سعر الطن الجديد مختلف عن اللي اتطبع بيه الكشف؟ سجل قديم من غير سعر:
   أي تغيير يعتبر مؤثر، لأننا منعرفش اتطبع بكام. */
function issuedPriceChanged(rec,newRaw){
  if(!rec)return false;
  if(rec.price===undefined||rec.price===null)return true;
  var n=num(newRaw);
  return !isFinite(n)||n!==num(rec.price);
}
function issuedLinePriceChanged(rec,lineId,newRaw){
  if(!rec)return false;
  var line=null;
  (rec.lines||[]).forEach(function(l){if(l.cid===lineId)line=l;});
  if(!line)return true;
  var n=num(newRaw);
  if(String(newRaw==null?'':newRaw).trim()==='')return num(rec.price)!==num(line.price);
  return !isFinite(n)||n!==num(line.price);
}
/* كشوف اتطبعت قبل كده (st.issued) ممكن تتأثر بتعديل من تاريخ معين:
   أي كشف شهره من شهر التعديل وطالع. بيرجع أسماء الشهور المتأثرة. */
function affectedIssued(st,cid,fromISO){
  var fromMonth=String(fromISO||'').slice(0,7),out=[];
  Object.keys(st.issued||{}).sort().forEach(function(k){
    var p=k.split('|');
    if(p[0]===cid&&p[1]>=fromMonth)out.push(p[1]);
  });
  return out;
}
/* تدقيق النسخة المسترجعة والبيانات المحفوظة قبل أي حساب.
   بيرجع سبب الرفض بالعربي، أو null لو البيانات سليمة بنيوياً.
   الحقول الاختيارية الغايبة من نسخ قديمة مقبولة وnormalize بيكملها،
   لكن أي حقل موجود بنوع غلط أو قيمة مستحيلة بيترفض بدل ما يبوّظ الأرقام بصمت. */
function isObj(v){return !!v&&typeof v==='object'&&!Array.isArray(v);}
function isNumVal(v){return (typeof v==='string'||typeof v==='number')&&isFinite(num(v));}
function isPosInt(v){var n=num(v);return isNumVal(v)&&n>0&&Math.floor(n)===n;}
function isName(v,max){return typeof v==='string'&&v.trim()!==''&&v.length<=(max||LIM.name);}
/* معرّف آمن: حروف وأرقام وشرطة بس، فمفيش معرّف يكسر HTML أو مفتاح سعر أو رابط */
function isId(v){return typeof v==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(v);}
function isMoney(v,max){return isNumVal(v)&&num(v)>=0&&num(v)<=(max||LIM.amount);}
function auditState(s){
  if(!isObj(s))return 'البيانات مش كائن صالح.';
  if(s.v!==undefined&&(!isPosInt(s.v)||num(s.v)>2))return 'النسخة دي من إصدار أحدث من البرنامج — حدّث البرنامج الأول.';
  if(!Array.isArray(s.companies)||!Array.isArray(s.cons))return 'الشركات أو الرسايل مش قايمة صالحة.';
  if(s.companies.length>LIM.companies||s.cons.length>LIM.cons)return 'عدد السجلات في النسخة أكبر من المعقول.';
  if(s.types!==undefined&&!Array.isArray(s.types))return 'الأنواع مش قايمة صالحة.';
  if(s.grades!==undefined&&!Array.isArray(s.grades))return 'الدرجات مش قايمة صالحة.';
  if(s.issues!==undefined&&!Array.isArray(s.issues))return 'الصرف اليومي مش قايمة صالحة.';
  if((s.types||[]).length>LIM.types||(s.grades||[]).length>LIM.grades||(s.issues||[]).length>LIM.issues)
    return 'عدد السجلات في النسخة أكبر من المعقول.';
  if(s.price!==undefined&&!isObj(s.price))return 'أسعار الفواتير بايظة.';
  if(s.linePrice!==undefined&&!isObj(s.linePrice))return 'أسعار سطور الفواتير بايظة.';
  if(s.issued!==undefined&&!isObj(s.issued))return 'سجل الكشوف المطبوعة بايظ.';
  if(Object.keys(s.price||{}).length>LIM.prices||Object.keys(s.linePrice||{}).length>LIM.prices
    ||Object.keys(s.issued||{}).length>LIM.issued)return 'عدد السجلات في النسخة أكبر من المعقول.';
  if(typeof s.store==='string'&&!s.store.trim())s.store='ثلاجة التبريد'; /* اسم فاضي اتحفظ غلط قبل كده: يتصلح مش يبوظ البيانات */
  if(s.store!==undefined&&!isName(s.store,LIM.store))return 'اسم التلاجة بايظ أو طويل قوي.';
  if(s.auth!==undefined&&s.auth!==null){
    var au=s.auth;
    if(!isObj(au)||!isName(au.salt,256)||!isName(au.hash,256))return 'بيانات كلمة المرور بايظة.';
    if(au.algo!==undefined&&au.algo!=='sha256'&&au.algo!=='local'&&au.algo!=='pbkdf2-sha256')
      return 'بيانات كلمة المرور بايظة.';
    if(au.iter!==undefined&&(!isPosInt(au.iter)||num(au.iter)<1000||num(au.iter)>2000000))
      return 'بيانات كلمة المرور بايظة.';
  }
  if(s.viewAuth!==undefined&&s.viewAuth!==null){
    var va=s.viewAuth;
    if(!isObj(va)||!isName(va.salt,256)||!isName(va.hash,256))return 'بيانات كلمة سر العرض بايظة.';
    if(va.algo!==undefined&&va.algo!=='pbkdf2-sha256')return 'بيانات كلمة سر العرض بايظة.';
    if(va.iter!==undefined&&(!isPosInt(va.iter)||num(va.iter)<1000||num(va.iter)>2000000))
      return 'بيانات كلمة سر العرض بايظة.';
  }
  if(s.lastBackup!==undefined&&s.lastBackup!==''&&!auditDate(s.lastBackup))return 'تاريخ آخر نسخة احتياطية مستحيل.';
  if(s.seq!==undefined&&(!isPosInt(s.seq)||num(s.seq)>LIM.seq))return 'عدّاد التسلسل بايظ.';

  var ids=map0(),seqs=map0(),companyIds=map0();
  function claimId(id){
    if(!isId(id))return 'فيه سجل بمعرّف مش صالح.';
    if(ids[id])return 'فيه معرّف مكرر: '+id;
    ids[id]=1;return null;
  }
  function claimSeq(seq){
    if(!isPosInt(seq)||num(seq)>LIM.seq)return 'فيه سجل برقم تسلسل مش صحيح.';
    var n=num(seq);
    if(seqs[n])return 'فيه رقم تسلسل مكرر: '+n;
    seqs[n]=1;return null;
  }

  var typeNames=map0();
  for(var ti=0;ti<(s.types||[]).length;ti++){
    var ty=s.types[ti];
    if(!isObj(ty)||!isName(ty.name))return 'فيه نوع بايظ أو اسمه طويل قوي في الإعدادات.';
    if(typeNames[ty.name])return 'فيه نوع مكرر في الإعدادات: '+ty.name;
    typeNames[ty.name]=1;
    if(ty.kg!==undefined&&String(ty.kg).trim()!==''&&!(isNumVal(ty.kg)&&num(ty.kg)>0&&num(ty.kg)<=LIM.kg))
      return 'الوزن القائم النوع «'+ty.name+'» لازم يبقى أكبر من صفر وفي حدود المعقول.';
  }
  var gradeNames=map0();
  for(var gi=0;gi<(s.grades||[]).length;gi++){
    var gr=s.grades[gi];
    if(!isName(gr))return 'فيه درجة بايظة أو اسمها طويل قوي في الإعدادات.';
    if(gradeNames[gr])return 'فيه درجة مكررة في الإعدادات: '+gr;
    gradeNames[gr]=1;
  }
  for(var ci=0;ci<s.companies.length;ci++){
    var co=s.companies[ci],e1;
    if(!isObj(co)||!isName(co.name))return 'فيه شركة بايظة أو اسمها طويل قوي.';
    if((e1=claimId(co.id)))return e1;
    companyIds[co.id]=1;
    if(co.created!==undefined&&!auditDate(co.created))return 'تاريخ إنشاء شركة «'+co.name+'» مستحيل.';
    if(co.kind!==undefined&&co.kind!=='company'&&co.kind!=='client')return 'نوع الشركة/العميل بايظ.';
  }
  for(var i=0;i<s.cons.length;i++){
    var c=s.cons[i],e2;
    if(!isObj(c))return 'فيه رسالة بايظة.';
    if((e2=claimId(c.id)))return e2;
    if((e2=claimSeq(c.seq)))return e2;
    if(!isId(c.company)||!companyIds[c.company])return 'فيه رسالة مربوطة بشركة مش موجودة.';
    if(!isName(c.type)||!isName(c.grade))return 'فيه رسالة من غير نوع أو درجة صالحة.';
    if(!(isNumVal(c.kg)&&num(c.kg)>0&&num(c.kg)<=LIM.kg))return 'الوزن القائم رسالة «'+c.type+'» لازم يبقى أكبر من صفر وفي حدود المعقول.';
    if(!isPosInt(c.cartons)||num(c.cartons)>LIM.cartons)return 'عدد كراتين رسالة «'+c.type+'» لازم يبقى رقم صحيح في حدود المعقول.';
    if(!auditDate(c.date))return 'تاريخ دخول رسالة «'+c.type+'» مستحيل أو بره السنين المعقولة.';
    if(c.created!==undefined&&(!isNumVal(c.created)||num(c.created)<0||num(c.created)>4102444800000))return 'وقت إنشاء رسالة بايظ.';
    if(c.prodDate!==undefined&&c.prodDate!==''&&!validProdDate(c.prodDate))return 'تاريخ إنتاج رسالة «'+c.type+'» مستحيل.';
    if(c.handlingAmount!==undefined&&c.handlingAmount!==''&&!(isNumVal(c.handlingAmount)&&num(c.handlingAmount)>=0&&num(c.handlingAmount)<=LIM.handlingAmount))
      return 'مبلغ مصاريف التعتيق والتنزيل في رسالة «'+c.type+'» بايظ أو ضخم.';
    if(c.handlingRate!==undefined&&c.handlingRate!==''&&!(isNumVal(c.handlingRate)&&num(c.handlingRate)>=0&&num(c.handlingRate)<=LIM.handling))
      return 'سعر مصاريف التعتيق والتنزيل القديم في رسالة «'+c.type+'» بايظ أو ضخم.';
  }
  var issueDays=map0();
  for(var ii=0;ii<(s.issues||[]).length;ii++){
    var is=s.issues[ii],e3;
    if(!isObj(is))return 'فيه يوم صرف بايظ.';
    if((e3=claimId(is.id)))return e3;
    if((e3=claimSeq(is.seq)))return e3;
    if(!isId(is.company)||!companyIds[is.company])return 'فيه صرف مربوط بشركة مش موجودة.';
    if(!auditDate(is.date))return 'تاريخ صرف مستحيل أو بره السنين المعقولة.';
    if(is.noIssue!==undefined&&typeof is.noIssue!=='boolean')return 'علامة «مصرفش» بايظة.';
    if(!Array.isArray(is.lines)||is.lines.length>LIM.lines)return 'سطور صرف يوم '+is.date+' بايظة.';
    if(is.noIssue&&is.lines.length)return 'يوم '+is.date+' متعلم «مصرفش» وفيه سطور صرف في نفس الوقت.';
    if(!is.noIssue&&!is.lines.length)return 'يوم صرف '+is.date+' من غير سطور ومش متعلم «مصرفش».';
    var dayKey=is.company+'|'+is.date;
    if(issueDays[dayKey])return 'فيه صرف مكرر لنفس الشركة في نفس اليوم: '+is.date;
    issueDays[dayKey]=1;
    var lineKeys=map0();
    for(var li=0;li<is.lines.length;li++){
      var ln=is.lines[li];
      if(!isObj(ln))return 'فيه سطر صرف بايظ يوم '+is.date+'.';
      if(!isName(ln.type)||!isName(ln.grade))return 'فيه سطر صرف من غير نوع أو درجة صالحة.';
      if(!isPosInt(ln.cartons)||num(ln.cartons)>LIM.cartons)return 'عدد كراتين صرف «'+ln.type+'» لازم يبقى رقم صحيح في حدود المعقول.';
      var lk=pk(ln.type,ln.grade);
      if(lineKeys[lk])return 'فيه سطر صرف مكرر لنفس النوع - الصنف والمقاس يوم '+is.date+'.';
      lineKeys[lk]=1;
    }
  }
  /* أسعار النسخة: مفتاح بصيغة شركة|سنة-شهر لشركة موجودة، وقيمة فاضية أو سعر صالح في حدوده */
  function auditPrices(obj,label,withLine){
    var keys=Object.keys(obj||{});
    for(var pi=0;pi<keys.length;pi++){
      var k=keys[pi],v=obj[k],parts=k.split('|');
      if(parts.length!==(withLine?3:2)||!companyIds[parts[0]]
        ||!/^\d{4}-\d{2}$/.test(parts[1])||!auditDate(parts[1]+'-01')
        ||(withLine&&!isId(parts[2])))return label+' بايظة.';
      if(v===''||v===null||v===undefined)continue;
      if(!isMoney(v,LIM.price))return label+' فيها سعر فاسد أو سالب أو ضخم.';
    }
    return null;
  }
  var pe=auditPrices(s.price,'أسعار الفواتير',false)||auditPrices(s.linePrice,'أسعار سطور الفواتير',true);
  if(pe)return pe;
  var issuedKeys=Object.keys(s.issued||{});
  for(var ki=0;ki<issuedKeys.length;ki++){
    var key=issuedKeys[ki],cut=key.lastIndexOf('|'),rec=s.issued[key];
    var ym=cut<0?'':key.slice(cut+1);
    if(cut<0||!companyIds[key.slice(0,cut)]||!/^\d{4}-\d{2}$/.test(ym)||!auditDate(ym+'-01'))
      return 'سجل كشف مطبوع بايظ.';
    if(!isObj(rec)||!auditDate(rec.at)||!isMoney(rec.amount))return 'سجل كشف مطبوع بايظ.';
    if(rec.price!==undefined&&!isMoney(rec.price,LIM.price))return 'سجل كشف مطبوع بايظ.';
    if(rec.due!==undefined&&!isMoney(rec.due))return 'سجل كشف مطبوع بايظ.';
    if(rec.handling!==undefined&&!isMoney(rec.handling))return 'سجل كشف مطبوع بايظ.';
    if(rec.tons!==undefined&&(!isNumVal(rec.tons)||num(rec.tons)<0||num(rec.tons)>1000000000))return 'سجل كشف مطبوع بايظ.';
    if(rec.nTypes!==undefined&&(!isPosInt(rec.nTypes)&&num(rec.nTypes)!==0||num(rec.nTypes)>LIM.types))return 'سجل كشف مطبوع بايظ.';
    if(rec.company!==undefined&&(typeof rec.company!=='string'||rec.company.length>LIM.name))return 'سجل كشف مطبوع بايظ.';
    if(rec.store!==undefined&&(typeof rec.store!=='string'||rec.store.length>LIM.store))return 'سجل كشف مطبوع بايظ.';
    var linesSum=null,tonsSum=0,typeSet=map0();
    if(rec.lines!==undefined){
      if(!Array.isArray(rec.lines)||rec.lines.length>LIM.cons)return 'سجل كشف مطبوع بايظ.';
      linesSum=0;
      for(var li2=0;li2<rec.lines.length;li2++){
        var il=rec.lines[li2];
        if(!isObj(il)||!isId(il.cid)||!isName(il.type))return 'سجل كشف مطبوع بايظ.';
        if(!(isNumVal(il.kg)&&num(il.kg)>0&&num(il.kg)<=LIM.kg)||!isPosInt(il.cartons)||num(il.cartons)>LIM.cartons)
          return 'سجل كشف مطبوع بايظ.';
        if(!isNumVal(il.tons)||num(il.tons)<0||num(il.tons)>1000000000
          ||!auditDate(il.from)||!auditDate(il.to,2000,2101)||il.from>il.to)return 'سجل كشف مطبوع بايظ.';
        if(!isMoney(il.price,LIM.price)||!isMoney(il.amount))return 'سجل كشف مطبوع بايظ.';
        linesSum+=num(il.amount);tonsSum+=num(il.tons);typeSet[il.type]=1;
      }
      linesSum=Math.round(linesSum*100)/100;
    }
    var handlingSum=null;
    if(rec.handlingLines!==undefined){
      if(!Array.isArray(rec.handlingLines)||rec.handlingLines.length>LIM.cons)return 'سجل كشف مطبوع بايظ.';
      handlingSum=0;
      for(var hli=0;hli<rec.handlingLines.length;hli++){
        var hl=rec.handlingLines[hli];
        if(!isObj(hl)||!isId(hl.cid)||!isName(hl.type)||!auditDate(hl.date))return 'سجل كشف مطبوع بايظ.';
        if(hl.mode!==undefined&&hl.mode!=='lump'&&hl.mode!=='rate')return 'سجل كشف مطبوع بايظ.';
        if(!isPosInt(hl.cartons)||num(hl.cartons)>LIM.cartons
          ||!isMoney(hl.amount,hl.mode==='lump'?LIM.handlingAmount:LIM.amount)
          ||(hl.mode==='lump'?(hl.rate!==undefined&&hl.rate!==null&&!isMoney(hl.rate,LIM.handlingAmount)):!isMoney(hl.rate,LIM.handling)))
          return 'سجل كشف مطبوع بايظ.';
        handlingSum+=num(hl.amount);
      }
      handlingSum=Math.round(handlingSum*100)/100;
    }
    /* اتساق السجل مع نفسه: الإجمالي = تخزين + تعتيق، وعدد الأنواع والطن زي السطور */
    var due=num(rec.due),handling=num(rec.handling);
    if(rec.due!==undefined&&linesSum!==null&&Math.abs(due-linesSum)>0.011)return 'سجل كشف مطبوع مش متسق مع سطوره.';
    if(rec.handling!==undefined&&handlingSum!==null&&Math.abs(handling-handlingSum)>0.011)
      return 'سجل كشف مطبوع مش متسق مع مصاريف التعتيق.';
    if(rec.due!==undefined&&rec.handling!==undefined
      &&Math.abs(num(rec.amount)-(due+handling))>0.011)return 'سجل كشف مطبوع مش متسق مع إجماليه.';
    if(rec.tons!==undefined&&linesSum!==null&&Math.abs(num(rec.tons)-tonsSum)>0.0011)
      return 'سجل كشف مطبوع مش متسق مع وزن سطوره.';
    if(rec.nTypes!==undefined&&linesSum!==null&&num(rec.nTypes)!==Object.keys(typeSet).length)
      return 'سجل كشف مطبوع مش متسق مع عدد أنواعه.';
    if(rec.history!==undefined){
      if(!Array.isArray(rec.history)||rec.history.length>100)return 'سجل كشف مطبوع بايظ.';
      for(var hi=0;hi<rec.history.length;hi++){
        var hr=rec.history[hi];
        if(!isObj(hr)||!auditDate(hr.at)||!isMoney(hr.amount))return 'سجل كشف مطبوع بايظ.';
      }
    }
  }
  return null;
}
/* النسخة الاحتياطية من غير بصمة الباسورد خالص، والاسترجاع بيخلي باسورد
   الجهاز الحالي زي ما هو وبيتجاهل أي باسورد جوه الملف. */
function backupData(st){
  var copy=JSON.parse(JSON.stringify(st));
  delete copy.auth;delete copy.viewAuth;delete copy.users;delete copy.activity;
  (copy.cons||[]).forEach(function(c){delete c.by;});
  (copy.issues||[]).forEach(function(i){delete i.by;});
  if(isObj(copy.issued))Object.keys(copy.issued).forEach(function(k){delete copy.issued[k].by;});
  return copy;
}
/* ترحيل بيانات نسخة اليوزرات (1.0.12): البرنامج رجع لباسورد واحد بطلب أسامة
   2026-12-28. لو البيانات فيها يوزرات ومفيش باسورد واحد، بصمة أول مستخدم
   اتعمل بتبقى هي الباسورد الواحد، واليوزرات وسجل الحركات بالأسماء بيتمسحوا
   والبيانات نفسها بتفضل زي ما هي. جهاز على باسورد قديم واحد مبيتغيرش. */
function migrateFromUsers(s){
  if(!isObj(s))return s;
  if(!s.auth&&Array.isArray(s.users)&&s.users.length){
    var u=s.users[0];
    if(isObj(u)&&isName(u.salt,256)&&isName(u.hash,256)
      &&(u.algo===undefined||u.algo==='sha256'||u.algo==='local'||u.algo==='pbkdf2-sha256')
      &&(u.iter===undefined||(isPosInt(u.iter)&&num(u.iter)>=1000&&num(u.iter)<=2000000))){
      s.auth={salt:u.salt,hash:u.hash};
      if(u.algo!==undefined)s.auth.algo=u.algo;
      if(u.iter!==undefined)s.auth.iter=u.iter;
    }
  }
  delete s.users;delete s.activity;
  (Array.isArray(s.cons)?s.cons:[]).forEach(function(c){if(isObj(c))delete c.by;});
  (Array.isArray(s.issues)?s.issues:[]).forEach(function(i){if(isObj(i))delete i.by;});
  if(isObj(s.issued))Object.keys(s.issued).forEach(function(k){
    if(isObj(s.issued[k]))delete s.issued[k].by;
  });
  return s;
}
function normalize(s){
  s=migrateFromUsers(s);
  if(auditState(s))return null;
  s.types=Array.isArray(s.types)?s.types:[]; s.grades=Array.isArray(s.grades)?s.grades:[];
  s.issues=Array.isArray(s.issues)?s.issues:[];
  function nullProto(o){var m=map0();Object.keys(o||{}).forEach(function(k){m[k]=o[k];});return m;}
  s.price=nullProto(s.price); s.linePrice=nullProto(s.linePrice);
  s.issued=nullProto(isObj(s.issued)?s.issued:{});
  s.store=s.store||'التلاجة'; s.lastBackup=s.lastBackup||'';
  /* عدّاد راجع لورا بيتصلح بأمان: اللي جاي لازم يبقى بعد كل معرّف وتسلسل موجود،
     عشان رسالة جديدة متصطدمش بقديمة وتغيّر الأرقام بصمت. */
  var next=1;
  function bumpId(id){var m=/^x(\d+)$/.exec(String(id||''));if(m)next=Math.max(next,+m[1]+1);}
  s.companies.forEach(function(co){bumpId(co.id);});
  s.cons.forEach(function(c){bumpId(c.id);next=Math.max(next,num(c.seq)+1);});
  s.issues.forEach(function(is){bumpId(is.id);next=Math.max(next,num(is.seq)+1);});
  if(!isPosInt(s.seq)||num(s.seq)<next)s.seq=next;
  else s.seq=num(s.seq);
  return s;
}
/* حركات سجل العمليات لشركة، الأحدث الأول، ويوم معين اختياري للبحث */
function logEvents(st,cid,day){
  var ev=[];
  var cons=consOf(st,cid);
  cons.forEach(function(c){
    ev.push({date:c.date,seq:c.seq||0,kind:'وارد',type:c.type,grade:c.grade,cartons:n0(c.cartons),kg:n0(c.kg),
      tons:n0(c.cartons)*n0(c.kg)/1000,consId:c.id});
  });
  /* طن الصرف FIFO من الرسايل بالأقدم زي جدول الصرف بالظبط، مش بأحدث وزن وارد */
  var rem=map0();cons.forEach(function(c){rem[c.id]=n0(c.cartons);});
  var queues=fifoQueues(cons);
  issuesOf(st,cid).forEach(function(i){
    (i.lines||[]).forEach(function(l){
      var cart=n0(l.cartons);
      var taken=fifoTake(queues,rem,l.type,l.grade,i.date,cart);
      var tons=taken.tons;
      if(taken.need>0)tons+=taken.need*kgAsOf(st,cid,l.type,l.grade,i.date)/1000; /* صرف أكبر من الموجود */
      ev.push({date:i.date,seq:i.seq||0,kind:'صرف',type:l.type,grade:l.grade,cartons:cart,
        kg:cart>0?tons*1000/cart:0,tons:tons});
    });
  });
  (st.issues||[]).filter(function(i){return i.company===cid&&i.noIssue;}).forEach(function(i){
    ev.push({date:i.date,seq:i.seq||0,kind:'مصرفش',type:'',grade:'',cartons:0,kg:0,tons:0});
  });
  if(day)ev=ev.filter(function(e){return e.date===day;});
  ev.sort(function(a,b){return a.date===b.date?(a.seq-b.seq):(a.date<b.date?-1:1);});
  ev.reverse();
  return ev;
}
return {
  AR: AR,
  DAYS: DAYS,
  LIM: LIM,
  MONTHS: MONTHS,
  addDaysISO: addDaysISO,
  affectedIssued: affectedIssued,
  agg: agg,
  auditDate: auditDate,
  auditState: auditState,
  backupData: backupData,
  balanceOf: balanceOf,
  cmpEv: cmpEv,
  consOf: consOf,
  cycleRange: cycleRange,
  dailyData: dailyData,
  dateFull: dateFull,
  dateLong: dateLong,
  dateLongAr: dateLongAr,
  dateShort: dateShort,
  decParts: decParts,
  dmy: dmy,
  endTonsFor: endTonsFor,
  expandExp: expandExp,
  fifoQueues: fifoQueues,
  fifoTake: fifoTake,
  fmt: fmt,
  fmtExact: fmtExact,
  fnv1a: fnv1a,
  fromDigits: fromDigits,
  handlingAmount: handlingAmount,
  handlingOf: handlingOf,
  handlingPiasters: handlingPiasters,
  incomingOf: incomingOf,
  invoiceData: invoiceData,
  invoicePrintProblem: invoicePrintProblem,
  isId: isId,
  isMoney: isMoney,
  isName: isName,
  isNumVal: isNumVal,
  isObj: isObj,
  isPosInt: isPosInt,
  iso: iso,
  isoToday: isoToday,
  issueReportData: issueReportData,
  issuedLinePriceChanged: issuedLinePriceChanged,
  issuedPriceChanged: issuedPriceChanged,
  issuedRecOf: issuedRecOf,
  issuedRecord: issuedRecord,
  issuesOf: issuesOf,
  kgAsOf: kgAsOf,
  lastDayISO: lastDayISO,
  lastDayNum: lastDayNum,
  lineAmount: lineAmount,
  linePiasters: linePiasters,
  logEvents: logEvents,
  map0: map0,
  maxIssue: maxIssue,
  mergeIssuedRecord: mergeIssuedRecord,
  migrateFromUsers: migrateFromUsers,
  n0: n0,
  normalize: normalize,
  num: num,
  onceGuard: onceGuard,
  pad2: pad2,
  pairOrder: pairOrder,
  parseEntryDate: parseEntryDate,
  parseISO: parseISO,
  parseProdEntry: parseProdEntry,
  piastersOf: piastersOf,
  pk: pk,
  priceKey: priceKey,
  prodDateLong: prodDateLong,
  remainRows: remainRows,
  renameType: renameType,
  reportRange: reportRange,
  screenDateFull: screenDateFull,
  screenProdDate: screenProdDate,
  sheetDateFull: sheetDateFull,
  sheetDateShort: sheetDateShort,
  sheetProdDate: sheetProdDate,
  stockBefore: stockBefore,
  stockRows: stockRows,
  sumMoney: sumMoney,
  toAr: toAr,
  tryPersist: tryPersist,
  validISODate: validISODate,
  validProdDate: validProdDate,
  validate: validate
};
}));
