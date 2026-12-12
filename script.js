const $ = id => document.getElementById(id);
const BOOKS_KEY = 'miBiblioteca_books_v1';
const CODES_KEY = 'miBiblioteca_codes_v1';

let activeBook = null;
let activeChapter = null;
let coverData = '';
let reading = null;
let chapterIndex = 0;
let pageIndex = 0;
let pages = [];

function id() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function getBooks() {
  try { return JSON.parse(localStorage.getItem(BOOKS_KEY)) || []; }
  catch { return []; }
}

function setBooks(list) {
  localStorage.setItem(BOOKS_KEY, JSON.stringify(list));
}

function getCodes() {
  try { return JSON.parse(localStorage.getItem(CODES_KEY)) || []; }
  catch { return []; }
}

function setCodes(list) {
  localStorage.setItem(CODES_KEY, JSON.stringify(list));
}

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

function show(element, visible) {
  element.classList.toggle('hide', !visible);
}

function init() {
  renderBooks();
  refreshSelect();
  renderCodes();

  $('bookForm').addEventListener('submit', saveBook);
  $('clearBook').addEventListener('click', resetBook);
  $('cover').addEventListener('change', loadCover);
  $('newChapter').addEventListener('click', newChapter);
  $('saveChapter').addEventListener('click', saveChapter);
  $('cancelChapter').addEventListener('click', clearChapter);
  $('chapters').addEventListener('click', chapterAction);
  $('books').addEventListener('click', bookAction);
  $('createCode').addEventListener('click', createCode);
  $('openCode').addEventListener('click', openCode);
  $('copyCode').addEventListener('click', () => copy($('codeOut').value));
  $('copyLink').addEventListener('click', () => copy($('linkOut').value));
  $('review').addEventListener('click', review);
  $('apa').addEventListener('click', apa);
  document.querySelectorAll('[data-format]').forEach(b =>
    b.addEventListener('click', () => format(b.dataset.format))
  );

  $('back').addEventListener('click', () => {
    speechSynthesis?.cancel();
    $('reader').classList.add('hide');
    $('app').classList.remove('hide');
    history.replaceState(null, '', location.pathname);
  });

  $('prev').addEventListener('click', prevPage);
  $('next').addEventListener('click', nextPage);
  $('prevChapter').addEventListener('click', () => changeChapter(-1));
  $('nextChapter').addEventListener('click', () => changeChapter(1));
  $('readChapter').addEventListener('change', e => {
    chapterIndex = Number(e.target.value);
    pageIndex = 0;
    renderPages();
  });

  $('listen').addEventListener('click', speak);
  $('stop').addEventListener('click', () => speechSynthesis.cancel());
  $('pdf').addEventListener('click', printBook);
  $('audioFile').addEventListener('change', audioFile);
  $('openYoutube').addEventListener('click', youtube);

  document.addEventListener('keydown', e => {
    if (!$('reader').classList.contains('hide')) {
      if (e.key === 'ArrowRight') nextPage();
      if (e.key === 'ArrowLeft') prevPage();
    }
  });

  const params = new URLSearchParams(location.search);
  if (params.has('code')) openShared(params.get('code'));
  else if (params.has('book')) openOwn(params.get('book'));
}

function loadCover(e) {
  const file = e.target.files[0];
  if (!file) return;
  if (!file.type.startsWith('image/')) return alert('Selecciona una imagen.');
  if (file.size > 1.5 * 1024 * 1024) {
    return alert('La imagen debe pesar menos de 1.5 MB.');
  }

  const reader = new FileReader();
  reader.onload = () => {
    coverData = reader.result;
    $('coverPreview').src = coverData;
    show($('coverPreview'), true);
  };
  reader.readAsDataURL(file);
}

