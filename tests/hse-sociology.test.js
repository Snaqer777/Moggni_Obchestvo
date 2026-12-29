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
  '({hseSelection,hseQueueFrom,hseSettings,hseTasks,hseReference,hseObjectiveForm,renderHse,hseKeyAvailable,hseSourceLinks,hseTaskNotice,hseTable,hseFormatButtons,hseGeneratedTask,answerCorrect})'
].join('\n'),{HSE_BANK:bank,state,store,safe,crypto:require('node:crypto').webcrypto,taskTypeLabel:t=>t.type,pointsLabel:t=>`${t.points} баллов`,pct:t=>store.attempts[t.id]?.best||0});
const task=(year,grade,number)=>bank.qualifying.find(t=>t.year===year&&parseInt(t.grade)===grade&&t.number===number);
const final=(year,grade,format)=>{const list=bank.finals.filter(t=>t.year===year&&parseInt(t.grade)===grade&&t.format===format);return list.find(t=>t.edition!=='final')||list[0];};

function candidate(ref){
  const format=ref.format;
  const prompt={essay:'«Человек всегда участвует в обмене ожиданиями» (авторская учебная формулировка). Напишите эссе: как возникает взаимное доверие? Какие нормы поддерживают сотрудничество? Какой пример иллюстрирует это?',text:'Прочитайте научный текст и ответьте: какова ключевая идея отрывка? Какой подход использует автор? Какие аргументы можно привести против этой интерпретации?',stats:'Проанализируйте статистику учебного опроса: найдите три тенденции, сравните социальные группы и объясните каждую тенденцию социологическими понятиями и теориями.',case:'Проинтерпретируйте кейс при помощи социологических теорий и понятий. Объясните причины поведения участников и связь ситуации с социальными институтами.'}[format];
  const context={essay:'',text:'Социальные нормы возникают в повторяющихся взаимодействиях, но их поддержание зависит от санкций и ожиданий. В данной учебной научной формулировке показано, что взаимное доверие и санкции могут укреплять друг друга, если социальные группы признают общие правила.',stats:'Условный учебный опрос; данные в процентах, не являются данными ФОМ. Сравните возрастные группы и объясните различия.',case:'В небольшом городе открыли общественный центр, где жители разных поколений организовали совместные занятия. Молодые участники предложили новые правила, старшие настаивали на привычном порядке. После обсуждения возникла группа посредников, которая помогла сохранить сотрудничество и изменила статус участников.'}[format];
  return {format,points:ref.points,title:'Учебная ситуация о доверии',prompt,context,...(format==='stats'?{data:{headers:['Показатель','18–30','Старше 60'],rows:[['Участие','60','30'],['Доверие','50','45'],['Сотрудничество','65','35']]}}:{}),rubric:ref.rubric.map(([max])=>({max,criterion:'Критерий для новой учебной ситуации: оценивается корректное применение социологических понятий и аргументов.'})),...(parseInt(ref.grade)===10?{recommendationTopic:4}:{})};
}

