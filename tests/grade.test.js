const test = require('node:test');
const assert = require('node:assert/strict');
const handler = require('../api/gemini');

const task = { prompt: 'Дайте определение', sourceText: 'Контекст', criteria: 'Определение — 2 балла', points: 2, userAnswer: 'Ответ' };
const grade = { score: 1, credited: 'Признак', mistakes: 'Неполное определение', improved: 'Образец' };
async function request(payload = task) {
  const res = { setHeader() {}, status(code) { this.code = code; return this }, json(data) { this.data = data } };
  await handler({ headers: {}, method: 'POST', body: { action: 'grade', task: payload } }, res);
  return res;
}

test('Проверка развёрнутого ответа', async t => {
  const original = process.env.OPENAI_API_KEY;
  t.after(() => { if (original === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = original; });
  delete process.env.OPENAI_API_KEY;
  assert.equal((await request()).code, 503);
  process.env.OPENAI_API_KEY = 'test';
  let response = grade;
  const upstream = t.mock.method(global, 'fetch', async (_, options) => {
    const body = JSON.parse(options.body);
    assert.match(body.messages[0].content, /строго по официальным критериям/);
    assert.deepEqual(JSON.parse(body.messages[1].content), task);
    return { ok: true, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(response) } }] }) };
  });
  for (const bad of [{ userAnswer: ' ' }, { points: -1 }, { criteria: '' }]) assert.equal((await request({ ...task, ...bad })).code, 400);
  assert.equal(upstream.mock.callCount(), 0);
  for (const score of [0, 1, 2]) {
    response = { ...grade, score };
    assert.deepEqual((await request()).data, response);
  }
  for (const bad of [{ score: -1 }, { score: 3 }, { improved: '' }, { score: null }]) {
    response = { ...grade, ...bad };
    assert.equal((await request()).code, 502);
  }
  const scaled = { ...task, allowedScores: [0, 0.5, 2] };
  assert.equal((await request({ ...task, allowedScores: [0, 0.1, 2] })).code, 400);
  upstream.mock.mockImplementation(async (_, options) => {
    const body = JSON.parse(options.body);
    assert.deepEqual(JSON.parse(body.messages[1].content), scaled);
    return { ok: true, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(response) } }] }) };
  });
  response = { ...grade, score: 0.5 };
  assert.deepEqual((await request(scaled)).data, response);
  response = { ...grade, score: 1 };
  assert.equal((await request(scaled)).code, 502);
  upstream.mock.mockImplementation(async () => ({ ok: false, status: 429, json: async () => ({}) }));
  assert.equal((await request()).code, 429);
});