function saveBook(e) {
  e.preventDefault();

  const title = $('title').value.trim();
  const author = $('author').value.trim();
  if (!title || !author) return alert('Completa el título y el autor.');

  const list = getBooks();
  const bookId = $('bookId').value;

  if (bookId) {
    const book = list.find(x => x.id === bookId);
    if (!book) return;
    book.title = title;
    book.author = author;
    book.description = $('description').value.trim();
    if (coverData) book.cover = coverData;
    activeBook = book.id;
  } else {
    const book = {
      id: id(),
      title,
      author,
      description: $('description').value.trim(),
      cover: coverData,
      chapters: []
    };
    list.push(book);
    activeBook = book.id;
  }

  setBooks(list);
  const selected = list.find(x => x.id === activeBook);
  $('selectedBook').textContent = 'Libro seleccionado: ' + selected.title;
  $('editorTitle').textContent = 'Editar libro';
  show($('chapterPanel'), true);
  renderChapters(selected);
  renderBooks();
  refreshSelect();
  alert('Libro guardado correctamente.');
}

function resetBook() {
  $('bookForm').reset();
  $('bookId').value = '';
  coverData = '';
  $('coverPreview').src = '';
  show($('coverPreview'), false);
  show($('chapterPanel'), false);
  $('editorTitle').textContent = 'Crear un libro';
  activeBook = null;
  clearChapter();
}

function editBook(book) {
  activeBook = book.id;
  $('bookId').value = book.id;
  $('title').value = book.title;
  $('author').value = book.author;
  $('description').value = book.description || '';
  coverData = book.cover || '';
  if (coverData) {
    $('coverPreview').src = coverData;
    show($('coverPreview'), true);
  } else {
    show($('coverPreview'), false);
  }
  $('editorTitle').textContent = 'Editar libro';
  $('selectedBook').textContent = 'Libro seleccionado: ' + book.title;
  show($('chapterPanel'), true);
  renderChapters(book);
  location.hash = 'editor';
}

function renderBooks() {
  const list = getBooks();
  $('count').textContent = list.length + (list.length === 1 ? ' libro' : ' libros');
  show($('empty'), list.length === 0);

  $('books').innerHTML = list.map(b => `
    <article class="bookcard">
      <div class="coverbox">
        ${b.cover ? `<img src="${b.cover}" alt="Portada de ${esc(b.title)}">` : '📖'}
      </div>
      <div class="bookinfo">
        <h3>${esc(b.title)}</h3>
        <p>Por ${esc(b.author)}</p>
        <p>${esc(b.description || 'Sin descripción')}</p>
        <p>${b.chapters.length} capítulo(s)</p>
        <div class="cardactions">
          <button class="btn mainbtn" data-act="read" data-id="${b.id}">Leer</button>
          <button class="btn soft" data-act="edit" data-id="${b.id}">Editar</button>
          <button class="btn soft" data-act="delete" data-id="${b.id}">Borrar</button>
        </div>
      </div>
    </article>
  `).join('');
}

function bookAction(e) {
  const button = e.target.closest('button[data-act]');
  if (!button) return;

  const list = getBooks();
  const book = list.find(x => x.id === button.dataset.id);
  if (!book) return;

  if (button.dataset.act === 'edit') editBook(book);

  if (button.dataset.act === 'read') {
    if (!book.chapters.length) return alert('Agrega un capítulo primero.');
    window.open(`${location.pathname}?book=${encodeURIComponent(book.id)}`, '_blank');
  }

  if (button.dataset.act === 'delete' && confirm('¿Eliminar este libro y sus capítulos?')) {
    setBooks(list.filter(x => x.id !== book.id));
    if (activeBook === book.id) resetBook();
    renderBooks();
    refreshSelect();
  }
}

function newChapter() {
  if (!activeBook) return alert('Primero guarda o selecciona un libro.');
  clearChapter();
  $('chapterTitle').focus();
}

function clearChapter() {
  activeChapter = null;
  $('chapterId').value = '';
  $('chapterTitle').value = '';
  $('content').value = '';
  $('chapterHeading').textContent = 'Escribir capítulo';
}