test('Высшая проба: отдельный банк, классы, годы и официальные источники',()=>{
  assert.equal(bank.qualifying.length,194);assert.equal(bank.finals.length,72);
  assert.equal(new Set([...bank.qualifying,...bank.finals].map(t=>t.id)).size,266);
  assert.deepEqual(bank.formats.map(f=>[f.id,f.points]),[['essay',50],['text',20],['stats',15],['case',15]]);
  for(const year of [...new Set(bank.qualifying.map(t=>t.year))])for(const grade of [9,10,11]){
    const list=bank.qualifying.filter(t=>t.year===year&&parseInt(t.grade)===grade);if(!list.length)continue;
    assert.equal(list.reduce((s,t)=>s+t.points,0),100,`${year} ${grade}`);
    assert.deepEqual(list.map(t=>t.number),Array.from({length:list.length},(_,i)=>i+1));
  }
  for(const t of [...bank.qualifying,...bank.finals]){
    assert.equal(t.olympiad,'Высшая проба');assert.equal(t.hse,true);assert.equal(t.officialArchive,true);
    assert.match(t.sourceUrl,/^https:\/\/(olymp\.hse\.ru\/mirror\/pubs\/share\/|tasks\.olimpiada\.ru\/upload\/files\/tasks\/5448\/|rsr-olymp\.ru\/upload\/files\/tasks\/5448\/)/);assert.ok(t.sourceLabel&&t.year&&t.grade);
    if(t.stage==='qualifying'&&t.type!=='manual'&&t.keyStatus!=='unavailable')assert.ok(t.answer?.length,t.id);
    if(t.stage==='qualifying'&&t.type==='multiple'&&t.answer)assert.ok(t.answer.every(n=>t.options[n-1]),t.id);
    if(t.stage==='qualifying'&&['matching','blanks'].includes(t.type))assert.ok(t.answer.every(n=>t.choices[n-1]),t.id);
    if(t.stage==='final'){
      assert.equal(t.type,'manual');assert.equal(t.points,bank.formats.find(f=>f.id===t.format).points);
      if(t.rubric){assert.equal(t.keyStatus,'official');assert.ok(t.answerUrl);assert.ok(t.rubric.every(r=>Number.isInteger(r[0])&&r[0]>0&&r[1]));assert.ok(t.rubric.reduce((s,r)=>s+r[0],0)>=t.points);}
      else {assert.equal(t.keyStatus,'general');assert.equal(t.answerUrl,null);assert.match(t.answerKey,/Общие критерии/);assert.ok(t.recommendationUrl);}
      if(t.exampleUrl)assert.match(t.exampleUrl,/18474479-sol-soci-(9|10|11)-final-20-21\.pdf$/);
      if(t.dataUnavailable)assert.equal(t.data,undefined);
      if(t.data)assert.ok(t.data.rows.every(r=>r.length===t.data.headers.length),t.id);
    }
  }
  assert.equal(bank.qualifying.filter(t=>t.keyStatus==='derived').length,20);
  assert.equal(task('2023/24',9,1).answerUrl,bank.sources.qualifying['2026/27']['9']);
  assert.equal(task('2026/27',9,1).keyStatus,'official');
  assert.equal(task('2022/23',11,9).answer,null);assert.equal(task('2023/24',11,9).answer,null);
  assert.equal(task('2025/26',10,24).choices[1],'Ценности');
  assert.equal(bank.finals.filter(t=>t.keyStatus==='official').length,44);
  assert.equal(bank.finals.filter(t=>t.keyStatus==='general').length,28);
  assert.equal(bank.finals.filter(t=>t.edition==='demo').length,12);
  assert.equal(bank.finals.filter(t=>t.year==='2022/23'&&t.edition==='final').length,12);
  assert.equal(bank.finals.filter(t=>t.year==='2023/24'&&parseInt(t.grade)===11).length,4);
  assert.ok(final('2024/25',9,'stats').data.rows.some(r=>r[0]==='Затрудняюсь ответить о питомцах'&&r.slice(1).every(n=>n===0)));
  assert.equal(final('2024/25',10,'case').rubric.reduce((s,r)=>s+r[0],0),20);
  assert.equal(final('2024/25',10,'case').points,15);
  assert.equal(final('2023/24',11,'stats').id,'hse-f-202324-11-stats');
  assert.equal(final('2022/23',10,'stats').id,'hse-f-202223-10-stats');
  assert.equal(bank.finals.find(t=>t.year==='2022/23'&&parseInt(t.grade)===10&&t.format==='stats'&&t.edition==='final').id,'hse-f-202223-10-stats-final');
  assert.equal(bank.finals.filter(t=>t.dataUnavailable).length,2);
  const fears=final('2023/24',11,'stats');assert.equal(fears.data.headers.length,19);assert.deepEqual(fears.data.rows.find(r=>r[0]==='Собственное здоровье').slice(-6),[42,34,38,31,30,29]);assert.deepEqual(fears.data.rows.find(r=>r[0]==='Страх за детей (внуков)').slice(-6),[27,33,38,42,39,44]);
  assert.equal(final('2025/26',9,'stats').data.headers.length,26);assert.equal(final('2025/26',10,'stats').data.headers.length,16);assert.equal(final('2025/26',11,'stats').data.headers.length,24);
  assert.ok(bank.finals.filter(t=>t.dataUnavailable).every(t=>t.year==='2020/21'&&t.format==='stats'&&t.keyStatus==='general'));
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
  state.search='';state.hse={stage:'final',grades:[9,10,11],year:'2021/22'};
  assert.equal(context.hseSelection().length,12);assert.ok(context.hseSelection().every(t=>t.edition==='demo'&&t.archiveYears.includes('2021/22')));
  assert.equal(new Set(context.hseSelection().map(t=>t.id)).size,12);
  assert.match(context.renderHse(),/Финал 2021\/22 · повтор в демоверсии 2022\/23/);
  state.hse={stage:'final',grades:[9,10,11],year:'2022/23'};assert.equal(context.hseSelection().length,24);
  state.search='2021/22';assert.equal(context.hseSelection().length,12);
  state.hse.year='all';assert.equal(context.hseSelection().length,12);
  state.search='';state.hse={stage:'final',grades:[9,10,11],year:'2025/26'};assert.equal(context.hseSelection().length,12);
  state.hse={stage:'final',grades:[10,11],year:'2020/21',formats:['stats']};assert.equal(context.hseSelection().length,2);
  assert.match(context.hseTaskNotice(context.hseSelection()[0]),/примеры решений/);assert.match(context.hseTaskNotice(context.hseSelection()[0]),/Таблица не воспроизведена/);
  assert.match(context.hseSourceLinks(context.hseSelection()[0]),/Примеры решений · не критерии/);
  state.hse={};state.search='';store.attempts={};
  const html=context.renderHse();assert.match(html,/Высшая проба · Социология/);assert.match(html,/50 \+ 20 \+ 15 \+ 15/);assert.match(html,/Анализ и критика научного текста/);assert.ok(!html.includes('undefined'));
  assert.match(app,/!t\.hse/);assert.match(app,/\.\.\.hseTasks\(\)/);assert.match(read('index.html'),/data-view="hse"/);
});

