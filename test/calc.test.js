// اختبارات حسابات برنامج التلاجة — منطق 1.0.18 من src/logic.js
// تشغيل: node test/calc.test.js  (وكمان ضمن npm test)
const assert=require('assert');
const core=require('../src/logic.js');
for(const k of Object.keys(core))global[k]=core[k];
const fs=require('fs'),path=require('path');
const html=fs.readFileSync(path.join(__dirname,'..','src','index.html'),'utf8')+'\n'+fs.readFileSync(path.join(__dirname,'..','src','logic.js'),'utf8');
let n=0; const t=(name,fn)=>{fn();n++;};
const S=(cons,issues,extra)=>Object.assign({store:'ثلاجة التبريد',types:[{name:'ماكريل هولندي',kg:'21.4'},{name:'سردين عماني',kg:'10'}],grades:['درجة أولى','درجة ثانية'],companies:[{id:'c1',name:'شركة الاختبار'}],cons,issues:issues||[],price:{},linePrice:{},seq:99},extra||{});
const C=(id,date,cartons,kg,type,grade,seq)=>({id,seq:seq||1,company:'c1',type:type||'ماكريل هولندي',grade:grade||'درجة أولى',kg:String(kg==null?21.4:kg),cartons:String(cartons),date});
const I=(date,lines,noIssue)=>({id:'i'+date,seq:50,company:'c1',date,noIssue:!!noIssue,lines:lines||[]});
const L=(cartons,type,grade)=>({type:type||'ماكريل هولندي',grade:grade||'درجة أولى',cartons:String(cartons)});

t('أرقام عربي وإنجليزي وفواصل',()=>{assert.strictEqual(num('٢١٫٤'),21.4);assert.strictEqual(num('1,000'),1000);assert.strictEqual(fmt(1580.12,2,true),'١٬٥٨٠٫١٢'.replace('٬',','));});
t('دورة 8/9 → 8/9 لحد 7/10',()=>{assert.deepStrictEqual(cycleRange('2026-09-08',2026,9),{from:'2026-09-08',to:'2026-10-07'});});
t('دورة الشهر اللي بعده من تاريخ الدخول: أكتوبر 8/10→7/11',()=>{assert.deepStrictEqual(cycleRange('2026-09-08',2026,10),{from:'2026-10-08',to:'2026-11-07'});});
t('31 يناير: يناير 31/1→28/2، فبراير 1/3→30/3، مارس 31/3→30/4 (مفيش يوم في دورتين)',()=>{
  assert.deepStrictEqual(cycleRange('2026-01-31',2026,1),{from:'2026-01-31',to:'2026-02-28'});
  assert.deepStrictEqual(cycleRange('2026-01-31',2026,2),{from:'2026-03-01',to:'2026-03-30'});
  assert.deepStrictEqual(cycleRange('2026-01-31',2026,3),{from:'2026-03-31',to:'2026-04-30'});});
t('ديسمبر يعدي السنة',()=>{assert.deepStrictEqual(cycleRange('2026-12-15',2026,12),{from:'2026-12-15',to:'2027-01-14'});});
t('FIFO: دخولين 100+50 وصرف 120 يسيب 30 في الأحدث',()=>{
  const st=S([C('a','2026-09-01',100,10,'سردين عماني','درجة أولى',1),C('b','2026-09-10',50,10,'سردين عماني','درجة أولى',2)],
             [I('2026-09-15',[L(120,'سردين عماني')])]);
  const r=remainRows(st,'c1',null,'all');
  assert.strictEqual(r[0].rem,0);assert.strictEqual(r[1].rem,30);});
t('الصرف مبيخصمش من رسالة لسه مدخلتش',()=>{
  const st=S([C('a','2026-09-10',100)],[I('2026-09-05',[L(40)])]);
  assert.strictEqual(remainRows(st,'c1',null,'all')[0].rem,100);
  assert.ok(validate(st));});
t('دخلت وخرجت نفس الشهر: دورة كاملة بالعدد كله',()=>{
  const st=S([C('a','2026-09-10',100)],[I('2026-09-20',[L(100)])],{price:{'c1|2026-09':'280'}});
  const inv=invoiceData(st,'c1',2026,9);
  assert.strictEqual(inv.lines.length,1);assert.strictEqual(inv.lines[0].cartons,100);
  assert.strictEqual(inv.lines[0].tons,2.14);assert.strictEqual(inv.amount,599.2);assert.strictEqual(inv.due,inv.amount);});
t('الشهر اللي بعده: اللي خلصت قبل أوله متنزلش',()=>{
  const st=S([C('a','2026-09-10',100)],[I('2026-09-20',[L(100)])],{price:{'c1|2026-10':'280'}});
  assert.strictEqual(invoiceData(st,'c1',2026,10).lines.length,0);});
t('خروج جزئي: الشهر التاني على الموجود أول الدورة',()=>{
  const st=S([C('a','2026-09-10',100)],[I('2026-09-20',[L(60)])],{price:{'c1|2026-10':'280'}});
  const inv=invoiceData(st,'c1',2026,10);
  assert.strictEqual(inv.lines[0].cartons,40);assert.strictEqual(inv.lines[0].from,'2026-10-10');assert.strictEqual(inv.lines[0].to,'2026-11-09');});
t('خروج بعد أول الشهر وقبل بداية الدورة: الدورة الجديدة على المتبقي أولها',()=>{
  const st=S([C('a','2026-09-10',100)],[I('2026-10-05',[L(30)])],{price:{'c1|2026-10':'280'}});
  assert.strictEqual(invoiceData(st,'c1',2026,10).lines[0].cartons,70);});
t('سعر كل فاتورة لوحدها وتعديل سطر لفاتورة واحدة بس',()=>{
  const st=S([C('a','2026-09-10',1000,10),C('b','2026-09-12',1000,10,'سردين عماني','درجة أولى',2)],[],
    {price:{'c1|2026-09':'280','c1|2026-10':'300'},linePrice:{'c1|2026-09|b':'100'}});
  const sep=invoiceData(st,'c1',2026,9),oct=invoiceData(st,'c1',2026,10);
  assert.strictEqual(sep.amount,10*280+10*100);
  assert.strictEqual(oct.amount,20*300);});
t('تقريب لأقرب قرش لكل سطر والمجموع مجموع السطور',()=>{
  const st=S([C('a','2026-09-10',1,21.4)],[],{price:{'c1|2026-09':'333'}});
  const inv=invoiceData(st,'c1',2026,9);
  assert.strictEqual(inv.lines[0].amount,7.13);assert.strictEqual(inv.amount,7.13);});
t('الفاتورة نوع بس: درجتين نفس النوع سطرين من غير درجة في الورقة (البيانات فيها النوع)',()=>{
  const st=S([C('a','2026-09-10',100,10,'سردين عماني','درجة أولى',1),C('b','2026-09-11',50,10,'سردين عماني','درجة ثانية',2)],[],
    {price:{'c1|2026-09':'280'}});
  const inv=invoiceData(st,'c1',2026,9);
  assert.strictEqual(inv.lines.length,2);assert.strictEqual(inv.nTypes,1);});
t('أقصى صرف بيحسب صرف الأيام اللي بعدها (تعديل بأثر رجعي آمن)',()=>{
  const st=S([C('a','2026-09-01',100,10)],[I('2026-09-10',[L(80)])]);
  assert.strictEqual(maxIssue(st,'c1','2026-09-05','ماكريل هولندي','درجة أولى'),20);});
t('يومي: أول اليوم + وارد − صرف = آخر اليوم، والطن تحت الأرصدة',()=>{
  const st=S([C('a','2026-09-01',100,10),C('b','2026-09-05',50,10,'ماكريل هولندي','درجة أولى',2)],
             [I('2026-09-03',[L(30)]),I('2026-09-05',[L(20)])]);
  const d=dailyData(st,'c1','2026-09-05');
  assert.strictEqual(d.rows[0].open,70);assert.strictEqual(d.rows[0].inC,50);
  assert.strictEqual(d.rows[0].open+d.rows[0].inC-n0(d.rows[0].out),100);});
t('مصرفش مش صرف',()=>{
  const st=S([C('a','2026-09-01',100,10)],[I('2026-09-05',[],true)]);
  assert.strictEqual(balanceOf(st,'c1').cartons,100);assert.strictEqual(validate(st),null);});
t('validate بيكشف السالب وبيسمي اليوم',()=>{
  const st=S([C('a','2026-09-01',50,10)],[I('2026-09-05',[L(80)])]);
  const bad=validate(st);assert.strictEqual(bad.date,'2026-09-05');});