function saveChapter() {
  const title = $('chapterTitle').value.trim();
  const content = $('content').value.trim();

  if (!activeBook) return alert('Selecciona un libro.');
  if (!title || !content) return alert('Escribe título y contenido.');

  const list = getBooks();
  const book = list.find(x => x.id === activeBook);
  if (!book) return;

  if (activeChapter) {
    const chapter = book.chapters.find(x => x.id === activeChapter);
    if (chapter) {
      chapter.title = title;
      chapter.content = content;
    }
  } else {
    book.chapters.push({ id: id(), title, content });
  }

  setBooks(list);
  renderChapters(book);
  renderBooks();
  clearChapter();
  alert('Capítulo guardado.');
}

function renderChapters(book) {
  $('chapters').innerHTML = book.chapters.length
    ? book.chapters.map((c, i) => `
      <div class="chapterrow">
        <strong>${i + 1}. ${esc(c.title)}</strong>
        <div class="actions">
          <button class="btn soft" data-ch="edit" data-id="${c.id}">Editar</button>
          <button class="btn soft" data-ch="delete" data-id="${c.id}">Borrar</button>
        </div>
      </div>
    `).join('')
    : '<p class="muted">Todavía no hay capítulos.</p>';
}

function chapterAction(e) {
  const button = e.target.closest('button[data-ch]');
  if (!button) return;

  const list = getBooks();
  const book = list.find(x => x.id === activeBook);
  const chapter = book?.chapters.find(x => x.id === button.dataset.id);
  if (!chapter) return;

  if (button.dataset.ch === 'edit') {
    activeChapter = chapter.id;
    $('chapterId').value = chapter.id;
    $('chapterTitle').value = chapter.title;
    $('content').value = chapter.content;
    $('chapterHeading').textContent = 'Editar capítulo';
  } else if (confirm('¿Borrar este capítulo?')) {
    book.chapters = book.chapters.filter(x => x.id !== chapter.id);
    setBooks(list);
    renderChapters(book);
    renderBooks();
    clearChapter();
  }
}

function refreshSelect() {
  const select = $('shareBook');
  const old = select.value;
  select.innerHTML = '<option value="">Selecciona un libro</option>';

  getBooks().forEach(book => {
    const option = document.createElement('option');
    option.value = book.id;
    option.textContent = book.title;
    select.append(option);
  });

  if (getBooks().some(b => b.id === old)) select.value = old;
}

function makeCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return 'LIB-' + Array.from(
    { length: 6 },
    () => chars[Math.floor(Math.random() * chars.length)]
  ).join('');
}

function createCode() {
  const book = getBooks().find(x => x.id === $('shareBook').value);
  if (!book) return alert('Selecciona un libro.');
  if (!book.chapters.length) return alert('Agrega al menos un capítulo.');

  const code = makeCode();
  const list = getCodes();
  list.push({ code, book, active: true });
  setCodes(list);

  $('codeOut').value = code;

  const url = new URL(location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('code', code);
  $('linkOut').value = url.href;

  show($('shareResult'), true);
  renderCodes();
  alert('Código creado. En esta versión funciona en el mismo navegador.');
}

function openCode() {
  const code = $('codeIn').value.trim().toUpperCase();
  const found = getCodes().find(x => x.code === code && x.active);

  if (!found) {
    $('codeMessage').textContent =
      'Código no encontrado aquí. Para compartir entre dispositivos se necesita una base de datos en línea.';
    return;
  }

  location.href = `${location.pathname}?code=${encodeURIComponent(code)}`;
}

function renderCodes() {
  const list = getCodes();

  $('myCodes').innerHTML = list.length
    ? list.map(x => `
      <div class="chapterrow">
        <div>
          <strong>${esc(x.book.title)}</strong>
          <p class="muted">${x.code} · ${x.active ? 'Activo' : 'Desactivado'}</p>
        </div>
        <div class="actions">
          <button class="btn soft" data-copy="${x.code}">Copiar</button>
          <button class="btn soft" data-toggle="${x.code}">
            ${x.active ? 'Desactivar' : 'Activar'}
          </button>
        </div>
      </div>
    `).join('')
    : 'Todavía no has creado códigos.';

  $('myCodes').querySelectorAll('[data-copy]').forEach(button => {
    button.onclick = () => copy(button.dataset.copy);
  });

  $('myCodes').querySelectorAll('[data-toggle]').forEach(button => {
    button.onclick = () => {
      const codes = getCodes();
      const code = codes.find(x => x.code === button.dataset.toggle);
      code.active = !code.active;
      setCodes(codes);
      renderCodes();
    };
  });
}

function copy(text) {
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text)
      .then(() => alert('Copiado.'))
      .catch(() => alert('No se pudo copiar.'));
  } else {
    const area = document.createElement('textarea');
    area.value = text;
    document.body.append(area);
    area.select();
    document.execCommand('copy');
    area.remove();
    alert('Copiado.');
  }
}

