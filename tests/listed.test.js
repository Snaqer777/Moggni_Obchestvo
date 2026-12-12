const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const read=name=>fs.readFileSync(`${__dirname}/../${name}.js`,'utf8');
const app=read('app');
const {tasks,figures,taskGrades}=vm.runInNewContext([
  read('data/listed-finals'),read('data/listed-tasks'),
  app.slice(app.indexOf('function taskGrades(')).split('\n')[0],
  '({tasks:LISTED_TASKS,figures:FINAL_FIGURES,taskGrades})'
].join('\n'));

test('Перечни: минимум 20 финальных заданий с ИИ на область и класс без общих вариантов',()=>{
  for(const area of ['Право','Философия','Социология','Политика','Экономика']){
    for(const grade of [9,10,11]){
      const eligible=tasks.filter(t=>t.topic===area && t.type==='manual' && t.officialArchive &&
        t.grade!=='Без деления по классам' && taskGrades(t).includes(grade) &&
        t.level==='Заключительный этап' && (t.answerKey || t.rubric));
      assert.ok(eligible.length>=20,`${grade} класс, ${area}: ${eligible.length}`);
    }
  }
});

test('Архивные финалы: комплектность, уникальность, шкалы и иллюстрации',()=>{
  assert.equal(new Set(tasks.map(t=>t.id)).size,tasks.length);
  assert.equal(new Set(tasks.map(t=>[t.reading,t.prompt].join('\n'))).size,tasks.length);
  const images=new Set();
  for(const t of tasks.filter(t=>t.allowedScores)){
    assert(t.officialArchive && t.grade && t.sourceLabel && t.year && t.type==='manual');
    for(const url of [t.sourceUrl,t.answerUrl])assert.match(url,/^https:\/\/(olymp\.hse|olympiada\.spbu)\.ru\//);
    assert(t.prompt && t.answerKey && t.explanation);
    const reading=(t.reading||'').replace(/\[\[(.*?)\]\]/g,(_,id)=>{
      assert(figures[id] && fs.existsSync(`${__dirname}/../assets/finals/${id}.png`),id);
      images.add(id);
      return figures[id];
    });
    assert(reading.length<=60000 && t.prompt.length<=12000 && t.answerKey.length<=16000);
    assert.equal(t.allowedScores[0],0);
    assert.equal(t.allowedScores.at(-1),t.points);
    assert(t.allowedScores.every((n,i,a)=>Number.isInteger(n*2) && (!i || a[i-1]<n)));
  }
  assert.equal(images.size,Object.keys(figures).length);
});
