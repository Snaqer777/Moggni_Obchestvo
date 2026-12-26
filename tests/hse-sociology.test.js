const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const bank=require('../data/hse-sociology/bank.js');
const generation=require('../data/hse-sociology/generate.js');
const handler=require('../api/gemini.js');
const read=p=>fs.readFileSync(`${__dirname}/../${p}`,'utf8');
const app=read('app.js');
const state={search:'',hse:{}},store={attempts:{},listDrafts:{},imported:[]};
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const context=vm.runInNewContext([
  read('data/hse-sociology/section.js'),
  app.slice(app.indexOf('function normalizeShort(')).split('\n')[0],
  app.slice(app.indexOf('function answerCorrect(')).split('\n')[0],
  '({hseSelection,hseQueueFrom,hseSettings,hseTasks,hseReference,hseObjectiveForm,renderHse,hseKeyAvailable,answerCorrect})'
].join('\n'),{HSE_BANK:bank,state,store,safe,taskTypeLabel:t=>t.type,pointsLabel:t=>`${t.points} баллов`,pct:t=>store.attempts[t.id]?.best||0});
const task=(year,grade,number)=>bank.qualifying.find(t=>t.year===year&&parseInt(t.grade)===grade&&t.number===number);
const final=(year,grade,format)=>bank.finals.find(t=>t.year===year&&parseInt(t.grade)===grade&&t.format===format);

function candidate(ref){
  const format=ref.format;
  const prompt={essay:'«Человек всегда участвует в обмене ожиданиями». Напишите эссе: как возникает взаимное доверие? Какие нормы поддерживают сотрудничество? Приведите пример и объясните его социологически.',text:'Прочитайте научный текст и ответьте: какова ключевая идея отрывка? Какой подход использует автор? Какие аргументы можно привести против этой интерпретации?',stats:'Проанализируйте статистику учебного опроса: найдите три тенденции, сравните социальные группы и объясните каждую тенденцию социологическими понятиями и теориями.',case:'Проинтерпретируйте кейс при помощи социологических теорий и понятий. Объясните причины поведения участников и связь ситуации с социальными институтами.'}[format];
  const context={essay:'',text:'Социальные нормы возникают в повторяющихся взаимодействиях, но их поддержание зависит от санкций и ожиданий. В данной учебной научной формулировке показано, что взаимное доверие и санкции могут укреплять друг друга, если социальные группы признают общие правила.',stats:'Условный учебный опрос; данные в процентах, не являются данными ФОМ. Сравните возрастные группы и объясните различия.',case:'В небольшом городе открыли общественный центр, где жители разных поколений организовали совместные занятия. Молодые участники предложили новые правила, старшие настаивали на привычном порядке. После обсуждения возникла группа посредников, которая помогла сохранить сотрудничество и изменила статус участников.'}[format];
  return {format,points:ref.points,title:'Учебная ситуация о доверии',prompt,context,...(format==='stats'?{data:{headers:['Показатель','18–30','Старше 60'],rows:[['Участие','60','30'],['Доверие','50','45'],['Сотрудничество','65','35']]}}:{}),rubric:ref.rubric.map(([max])=>({max,criterion:'Критерий для новой учебной ситуации: оценивается корректное применение социологических понятий и аргументов.'}))};
}