function openShared(code) {
  $('app').classList.add('hide');
  $('reader').classList.remove('hide');

  const found = getCodes().find(
    x => x.code === code.toUpperCase() && x.active
  );

  if (!found) {
    $('readTitle').textContent = 'Libro no encontrado';
    $('readAuthor').textContent = 'Este código no está disponible en este navegador.';
    return;
  }

  startReader(found.book);
}

function openOwn(bookId) {
  $('app').classList.add('hide');
  $('reader').classList.remove('hide');

  const book = getBooks().find(x => x.id === bookId);
  if (!book) {
    $('readTitle').textContent = 'Libro no encontrado';
    return;
  }

  startReader(book);
}

function startReader(book) {
  if (!book.chapters?.length) {
    $('readTitle').textContent = book.title;
    $('readAuthor').textContent = 'Este libro no tiene capítulos.';
    return;
  }

  reading = book;
  chapterIndex = 0;
  pageIndex = 0;

  $('readTitle').textContent = book.title;
  $('readAuthor').textContent = 'Por ' + book.author;
  $('readDescription').textContent = book.description || '';
  $('readChapter').innerHTML = '';

  book.chapters.forEach((chapter, i) => {
    const option = document.createElement('option');
    option.value = i;
    option.textContent = `${i + 1}. ${chapter.title}`;
    $('readChapter').append(option);
  });

  renderPages();
}

function splitPages(text) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const result = [];

  for (let i = 0; i < words.length; i += 145) {
    result.push(words.slice(i, i + 145).join(' '));
  }

  return result.length ? result : ['Este capítulo está vacío.'];
}

function renderPages() {
  const chapter = reading.chapters[chapterIndex];
  pages = splitPages(chapter.content);
  pageIndex = Math.max(0, Math.min(pageIndex, pages.length - 1));

  const left = pageIndex - 1;

  $('leftText').innerHTML = left >= 0
    ? `<p>${esc(pages[left])}</p>`
    : `<h2>${esc(chapter.title)}</h2><p>${esc(reading.title)}</p><p>Por ${esc(reading.author)}</p>`;

  $('rightText').innerHTML = `<p>${esc(pages[pageIndex])}</p>`;
  $('leftNo').textContent = left >= 0 ? left + 1 : '';
  $('rightNo').textContent = pageIndex + 1;
  $('pageInfo').textContent =
    `Página ${pageIndex + 1} de ${pages.length} · Capítulo ${chapterIndex + 1}`;
  $('readChapter').value = chapterIndex;
}

function nextPage() {
  if (!reading) return;

  if (pageIndex < pages.length - 1) {
    pageIndex++;
    renderPages();
  } else if (chapterIndex < reading.chapters.length - 1) {
    chapterIndex++;
    pageIndex = 0;
    renderPages();
  }
}

function prevPage() {
  if (!reading) return;

  if (pageIndex > 0) {
    pageIndex--;
    renderPages();
  } else if (chapterIndex > 0) {
    chapterIndex--;
    pages = splitPages(reading.chapters[chapterIndex].content);
    pageIndex = pages.length - 1;
    renderPages();
  }
}

