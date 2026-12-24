const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = path => fs.readFileSync(`${__dirname}/../${path}`, 'utf8');
const app = read('app.js');
const {bank, additions, taskGrades} = vm.runInNewContext([
  read('data/vsosh-bank.js'),
  app.slice(app.indexOf('const ARCHIVE_2526_QUIZZES='), app.indexOf('function officialPracticeVariants(')),
  app.slice(app.indexOf('function taskGrades(')).split('\n')[0],
  '({bank:BANK_TASKS,additions:VSOSH_BANK_ADDITIONS,taskGrades})'
].join('\n'));

const normalize = s => s.toLowerCase().replace(/ё/g,'е').replace(/[^а-яa-z0-9]/g,'');
test('ВсОШ: новые условия не дублируют прежние карточки или друг друга', () => {
  assert.equal(bank.length,new Set(bank.map(t=>t.id)).size);
  const original = bank.filter(t => !additions.includes(t));
  const seen = new Set(original.map(t=>normalize(t.prompt)));
  for (const task of additions) {
    assert.ok(bank.includes(task));
    const text = normalize(task.prompt);
    assert.ok(text && !seen.has(text),task.id);
    seen.add(text);
  }
});

test('ВсОШ: 9–11 классы, оба этапа, ссылки на комплекты и ключи', () => {
  const stages = ['Региональный этап','Заключительный этап'];
  const areas = ['Экономика','Право','Политика','Социология','Философия'];
  for (const t of additions) {
    assert.ok(t.officialArchive && stages.includes(t.level) && areas.includes(t.topic),t.id);
    assert.match(t.grade,/^(?:9|10|11) класс$|^9–11 классы$/);
    assert.equal(taskGrades(t).join(','),t.grade.includes('–') ? '9,10,11' : t.grade.split(' ')[0]);
    assert.notEqual(t.sourceUrl,t.answerUrl);
    for (const link of [t.sourceUrl,t.answerUrl]) {
      assert.match(link,/^https:\/\/vos\.olimpiada\.ru\/.*\.pdf$/i);
      assert.ok(link.includes(t.year.slice(0,4)),t.id);
    }
    assert.ok(Number.isInteger(t.points) && t.points>0 && t.points<=100);
    assert.ok(t.prompt.trim().length && t.prompt.length<=12000);
    if(t.grade.includes('–')) assert.ok(t.reading && t.reading.length<59000);
    if(t.type==='manual') assert.ok(t.answerKey?.trim() && t.answerKey.length<=16000,t.id);
    else {
      assert.equal(t.type,'single');
      assert.ok([1,2].includes(t.answer) && t.options[t.answer-1]);
    }
  }
  for(const stage of stages) for(const grade of [9,10,11]) for(const topic of areas) {
    assert.ok(additions.some(t=>t.level===stage && t.grade===`${grade} класс` && t.topic===topic));
  }
});