test('Высшая проба: отдельный банк, классы, годы и официальные источники',()=>{
  assert.equal(bank.qualifying.length,194);assert.equal(bank.finals.length,32);
  assert.equal(new Set([...bank.qualifying,...bank.finals].map(t=>t.id)).size,226);
  assert.deepEqual(bank.formats.map(f=>[f.id,f.points]),[['essay',50],['text',20],['stats',15],['case',15]]);
  for(const year of [...new Set(bank.qualifying.map(t=>t.year))])for(const grade of [9,10,11]){
    const list=bank.qualifying.filter(t=>t.year===year&&parseInt(t.grade)===grade);if(!list.length)continue;
    assert.equal(list.reduce((s,t)=>s+t.points,0),100,`${year} ${grade}`);
    assert.deepEqual(list.map(t=>t.number),Array.from({length:list.length},(_,i)=>i+1));
  }
  for(const t of [...bank.qualifying,...bank.finals]){
    assert.equal(t.olympiad,'Высшая проба');assert.equal(t.hse,true);assert.equal(t.officialArchive,true);
    assert.match(t.sourceUrl,/^https:\/\/olymp\.hse\.ru\/mirror\/pubs\/share\//);assert.ok(t.sourceLabel&&t.year&&t.grade);
    if(t.stage==='qualifying'&&t.type!=='manual'&&t.keyStatus!=='unavailable')assert.ok(t.answer?.length,t.id);
    if(t.stage==='qualifying'&&t.type==='multiple'&&t.answer)assert.ok(t.answer.every(n=>t.options[n-1]),t.id);
    if(t.stage==='qualifying'&&['matching','blanks'].includes(t.type))assert.ok(t.answer.every(n=>t.choices[n-1]),t.id);
    if(t.stage==='final'){
      assert.equal(t.type,'manual');assert.equal(t.points,bank.formats.find(f=>f.id===t.format).points);
      if(t.rubric){assert.equal(t.keyStatus,'official');assert.ok(t.answerUrl);assert.ok(t.rubric.every(r=>Number.isInteger(r[0])&&r[0]>0&&r[1]));assert.ok(t.rubric.reduce((s,r)=>s+r[0],0)>=t.points);}
      else {assert.equal(t.keyStatus,'general');assert.equal(t.answerUrl,null);assert.match(t.answerKey,/Общие критерии/);assert.ok(t.recommendationUrl);}
      if(t.data)assert.ok(t.data.rows.every(r=>r.length===t.data.headers.length),t.id);
    }
  }
  assert.equal(bank.qualifying.filter(t=>t.keyStatus==='derived').length,20);
  assert.equal(task('2023/24',9,1).answerUrl,bank.sources.qualifying['2026/27']['9']);
  assert.equal(task('2026/27',9,1).keyStatus,'official');
  assert.equal(task('2022/23',11,9).answer,null);assert.equal(task('2023/24',11,9).answer,null);
  assert.equal(task('2025/26',10,24).choices[1],'Ценности');
  assert.ok(final('2024/25',9,'stats').data.rows.some(r=>r[0]==='Затрудняюсь ответить о питомцах'&&r.slice(1).every(n=>n===0)));
  assert.equal(final('2024/25',10,'case').rubric.reduce((s,r)=>s+r[0],0),20);
  assert.equal(final('2024/25',10,'case').points,15);
});

test('Высшая проба: автопроверка, отсутствие ключа и соответствия',()=>{
  assert.ok(context.answerCorrect(task('2026/27',9,1),[2,4,5]));
  assert.ok(context.answerCorrect(task('2023/24',9,1),[4,2,3]));
  assert.ok(!context.answerCorrect(task('2023/24',9,1),[1,2,3]));
  assert.ok(context.answerCorrect(task('2026/27',9,18),' КОНФОРМИЗМ. '));
  assert.ok(context.answerCorrect(task('2026/27',9,16),[1,2,3]));
  assert.ok(!context.answerCorrect(task('2026/27',9,16),[1,3,2]));
  assert.ok(context.answerCorrect(task('2023/24',10,24),[1,2,3,4]));
  assert.ok(!context.answerCorrect(task('2023/24',10,24),[1,2,3]));
  assert.ok(!context.answerCorrect(task('2022/23',11,9),[3,5]));
  assert.ok(!context.answerCorrect(task('2023/24',11,9),[]));
  assert.match(context.hseObjectiveForm(task('2023/24',10,24)),/Пропуск 4/);
  assert.match(context.hseObjectiveForm(task('2026/27',9,17)),/Низкая степень/);
});

test('Высшая проба: фильтры, очередь и независимость от обычного банка',()=>{
  state.search='';state.hse={stage:'final',grades:[10],formats:['stats'],year:'2024/25',key:'official'};
  assert.equal(context.hseSelection().length,1);assert.equal(context.hseSelection()[0].id,'hse-f-202425-10-stats');
  state.hse={stage:'qualifying',grades:[9],year:'2026/27',type:'matching'};
  assert.equal(context.hseSelection().length,2);
  state.search='17';assert.equal(context.hseSelection().length,1);assert.equal(context.hseSelection()[0].number,17);
  state.search='';state.hse={stage:'qualifying',grades:[11],year:'2023/24',key:'unavailable'};
  assert.equal(context.hseSelection().length,2);
  state.hse={stage:'qualifying',grades:[9],year:'2023/24',key:'derived'};
  assert.equal(context.hseSelection().length,20);
  const one=context.hseSelection()[0];store.attempts[one.id]={best:one.points};
  assert.equal(context.hseQueueFrom([one]).length,1);assert.equal(context.hseQueueFrom([one,context.hseSelection()[1]]).length,1);
  state.hse={};state.search='';store.attempts={};
  const html=context.renderHse();assert.match(html,/Высшая проба · Социология/);assert.match(html,/50 \+ 20 \+ 15 \+ 15/);assert.match(html,/Анализ и критика научного текста/);assert.ok(!html.includes('undefined'));
  assert.match(app,/!t\.hse/);assert.match(app,/\.\.\.hseTasks\(\)/);assert.match(read('index.html'),/data-view="hse"/);
});

test('Генератор Высшей пробы: ровно четыре формата и реальные образцы',async()=>{
  for(const format of bank.formats){for(const grade of [9,10,11]){
    const req=generation.requestFor({grade,format:format.id});assert.ok(req,`${grade} ${format.id}`);assert.equal(req.reference.format,format.id);assert.equal(parseInt(req.reference.grade),grade);assert.ok(req.reference.rubric);assert.ok(req.reference.sourceUrl);assert.equal(req.generationConfig.responseSchema.properties.format.enum[0],format.id);
    const draft=candidate(req.reference);assert.ok(generation.validate(req.reference,draft));
    assert.equal(generation.validate(req.reference,{...draft,format:'wrong'}),null);
    assert.equal(generation.validate(req.reference,{...draft,points:99}),null);
    const result=await generation.reviewTask(req.reference,draft,async()=>({ok:true,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({sameFormat:true,sameDifficulty:true,selfContained:true,newTask:true,correctScoring:true})}]}}]})}));assert.ok(result);
  }}
  assert.equal(generation.requestFor({grade:10,format:'mixed'}),null);
  assert.equal(generation.requestFor({grade:8,format:'essay'}),null);
  assert.equal(generation.requestFor({grade:10,format:'essay',referenceId:'hse-f-202223-9-essay'}),null);
  const ref=generation.referenceFor(10,'stats');const draft=candidate(ref);assert.equal(generation.validate(ref,{...draft,data:{headers:['A','B','C'],rows:[['a','1','2']]}}),null);
});