t('رصيد الشركة كرتونة وطن',()=>{
  const st=S([C('a','2026-09-01',1000,21.4),C('b','2026-09-02',500,10,'سردين عماني','درجة أولى',2)],[I('2026-09-03',[L(200)])]);
  const b=balanceOf(st,'c1');
  assert.strictEqual(b.cartons,1300);assert.ok(Math.abs(b.tons-(800*21.4+500*10)/1000)<1e-9);});
t('رصيد الشاشة لحد النهاردة بس: صرف ودخول بتاريخ مستقبلي ميغيّروش رصيد النهاردة',()=>{
  const st=S([C('a','2026-09-01',100,10),C('b','2027-01-10',50,10,'ماكريل هولندي','درجة أولى',2)],
             [I('2027-01-15',[L(40)])]);
  const today=balanceOf(st,'c1','2026-12-26');
  assert.strictEqual(today.cartons,100);assert.strictEqual(today.tons,1);
  /* ولما ييجي يوم الصرف نفسه يتحسب: 100+50-40 */
  assert.strictEqual(balanceOf(st,'c1','2027-01-15').cartons,110);});
t('رسالة دخلت بعد الشهر متنزلش في فاتورته',()=>{
  const st=S([C('a','2026-10-05',100)],[],{price:{'c1|2026-09':'280'}});
  assert.strictEqual(invoiceData(st,'c1',2026,9).lines.length,0);});
t('١. تاريخ الشاشة يوم/شهر بأرقام لاتينية زي باقي الشاشة',()=>{
  assert.strictEqual(dateShort('2026-12-25'),'25/12');
  assert.strictEqual(dateShort('2027-02-10'),'10/2');});
t('تاريخ الورقة بيتعرض اليوم على اليمين (أول عنصر في اتجاه يمين-لشمال)',()=>{
  /* اليوم أول عنصر في الـ markup، وCSS الـ pdate اتجاهه rtl فيظهر اليوم على اليمين ويتقرأ الأول */
  assert.strictEqual(sheetDateShort('2026-12-26'),
    '<span class="pdate"><span>٢٦</span><span class="sep">/</span><span>١٢</span></span>');
  assert.strictEqual(sheetDateShort('2027-01-25'),
    '<span class="pdate"><span>٢٥</span><span class="sep">/</span><span>١</span></span>');
  assert.strictEqual(sheetDateFull('2026-12-31'),
    '<span class="pdate"><span>٣١</span><span class="sep">/</span><span>١٢</span><span class="sep">/</span><span>٢٠٢٦</span><span class="sep">م.</span></span>');
  assert.ok(/\.sheet \.pdate\{[^}]*direction:rtl/.test(html));
  /* الورقة بتستخدم العرض ده في المدة من/الى والتاريخ فوق وحتى تاريخ */
  assert.ok(html.includes('sheetDateShort(r.from)'));
  assert.ok(html.includes('sheetDateShort(r.to)'));
  /* التاريخ فوق و«حتى تاريخ» تحت الاتنين من inv.date نفسه */
  assert.strictEqual((html.match(/sheetDateFull\(inv\.date\)/g)||[]).length,2);
  assert.ok(!html.includes('sheetDateFull(issueDate)'));});
t('٣. إعادة تسمية نوع لاسم نوع تاني موجود بتترفض ومبتغيّرش مبلغ الكشف',()=>{
  const st=S([C('a','2026-11-10',1000,10,'ماكريل هولندي','درجة أولى',1),
              C('b','2026-11-20',1000,20,'سردين عماني','درجة أولى',2)],
             [I('2026-12-01',[L(1000,'سردين عماني')])],
             {price:{'c1|2026-12':'280'}});
  const before=invoiceData(st,'c1',2026,12).amount;
  const r=renameType(st,'ماكريل هولندي','سردين عماني');
  assert.strictEqual(r.ok,false);
  assert.strictEqual(st.cons[0].type,'ماكريل هولندي');
  assert.strictEqual(invoiceData(st,'c1',2026,12).amount,before);});
t('٣. إعادة تسمية نوع لاسم جديد فريد بتتطبق في كل حتة والمبلغ ثابت',()=>{
  const st=S([C('a','2026-11-10',1000,10,'ماكريل هولندي','درجة أولى',1)],
             [I('2026-11-20',[L(400)])],
             {price:{'c1|2026-12':'280'}});
  const before=invoiceData(st,'c1',2026,12).amount;
  assert.strictEqual(renameType(st,'ماكريل هولندي','ماكريل أطلسي').ok,true);
  assert.strictEqual(st.types[0].name,'ماكريل أطلسي');
  assert.strictEqual(st.cons[0].type,'ماكريل أطلسي');
  assert.strictEqual(st.issues[0].lines[0].type,'ماكريل أطلسي');
  assert.strictEqual(invoiceData(st,'c1',2026,12).amount,before);
  assert.strictEqual(renameType(st,'ماكريل أطلسي','  ').ok,false);});
t('٤. الكشوف المطبوعة المتأثرة بتعديل بتتحدد من شهر التعديل وطالع',()=>{
  const st=S([],[],{issued:{'c1|2026-11':{at:'2026-12-01',amount:100},'c1|2026-12':{at:'2027-01-01',amount:200},'c2|2026-12':{at:'2027-01-01',amount:1}}});
  assert.deepStrictEqual(affectedIssued(st,'c1','2026-12-10'),['2026-12']);
  assert.deepStrictEqual(affectedIssued(st,'c1','2026-11-01'),['2026-11','2026-12']);
  assert.deepStrictEqual(affectedIssued(st,'c1','2027-02-01'),[]);});
t('٧. سعر طن فاضي: الكشف ممنوع من الطباعة',()=>{
  const st=S([C('a','2026-12-10',1000,10)],[],{});
  const inv=invoiceData(st,'c1',2026,12);
  assert.strictEqual(inv.amount,0);
  assert.ok(invoicePrintProblem(inv));});
t('٩. سعر طن سالب: المبلغ مش سالب والطباعة ممنوعة، وسطر سالب ممنوع',()=>{
  const st=S([C('a','2026-12-10',1000,10)],[],{price:{'c1|2026-12':'-280'}});
  const inv=invoiceData(st,'c1',2026,12);
  assert.strictEqual(inv.amount,0);
  assert.ok(invoicePrintProblem(inv));
  const st2=S([C('a','2026-12-10',1000,10)],[],
    {price:{'c1|2026-12':'280'},linePrice:{'c1|2026-12|a':'-50'}});
  assert.ok(invoicePrintProblem(invoiceData(st2,'c1',2026,12)));});
t('١٠. كشف فاضي ممنوع من الطباعة، وكشف سليم مسموح',()=>{
  const empty=S([],[],{price:{'c1|2026-12':'280'}});
  assert.ok(invoicePrintProblem(invoiceData(empty,'c1',2026,12)));
  const ok=S([C('a','2026-12-10',1000,10)],[],{price:{'c1|2026-12':'280'}});
  assert.strictEqual(invoicePrintProblem(invoiceData(ok,'c1',2026,12)),null);
  const lineOnly=S([C('a','2026-12-10',1000,10)],[],
    {linePrice:{'c1|2026-12|a':'280'}});
  assert.strictEqual(invoicePrintProblem(invoiceData(lineOnly,'c1',2026,12)),null);});
t('تدقيق الاسترجاع ١: وزن كرتونة سالب أو صفر يترفض',()=>{
  assert.strictEqual(normalize(S([C('a','2026-12-10',100,-10)])),null);
  assert.strictEqual(normalize(S([C('a','2026-12-10',100,0)])),null);
  const badType=S([C('a','2026-12-10',100,10)]);
  badType.types[0].kg='0';
  assert.strictEqual(normalize(badType),null);
  assert.ok(normalize(S([C('a','2026-12-10',100,10)])));});
t('تدقيق الاسترجاع ٢: معرّف أو تسلسل مكرر يترفض، والعدّاد الراجع يتصلح بأمان',()=>{
  assert.strictEqual(normalize(S([
    C('a','2026-12-10',100,10,'ماكريل هولندي','درجة أولى',1),
    C('a','2026-12-10',50,10,'ماكريل هولندي','درجة أولى',2)])),null);
  assert.strictEqual(normalize(S([
    C('a','2026-12-10',100,10,'ماكريل هولندي','درجة أولى',1),
    C('b','2026-12-10',50,10,'ماكريل هولندي','درجة أولى',1)])),null);
  const rolled=S([C('x10','2026-12-10',100,10,'ماكريل هولندي','درجة أولى',10)],[],{seq:2});
  const fixed=normalize(rolled);
  assert.ok(fixed);
  assert.strictEqual(fixed.seq,11);
  assert.strictEqual(balanceOf(fixed,'c1','2026-12-26').cartons,100);});
