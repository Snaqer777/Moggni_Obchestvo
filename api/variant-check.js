const VARIANT_ID = 'regional-2023-24-grade10-tour2';

const OBJECTIVE_KEY = {
  '1.1': { answer: 'нет', explanation: 'Президент РФ является главой государства; Конституция отдельно определяет функции Правительства как исполнительной власти.' },
  '1.2': { answer: 'да', explanation: 'Это утверждение воспроизводит формулировку модели разумного потребления из официального ключа.' },
  '1.3': { answer: 'да', explanation: 'Регулярные поездки между местом проживания и работы относятся к маятниковой миграции.' },
  '1.4': { answer: 'нет', explanation: 'Гносеология изучает познание; рационалистическая теория познания не исчерпывает её предмет.' },
  '1.5': { answer: 'нет', explanation: 'Государственная регистрация не является самостоятельной формой сделки наряду с устной и письменной формами.' },
  '8.A': { answer: 'нет', explanation: 'Автор критикует чрезмерную сосредоточенность исследователей на доктринах и считает её ограниченной.' },
  '8.B': { answer: 'нет', explanation: 'По тексту уставы и регламенты отражают лишь небольшую часть реальности.' },
  '8.C': { answer: 'нет', explanation: 'Автор замечает, что ветераны знают детали, но могут быть необъективны и неохотно говорят.' },
  '8.D': { answer: 'да', explanation: 'В тексте прямо сказано о неполной документации с пробелами и неточностями.' },
  '11.1': { answer: '6', explanation: 'В первом пропуске подходит понятие «индустриализация».' },
  '11.2': { answer: 'Б', explanation: 'Во втором пропуске описан цирк; ему соответствует изображение Б.' },
  '11.3': { answer: 'Д', explanation: 'В третьем фрагменте описан театр в Санкт-Петербурге; ему соответствует изображение Д.' },
  '11.4': { answer: '3', explanation: 'В четвёртом пропуске подходит понятие «античность».' },
  '11.5': { answer: '5', explanation: 'В пятом пропуске подходят «Олимпийские игры».' },
  '11.6': { answer: 'В', explanation: 'В шестом пропуске описан стадион; ему соответствует изображение В.' },
  '11.captionB': { answer: 'цирк', explanation: 'На изображении Б представлен цирк.' },
  '11.captionD': { answer: 'театр', explanation: 'На изображении Д представлен театр.' },
  '11.captionV': { answer: 'стадион', explanation: 'На изображении В представлен стадион.' }
};

const VARIANT_KEYS = new Map([
  [VARIANT_ID, OBJECTIVE_KEY],
  ['regional-2024-25-grade10-tour2-full', {
    '1.1': { answer: 'да' },
    '1.2': { answer: 'да' },
    '1.3': { answer: 'да' },
    '1.4': { answer: 'да' },
    '1.5': { answer: 'нет' },
    '11.3': { answer: 'Денис', points: 2,
      accepted: ['Денис', 'Денис сказал правду', 'Правду сказал Денис', 'Денис говорил правду'],
      explanation: 'Согласно ключу, за верное указание на Дениса начисляются 2 балла.' },
  }],
]);

function send(res, status, body) {
  res.status(status).json(body);
}

function normalize(value) {
  return String(value ?? '').trim().toLocaleLowerCase('ru-RU').replace(/[ё]/g, 'е').replace(/[^\p{L}\p{N}]+/gu, '');
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  const origin = req.headers.origin;
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Max-Age', '86400');
  // This public checker accepts answers only and returns public archive keys; it uses no cookies or credentials.
  if (origin) res.setHeader('Access-Control-Allow-Origin', origin);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return send(res, 405, { error: 'Разрешён только POST-запрос.' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { return send(res, 400, { error: 'Некорректный JSON.' }); }
  }
  if (!body || !VARIANT_KEYS.has(body.variantId) || !body.answers || typeof body.answers !== 'object' || Array.isArray(body.answers)) {
    return send(res, 400, { error: 'Проверьте вариант и формат ответов.' });
  }

  const assessments = Object.entries(VARIANT_KEYS.get(body.variantId)).map(([id, key]) => {
    const userAnswer = body.answers[id];
    const correct = (key.accepted || [key.answer]).some(value => normalize(userAnswer) === normalize(value));
    const points = key.points || 1;
    return { id, score: correct ? points : 0, max_points: points, user_answer: String(userAnswer ?? ''), answer: key.answer, feedback: correct ? 'Верно.' : 'Сверь ответ с официальным ключом после завершения варианта.', explanation: key.explanation };
  });
  return send(res, 200, { assessments });
};