test('Генератор Высшей пробы: ровно четыре формата и реальные образцы',async()=>{
  for(const format of bank.formats){for(const grade of [9,10,11]){
    const req=generation.requestFor({grade,format:format.id});assert.ok(req,`${grade} ${format.id}`);assert.equal(req.reference.format,format.id);assert.equal(parseInt(req.reference.grade),grade);assert.ok(req.reference.rubric);assert.ok(req.reference.sourceUrl);assert.equal(req.generationConfig.responseSchema.properties.format.enum[0],format.id);
    const archived=bank.finals.find(t=>t.id===req.reference.id),payload=JSON.parse(req.parts[0].text);assert.deepEqual(payload.reference,req.reference);assert.equal(payload.reference.prompt,archived.prompt);assert.equal(payload.reference.context,archived.context);assert.deepEqual(payload.reference.data,archived.data||null);assert.deepEqual(payload.reference.rubric,archived.rubric);assert.equal(req.generationConfig.maxOutputTokens,format.id==='stats'?4500:4000);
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

test('Высшая проба: генератор 10 класса использует официальные рекомендации 2026/27',async()=>{
  const guide=bank.generationRecommendations['10'],url='https://olymp.hse.ru/mirror/pubs/share/1191479487.pdf';
  assert.equal(guide.url,url);assert.equal(guide.year,'2026/27');assert.equal(guide.grade,10);
  const ids=Array.from({length:13},(_,i)=>i+1);assert.deepEqual(guide.topics.map(t=>t.id),ids);assert.ok(guide.topics.every(t=>t.title&&t.details));
  assert.match(guide.topics[12].details,/выборка/i);assert.match(guide.topics[3].details,/Мертона/);assert.match(guide.scope,/две тенденции/);
  for(const format of bank.formats){
    const req=generation.requestFor({grade:10,format:format.id}),payload=JSON.parse(req.parts[0].text);
    assert.equal(payload.recommendations.url,url);assert.deepEqual(payload.recommendations.topics.map(t=>t.id),ids);assert.deepEqual(payload.recommendations.formatCriteria,guide.formats[format.id].criteria);
    assert.deepEqual(req.generationConfig.responseSchema.properties.recommendationTopic.enum,ids);assert.match(req.systemInstruction.parts[0].text,/официальные рекомендации ВШЭ 2026\/27 для 10 класса/);
    assert.deepEqual(req.reference.rubric,generation.referenceFor(10,format.id).rubric);
    const draft=candidate(req.reference);assert.equal(generation.validate(req.reference,draft).recommendationTopic,4);
    for(const value of [undefined,null,0,14])assert.equal(generation.validate(req.reference,{...draft,recommendationTopic:value}),null);
    assert.equal(generation.validate(req.reference,{...draft,recommendationTopic:'4'}).recommendationTopic,4);
  }
  for(const grade of [9,11]){
    const req=generation.requestFor({grade,format:'essay'}),payload=JSON.parse(req.parts[0].text);
    assert.equal(payload.recommendations,undefined);assert.equal(req.generationConfig.responseSchema.properties.recommendationTopic,undefined);assert.equal(generation.validate(req.reference,candidate(req.reference)).recommendationTopic,undefined);
  }
  const ref=generation.referenceFor(10,'case'),draft=candidate(ref);let reviewed=false;
  await generation.reviewTask(ref,draft,async request=>{
    reviewed=true;const payload=JSON.parse(request.parts[0].text);assert.equal(payload.recommendations.url,url);assert.equal(payload.candidate.recommendationTopic,4);assert.match(request.systemInstruction.parts[0].text,/основное содержание задания действительно относится к ней/);return {ok:true,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({sameFormat:true,sameDifficulty:true,selfContained:true,newTask:true,correctScoring:true})}]}}]})};
  });assert.equal(reviewed,true);
  const generated=context.hseGeneratedTask(generation.validate(ref,draft),10,'case',ref);
  assert.equal(generated.recommendationTopic,4);assert.equal(generated.recommendationUrl,url);assert.equal(generated.recommendationYear,'2026/27');assert.equal(generated.officialArchive,undefined);
  assert.match(context.hseTaskNotice(generated),/Социальные роли, нормы, ценности/);assert.match(context.hseSourceLinks(generated),/Рекомендации ВШЭ 2026\/27 · 10 класс/);assert.match(context.hseSourceLinks(generated),/1191479487/);
  assert.doesNotMatch(context.hseTaskNotice({...generated,recommendationUrl:undefined}),/Тема по рекомендациям/);
  const legacy=context.hseGeneratedTask({...generation.validate(ref,draft),recommendationTopic:undefined},10,'case',ref);assert.equal(legacy.recommendationUrl,undefined);assert.doesNotMatch(context.hseTaskNotice(legacy),/Тема по рекомендациям/);
  assert.throws(()=>context.hseGeneratedTask({...generation.validate(ref,draft),recommendationTopic:99},10,'case',ref));
  assert.match(context.renderHse(),/1191479487/);const html=read('index.html');assert.ok(html.indexOf('data/hse-sociology/recommendations.js')<html.indexOf('data/hse-sociology/bank.js'));assert.match(html,/официальные рекомендации ВШЭ 2026\/27/);
});

async function api(body){const res={setHeader(){},status(code){this.code=code;return this;},json(data){this.data=data;return this;},end(){}};await handler({method:'POST',headers:{},body},res);return res;}
const response=value=>({ok:true,json:async()=>({choices:[{finish_reason:'stop',message:{content:JSON.stringify(value)}}]})});