t('تدقيق الاسترجاع ٣: بيانات بايظة بنيوياً تترفض بدل ما تضرب الحسابات',()=>{
  assert.strictEqual(normalize(S([null])),null);
  const badCompany=S([]);badCompany.companies=[null];
  assert.strictEqual(normalize(badCompany),null);
  assert.strictEqual(normalize(S([C('a','2026-12-10',100,10)],[I('2026-12-11',[null])])),null);
  const badIssues=S([]);badIssues.issues=null;
  assert.strictEqual(normalize(badIssues),null);
  const badTypes=S([]);badTypes.types=null;
  assert.strictEqual(normalize(badTypes),null);
  assert.strictEqual(normalize(null),null);
  assert.strictEqual(normalize([]),null);
  const badNumber=S([C('a','2026-12-10',100,10)]);badNumber.cons[0].cartons=[100];
  assert.strictEqual(normalize(badNumber),null);});
t('تدقيق الاسترجاع ٤: تاريخ مستحيل يترفض وتاريخ كبيسة صحيح يعدي',()=>{
  assert.strictEqual(validISODate('2026-02-31'),false);
  assert.strictEqual(parseISO('2026-02-31'),null);
  assert.strictEqual(normalize(S([C('a','2026-02-31',100,10)])),null);
  assert.strictEqual(normalize(S([C('a','2026-02-10',100,10)],[I('2026-02-31',[L(10)])])),null);
  assert.ok(normalize(S([C('a','2028-02-29',100,10)])));});
t('تدقيق الاسترجاع ٥: عدد كراتين كسري أو سالب أو صفر يترفض في الدخول والصرف',()=>{
  assert.strictEqual(normalize(S([C('a','2026-12-10',10.5,10)])),null);
  assert.strictEqual(normalize(S([C('a','2026-12-10',-1,10)])),null);
  assert.strictEqual(normalize(S([C('a','2026-12-10',0,10)])),null);
  assert.strictEqual(normalize(S([C('a','2026-12-10',100,10)],[I('2026-12-11',[L(1.5)])])),null);
  assert.strictEqual(normalize(S([C('a','2026-12-10',100,10)],[I('2026-12-11',[L(-1)])])),null);});
t('عيب خطير ١: الحفظ الفاشل (مساحة مليانة) بيرجع فشل صريح مش نجاح',()=>{
  const full={setItem(){const e=new Error('quota');e.name='QuotaExceededError';throw e;}};
  const r=tryPersist(full,'k','{}');
  assert.strictEqual(r.ok,false);assert.strictEqual(r.error,'QuotaExceededError');
  let saved=null;
  const okStore={setItem(k,v){saved=v;}};
  assert.strictEqual(tryPersist(okStore,'k','{"a":1}').ok,true);
  assert.strictEqual(saved,'{"a":1}');});
t('عيب خطير ٢: حارس الضغطة الواحدة بيمنع الدبل كليك من عمل رسالتين',()=>{
  const once=onceGuard();
  assert.strictEqual(once(),true);
  assert.strictEqual(once(),false);
  assert.strictEqual(once(),false);
  const fresh=onceGuard(); /* شاشة جديدة = حارس جديد */
  assert.strictEqual(fresh(),true);});
t('عيب خطير ٣: سجل الكشف المصدّر كامل وتغيير السعر بعده بيبان',()=>{
  const st=S([C('a','2026-12-10',1000,10)],[],{price:{'c1|2026-12':'280'}});
  const inv=invoiceData(st,'c1',2026,12);
  const rec=issuedRecord(inv,'2026-12-31','شركة الاختبار','ثلاجة التبريد');
  assert.strictEqual(rec.at,'2026-12-31');assert.strictEqual(rec.amount,2800);
  assert.strictEqual(rec.price,280);assert.strictEqual(rec.company,'شركة الاختبار');
  assert.strictEqual(rec.lines.length,1);
  assert.strictEqual(rec.lines[0].cartons,1000);assert.strictEqual(rec.lines[0].amount,2800);
  assert.strictEqual(issuedPriceChanged(rec,'280'),false);
  assert.strictEqual(issuedPriceChanged(rec,'300'),true);
  assert.strictEqual(issuedPriceChanged(rec,''),true);
  assert.strictEqual(issuedLinePriceChanged(rec,'a','280'),false);
  assert.strictEqual(issuedLinePriceChanged(rec,'a','250'),true);
  assert.strictEqual(issuedLinePriceChanged(rec,'a',''),false); /* مسح التعديل = رجوع لسعر الكشف */
  assert.strictEqual(issuedPriceChanged({at:'2026-12-31',amount:2800},'280'),true); /* سجل قديم من غير سعر */
  const withRec=S([C('a','2026-12-10',1000,10)],[],
    {price:{'c1|2026-12':'280'},issued:{'c1|2026-12':rec}});
  assert.ok(normalize(withRec)); /* السجل الكامل يعدي تدقيق الاسترجاع */
  const badRec=JSON.parse(JSON.stringify(withRec));
  badRec.issued['c1|2026-12'].lines[0].amount=-5;
  assert.strictEqual(normalize(badRec),null);
  const badHist=JSON.parse(JSON.stringify(withRec));
  badHist.issued['c1|2026-12'].history=[{at:'2026-02-31',amount:1}];
  assert.strictEqual(normalize(badHist),null);});

t('تاريخ الدخول يوم/شهر/سنة: القديم يتسجل زي ما اتكتب مش النهاردة',()=>{
  assert.strictEqual(parseEntryDate('26','8','2026'),'2026-08-26');
  assert.strictEqual(parseEntryDate('٢٦','٨','٢٠٢٦'),'2026-08-26');
  assert.strictEqual(parseEntryDate('5','9','26'),'2026-09-05');
  assert.strictEqual(parseEntryDate('31','2','2026'),'');
  assert.strictEqual(parseEntryDate('26','13','2026'),'');
  assert.strictEqual(parseEntryDate('','',''),'');
  /* الشاشة فيها ٣ خانات صريحة، مش خانة متصفح ترتيبها شهر/يوم */
  assert.ok(html.includes('id="fDay"')&&html.includes('id="fMonth"')&&html.includes('id="fYear"'));
  assert.ok(!html.includes('id="fDate"'));
  assert.ok(html.includes('date:d,prodDate:prodDate'));
  assert.ok(html.includes('created:Date.now()'));});
t('الصرف اليومي من غير عمود وارد اليوم، وآخر اليوم لسه بيحسبه داخلياً',()=>{
  assert.ok(!html.includes('وارد اليوم'));
  assert.ok(!html.includes('id="tIn"'));
  const st=S([C('a','2026-09-01',100,10),C('b','2026-09-05',50,10,'ماكريل هولندي','درجة أولى',2)],
             [I('2026-09-05',[L(20)])]);
  const d=dailyData(st,'c1','2026-09-05');
  assert.strictEqual(d.rows[0].open,100);
  assert.strictEqual(d.rows[0].open+d.rows[0].inC-n0(d.rows[0].out),130);});


t('مصاريف التعتيق والتنزيل القديمة بسعر كرتونة تفضل بنفس مبلغها، في شهر الدخول بس، وبره المستحق للثلاجة',()=>{
  const a=C('a','2026-12-10',1000,10);a.handlingRate='5';a.prodDate='2026-11-01';
  const st=S([a],[],{price:{'c1|2026-12':'280','c1|2027-01':'280'}});
  const dec=invoiceData(st,'c1',2026,12),jan=invoiceData(st,'c1',2027,1);
  assert.strictEqual(dec.storage,2800);
  assert.strictEqual(dec.handling,5000);
  assert.strictEqual(dec.amount,7800);
  assert.strictEqual(dec.due,2800);
  assert.strictEqual(jan.handling,0);
  assert.strictEqual(jan.amount,jan.due);
  const rec=issuedRecord(dec,'2026-12-31','شركة الاختبار','ثلاجة التبريد');
  assert.strictEqual(rec.amount,7800);assert.strictEqual(rec.due,2800);assert.strictEqual(rec.handling,5000);
  assert.ok(normalize(Object.assign(st,{issued:{'c1|2026-12':rec}})));});
t('تاريخ الإنتاج بيظهر في رصيد الموجود وبيتدقق',()=>{
  const a=C('a','2026-12-10',100,10);a.prodDate='2026-10-03';
  const st=S([a]);
  assert.deepStrictEqual(balanceOf(st,'c1','2026-12-26').rows[0].prodDates,['2026-10-03']);
  assert.ok(normalize(st));
  const bad=S([C('a','2026-12-10',100,10)]);bad.cons[0].prodDate='2026-02-31';
  assert.strictEqual(normalize(bad),null);
  const badRate=S([C('a','2026-12-10',100,10)]);badRate.cons[0].handlingRate='-1';
  assert.strictEqual(normalize(badRate),null);});
