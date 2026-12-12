const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const tasks=vm.runInNewContext(['listed-finals','listed-tasks'].map(name=>fs.readFileSync(`${__dirname}/../data/${name}.js`,'utf8')).join('\n')+'\nLISTED_TASKS');

test('Архивные финалы: комплектность, уникальность, шкалы и покрытие',()=>{
  const batch=tasks.filter(t=>t.allowedScores);
  assert.equal(new Set(tasks.map(t=>t.id)).size,tasks.length);
  assert.equal(new Set(tasks.map(t=>[t.reading,t.prompt].join('\n'))).size,tasks.length);
  for(const area of ['Право','Философия','Социология','Политика','Экономика']){
    const inArea=batch.filter(t=>t.topic===area);
    assert.equal(inArea.filter(t=>t.olympiad==='Высшая проба').length,10);
    assert.equal(inArea.filter(t=>t.olympiad==='Олимпиада СПбГУ').length,5);
  }
  for(const t of batch){
    assert(t.officialArchive && t.grade && t.sourceLabel && t.year && t.type==='manual');
    for(const url of [t.sourceUrl,t.answerUrl])assert.match(url,/^https:\/\/(olymp\.hse|olympiada\.spbu)\.ru\//);
    assert(t.reading && t.prompt && t.answerKey && t.explanation);
    assert(t.reading.length<=60000 && t.prompt.length<=12000 && t.answerKey.length<=16000);
    assert.equal(t.allowedScores[0],0);
    assert.equal(t.allowedScores.at(-1),t.points);
  }
});