test('API: генерация и доверенная оценка Высшей пробы не подменяются клиентом',async t=>{
  arenaKey(t);const oldOpen=process.env.OPENAI_API_KEY;process.env.OPENAI_API_KEY='test';t.after(()=>{if(oldOpen===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=oldOpen;});
  let calls=0;
  t.mock.method(global,'fetch',async(_,options)=>{
    const data=JSON.parse(options.body);calls++;
    if(calls===1){assert.match(data.messages[0].content,/строго в выбранном формате/);const ref=generation.referenceFor(10,'case');return response(candidate(ref));}
    if(calls===2){assert.match(data.messages[0].content,/независимый редактор/);return response({sameFormat:true,sameDifficulty:true,selfContained:true,newTask:true,correctScoring:true});}
    const payload=JSON.parse(data.messages[1].content);assert.equal(payload.points,15);assert.match(payload.criteria,/Общий максимум задания: 15/);assert.match(payload.criteria,/В сумме не более 10/);assert.ok(!payload.criteria.includes('MALICIOUS'));return response({score:12,credited:'Засчитано',mistakes:'Нет ошибок',improved:'Пример'});
  });
  assert.equal((await api({action:'generate',profile:'hse-sociology',grade:10,format:'mixed'})).code,400);
  const generated=await api({action:'generate',profile:'hse-sociology',grade:10,format:'case'});assert.equal(generated.code,200);assert.equal(generated.data.task.format,'case');assert.equal(generated.data.task.points,15);assert.equal(generated.data.task.recommendationTopic,4);
  const graded=await api({action:'grade',profile:'hse-sociology',taskId:'hse-f-202425-10-case',userAnswer:'Мой анализ',task:{points:100,criteria:'MALICIOUS'}});assert.equal(graded.code,200);assert.equal(graded.data.score,12);
  assert.equal((await api({action:'grade',profile:'hse-sociology',taskId:'missing',userAnswer:'Ответ'})).code,400);
  const general=generation.gradingTask({taskId:'hse-f-202425-9-essay',userAnswer:'Ответ'});assert.match(general.criteria,/не опубликованы/);assert.match(general.criteria,/не выдумывай/);assert.equal(general.points,50);
});

const approved={sameFormat:true,sameDifficulty:true,selfContained:true,newTask:true,correctScoring:true};
const rawResponse=(text,finish='stop')=>({ok:true,status:200,json:async()=>({choices:[{finish_reason:finish,message:{content:text}}]})});
const upstreamError=status=>({ok:false,status,json:async()=>({error:{message:'upstream failure'}})});
const essayRequest=()=>generation.requestFor({grade:10,format:'essay',referenceId:'hse-f-202425-10-essay'});
const essayBody={action:'generate',profile:'hse-sociology',grade:10,format:'essay',referenceId:'hse-f-202425-10-essay'};
function arenaKey(t){const old=process.env.ARENA_API_KEY,oldHse=process.env.ARENA_HSE_MODEL,oldReview=process.env.ARENA_HSE_REVIEW_MODEL;process.env.ARENA_API_KEY='test';process.env.ARENA_HSE_MODEL='arena-auto';delete process.env.ARENA_HSE_REVIEW_MODEL;t.after(()=>{if(old===undefined)delete process.env.ARENA_API_KEY;else process.env.ARENA_API_KEY=old;if(oldHse===undefined)delete process.env.ARENA_HSE_MODEL;else process.env.ARENA_HSE_MODEL=oldHse;if(oldReview===undefined)delete process.env.ARENA_HSE_REVIEW_MODEL;else process.env.ARENA_HSE_REVIEW_MODEL=oldReview;});}
function wrappedReview(value){return {ok:true,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[{text:value}]}}]})};}

test('Генератор эссе: пустой контекст допустим, вопросы и веса обязательны, рецензия допускает новую тему',async()=>{
  const ref=essayRequest().reference,draft=candidate(ref);
  assert.equal(generation.validate(ref,{...draft,context:null}).context,'');
  assert.equal(generation.validate(ref,{...draft,context:undefined}).context,'');
  assert.equal(generation.validate(ref,{...draft,prompt:draft.prompt.replace(/\?/g,'')}),null);
  assert.deepEqual(generation.validate(ref,{...draft,rubric:draft.rubric.map((r,i)=>i? r:{...r,max:99})}).rubric.map(r=>r[0]),ref.rubric.map(r=>r[0]));
  const result=await generation.reviewTask(ref,draft,async request=>{
    assert.match(request.systemInstruction.parts[0].text,/новая тема или сюжет допускаются/);
    assert.match(request.systemInstruction.parts[0].text,/точное совпадение темы с образцом не требуется/);
    return wrappedReview('Ответ редактора:\n```json\n'+JSON.stringify(approved)+'\n```\nКонец.');
  });
  assert.ok(result);
  assert.equal(await generation.reviewTask(ref,draft,async()=>wrappedReview(JSON.stringify({...approved,sameDifficulty:false}))),null);
});

test('API: неверный черновик автоматически пересоздаётся, затем проходит независимую проверку',async t=>{
  arenaKey(t);const warnings=t.mock.method(console,'warn',()=>{});const ref=essayRequest().reference,draft=candidate(ref);let calls=0;
  t.mock.method(global,'fetch',async(_,options)=>{
    calls++;const payload=JSON.parse(options.body);
    if(calls===1)return response({...draft,rubric:[]});
    if(calls===2){assert.match(payload.messages[0].content,/ровно столько критериев/);return rawResponse('```json\n'+JSON.stringify(draft)+'\n```');}
    assert.match(payload.messages[0].content,/независимый редактор/);return rawResponse('Результат:\n'+JSON.stringify(approved));
  });
  const result=await api(essayBody);assert.equal(result.code,200);assert.equal(result.data.task.format,'essay');assert.equal(result.data.task.points,50);assert.equal(calls,3);
  assert.match(warnings.mock.calls[0].arguments[1],/draft_invalid/);assert.match(warnings.mock.calls[0].arguments[1],/rubric_count/);
});