t('جدول الصرف بالتفصيل: يوم بيوم ونوع نوع وإجمالي الفترة',()=>{
  const st=S([
    C('a','2026-12-01',500,20,'ماكريل هولندي','درجة أولى',1),
    C('b','2026-12-01',500,10,'سردين عماني','درجة ثانية',2)],
    [I('2026-12-02',[L(120),L(80,'سردين عماني','درجة ثانية')]),
     I('2026-12-03',[L(30)]),
     I('2026-11-30',[L(999,'سردين عماني','درجة ثانية')])]);
  const rep=issueReportData(st,'c1','2026-12-01','2026-12-31');
  assert.strictEqual(rep.days.length,2);
  assert.strictEqual(rep.days[0].cartons,200);
  assert.strictEqual(rep.summary.length,2);
  assert.strictEqual(rep.totalCartons,230);
  assert.ok(Math.abs(rep.totalTons-(150*20+80*10)/1000)<1e-9);});
t('عميل مش ثابت وكلمة مرور: بيانات قديمة تعدي والبايظة تترفض',()=>{
  const st=S([]);st.companies[0].kind='client';st.auth={salt:'abc',hash:'def',algo:'sha256'};
  assert.ok(normalize(st));
  const bad=S([]);bad.companies[0].kind='other';
  assert.strictEqual(normalize(bad),null);
  const badAuth=S([]);badAuth.auth={salt:'',hash:''};
  assert.strictEqual(normalize(badAuth),null);
  assert.ok(html.includes('id="lock"')&&html.includes('حدد كلمة المرور'));});
t('تسميات العميل وورقة الفاتورة باسم الشركة',()=>{
  assert.ok(html.includes('النوع - الصنف'));
  assert.ok(html.includes('مصاريف تعتيق وتنزيل'));
  assert.ok(html.includes('اسم الشركة :'));
  assert.ok(!html.includes('دخول بضاعة'));
  assert.ok(html.includes('طباعة الموجود'));
  assert.ok(html.includes('جدول الصرف بالتفصيل'));});


// ===== اختبارات إصلاح عيوب الفحص الشامل (٢٣ عيب) =====
t('عيب ١: طن آخر اليوم من شركة ومقاس الرسالة نفسها مش أول نوع يقابلنا',()=>{
  const st=S([C('a','2026-09-01',100,10),C('b','2026-09-01',100,20,'ماكريل هولندي','درجة ثانية',2)],
             [I('2026-09-05',[L(40)])]);
  st.cons.push({id:'z',seq:9,company:'c2',type:'ماكريل هولندي',grade:'درجة أولى',kg:'99',cartons:'500',date:'2026-08-01'});
  st.companies.push({id:'c2',name:'شركة تانية'});
  const d=dailyData(st,'c1','2026-09-05');
  const r1=d.rows.filter(r=>r.grade==='درجة أولى')[0];
  assert.strictEqual(endTonsFor(r1,40),60*10/1000);
  assert.strictEqual(r1.endT,60*10/1000);});
t('عيب ٢: تقريب القرش العشري الدقيق، النصف بالظبط يطلع لفوق',()=>{
  assert.strictEqual(lineAmount(255,'12.25','300'),937.13);
  assert.strictEqual(lineAmount(1,'21.4','333'),7.13);
  assert.strictEqual(handlingAmount('2.675',1),2.68);
  assert.strictEqual(sumMoney([0.1,0.2]),0.3);
  const st=S([C('a','2026-09-10',255,12.25)],[],{price:{'c1|2026-09':'300'}});
  assert.strictEqual(invoiceData(st,'c1',2026,9).amount,937.13);});
t('عيب ٣: constructor و__proto__ أسماء ومعرّفات عادية مش ثغرات',()=>{
  const st=S([C('a','2026-12-10',100,10,'constructor','درجة أولى',1)]);
  st.types=[{name:'constructor',kg:'10'}];
  assert.ok(normalize(JSON.parse(JSON.stringify(st))));
  const bad=S([C('a','2026-12-10',100,10)]);bad.cons[0].company='constructor';
  assert.strictEqual(normalize(bad),null); /* شركة مش موجودة فعلاً */
  const proto=S([C('__proto__','2026-12-10',100,10)]);
  const ok=normalize(JSON.parse(JSON.stringify(proto)));
  assert.ok(ok);assert.strictEqual(balanceOf(ok,'c1','2026-12-26').cartons,100);
  assert.strictEqual(validate(st),null);});
t('عيب ٤: حدود عليا تمنع Infinity والطباعة، وfmt مبيطلعش أسّي',()=>{
  assert.strictEqual(normalize(S([C('a','2026-12-10',100,'1e308')])),null);
  assert.strictEqual(normalize(S([C('a','2026-12-10','100000000000',10)])),null);
  const st=S([C('a','2026-12-10',1000,10)],[],{price:{'c1|2026-12':'999999999'}});
  assert.ok(invoicePrintProblem(invoiceData(st,'c1',2026,12)));
  assert.ok(!fmt(1e21,2,false).includes('e'));
  assert.strictEqual(fmtExact(280.5,false),'280.5');
  const inf=invoiceData(S([C('a','2026-12-10',1000,10)],[],{price:{'c1|2026-12':'280'}}),'c1',2026,12);
  inf.amount=Infinity;assert.ok(invoicePrintProblem(inf));});
t('عيب ٥: طن فترة قديمة ميتغيّرش بوارد مستقبلي بوزن مختلف',()=>{
  const st=S([C('a','2026-12-01',500,20,'ماكريل هولندي','درجة أولى',1),
              C('b','2027-02-01',500,99,'ماكريل هولندي','درجة أولى',2)],
             [I('2026-12-02',[L(100)])]);
  const rep=issueReportData(st,'c1','2026-12-01','2026-12-31');
  assert.strictEqual(rep.totalTons,100*20/1000);
  assert.strictEqual(kgAsOf(st,'c1','ماكريل هولندي','درجة أولى','2026-12-02'),20);});
t('عيب ٦: تدقيق أشد: أسعار فاسدة وalgo برقم وسجل غير متسق ومعرّف فيه | وأرقام غريبة وسنين قديمة',()=>{
  const p1=S([C('a','2026-12-10',100,10)],[],{price:{'c1|2026-12':'-5'}});
  assert.strictEqual(normalize(p1),null);
  const p2=S([C('a','2026-12-10',100,10)],[],{price:{'c1|2026-12':'abc'}});
  assert.strictEqual(normalize(p2),null);
  const p3=S([C('a','2026-12-10',100,10)],[],{price:{'c1|2026-12':''}});
  assert.ok(normalize(p3));
  const au=S([]);au.auth={salt:'abc',hash:'def',algo:123};
  assert.strictEqual(normalize(au),null);
  const badId=S([]);badId.companies[0].id='c|1';
  assert.strictEqual(normalize(badId),null);
  const hex=S([C('a','2026-12-10',100,10)],[I('2026-12-11',[L('0x64')])]);
  assert.strictEqual(normalize(hex),null);
  const exp=S([C('a','2026-12-10','1e3',10)]);
  assert.strictEqual(normalize(exp),null);
  assert.ok(isNaN(num('0x64'))&&isNaN(num('1e3'))&&num('1000')===1000);
  assert.strictEqual(normalize(S([C('a','1999-12-10',100,10)])),null);
  assert.strictEqual(parseEntryDate('5','9','-5'),'');
  assert.strictEqual(parseEntryDate('5','9','1999'),'');
  assert.strictEqual(cycleRange('1999-09-08',1999,9),null);
  const rec=issuedRecord(invoiceData(S([C('a','2026-12-10',1000,10)],[],{price:{'c1|2026-12':'280'}}),'c1',2026,12),
    '2026-12-31','شركة الاختبار','ثلاجة التبريد');
  const inconsistent=S([C('a','2026-12-10',1000,10)],[],{issued:{'c1|2026-12':Object.assign({},rec,{amount:9999})}});
  assert.strictEqual(normalize(inconsistent),null);
  const longName=S([]);longName.companies[0].name='x'.repeat(121);
  assert.strictEqual(normalize(longName),null);
  const future=S([]);future.v=3;
  assert.strictEqual(normalize(future),null);});
t('عيب ٧: فاتورة تعتيق بس من غير بنود تخزين تتطبع',()=>{
  const inv={lines:[],handling:5000,handlingLines:[{cid:'a',type:'ماكريل',date:'2026-12-10',cartons:1000,rate:5,amount:5000}],
    amount:5000,due:0,tons:0,price:0,priceRaw:'',nTypes:0};
  assert.strictEqual(invoicePrintProblem(inv),null);
  const empty=Object.assign({},inv,{handling:0,handlingLines:[],amount:0});
  assert.ok(invoicePrintProblem(empty));});