function changeChapter(amount) {
  const next = chapterIndex + amount;
  if (next < 0 || next >= reading.chapters.length) return;

  chapterIndex = next;
  pageIndex = 0;
  renderPages();
}

function speak() {
  if (!reading) return;

  if (!('speechSynthesis' in window)) {
    return alert('Tu navegador no permite lectura en voz alta.');
  }

  speechSynthesis.cancel();

  const chapter = reading.chapters[chapterIndex];
  const utterance = new SpeechSynthesisUtterance(
    chapter.title + '. ' + chapter.content
  );

  utterance.lang = 'es-ES';
  utterance.rate = 0.92;
  speechSynthesis.speak(utterance);
}

function printBook() {
  const area = $('printArea');

  area.innerHTML = `
    <h1>${esc(reading.title)}</h1>
    <p style="text-align:center">Por ${esc(reading.author)}</p>
    <p>${esc(reading.description || '')}</p>
  ` + reading.chapters.map((chapter, i) => `
    <section>
      <h2>${i + 1}. ${esc(chapter.title)}</h2>
      ${chapter.content.split(/\n+/).filter(Boolean)
        .map(paragraph => `<p>${esc(paragraph)}</p>`).join('')}
    </section>
  `).join('');

  window.print();
}

function format(type) {
  const textarea = $('content');
  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;

  if (start === end) return alert('Selecciona primero el texto.');

  const mark = {
    bold: '**',
    italic: '*',
    underline: '_'
  }[type];

  textarea.setRangeText(
    mark + textarea.value.slice(start, end) + mark,
    start,
    end,
    'select'
  );

  textarea.focus();
}

function apa() {
  const textarea = $('content');
  textarea.value = textarea.value
    .split('\n')
    .map(line => line.trim() ? '    ' + line.trim() : line)
    .join('\n');

  alert('Se agregó sangría inicial básica. No equivale a una revisión completa de APA 7.');
}

function review() {
  const text = $('assistantText').value.trim();

  if (text.length < 20) {
    $('assistantResult').textContent =
      '¡Escribe un fragmento un poco más largo para recibir comentarios!';
    $('assistantResult').classList.remove('hide');
    return;
  }

  const notes = [];

  if (text.split(/\s+/).length < 50) {
    notes.push('Puedes desarrollar más los sentimientos, el ambiente o las acciones.');
  } else {
    notes.push('Has creado una escena con contenido para desarrollar.');
  }

  if (!/[.!?]$/.test(text)) {
    notes.push('Revisa si falta un signo de puntuación al final.');
  }

  if (text.split(/[.!?]+/).some(sentence => sentence.length > 220)) {
    notes.push('Algunas oraciones son extensas; dividirlas puede facilitar la lectura.');
  }

  $('assistantResult').innerHTML =
    '<b>✧ ¡Me parece muy bien que sigas escribiendo!</b><br>' +
    'Tu historia va tomando forma. ❤️<br><br>' +
    notes.map(esc).join('<br>') +
    '<br><br><i>Son sugerencias automáticas básicas, no una opinión generada por una IA real.</i>';

  $('assistantResult').classList.remove('hide');
}

function audioFile(event) {
  const file = event.target.files[0];
  if (!file) return;

  const audio = $('audio');

  if (audio.dataset.url) URL.revokeObjectURL(audio.dataset.url);

  audio.dataset.url = URL.createObjectURL(file);
  audio.src = audio.dataset.url;
  audio.play().catch(() => {});
}

function youtube() {
  const value = $('youtube').value.trim();

  try {
    const url = new URL(value);

    if (!['youtube.com', 'www.youtube.com', 'youtu.be', 'm.youtube.com'].includes(url.hostname)) {
      throw new Error('Enlace no válido');
    }

    window.open(url.href, '_blank', 'noopener,noreferrer');
  } catch {
    alert('Pega un enlace válido de YouTube.');
  }
}

document.addEventListener('DOMContentLoaded', init);