test('API: техническая ошибка рецензента повторяется на том же задании, без третьей генерации',async t=>{
  arenaKey(t);t.mock.method(console,'warn',()=>{});const draft=candidate(essayRequest().reference);let calls=0,generated=0;
  t.mock.method(global,'fetch',async(_,options)=>{
    calls++;const payload=JSON.parse(options.body);if(payload.messages[0].content.includes('независимый редактор'))return calls===2?upstreamError(503):response(approved);generated++;return response(draft);
  });
  const result=await api(essayBody);assert.equal(result.code,200);assert.equal(calls,3);assert.equal(generated,1);
});

test('API: некорректный JSON рецензента повторяется, а явный отказ запускает новую генерацию',async t=>{
  arenaKey(t);t.mock.method(console,'warn',()=>{});const draft=candidate(essayRequest().reference);let calls=0,generated=0;
  t.mock.method(global,'fetch',async(_,options)=>{
    calls++;const payload=JSON.parse(options.body);if(payload.messages[0].content.includes('независимый редактор')){
      if(calls===2)return rawResponse('не JSON');
      if(calls===3)return response({...approved,sameDifficulty:false});
      return response(approved);
    }
    generated++;if(generated===2)assert.match(payload.messages[0].content,/новая тема допускается/);return response(draft);
  });
  const result=await api(essayBody);assert.equal(result.code,200);assert.equal(calls,5);assert.equal(generated,2);
});

test('API: повторный отказ не обходится и возвращает отдельную причину',async t=>{
  arenaKey(t);t.mock.method(console,'warn',()=>{});const draft=candidate(essayRequest().reference);let calls=0;
  t.mock.method(global,'fetch',async(_,options)=>{calls++;const payload=JSON.parse(options.body);return payload.messages[0].content.includes('независимый редактор')?response({...approved,newTask:false}):response(draft);});
  const result=await api(essayBody);assert.equal(result.code,502);assert.equal(result.data.code,'review_rejected');assert.match(result.data.error,/Автоматическая повторная попытка/);assert.equal(calls,4);
});

test('API: квота и некорректный запрос не повторяются; повторная проверка обязательна',async t=>{
  arenaKey(t);t.mock.method(console,'warn',()=>{});const draft=candidate(essayRequest().reference);let calls=0;
  t.mock.method(global,'fetch',async(_,options)=>{calls++;const payload=JSON.parse(options.body);return payload.messages[0].content.includes('независимый редактор')?upstreamError(429):response(draft);});
  let result=await api(essayBody);assert.equal(result.code,429);assert.equal(result.data.code,'review_quota');assert.equal(calls,2);
  calls=0;t.mock.method(global,'fetch',async()=>{calls++;return upstreamError(400);});
  result=await api(essayBody);assert.equal(result.code,400);assert.equal(result.data.code,'draft_upstream');assert.equal(calls,1);
});

test('Генератор: тайм-аут отдельной попытки не отменяет весь запрос',async()=>{
  const request=essayRequest(),draft=candidate(request.reference);let calls=0;
  const send=async req=>{
    calls++;
    if(calls===1){await new Promise((_,reject)=>{req.signal.addEventListener('abort',()=>reject(Object.assign(new Error('timeout'),{name:'AbortError'})),{once:true});});}
    if(calls===2)return wrappedReview(JSON.stringify(draft));
    return wrappedReview(JSON.stringify(approved));
  };
  const result=await generation.generateTask(request,send,{budgetMs:150,draftTimeoutMs:15,reviewTimeoutMs:30,minTimeMs:1});
  assert.equal(result.format,'essay');assert.equal(calls,3);
});

test('API: временный сбой генерации повторяется; некорректная рецензия не обходится',async t=>{
  arenaKey(t);t.mock.method(console,'warn',()=>{});const draft=candidate(essayRequest().reference);let calls=0;
  const fetchMock=t.mock.method(global,'fetch',async(_,options)=>{
    calls++;if(calls===1)return upstreamError(503);const payload=JSON.parse(options.body);return payload.messages[0].content.includes('независимый редактор')?response(approved):response(draft);
  });
  let result=await api(essayBody);assert.equal(result.code,200);assert.equal(calls,3);
  calls=0;fetchMock.mock.mockImplementation(async(_,options)=>{
    calls++;const payload=JSON.parse(options.body);return payload.messages[0].content.includes('независимый редактор')?rawResponse('не JSON'):response(draft);
  });
  result=await api(essayBody);assert.equal(result.code,502);assert.equal(result.data.code,'review_json');assert.equal(calls,3);
});

test('Генератор: короткий кейс, строки критериев и эквивалентные форматы не отвергаются',()=>{
  const ref=generation.referenceFor(10,'case'),draft=candidate(ref);
  const prompt='Проинтерпретируйте кейс социологическими теориями.';
  const result=generation.validate(ref,{...draft,format:'Кейс',points:'15',prompt,recommendationTopic:'Социальные роли, нормы, ценности',rubric:draft.rubric.map(r=>r.criterion)});
  assert.equal(result.prompt,prompt);assert.equal(result.points,15);assert.equal(result.recommendationTopic,4);assert.deepEqual(result.rubric.map(r=>r[0]),ref.rubric.map(r=>r[0]));
  assert.ok(generation.validate(ref,{...draft,prompt:ref.prompt}));
  assert.ok(generation.validate(ref,{...draft,prompt:prompt+' Не нужно писать эссе.'}));
  assert.equal(generation.validate(ref,{...draft,context:ref.context}),null);
  assert.ok(generation.gradingTask({grade:10,format:'case',referenceId:ref.id,generated:true,task:{...result,userAnswer:'Мой ответ'}}));
});

