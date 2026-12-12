const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = path => fs.readFileSync(`${__dirname}/../${path}`, 'utf8');
const app = read('app.js');
const {tasks, answerCorrect, selection, state, store} = vm.runInNewContext([
  read('data/izumrud/modules.js'), read('data/izumrud/section.js'),
  app.slice(app.indexOf('function normalizeShort(')).split('\n')[0],
  app.slice(app.indexOf('function answerCorrect(')).split('\n')[0],
  'const state = {search:""}, store = {attempts:{}};',
  '({tasks:IZUMRUD_TASKS,answerCorrect,selection:izumrudSelection,state,store})'
].join('\n'));

test('Изумруд: все пять модулей, номера, ключи и страницы исходника', () => {
  assert.equal(tasks.length, 200);
  assert.equal(new Set(tasks.map(t => t.id)).size, 200);
  for (const [i,t] of tasks.entries()) {
    assert.equal(t.module, Math.floor(i / 40) + 1);
    assert.equal(t.number, i % 40 + 1);
    assert.match(t.sourceUrl, /#page=(?:[1-9]|1\d|2[01])$/);
    assert.equal(t.answerUrl, t.sourceUrl);
    assert.ok(t.prompt && !t.prompt.includes('Ответ:'));
    assert.ok(t.answer.length);
    if (t.number <= 20) {
      assert.equal(t.type, 'short');
      for (const accepted of t.answer) assert.ok(answerCorrect(t, ` ${accepted.toUpperCase()}. `));
      assert.ok(!answerCorrect(t, ''));
    } else {
      assert.equal(t.type, 'multiple');
      assert.ok(t.answer.every(n => t.options[n-1]));
      assert.ok(answerCorrect(t, [...t.answer].reverse()));
      assert.ok(!answerCorrect(t, t.answer.slice(1)));
      assert.ok(!answerCorrect(t, t.options.map((_,n)=>n+1)));
    }
  }
  assert.ok(answerCorrect(tasks[8], 'сенсуализм'));
  assert.ok(answerCorrect(tasks[88], 'брачные отношения'));
  assert.ok(answerCorrect(tasks[175], 'гуманизм'));
  assert.ok(answerCorrect(tasks[24], [2,4,5])); // перенос между стр. 2 и 3
  assert.ok(answerCorrect(tasks[119], [1,4,5])); // последняя строка на стр. 13
});

test('Изумруд: тренировка ограничена выбранным модулем, типом и результатом', () => {
  assert.equal(selection().length, 40);
  state.izumrud = {module: 5, type:'multiple'};
  assert.equal(selection().length, 20);
  const [first, second] = selection();
  store.attempts[first.id] = {best:0};
  store.attempts[second.id] = {best:1};
  state.izumrud.status = 'new';
  assert.equal(selection().length, 18);
  state.izumrud.status = 'retry';
  assert.equal(selection()[0], first);
  state.izumrud.status = 'correct';
  assert.equal(selection()[0], second);
  state.search = '27';
  assert.equal(selection().length, 0);
});
