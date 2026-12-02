const ETIQUETAS_PERMITIDAS = new Set([
  'P',
  'BR',
  'STRONG',
  'EM',
  'U',
  'UL',
  'OL',
  'LI',
]);

const ETIQUETAS_IGNORADAS = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED']);

function clonarNodoSeguro(nodo: Node, docDestino: Document): Node | null {
  if (nodo.nodeType === Node.TEXT_NODE) {
    return docDestino.createTextNode(nodo.textContent ?? '');
  }

  if (nodo.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const elemento = nodo as Element;
  const tag = elemento.tagName.toUpperCase();

  if (ETIQUETAS_IGNORADAS.has(tag)) {
    return null;
  }

  let tagNormalizado = tag;
  if (tag === 'B') tagNormalizado = 'STRONG';
  else if (tag === 'I') tagNormalizado = 'EM';
  else if (tag === 'DIV') tagNormalizado = 'P';

  if (ETIQUETAS_PERMITIDAS.has(tagNormalizado)) {
    const limpio = docDestino.createElement(tagNormalizado.toLowerCase());
    for (const hijo of Array.from(elemento.childNodes)) {
      const hijoLimpio = clonarNodoSeguro(hijo, docDestino);
      if (hijoLimpio) {
        limpio.appendChild(hijoLimpio);
      }
    }
    return limpio;
  }

  // Para contenedores no permitidos (span, font, etc.) conservamos solo su contenido interno
  const fragmento = docDestino.createDocumentFragment();
  for (const hijo of Array.from(elemento.childNodes)) {
    const hijoLimpio = clonarNodoSeguro(hijo, docDestino);
    if (hijoLimpio) {
      fragmento.appendChild(hijoLimpio);
    }
  }
  return fragmento;
}

export function limpiarHtmlSeguro(html: string | null | undefined): string {
  if (!html || !html.trim()) {
    return '';
  }

  const parser = new DOMParser();
  const docOrigen = parser.parseFromString(html, 'text/html');
  const docDestino = document.implementation.createHTMLDocument('');
  const contenedor = docDestino.createElement('div');

  for (const hijo of Array.from(docOrigen.body.childNodes)) {
    const limpio = clonarNodoSeguro(hijo, docDestino);
    if (limpio) {
      contenedor.appendChild(limpio);
    }
  }

  if (!contenedor.textContent?.trim()) {
    return '';
  }

  // Si el contenido quedó como texto plano sin bloques, lo envolvemos en <p>
  const tieneBloques = Array.from(contenedor.children).some((el) =>
    ['P', 'UL', 'OL'].includes(el.tagName),
  );
  if (!tieneBloques) {
    return `<p>${contenedor.innerHTML.trim()}</p>`;
  }

  return contenedor.innerHTML.trim();
}

export function esHtmlVacio(html: string | null | undefined): boolean {
  if (!html || !html.trim()) {
    return true;
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  return !doc.body.textContent?.trim();
}