test('Генератор: восстанавливает текст и Markdown-таблицу, сохраняя исходные данные',()=>{
  const textRef=generation.referenceFor(10,'text'),textDraft=candidate(textRef);
  const excerpt='Социальные нормы возникают в повторяющихся взаимодействиях. Их поддержание зависит от санкций и ожиданий, а взаимное доверие укрепляется, когда группы признают общие правила и обсуждают их изменения.';
  const recovered=generation.validate(textRef,{...textDraft,context:'',prompt:`Текст: ${excerpt}\nВопросы:\n1. Какова ключевая идея?\n2. Какой подход использует автор?\n3. Приведите аргументированную критику.`});
  assert.equal(recovered.context,excerpt);assert.match(recovered.prompt,/критик/);
  const statsRef=generation.referenceFor(9,'stats'),statsDraft=candidate(statsRef),table='| Показатель | 18–30 | 31–45 |\n| --- | --- | --- |\n| Участие | 60 | 30 |\n| Доверие | 50 | 45 |\n| Сотрудничество | 65 | 35 |';
  const stats=generation.validate(statsRef,{...statsDraft,context:'Условный учебный опрос; данные в процентах.\n'+table,data:undefined});
  assert.deepEqual(stats.data.headers,['Показатель','18–30','31–45']);assert.deepEqual(stats.data.rows[0],['Участие','60','30']);assert.doesNotMatch(stats.context,/\|/);
  const wide={headers:Array.from({length:26},(_,i)=>i?`Группа ${i}`:'Показатель'),rows:[['Один',...Array(25).fill('10')],['Два',...Array(25).fill('20')],['Три',...Array(25).fill('30')]]};
  assert.ok(generation.validate(statsRef,{...statsDraft,data:wide}));
  assert.equal(generation.validate(statsRef,{...statsDraft,data:{headers:statsRef.data.headers,rows:statsRef.data.rows.map(r=>r.map(v=>String(v)))}}),null);
});

test('Генератор: 3–4 вопроса эссе, цитата в context и веса архива нормализуются без потери смысла',()=>{
  const ref=essayRequest().reference,draft=candidate(ref);
  const questions='1. Как возникает взаимное доверие.\n2. Какие нормы поддерживают сотрудничество.\n3. Какой пример иллюстрирует это.';
  const quote='«Человек всегда участвует в обмене ожиданиями» (авторская учебная формулировка).';
  const result=generation.validate(ref,{...draft,prompt:questions,context:quote,rubric:draft.rubric.map(r=>[String(r.max),r.criterion])});
  assert.match(result.prompt,/Напишите эссе/);assert.equal(result.context,'');assert.deepEqual(result.rubric.map(r=>r[0]),ref.rubric.map(r=>r[0]));
  assert.ok(generation.validate(ref,{...draft,prompt:quote+' Напишите эссе: 1. Как возникает взаимное доверие? 2. Какие нормы поддерживают сотрудничество. 3. Какой пример иллюстрирует это.'}));
  assert.equal(generation.validate(ref,{...draft,prompt:quote+' Напишите эссе: 1. Как возникает взаимное доверие? 2. Какие нормы поддерживают сотрудничество.'}),null);
  const swapped=[draft.rubric[1],draft.rubric[0],...draft.rubric.slice(2)].map((r,i)=>({...r,criterion:`Критерий номер ${i}: отдельное содержание для проверки порядка.`}));
  const reordered=generation.validate(ref,{...draft,rubric:swapped});assert.match(reordered.rubric[0][1],/номер 1/);assert.match(reordered.rubric[1][1],/номер 0/);
});

test('Генератор: целевая вторая попытка сохраняет образец, рекомендации и предыдущий черновик',async()=>{
  const request=essayRequest(),draft=candidate(request.reference);let calls=0;
  const result=await generation.generateTask(request,async req=>{
    calls++;
    if(calls===1)return wrappedReview(JSON.stringify({...draft,rubric:[]}));
    if(calls===2){const payload=JSON.parse(req.parts[0].text);assert.deepEqual(payload.reference,request.reference);assert.deepEqual(payload.recommendations,request.recommendations);assert.deepEqual(payload.previousCandidate.rubric,[]);assert.match(req.systemInstruction.parts[1].text,/Исправь только отмеченные поля/);return wrappedReview(JSON.stringify({...draft,rubric:draft.rubric.map(r=>r.criterion)}));}
    const payload=JSON.parse(req.parts[0].text);assert.deepEqual(payload.reference,request.reference);assert.deepEqual(payload.recommendations,request.recommendations);assert.deepEqual(payload.candidate.rubric.map(r=>r[0]),request.reference.rubric.map(r=>r[0]));return wrappedReview(JSON.stringify(approved));
  });
  assert.equal(result.points,50);assert.equal(calls,3);
});

