// Shared by the browser and the grading function. A page is the first page
// of a question, not its limit: the reader keeps the whole paper available.
const paperParts = typeof module !== 'undefined' ? require('./parts.js') : regionalParts;

// Some original answer sheets explicitly separate working and conclusion.
function regionalPartCaption(paper, label) {
  if (['24r1','24r3'].includes(paper) && label.startsWith('9.1.')) {
    return label.endsWith('.1') ? 'Анализ' : 'Вывод';
  }
  if (paper==='24r3' && /^[56]\.[12]\.[12]$/.test(label)) {
    return label.endsWith('.1') ? 'Решение' : 'Ответ';
  }
  if (['25r1','25r2'].includes(paper) && label.startsWith('6.')) {
    return label.endsWith('.1') ? 'Ответ' : 'Обоснование';
  }
  if (paper==='25r2' && label.startsWith('10.2.')) {
    return label.endsWith('.1') ? 'Исключение' : 'Обоснование исключения';
  }
  return '';
}

function regionalFields(row, i, id) {
  if (!i && row.yesNo) {
    return [...row.yesNo].map((key,j) => ({id:`${id}.${j+1}`,label:`1.${j+1}`,type:'objective',key}));
  }
  const parts = paperParts[row.paper]?.[i+1];
  if (!parts) return [{id, type:'open', label:'Твой ответ'}];
  return parts.split(' ').map(number => {
    const caption = regionalPartCaption(row.paper, number);
    return {id:id+number.slice(number.indexOf('.')), label:caption ? `${number} · ${caption}` : number, type:'open'};
  });
}

function regionalVariant(row) {
  const grade = row.grades === '9-11' ? '9–11 классы' : `${row.grades} класс`;
  const tour = ['Три части', 'I тур', 'II тур'][row.tour];
  const tasks = row.points.map((points, i) => {
    const number = row.numbers?.[i] ?? i + 1;
    const repeated = row.numbers?.filter(n => n === number).length > 1;
    const label = repeated ? `${number} (${row.numbers.indexOf(number) === i ? 'первое' : 'второе'})` : number;
    const title = !row.tour ? (i < 5 ? `Часть 1 · Задание ${number}` : ['Часть 2 · Анализ текста', 'Часть 3 · Эссе'][i - 5])
      : row.points.length === 1 ? 'Сочинение-эссе' : `Задание ${label}`;
    const id = `q${i+1}`;
    const fields = regionalFields(row, i, id);
    return {id, number, title, points, fields, page:row.pages[i]};
  });
  return {...row, grade, tour, tasks, stage:'Региональный этап',
    maxPoints:row.points.reduce((sum,x)=>sum+x,0), title:`Обществознание · ${grade} · ${tour}`};
}
if (typeof module !== 'undefined') {
  module.exports = require('./catalog.js').map(regionalVariant);
} else {
  window.OFFICIAL_VARIANTS.push(...regionalPapers.map(regionalVariant));
}
