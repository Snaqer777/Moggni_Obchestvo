const ALLOWED_ORIGINS = [
  'https://snaqer777.github.io',
  'https://mogg-git-codex-olympiad-trainer-architecture-vibekoder.vercel.app'
];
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

function send(res, status, body) {
  res.status(status).json(body);
}

function normalize(value) {
  return String(value ?? '').trim().toLocaleLowerCase('ru-RU').replace(/[ё]/g, 'е').replace(/[^\p{L}\p{N}]+/gu, '');
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  const origin = req.headers.origin;
  const extraOrigins = String(process.env.GEMINI_ALLOWED_ORIGINS || '').split(',').map((item) => item.trim().replace(/\/+$/, '')).filter(Boolean);
  const allowed = new Set([...ALLOWED_ORIGINS, ...extraOrigins]);
  if (process.env.VERCEL_URL) allowed.add(`https://${process.env.VERCEL_URL.replace(/\/+$/, '')}`);
  const isMoggVercelPreview = (() => {
    try { return new URL(origin).protocol === 'https:' && new URL(origin).hostname.startsWith('mogg-') && new URL(origin).hostname.endsWith('.vercel.app'); }
    catch { return false; }
  })();
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Max-Age', '86400');
  if (origin && !allowed.has(origin) && !isMoggVercelPreview) return send(res, 403, { error: 'Источник запроса не разрешён.' });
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
  if (!body || body.variantId !== VARIANT_ID || !body.answers || typeof body.answers !== 'object' || Array.isArray(body.answers)) {
    return send(res, 400, { error: 'Проверьте вариант и формат ответов.' });
  }

  const assessments = Object.entries(OBJECTIVE_KEY).map(([id, key]) => {
    const userAnswer = body.answers[id];
    const correct = id.startsWith('11.caption')
      ? normalize(userAnswer) === normalize(key.answer)
      : normalize(userAnswer) === normalize(key.answer);
    return { id, score: correct ? 1 : 0, max_points: 1, user_answer: String(userAnswer ?? ''), answer: key.answer, feedback: correct ? 'Верно.' : 'Сверь ответ с официальным ключом после завершения варианта.', explanation: key.explanation };
  });
  return send(res, 200, { assessments });
};