t('عيب ٨: مدى الوزن لما أوزان نفس النوع والمقاس تختلف',()=>{
  const st=S([C('a','2026-12-01',100,10,'ماكريل هولندي','درجة أولى',1),
              C('b','2026-12-02',100,14,'ماكريل هولندي','درجة أولى',2)]);
  const row=balanceOf(st,'c1','2026-12-26').rows[0];
  assert.strictEqual(row.kgMin,10);assert.strictEqual(row.kgMax,14);assert.strictEqual(row.kg,null);
  assert.ok(html.includes('kgText(r'));});
t('عيوب ٩-١٤ و١٩-٢٣: حماية واجهة موجودة في الكود',()=>{
  assert.ok(html.includes('Content-Security-Policy'));
  assert.ok(html.includes("default-src 'none'"));
  assert.ok(html.includes('encodeURIComponent(cid)'));
  assert.ok(html.includes("data-edit=\"'+esc(c.id)"));
  assert.ok(html.includes('showRecovery'));
  assert.ok(html.includes('بدء جديد من الصفر'));
  assert.ok(html.includes('s.auth=opts.fromRecovery?null:(state.auth||null)'));
  assert.ok(html.includes('pbkdf2-sha256')&&html.includes('600000'));
  assert.ok(html.includes('lockDelaySec'));
  assert.ok(html.includes("body.locked .sheet{display:none!important}"));
  assert.ok(html.includes('deriveHash(au.salt,pw,au.algo,au.iter)'));
  assert.ok(html.includes('staleTab=true'));
  assert.ok(html.includes('localStorage.getItem(KEY)!==lastSavedRaw'));
  assert.ok(html.includes("addEventListener('beforeprint'"));
  assert.ok(html.includes('recordIssued()'));
  assert.ok(html.includes('dailyOnce.reset()'));
  assert.ok(html.includes('pwChanging'));
  assert.ok(html.includes('width:min(210mm,calc(100vw - 20px))'));
  assert.ok(html.includes('counter(page)'));
  /* صندوق إجماليات الورقة زي الأصلية بس: إجمالي ومستحق وحتى تاريخ، من غير شرح زيادة */
  assert.ok(!html.includes('سعر الطن : <b>'));
  assert.ok(!html.includes('منها مصاريف تعتيق وتنزيل'));
  assert.ok(!html.includes('تعتيق وتنزيل — '));
  assert.ok(!html.includes('عدد الأنواع :'));
  assert.ok(html.includes('إجمالي فاتورة شهر :'));
  assert.ok(html.includes('المستحق للثلاجة'));
  assert.ok(html.includes('حتى تاريخ :'));
  assert.ok(html.includes('monthYear'));
  assert.ok(html.includes('checksum'));
  assert.ok(html.includes('بصمة سلامة'));
  assert.ok(html.includes('LIM.backupBytes'));
  assert.ok(!html.includes("toast('تم تنزيل النسخة')"));
  assert.ok(/bkFileName\(\)\{[^}]*getHours/.test(html));});
t('عيب ١٥: rollback سجل الكشف والباسوورد عند فشل الحفظ موجود',()=>{
  assert.ok(html.includes('if(prev)state.issued[ikey]=prev;else delete state.issued[ikey];'));
  assert.ok(html.includes('state.auth=prev;'));});
t('حارس الضغطة بيتصفر بعد فشل الحفظ',()=>{
  const once=onceGuard();
  assert.strictEqual(once(),true);assert.strictEqual(once(),false);
  once.reset();assert.strictEqual(once(),true);});
t('بصمة النسخة الاحتياطية بتتغير مع أي تغيير في البيانات',()=>{
  assert.notStrictEqual(fnv1a('{"a":1}'),fnv1a('{"a":2}'));
  assert.strictEqual(fnv1a('{"a":1}'),fnv1a('{"a":1}'));});

// ===== إصلاحات تقرير الاختبار الخارجي (٥ باقيين) =====
t('جدول الصرف FIFO: رسالتين بأوزان مختلفة الصرف من الأقدم بوزنه',()=>{
  const st=S([C('a','2026-12-01',100,21.4,'ماكريل هولندي','درجة أولى',1),
              C('b','2026-12-05',50,20,'ماكريل هولندي','درجة أولى',2)],
             [I('2026-12-10',[L(30)])]);
  const rep=issueReportData(st,'c1','2026-12-01','2026-12-31');
  assert.ok(Math.abs(rep.totalTons-0.642)<1e-9,rep.totalTons); /* 30×21.4 مش 30×20 */
  assert.strictEqual(rep.days[0].lines[0].kg,21.4);
  assert.strictEqual(rep.summary[0].kg,21.4);});
t('جدول الصرف FIFO: صرف بيعدي الرسالة الأولى يتوزع على الاتنين',()=>{
  const st=S([C('a','2026-12-01',100,21.4,'ماكريل هولندي','درجة أولى',1),
              C('b','2026-12-05',50,20,'ماكريل هولندي','درجة أولى',2)],
             [I('2026-12-08',[L(90)]),I('2026-12-10',[L(30)])]);
  const rep=issueReportData(st,'c1','2026-12-09','2026-12-31');
  /* صرف قبل الفترة خصم 90 من الأولى، فصرف الفترة 10×21.4 + 20×20 */
  assert.ok(Math.abs(rep.totalTons-(10*21.4+20*20)/1000)<1e-9,rep.totalTons);
  assert.strictEqual(rep.summary[0].kgMin,20);assert.strictEqual(rep.summary[0].kgMax,21.4);
  assert.strictEqual(rep.summary[0].kg,null);});
t('اسم عمود الفاتورة العدد أول الدورة في الشاشة والورقة',()=>{
  assert.ok(!html.includes('العدد الحالي'));
  assert.strictEqual((html.match(/العدد أول الدورة/g)||[]).length,3);});
t('إجمالي الفاتورة قبل سعر الطن مفيش سعر مش رقم المصاريف',()=>{
  assert.ok(html.includes("priceMissing?'مفيش سعر'"));
  assert.ok(html.includes('id="totAmt">مفيش سعر</span>'));});
t('مفيش وزن سالب وانت بتكتب في الوارد',()=>{
  assert.ok(html.includes('(kg>0&&cnt>0)?fmt(kg*cnt/1000,3,false)'));});
