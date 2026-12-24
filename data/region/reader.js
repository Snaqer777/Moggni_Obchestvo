// Keep only the current booklet and a single page canvas in memory.
let regionalBook;
async function regionalDocument(code) {
  const pdf = await import('../../assets/pdfjs/pdf.min.mjs');
  pdf.GlobalWorkerOptions.workerSrc = new URL('assets/pdfjs/pdf.worker.min.mjs', document.baseURI).href;
  if (regionalBook?.code !== code) {
    regionalBook?.loading.destroy().catch(()=>{});
    regionalBook = {code, loading:pdf.getDocument({url:`data/region/${code}.pdf`, isEvalSupported:false})};
  }
  return regionalBook.loading.promise;
}

function regionalReader(v, task, complete) {
  return `<div class="paper-reader">
    <div class="paper-tools">
      <select aria-label="Документ" data-document>
        <option value="${v.paper}">Задания${v.alt?' · 9 класс':''}</option>
        ${v.alt?`<option value="${v.alt}">Задания · 10–11 классы</option>`:''}
        ${complete?`<option selected value="${v.key}">Ключи и критерии</option>`:''}
      </select>
      <button type="button" data-move="-1" aria-label="Предыдущая страница">←</button>
      <select aria-label="Страница" data-page></select>
      <button type="button" data-move="1" aria-label="Следующая страница">→</button>
      <button type="button" data-scale="-25" aria-label="Уменьшить">−</button>
      <button type="button" data-scale="0">100%</button>
      <button type="button" data-scale="25" aria-label="Увеличить">+</button>
      <a data-pdf-link target="_blank" rel="noopener">PDF ↗</a>
    </div>
    <div class="paper-scroll" aria-live="polite">Загружаем страницу…</div>
  </div>`;
}

function attachRegionalReader(v,run) {
  const reader=root.querySelector('.paper-reader');
  const doc=reader.querySelector('[data-document]'), pages=reader.querySelector('[data-page]');
  const box=reader.querySelector('.paper-scroll');
  let zoom=100, version=0;
  const firstPage=()=> (doc.value===v.key?v.keyPages:v.pages)[run.currentTask];
  async function show(number) {
    const token=++version;
    const code=doc.value;
    reader.querySelector('[data-pdf-link]').href=`data/region/${code}.pdf#page=${number}`;
    box.textContent='Загружаем страницу…';
    try {
      const book=await regionalDocument(code);
      if (!reader.isConnected || token!==version) return;
      pages.innerHTML=Array.from({length:book.numPages},(_,i)=>`<option value="${i+1}">Стр. ${i+1} / ${book.numPages}</option>`).join('');
      pages.value=String(number);
      reader.querySelector('[data-move="-1"]').disabled=number===1;
      reader.querySelector('[data-move="1"]').disabled=number===book.numPages;
      const page=await book.getPage(number);
      const viewport=page.getViewport({scale:1650/page.getViewport({scale:1}).width});
      const canvas=document.createElement('canvas');
      canvas.width=viewport.width;
      canvas.height=viewport.height;
      canvas.setAttribute('aria-label',`${doc.selectedOptions[0].text}, страница ${number}`);
      await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
      if (!reader.isConnected || token!==version) return;
      canvas.style.width=zoom+'%';
      box.replaceChildren(canvas);
      box.scrollTo(0,0);
    } catch {
      if (token!==version) return;
      if (regionalBook?.code===code) regionalBook=null;
      const frame=document.createElement('iframe');
      frame.src=reader.querySelector('[data-pdf-link]').href;
      frame.title='Оригинальный PDF';
      box.replaceChildren(frame);
    }
  }
  pages.onchange=()=>show(Number(pages.value));
  doc.onchange=()=>show(firstPage());
  reader.querySelectorAll('[data-move]').forEach(btn=>btn.onclick=()=>{
    const next=Number(pages.value)+Number(btn.dataset.move);
    if (next>=1 && next<=pages.length) show(next);
  });
  reader.querySelectorAll('[data-scale]').forEach(btn=>btn.onclick=()=>{
    zoom=Number(btn.dataset.scale)?Math.max(50,Math.min(300,zoom+Number(btn.dataset.scale))):100;
    reader.querySelector('[data-scale="0"]').textContent=zoom+'%';
    const canvas=box.querySelector('canvas');
    if (canvas) canvas.style.width=zoom+'%';
  });
  show(firstPage());
}