async function api(body){const res={setHeader(){},status(code){this.code=code;return this;},json(data){this.data=data;return this;},end(){}};await handler({method:'POST',headers:{},body},res);return res;}
const response=value=>({ok:true,json:async()=>({choices:[{finish_reason:'stop',message:{content:JSON.stringify(value)}}]})});

test('API: генерация и доверенная оценка Высшей пробы не подменяются клиентом',async t=>{
  const oldArena=process.env.ARENA_API_KEY,oldOpen=process.env.OPENAI_API_KEY;process.env.ARENA_API_KEY='test';process.env.OPENAI_API_KEY='test';t.after(()=>{if(oldArena===undefined)delete process.env.ARENA_API_KEY;else process.env.ARENA_API_KEY=oldArena;if(oldOpen===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=oldOpen;});
  let calls=0;
  t.mock.method(global,'fetch',async(_,options)=>{
    const data=JSON.parse(options.body);calls++;
    if(calls===1){assert.match(data.messages[0].content,/строго в выбранном формате/);const ref=generation.referenceFor(10,'case');return response(candidate(ref));}
    if(calls===2){assert.match(data.messages[0].content,/независимый редактор/);return response({sameFormat:true,sameDifficulty:true,selfContained:true,newTask:true,correctScoring:true});}
    const payload=JSON.parse(data.messages[1].content);assert.equal(payload.points,15);assert.match(payload.criteria,/Общий максимум задания: 15/);assert.match(payload.criteria,/В сумме не более 10/);assert.ok(!payload.criteria.includes('MALICIOUS'));return response({score:12,credited:'Засчитано',mistakes:'Нет ошибок',improved:'Пример'});
  });
  assert.equal((await api({action:'generate',profile:'hse-sociology',grade:10,format:'mixed'})).code,400);
  const generated=await api({action:'generate',profile:'hse-sociology',grade:10,format:'case'});assert.equal(generated.code,200);assert.equal(generated.data.task.format,'case');assert.equal(generated.data.task.points,15);
  const graded=await api({action:'grade',profile:'hse-sociology',taskId:'hse-f-202425-10-case',userAnswer:'Мой анализ',task:{points:100,criteria:'MALICIOUS'}});assert.equal(graded.code,200);assert.equal(graded.data.score,12);
  assert.equal((await api({action:'grade',profile:'hse-sociology',taskId:'missing',userAnswer:'Ответ'})).code,400);
  const general=generation.gradingTask({taskId:'hse-f-202425-9-essay',userAnswer:'Ответ'});assert.match(general.criteria,/не опубликованы/);assert.match(general.criteria,/не выдумывай/);assert.equal(general.points,50);
});