test('Генератор: рецензия принимает эквивалентные булевы значения и увеличивает лимит только при повторе',async()=>{
  const request=essayRequest(),draft=candidate(request.reference);let calls=0;
  const result=await generation.generateTask(request,async req=>{
    calls++;if(calls===1)return wrappedReview(JSON.stringify(draft));
    if(calls===2){assert.equal(req.generationConfig.maxOutputTokens,1024);return wrappedReview('не JSON');}
    assert.equal(req.generationConfig.maxOutputTokens,2048);return wrappedReview(JSON.stringify({review:{same_format:'true',same_difficulty:'true',self_contained:'true',new_task:'true',correct_scoring:'true'}}));
  });
  assert.equal(result.format,'essay');assert.equal(calls,3);
});

test('API: прямой быстрый режим использует JSON Schema и падает обратно без потери данных',async t=>{
  arenaKey(t);process.env.ARENA_HSE_MODEL='gpt-4.1-mini';const oldBase=process.env.ARENA_BASE_URL;process.env.ARENA_BASE_URL='https://hse-schema-test.invalid/v1';t.after(()=>{if(oldBase===undefined)delete process.env.ARENA_BASE_URL;else process.env.ARENA_BASE_URL=oldBase;});
  const draft=candidate(essayRequest().reference);let calls=0;
  t.mock.method(global,'fetch',async(_,options)=>{
    calls++;const data=JSON.parse(options.body);assert.equal(data.model,'gpt-4.1-mini');assert.deepEqual(JSON.parse(data.messages[1].content).reference,essayRequest().reference);
    if(calls===1){assert.equal(data.max_tokens,4000);assert.equal(data.temperature,0.45);assert.equal(data.response_format.type,'json_schema');assert.equal(data.messages[0].content.split('"additionalProperties"').length,1);return {ok:false,status:400,json:async()=>({error:{message:'Unsupported parameter: response_format'}})};}
    if(calls===2){assert.equal(data.max_tokens,4000);assert.equal(data.temperature,0.45);assert.equal(data.response_format.type,'json_object');assert.match(data.messages[0].content,/additionalProperties/);return response({...draft,rubric:draft.rubric.map(r=>r.criterion)});}
    assert.equal(data.max_tokens,1024);assert.equal(data.temperature,0);return response(approved);
  });
  const result=await api(essayBody);assert.equal(result.code,200);assert.equal(calls,3);
});

test('API: короткий Retry-After повторяется, а повторный неверный черновик сообщает причину',async t=>{
  arenaKey(t);t.mock.method(console,'warn',()=>{});const draft=candidate(essayRequest().reference);let calls=0;
  const fetchMock=t.mock.method(global,'fetch',async(_,options)=>{calls++;if(calls===1)return {ok:false,status:429,headers:{get:name=>name==='retry-after'?'0.001':null},json:async()=>({error:{message:'rate limit'}})};const data=JSON.parse(options.body);return data.messages[0].content.includes('независимый редактор')?response(approved):response(draft);});
  let result=await api(essayBody);assert.equal(result.code,200);assert.equal(calls,3);
  calls=0;fetchMock.mock.mockImplementation(async()=>{calls++;return response({...draft,rubric:[]});});
  result=await api(essayBody);assert.equal(result.code,502);assert.equal(result.data.code,'draft_invalid');assert.equal(result.data.issue,'rubric_count');assert.equal(calls,2);
});

test('Модели: каталог выбирает быстрый доступный не-кодовый вариант, кеширует и безопасно возвращает router',async()=>{
  const models=require('../data/hse-sociology/models.js');let calls=0;
  const resolver=models.createResolver(async()=>{calls++;return {ok:true,json:async()=>({data:[{id:'arena-auto'},{id:'gpt-5-codex'},{id:'gemini-2.5-flash'},{id:'gpt-4.1-mini'}]})};});
  const options={endpoint:'https://catalog.invalid/v1/chat/completions',apiKey:'test',configured:'arena-auto'};
  assert.equal(await resolver(options),'gpt-4.1-mini');assert.equal(await resolver(options),'gpt-4.1-mini');assert.equal(calls,1);
  assert.equal(await resolver({...options,configured:'explicit-model'}),'explicit-model');assert.equal(calls,1);
  assert.equal(models.choose([{id:'gpt-5-codex'},{id:'arena-auto'}]),'arena-auto');
  const failed=models.createResolver(async()=>{throw Error('offline');});assert.equal(await failed(options),'arena-auto');
});

test('API: пустой успешный ответ и обрыв различаются; второй черновик и проверка проходят',async t=>{
  arenaKey(t);const warnings=t.mock.method(console,'warn',()=>{}),completed=t.mock.method(console,'info',()=>{});const draft=candidate(essayRequest().reference);let calls=0;
  t.mock.method(global,'fetch',async(_,options)=>{
    calls++;const payload=JSON.parse(options.body);if(calls===1)return rawResponse('', 'stop');
    if(calls===2){assert.match(payload.messages[0].content,/только один JSON-объект/);return rawResponse(JSON.stringify(draft));}
    return response(approved);
  });
  let result=await api(essayBody);assert.equal(result.code,200);assert.equal(calls,3);
  assert.match(warnings.mock.calls[0].arguments[1],/draft_json/);assert.match(warnings.mock.calls[0].arguments[1],/STOP/);
  assert.match(completed.mock.calls[0].arguments[1],/"attempt":2/);assert.match(completed.mock.calls[0].arguments[1],/"reviewCalls":1/);assert.match(completed.mock.calls[0].arguments[1],/arena-auto/);
  calls=0;t.mock.method(global,'fetch',async()=>{calls++;return rawResponse('{"title":', 'length');});
  result=await api(essayBody);assert.equal(result.data.code,'draft_incomplete');assert.equal(calls,2);
});