t('أرقام الشاشة لاتينية والورق المطبوع عربي',()=>{
  assert.strictEqual(dmy('2026-12-25'),'25/12/2026');
  assert.ok(dateLong('2026-12-25').includes('25'));
  assert.ok(dateLongAr('2026-12-25').includes('٢٥'));
  assert.ok(sheetDateFull('2026-12-25').includes('٢٥'));
  assert.ok(screenDateFull('2026-12-25').includes('>25<'));
  assert.ok(!/toAr\((d\.n|nTypes|list|companies|clients|pct|ev|un)/.test(html));});

// ===== إصلاحات 1.0.3: طباعة الفاتورة + حتى تاريخ + مدى مخصص =====
t('حتى تاريخ الفاتورة زي تاريخ الفاتورة اللي فوق (آخر يوم في الشهر) مش يوم الطباعة',()=>{
  const st=S([C('a','2026-11-15',100,20,'ماكريل هولندي','درجة أولى',1),
              C('b','2026-11-23',50,20,'سردين عماني','درجة أولى',2)],[],
             {price:{'c1|2026-11':'280'}});
  const inv=invoiceData(st,'c1',2026,11);
  assert.strictEqual(inv.date,'2026-11-30');
  assert.deepStrictEqual(inv.lines.map(l=>l.to),['2026-12-14','2026-12-22']);
  assert.strictEqual(inv.until,'2026-11-30');
  assert.strictEqual(inv.until,inv.date);
  assert.ok(html.includes("sheetDateFull(inv.date)+'</div></div></div>'"));
  assert.ok(html.includes("حتى تاريخ : '+sheetDateFull(inv.date)"));});
t('حتى تاريخ فاتورة تعتيق بس برضه زي تاريخ الفاتورة اللي فوق',()=>{
  const c=C('a','2026-12-10',100,20);c.handlingRate='2';
  const st=S([c],[I('2026-12-10',[L(100)])],{});
  const inv=invoiceData(st,'c1',2026,12);
  assert.ok(validISODate(inv.until));
  assert.strictEqual(inv.until,'2026-12-31');
  assert.strictEqual(inv.until,inv.date);
  assert.ok(html.includes('var until=monthEnd;'));});
t('زرار طباعة الفاتورة يثبت نوع الورقة فاتورة قبل الطباعة',()=>{
  assert.ok(html.includes("$('iPrint').onclick=function(){flushPrices(function(){printJob={kind:'invoice'};doPrint();});};"));
  assert.ok(html.includes("printJob={kind:'invoice'}; /* دخول شاشة الفاتورة"));});
t('تقرير الصرف مدى مخصص من يوم ليوم والأسبوع والشهر زي ما هما',()=>{
  assert.deepStrictEqual(reportRange('custom','2026-11-15','2026-12-14'),
    {from:'2026-11-15',to:'2026-12-14',label:'مدة محددة',labelAr:'مدة محددة'});
  assert.strictEqual(reportRange('week','2026-12-21','2026-12-27').label,'آخر 7 أيام');
  assert.strictEqual(reportRange('month','2026-11-01','2026-11-30').label,'شهر نوفمبر 2026');
  const st=S([C('a','2026-11-01',1000,20)],
             [I('2026-11-20',[L(100)]),I('2026-12-10',[L(85)]),I('2026-12-20',[L(50)])]);
  assert.strictEqual(issueReportData(st,'c1','2026-11-15','2026-12-14').totalCartons,185);
  assert.ok(html.includes("date3HTML('repFrom'")&&html.includes("date3HTML('repTo'")&&html.includes('id="repGo"'));
  assert.ok(html.includes("/report/custom/'+f+'/'+t"));
  assert.ok(html.includes('renderReport(cid,p[3]'));});

t('صرف يوم متسجل: رقم مختلف لازم سؤال تستبدل رقم اليوم قبل مسح القديم',()=>{
  assert.ok(html.includes('تستبدل رقم اليوم؟'));
  assert.ok(html.includes('confirmReplaceIssue(daily.issue.lines,lines,function(ok)'));
  assert.ok(html.includes('المستحق للثلاجة'));});

// ===== مصاريف تعتيق وتنزيل مبلغ مقطوع =====
t('تعتيق وتنزيل مبلغ مقطوع: 5000 على 888 كرتونة تتحسب 5000 مش 4,440,000',()=>{
  const a=C('a','2026-12-27',888,21.5);a.handlingAmount='5000';
  const st=S([a],[],{price:{'c1|2026-12':'280','c1|2027-01':'280'}});
  const dec=invoiceData(st,'c1',2026,12),jan=invoiceData(st,'c1',2027,1);
  assert.strictEqual(dec.handling,5000);
  assert.strictEqual(dec.handlingLines[0].mode,'lump');
  assert.strictEqual(dec.handlingLines[0].rate,null);
  assert.strictEqual(dec.amount,dec.storage+5000);
  assert.strictEqual(dec.due,dec.storage);
  assert.strictEqual(jan.handling,0);
  assert.ok(normalize(JSON.parse(JSON.stringify(st))));
  const rec=issuedRecord(dec,'2026-12-31','شركة الاختبار','ثلاجة التبريد');
  assert.strictEqual(rec.handling,5000);
  assert.strictEqual(rec.handlingLines[0].mode,'lump');
  assert.strictEqual(rec.handlingLines[0].rate,null);
  assert.ok(normalize(Object.assign(JSON.parse(JSON.stringify(st)),{issued:{'c1|2026-12':rec}})));
  assert.ok(html.includes('id="fHandlingAmount"'));
  assert.ok(html.includes('placeholder="المبلغ كله (جنيه)"'));
  assert.ok(!html.includes('السعر لعدد الكراتين الواحد'));
  assert.ok(html.includes("'مبلغ مقطوع'"));});
t('تعتيق قديم بسعر كرتونة يفضل مقروء، وتعديله يحوله لمبلغه الكلي',()=>{
  const a=C('a','2026-12-10',888,21.5);a.handlingRate='5';
  const st=S([a],[],{price:{'c1|2026-12':'280'}});
  const dec=invoiceData(st,'c1',2026,12);
  assert.strictEqual(dec.handling,4440);
  assert.strictEqual(dec.handlingLines[0].mode,'rate');
  assert.strictEqual(dec.handlingLines[0].rate,5);
  assert.ok(normalize(JSON.parse(JSON.stringify(st))));
  const rec=issuedRecord(dec,'2026-12-31','شركة الاختبار','ثلاجة التبريد');
  assert.ok(normalize(Object.assign(JSON.parse(JSON.stringify(st)),{issued:{'c1|2026-12':rec}})));
  assert.ok(html.includes('var hc=handlingOf(c)'));
  assert.ok(html.includes("c.handlingAmount=handlingAmt?String(handlingAmt):'';c.handlingRate='';"));});
t('مبلغ تعتيق بايظ أو سالب أو ضخم يترفض في التدقيق والطباعة',()=>{
  const bad=S([C('a','2026-12-10',100,10)]);bad.cons[0].handlingAmount='-5000';
  assert.strictEqual(normalize(bad),null);
  const huge=S([C('a','2026-12-10',100,10)]);huge.cons[0].handlingAmount='100000001';
  assert.strictEqual(normalize(huge),null);
  const inv=invoiceData(huge,'c1',2026,12);
  assert.strictEqual(inv.handlingBad,true);
  assert.ok(invoicePrintProblem(inv));});

t('إصلاحات 1.0.7: فاصلة عشرية ومدى معكوس وحمايات واجهة',()=>{
  assert.strictEqual(num('21,4'),21.4);
  assert.strictEqual(num('280,50'),280.5);
  assert.strictEqual(num('1,000'),1000);
  assert.strictEqual(num('1,000.50'),1000.5);
  assert.ok(isNaN(num('1,2,3')));
  const wk=reportRange('week','2027-01-01','2026-01-01');
  assert.ok(wk.from<wk.to);
  assert.ok(html.includes('editingId=null; /* دخول شاشة الوارد'));
  assert.ok(html.includes('.slice(-100)'));
  assert.ok(html.includes('printAwaitConfirm'));
  assert.ok(html.includes('localStorage.getItem(KEY)!==lastSavedRaw'));
  assert.ok(html.includes('prevStale'));
  assert.ok(html.includes('hasFuture'));
  assert.ok(html.includes('أحذف المقاس'));
  assert.ok(html.includes('إذن مجلد النسخ الاحتياطي اترفض'));
  assert.ok(html.includes('snapIss'));
  assert.ok(html.includes('snapDel'));
});

t('سكريبت الواجهة كله سليم الصياغة',()=>{
  const page=fs.readFileSync(path.join(__dirname,'..','src','index.html'),'utf8');
  const scripts=[...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
  assert.ok(scripts.length>=1);
  for(const script of scripts)new (require('vm').Script)(script);
  new (require('vm').Script)(fs.readFileSync(path.join(__dirname,'..','src','logic.js'),'utf8'));});

t('مفيش سماح: خلصت تاني يوم تتحسب شهر كامل',()=>{
  const st=S([C('a','2026-09-10',100)],[I('2026-09-11',[L(100)])],{price:{'c1|2026-09':'280'}});
  const inv=invoiceData(st,'c1',2026,9);
  assert.strictEqual(inv.lines.length,1);assert.strictEqual(inv.lines[0].cartons,100);
  assert.strictEqual(inv.amount,599.2);});
t('مفيش سماح: خلصت في أول أسبوع تتحسب دورة كاملة برضه',()=>{
  const st=S([C('a','2026-09-10',100)],[I('2026-09-16',[L(100)])],{price:{'c1|2026-09':'280'}});
  const inv=invoiceData(st,'c1',2026,9);
  assert.strictEqual(inv.lines.length,1);assert.strictEqual(inv.lines[0].cartons,100);});
t('مفيش سماح: جزء خرج بدري والباقي فضل تتحسب بالعدد كله',()=>{
  const st=S([C('a','2026-09-10',100)],[I('2026-09-12',[L(90)])],{price:{'c1|2026-09':'280'}});
  const inv=invoiceData(st,'c1',2026,9);
  assert.strictEqual(inv.lines.length,1);assert.strictEqual(inv.lines[0].cartons,100);});
t('وارد النهاردة: اللي دخل في اليوم بس، بالإجمالي، ومبيقلش بصرف نفس اليوم',()=>{
  const other=Object.assign(C('x','2026-09-10',999,10),{company:'c2'});
  const st=S([C('a','2026-09-09',500,10),C('b','2026-09-10',100,10,'سردين عماني','درجة أولى',2),
              C('c','2026-09-10',50,20,'سردين عماني','درجة ثانية',3),other],
             [I('2026-09-10',[L(30,'سردين عماني')])]);
  const inc=incomingOf(st,'c1','2026-09-10');
  assert.strictEqual(inc.cartons,150);assert.strictEqual(inc.tons,2);
  assert.strictEqual(inc.rows.length,2);
  assert.strictEqual(incomingOf(st,'c1','2026-09-11').cartons,0);
  assert.strictEqual(incomingOf(st,'c1','2026-09-11').rows.length,0);});
t('رصيد يوم معين: قبل الصرف وبعده',()=>{
  const st=S([C('a','2026-09-10',100)],[I('2026-09-15',[L(40)])]);
  assert.strictEqual(balanceOf(st,'c1','2026-09-14').cartons,100);
  assert.strictEqual(balanceOf(st,'c1','2026-09-15').cartons,60);
  assert.strictEqual(balanceOf(st,'c1','2026-09-09').cartons,0);});
t('دورات متتالية مفيهاش يوم مشترك ولا فجوة',()=>{
  for(let day=28;day<=31;day++)for(let em=1;em<=12;em++){
    const entry='2027-'+String(em).padStart(2,'0')+'-'+day;
    if(!validISODate(entry))continue;
    let prev=null;
    for(let k=0;k<14;k++){const y=2027+Math.floor((em-1+k)/12),m=(em-1+k)%12+1,c=cycleRange(entry,y,m);
      if(prev)assert.strictEqual(c.from,addDaysISO(prev.to,1),entry+' '+JSON.stringify(prev)+' '+JSON.stringify(c));
      prev=c;}
  }});
t('بحث سجل العمليات بيوم: حركات اليوم ده بس وكل العمليات من غير يوم',()=>{
  const st=S([C('a','2026-09-10',100,10),C('b','2026-09-11',50,10,'سردين عماني','درجة أولى',2)],
             [I('2026-09-10',[L(30)]),I('2026-09-12',[],true)]);
  assert.strictEqual(logEvents(st,'c1').length,4);
  const day=logEvents(st,'c1','2026-09-10');
  assert.strictEqual(day.length,2);
  assert.ok(day.every(e=>e.date==='2026-09-10'));
  assert.strictEqual(logEvents(st,'c1','2026-09-13').length,0);
  assert.strictEqual(logEvents(st,'c1','2026-09-12')[0].kind,'مصرفش');});
t('التواريخ متقسمة يوم/شهر/سنة زي الوارد: بحث السجل ورصيد يوم ومدة التقرير، و«ارجع لرصيد النهاردة»',()=>{
  assert.ok(html.includes("date3HTML('log'")&&html.includes("date3HTML('bal'"));
  assert.ok(html.includes("wireDate3('log'")&&html.includes("wireDate3('bal'")
    &&html.includes("wireDate3('repFrom'")&&html.includes("wireDate3('repTo'")
    &&html.includes("wireDate3('f'")&&html.includes("wireDate3('p'"));
  assert.ok(!html.includes('id="logDay"')&&!html.includes('id="balDay"')
    &&!html.includes('placeholder="يوم/شهر/سنة"'));
  assert.ok(html.includes('>ارجع لرصيد النهاردة</a>'));
  assert.ok(html.includes("toast('اتعدل التاريخ إلى '+dmy(d))"));
  assert.strictEqual(parseEntryDate('28','12','26'),'2026-12-28');});
t('مفيش confirm/alert بتاعة المتصفح في البرنامج',()=>{
  assert.ok(!/[^a-zA-Z]confirm\(/.test(html.replace(/confirmDlg|confirmIssued|confirmReplaceIssue|confirmPriceChange/g,'')));
  assert.ok(!/[^a-zA-Z]alert\(/.test(html));});
t('الموجود في التلاجة: كل رسالة سطر لوحدها مش متجمعة، واللي خلصت متظهرش',()=>{
  const st=S([C('a','2026-12-28',7000,21.4,'هارنج نرويجي','300 جرام',1),
              C('b','2026-12-28',100,21.4,'هارنج نرويجي','300 جرام',2),
              C('c','2026-12-15',1500,24,'ماكريل هولندي','أبيض',3)],
             [I('2026-12-28',[L(100,'هارنج نرويجي','300 جرام')])],
             {types:[{name:'هارنج نرويجي',kg:'21.4'},{name:'ماكريل هولندي',kg:'24'}],grades:['300 جرام','أبيض']});
  /* FIFO: الصرف من الرسالة الأقدم، فالأولى 6900 والتانية 100 زي ما هي */
  const rows=stockRows(st,'c1','2026-12-28');
  assert.strictEqual(rows.length,3);
  assert.deepStrictEqual(rows.filter(r=>r.type==='هارنج نرويجي').map(r=>r.cartons),[6900,100]);
  assert.strictEqual(rows.reduce((a,r)=>a+r.cartons,0),balanceOf(st,'c1','2026-12-28').cartons);
  /* رصيد يوم قبل الصرف: الرسالتين كاملين */
  assert.deepStrictEqual(stockRows(st,'c1','2026-12-27').map(r=>r.cartons),[1500]);
  /* رسالة خلصت خالص متظهرش */
  const st2=S([C('a','2026-09-01',100,10)],[I('2026-09-05',[L(100)])]);
  assert.strictEqual(stockRows(st2,'c1','2026-09-06').length,0);});
t('جدول الموجود: تاريخ دخول وإنتاج وعدد بس، من غير وزن قائم ولا طن، والطباعة زي الشاشة',()=>{
  assert.ok(html.includes('<th>تاريخ الدخول</th><th>تاريخ الإنتاج</th><th>عدد الكراتين</th>'));
  assert.ok(html.includes("stockRows(state,cid,balDate)"));
  assert.ok(html.includes("stockRows(state,cid)"));
  assert.ok(!html.includes('<th>تاريخ الإنتاج</th><th>عدد الكراتين</th><th>الوزن القائم</th><th>طن</th>'));});
t('رسايل الوارد: مفيش عمود الباقي، وتعديل ومسح لسه موجودين',()=>{
  assert.ok(!html.includes('<th>الباقي</th>'));
  assert.ok(html.includes('data-edit=')&&html.includes('data-del='));});
t('تاريخ الإنتاج: شهر وسنة بس من غير يوم، ويظهر شهر/سنة',()=>{
  assert.strictEqual(parseProdEntry('','12','2026'),'2026-12');
  assert.strictEqual(parseProdEntry('','12','26'),'2026-12');
  assert.strictEqual(parseProdEntry('24','12','2026'),'2026-12-24');
  assert.strictEqual(parseProdEntry('','',''),'');
  assert.strictEqual(prodDateLong('2026-12'),'ديسمبر 2026');
  assert.ok(screenProdDate('2026-12').includes('<span>12</span>'));
  assert.ok(!screenProdDate('2026-12').includes('<span>24</span>'));
  assert.ok(sheetProdDate('2026-12').includes('١٢'));
  /* التاريخ الكامل القديم لسه شغال */
  assert.strictEqual(validProdDate('2026-12-24'),true);
  assert.ok(screenProdDate('2026-12-24').includes('<span>24</span>'));});
t('تاريخ الإنتاج: شهر من غير سنة أو سنة من غير شهر أو يوم من غير شهر يترفض',()=>{
  assert.strictEqual(parseProdEntry('','12',''),null);
  assert.strictEqual(parseProdEntry('','','2026'),null);
  assert.strictEqual(parseProdEntry('24','','2026'),null);
  assert.strictEqual(parseProdEntry('24','',''),null);
  assert.strictEqual(parseProdEntry('','13','2026'),null);
  assert.strictEqual(parseProdEntry('31','2','2026'),null);
  assert.strictEqual(validProdDate('2026-13'),false);
  assert.strictEqual(validProdDate('2026-02-31'),false);
  assert.strictEqual(validProdDate('12-2026'),false);});
t('تنقل الكيبورد: سهم لتحت ولفوق وباك سبيس في خانة فاضية',()=>{
  assert.ok(html.includes('ArrowDown'));
  assert.ok(html.includes('ArrowUp'));
  assert.ok(html.includes("t.selectionStart===0"));});

t('مساعدات كيبورد: Enter ينقل وفي آخر خانة يحفظ، من غير حفظ في النص',()=>{
  assert.ok(html.includes("e.key==='Enter'"));
  assert.ok(html.includes("var saveBtn=$('fSave')||$('dSave')"));
  assert.ok(!html.includes("inp.onkeydown=function(e){if(e.key==='Enter'){e.preventDefault();$('dSave').click();}};"));
  assert.ok(html.includes("pw2.focus()"));});
t('مساعدات كيبورد: تركيز أول خانة في الوارد والصرف، وبعد حفظ رسالة يرجع للأول',()=>{
  assert.ok(html.includes("if(!editingId)focusField(fType)"));
  assert.ok(html.includes("if(!wasEditing)focusField($('fType'))"));
  assert.ok(html.includes('input[data-i="0"]'));});
t('مساعدات كيبورد: الرقم يتحدد كله لما التركيز يروح لخانته',()=>{
  assert.ok(html.includes("addEventListener('focusin'"));
  assert.ok(html.includes("mode!=='numeric'&&mode!=='decimal'"));});
t('مساعدات كيبورد: أسهم يمين وشمال بين اليوم والشهر والسنة، وEsc يقفل النوافذ',()=>{
  assert.ok(html.includes("e.key==='ArrowLeft'&&i<2"));
  assert.ok(html.includes("e.key==='ArrowRight'&&i>0"));
  assert.ok(html.includes("if(e.key==='Escape'){close(false);return;}"));
  assert.ok(html.includes("if(e.key==='Escape')closeTi()"));
  assert.ok(html.includes("if(e.key==='Escape')close()"));});
t('مساعدات كيبورد: غلطة إدخال ترجع التركيز لخانتها، وEsc يلغي تعديل رسالة',()=>{
  assert.ok(html.includes('function badField(el,msg)'));
  assert.ok(html.includes("badField(fCount,"));
  assert.ok(html.includes('errAt'));
  assert.ok(html.includes("$('fCancelEdit').click()"));});

t('إلغاء اليوزرات: بيانات 1.0.12 بترجع لباسورد أول مستخدم من غير فقد',()=>{
  const st=S([Object.assign(C('a','2026-12-10',100,10),{by:'أحمد'})],
    [Object.assign(I('2026-12-11',[L(10)]),{by:'محمود'})],
    {auth:null,users:[{name:'أحمد',salt:'s1',hash:'h1',algo:'pbkdf2-sha256',iter:600000},
                      {name:'محمود',salt:'s2',hash:'h2',algo:'pbkdf2-sha256',iter:600000}],
     activity:[{kind:'وارد',by:'أحمد'}],issued:{'c1|2026-12':{at:'2026-12-31',amount:10,by:'أحمد'}}});
  const out=normalize(JSON.parse(JSON.stringify(st)));
  assert.ok(out);
  assert.deepStrictEqual(out.auth,{salt:'s1',hash:'h1',algo:'pbkdf2-sha256',iter:600000});
  assert.strictEqual(out.users,undefined);assert.strictEqual(out.activity,undefined);
  assert.strictEqual(out.cons.length,1);assert.strictEqual(out.cons[0].by,undefined);
  assert.strictEqual(out.issues[0].by,undefined);
  assert.strictEqual(out.issued['c1|2026-12'].by,undefined);
  assert.strictEqual(remainRows(out,'c1',null,'all')[0].rem,90);});
t('إلغاء اليوزرات: باسورد قديم واحد يفضل زي ما هو حتى لو فيه يوزرات',()=>{
  const st=S([C('a','2026-12-10',100,10)],[],
    {auth:{salt:'old',hash:'oldhash',algo:'pbkdf2-sha256',iter:600000},
     users:[{name:'أحمد',salt:'s1',hash:'h1'}]});
  const out=normalize(JSON.parse(JSON.stringify(st)));
  assert.deepStrictEqual(out.auth,{salt:'old',hash:'oldhash',algo:'pbkdf2-sha256',iter:600000});
  assert.strictEqual(out.users,undefined);});
t('إلغاء اليوزرات: بصمة أول مستخدم بايظة متعملش باسورد بايظ',()=>{
  const st=S([C('a','2026-12-10',100,10)],[],{auth:null,users:[{name:'أحمد',salt:'',hash:''}]});
  const out=normalize(JSON.parse(JSON.stringify(st)));
  assert.ok(out);assert.strictEqual(out.auth,null);assert.strictEqual(out.users,undefined);});
t('النسخة الاحتياطية من غير هاشات ولا يوزرات ولا أسماء',()=>{
  const st=S([Object.assign(C('a','2026-12-10',100,10),{by:'أحمد'})],[],
    {auth:{salt:'s',hash:'h'},users:[{name:'أحمد',salt:'s1',hash:'h1'}],activity:[{by:'أحمد'}]});
  const b=backupData(st);
  assert.strictEqual(b.auth,undefined);assert.strictEqual(b.users,undefined);
  assert.strictEqual(b.activity,undefined);assert.strictEqual(b.cons[0].by,undefined);
  assert.strictEqual(st.auth.hash,'h');});
t('مفيش يوزرات في الواجهة: لا اختيار اسم ولا مين عملها',()=>{
  assert.ok(!html.includes('مين عملها'));assert.ok(!html.includes('currentUser'));
  assert.ok(!html.includes('قبل اليوزرات'));assert.ok(!html.includes('إضافة مستخدم'));});

t('مراجعة 29-12: فاصلة عشرية في بيانات مسترجعة متكسرش مبلغ السطر',()=>{
  assert.strictEqual(lineAmount(1000,'21,4',280),5992);
  assert.strictEqual(lineAmount(1000,'21.',280),5880);
  assert.strictEqual(lineAmount(100,'10,5',1000),1050);});
t('مراجعة 29-12: مفتاح النوع والمقاس مبيتصادمش مع ||',()=>{
  assert.notStrictEqual(pk('ماكريل||أولى','ثانية'),pk('ماكريل','أولى||ثانية'));});
t('مراجعة 29-12: اسم تلاجة فاضي يتصلح ومبيبوظش البيانات',()=>{
  const st=S([C('a','2026-12-10',100,10)],[],{store:'  '});
  const out=normalize(JSON.parse(JSON.stringify(st)));
  assert.ok(out);assert.strictEqual(out.store,'ثلاجة التبريد');});
t('مراجعة 29-12: نافذة التأكيد Enter على إلغاء مبيأكدش والتركيز على إلغاء',()=>{
  assert.ok(html.includes("close(!!(t&&t.id==='cfOk'))"));
  assert.ok(html.includes("$('cfNo').focus()"));
  assert.ok(!html.includes("if(e.key==='Enter')close(true)"));});
t('مراجعة 29-12: عرض المدير زرار الدخول ويوم تاني باينين',()=>{
  assert.ok(html.includes('lockBtn:1,dPick:1'));});
t('تيستر خارجي 1: الطباعة والمعاينة تستنى تطبيق السعر المعلق وقرار التحذير',()=>{
  assert.ok(html.includes('function flushPrices(cb)'));
  assert.ok(html.includes("$('iPreview').onclick=function(){\n    flushPrices(function(){"));
  assert.ok(html.includes('priceApplyStart();'));});
t('تيستر خارجي 3: إجمالي الورقة ميفضلش لوحده وسطور كتير تقصر تدريجيًا',()=>{
  assert.ok(html.includes('break-before:avoid;page-break-before:avoid;align-items:stretch'));
  assert.ok(html.includes("n<=22?'6.9mm'"));});
t('تيستر خارجي 6: طن الصرف في سجل العمليات FIFO زي جدول الصرف',()=>{
  const st=S([C('a','2026-12-01',100,8.8,'ماكريل هولندي','درجة أولى',1),
              C('b','2026-12-05',100,10,'ماكريل هولندي','درجة أولى',2)],
             [I('2026-12-10',[L(30)])]);
  const ev=logEvents(st,'c1').find(e=>e.kind==='صرف');
  assert.strictEqual(ev.tons,0.264);
  assert.strictEqual(issueReportData(st,'c1','2026-12-01','2026-12-31').totalTons,0.264);});
t('تيستر خارجي 7: إعادة طباعة بنفس المبلغ متحركش تاريخ التسليم',()=>{
  const prev={at:'2026-12-20',amount:280,history:[{at:'2026-12-19',amount:270}]};
  const same=mergeIssuedRecord(prev,{at:'2026-12-29',amount:280});
  assert.strictEqual(same.at,'2026-12-20');
  assert.deepStrictEqual(same.history,prev.history);
  const diff=mergeIssuedRecord(prev,{at:'2026-12-29',amount:300});
  assert.strictEqual(diff.at,'2026-12-29');
  assert.strictEqual(diff.history[diff.history.length-1].at,'2026-12-20');});
t('تيستر خارجي 8: تحديث عرض المدير يحافظ على المكتوب والتركيز',()=>{
  assert.ok(html.includes('keep[el.id]=el.value'));
  assert.ok(html.includes('ael.setSelectionRange(selS,selE)'));});
t('تيستر خارجي 9: بورت العرض مشغول يظهر تحذير بدل عنوان ميت',()=>{
  assert.ok(html.includes('info.listening===false'));
  assert.ok(html.includes('عرض المدير مش شغال'));});
t('تيستر خارجي 11: عنوان التقرير على قد المدة الفعلية',()=>{
  assert.strictEqual(reportRange('week','2026-12-01','2026-12-20').label,'مدة 20 يوم');
  assert.strictEqual(reportRange('week','2026-12-21','2026-12-27').label,'آخر 7 أيام');});
console.log('\n'+n+'/'+n+' عدّت');

console.log(n+' اختبار حسابات ناجح');
try{const {test}=require('node:test');test('حسابات 1.0.18: '+n+' حالة',()=>{});}catch(e){}