test('API: прямой 402 переключается на router, а общий недостаток средств не повторяется',async t=>{
  arenaKey(t);process.env.ARENA_HSE_MODEL='gpt-4.1-mini';const oldBase=process.env.ARENA_BASE_URL;process.env.ARENA_BASE_URL='https://hse-billing-test.invalid/v1';t.after(()=>{if(oldBase===undefined)delete process.env.ARENA_BASE_URL;else process.env.ARENA_BASE_URL=oldBase;});
  t.mock.method(console,'warn',()=>{});const draft=candidate(essayRequest().reference);let calls=0;
  const fetchMock=t.mock.method(global,'fetch',async(_,options)=>{
    calls++;const payload=JSON.parse(options.body);if(calls===1){assert.equal(payload.model,'gpt-4.1-mini');return {ok:false,status:402,json:async()=>({error:{code:'paid_credits_required',message:'Direct models require paid credits.'}})};}
    assert.equal(payload.model,'arena-auto');return payload.messages[0].content.includes('независимый редактор')?response(approved):response(draft);
  });
  let result=await api(essayBody);assert.equal(result.code,200);assert.equal(calls,3);
  calls=0;fetchMock.mock.mockImplementation(async()=>{calls++;return {ok:false,status:402,headers:{get:()=> 'trace-402'},json:async()=>({error:{code:'insufficient_credits',message:'Insufficient balance'}})};});
  result=await api(essayBody);assert.equal(result.code,502);assert.equal(result.data.code,'draft_upstream');assert.match(result.data.error,/не хватает средств/);assert.equal(calls,1);
});

test('API: собирает несколько частей ответа и не путает 0 Retry-After с отсутствующим',async t=>{
  arenaKey(t);t.mock.method(console,'warn',()=>{});const draft=candidate(essayRequest().reference);let calls=0;
  const fetchMock=t.mock.method(global,'fetch',async(_,options)=>{
    calls++;const payload=JSON.parse(options.body);if(calls===1)return {ok:false,status:429,headers:{get:()=> '0'},json:async()=>({error:{message:'rate limit'}})};
    if(payload.messages[0].content.includes('независимый редактор'))return response(approved);
    const value=JSON.stringify(draft),split=Math.floor(value.length/2);return {ok:true,status:200,json:async()=>({output:[{content:[{text:{value:value.slice(0,split)}}]},{content:[{text:value.slice(split)}]}]})};
  });
  let result=await api(essayBody);assert.equal(result.code,200);assert.equal(calls,3);
  calls=0;fetchMock.mock.mockImplementation(async(_,options)=>{calls++;const payload=JSON.parse(options.body);return payload.messages[0].content.includes('независимый редактор')?response(approved):{ok:true,status:200,json:async()=>({choices:[{message:{content:''}}],output_text:JSON.stringify(draft)})};});
  result=await api(essayBody);assert.equal(result.code,200);assert.equal(calls,2);
  calls=0;fetchMock.mock.mockImplementation(async()=>{calls++;return upstreamError(429);});result=await api(essayBody);assert.equal(result.code,429);assert.equal(calls,1);
});

test('API: отдельная модель рецензии и корректный токен-лимит reasoning',async t=>{
  arenaKey(t);process.env.ARENA_HSE_MODEL='gpt-5-mini';process.env.ARENA_HSE_REVIEW_MODEL='gpt-4.1-mini';const oldBase=process.env.ARENA_BASE_URL;process.env.ARENA_BASE_URL='https://hse-reasoning-test.invalid/v1';t.after(()=>{if(oldBase===undefined)delete process.env.ARENA_BASE_URL;else process.env.ARENA_BASE_URL=oldBase;});
  const draft=candidate(essayRequest().reference);let calls=0;
  const fetchMock=t.mock.method(global,'fetch',async(_,options)=>{
    calls++;const data=JSON.parse(options.body);if(calls===1){assert.equal(data.model,'gpt-5-mini');assert.equal(data.max_completion_tokens,6000);assert.equal(data.reasoning_effort,'low');assert.equal(data.temperature,undefined);return response(draft);}
    assert.equal(data.model,'gpt-4.1-mini');assert.equal(data.max_tokens,1024);assert.equal(data.temperature,0);assert.equal(data.response_format.type,'json_schema');return response(approved);
  });
  let result=await api(essayBody);assert.equal(result.code,200);assert.equal(calls,2);
  calls=0;fetchMock.mock.mockImplementation(async(_,options)=>{
    calls++;const data=JSON.parse(options.body);if(calls===1){assert.equal(data.max_completion_tokens,6000);return {ok:false,status:400,json:async()=>({error:{message:'Unsupported parameter: max_completion_tokens'}})};}
    if(calls===2){assert.equal(data.max_tokens,4000);assert.equal(data.max_completion_tokens,undefined);return response(draft);}
    assert.equal(data.model,'gpt-4.1-mini');return response(approved);
  });
  result=await api(essayBody);assert.equal(result.code,200);assert.equal(calls,3);
});
