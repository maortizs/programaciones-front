<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { esHtmlVacio, limpiarHtmlSeguro } from '../../utils/htmlSanitizer';

const props = withDefaults(
  defineProps<{
    modelValue: string;
    disabled?: boolean;
    placeholder?: string;
    minHeight?: string;
    soloListas?: boolean;
  }>(),
  {
    disabled: false,
    placeholder: 'Escribe aquí el contenido...',
    minHeight: '130px',
    soloListas: false,
  },
);

const emit = defineEmits<{
  'update:modelValue': [value: string];
}>();

const editorRef = ref<HTMLDivElement | null>(null);
const estadoFormato = reactive({
  negrita: false,
  cursiva: false,
  subrayado: false,
  listaVinetas: false,
  listaNumerada: false,
});

interface NodoListaSimple {
  texto: string;
  hijos: string[];
}

function escaparHtmlTexto(texto: string): string {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function extraerTextoDirectoLi(li: Element): string {
  let acumulado = '';
  for (const nodo of Array.from(li.childNodes)) {
    if (nodo.nodeType === Node.ELEMENT_NODE) {
      const tag = (nodo as Element).tagName.toLowerCase();
      if (tag === 'ul' || tag === 'ol') {
        continue;
      }
    }
    acumulado += nodo.textContent ?? '';
  }
  return acumulado.replace(/\s+/g, ' ').trim();
}

function extraerHijosPlano(listaEl: Element): string[] {
  const resultado: string[] = [];
  for (const li of Array.from(listaEl.children)) {
    if (li.tagName.toLowerCase() !== 'li') {
      const suelto = (li.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (suelto) resultado.push(suelto);
      continue;
    }
    const texto = extraerTextoDirectoLi(li);
    if (texto) {
      resultado.push(texto);
    }
    for (const subLista of Array.from(li.children)) {
      const subTag = subLista.tagName.toLowerCase();
      if (subTag === 'ul' || subTag === 'ol') {
        resultado.push(...extraerHijosPlano(subLista));
      }
    }
  }
  return resultado;
}

function parsearHtmlAListaDosNiveles(html: string): NodoListaSimple[] {
  if (!html || !html.trim()) return [];

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const nodos: NodoListaSimple[] = [];

  function procesarListaRaiz(listaEl: Element): void {
    const hijosDirectos = Array.from(listaEl.children);
    for (let i = 0; i < hijosDirectos.length; i++) {
      const hijo = hijosDirectos[i]!;
      const tag = hijo.tagName.toLowerCase();

      if (tag === 'li') {
        const textoPrincipal = extraerTextoDirectoLi(hijo);
        const subItems: string[] = [];

        for (const subEl of Array.from(hijo.children)) {
          const subTag = subEl.tagName.toLowerCase();
          if (subTag === 'ul' || subTag === 'ol') {
            subItems.push(...extraerHijosPlano(subEl));
          }
        }

        // Algunos navegadores generan <li>Padre</li><ul><li>Hijo</li></ul> como hermanos
        const siguiente = hijosDirectos[i + 1];
        if (siguiente) {
          const sigTag = siguiente.tagName.toLowerCase();
          if (sigTag === 'ul' || sigTag === 'ol') {
            subItems.push(...extraerHijosPlano(siguiente));
            i++;
          }
        }

        if (textoPrincipal) {
          nodos.push({ texto: textoPrincipal, hijos: subItems });
        } else if (subItems.length > 0) {
          const anterior = nodos[nodos.length - 1];
          if (anterior) {
            anterior.hijos.push(...subItems);
          } else {
            for (const item of subItems) {
              nodos.push({ texto: item, hijos: [] });
            }
          }
        }
      } else if (tag === 'ul' || tag === 'ol') {
        const sueltos = extraerHijosPlano(hijo);
        const anterior = nodos[nodos.length - 1];
        if (anterior) {
          anterior.hijos.push(...sueltos);
        } else {
          for (const item of sueltos) {
            nodos.push({ texto: item, hijos: [] });
          }
        }
      }
    }
  }

  for (const el of Array.from(doc.body.childNodes)) {
    if (el.nodeType === Node.TEXT_NODE) {
      const lineas = (el.textContent ?? '')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      for (const linea of lineas) {
        nodos.push({ texto: linea, hijos: [] });
      }
    } else if (el.nodeType === Node.ELEMENT_NODE) {
      const elem = el as Element;
      const tag = elem.tagName.toLowerCase();
      if (tag === 'ul' || tag === 'ol') {
        procesarListaRaiz(elem);
      } else {
        const texto = (elem.textContent ?? '').replace(/\s+/g, ' ').trim();
        if (texto) {
          nodos.push({ texto, hijos: [] });
        }
      }
    }
  }

  return nodos;
}

function sanearListaDosNiveles(html: string): string {
  const nodos = parsearHtmlAListaDosNiveles(html);
  if (nodos.length === 0) return '';

  const itemsHtml = nodos
    .map((nodo) => {
      const textoSeguro = escaparHtmlTexto(nodo.texto);
      if (nodo.hijos.length === 0) {
        return `<li>${textoSeguro}</li>`;
      }
      const subHtml = nodo.hijos
        .map((h) => `<li>${escaparHtmlTexto(h)}</li>`)
        .join('');
      return `<li>${textoSeguro}<ul>${subHtml}</ul></li>`;
    })
    .join('');

  return `<ul>${itemsHtml}</ul>`;
}

function normalizarHtmlSegunModo(html: string): string {
  if (esHtmlVacio(html)) return '';
  return props.soloListas ? sanearListaDosNiveles(html) : limpiarHtmlSeguro(html);
}

function sincronizarDomDesdeProp(valor: string): void {
  const el = editorRef.value;
  if (!el) return;

  const htmlEntrante = normalizarHtmlSegunModo(valor);
  const htmlActual = normalizarHtmlSegunModo(el.innerHTML);

  if (htmlEntrante !== htmlActual) {
    el.innerHTML = htmlEntrante;
  }
}

function actualizarEstadoBotones(): void {
  const el = editorRef.value;
  const seleccion = window.getSelection();
  if (!el || !seleccion || seleccion.rangeCount === 0) return;

  const nodoAncla = seleccion.anchorNode;
  if (!nodoAncla || !el.contains(nodoAncla)) return;

  try {
    estadoFormato.negrita = document.queryCommandState('bold');
    estadoFormato.cursiva = document.queryCommandState('italic');
    estadoFormato.subrayado = document.queryCommandState('underline');
    estadoFormato.listaVinetas = document.queryCommandState('insertUnorderedList');
    estadoFormato.listaNumerada = document.queryCommandState('insertOrderedList');
  } catch {
    // Algunos navegadores pueden lanzar error si no hay selección activa
  }
}

function emitContenidoActual(): void {
  const el = editorRef.value;
  if (!el) return;

  if (esHtmlVacio(el.innerHTML)) {
    emit('update:modelValue', '');
    return;
  }

  emit('update:modelValue', normalizarHtmlSegunModo(el.innerHTML));
}

function limitarProfundidadListasDom(): void {
  const el = editorRef.value;
  if (!el || !props.soloListas) return;

  // Evita listas de 3 o más niveles manteniendo el foco en su sitio
  const listasProfundas = el.querySelectorAll('ul ul ul, ol ul ul, ul ol ul');
  if (listasProfundas.length > 0) {
    document.execCommand('outdent', false);
  }
}

function ejecutarComando(comando: string): void {
  if (props.disabled || !editorRef.value) return;

  editorRef.value.focus();
  if (!props.soloListas) {
    try {
      document.execCommand('defaultParagraphSeparator', false, 'p');
    } catch {
      // Ignorado si el navegador no soporta la propiedad
    }
  }
  document.execCommand(comando, false);
  limitarProfundidadListasDom();
  actualizarEstadoBotones();
  emitContenidoActual();
}

function alTeclaPresionada(event: KeyboardEvent): void {
  if (props.disabled || !props.soloListas) return;

  if (event.key === 'Tab') {
    event.preventDefault();
    ejecutarComando(event.shiftKey ? 'outdent' : 'indent');
  }
}

function alEnfocar(): void {
  if (!props.soloListas) {
    try {
      document.execCommand('defaultParagraphSeparator', false, 'p');
    } catch {
      // Ignorado si el navegador no soporta la propiedad
    }
  } else if (editorRef.value && esHtmlVacio(editorRef.value.innerHTML)) {
    document.execCommand('insertUnorderedList', false);
  }
  actualizarEstadoBotones();
}

function alPerderFoco(): void {
  const el = editorRef.value;
  if (!el) return;

  if (esHtmlVacio(el.innerHTML)) {
    el.innerHTML = '';
    emit('update:modelValue', '');
    return;
  }

  const limpio = normalizarHtmlSegunModo(el.innerHTML);
  if (el.innerHTML !== limpio) {
    el.innerHTML = limpio;
  }
  emit('update:modelValue', limpio);
}

function alPegar(event: ClipboardEvent): void {
  if (props.disabled) return;
  event.preventDefault();

  const htmlPegado = event.clipboardData?.getData('text/html');
  const textoPlano = event.clipboardData?.getData('text/plain') ?? '';

  if (props.soloListas) {
    const origen = htmlPegado && !esHtmlVacio(htmlPegado) ? htmlPegado : textoPlano;
    const listaLimpia = sanearListaDosNiveles(origen);
    if (listaLimpia) {
      if (editorRef.value && esHtmlVacio(editorRef.value.innerHTML)) {
        editorRef.value.innerHTML = listaLimpia;
      } else {
        document.execCommand('insertHTML', false, listaLimpia);
        limitarProfundidadListasDom();
      }
    }
    emitContenidoActual();
    return;
  }

  if (htmlPegado && !esHtmlVacio(htmlPegado)) {
    const htmlLimpio = limpiarHtmlSeguro(htmlPegado);
    document.execCommand('insertHTML', false, htmlLimpio);
  } else if (textoPlano) {
    document.execCommand('insertText', false, textoPlano);
  }

  emitContenidoActual();
}

watch(
  () => props.modelValue,
  (nuevoValor) => {
    sincronizarDomDesdeProp(nuevoValor);
  },
);

onMounted(() => {
  sincronizarDomDesdeProp(props.modelValue);
  document.addEventListener('selectionchange', actualizarEstadoBotones);
});

onBeforeUnmount(() => {
  document.removeEventListener('selectionchange', actualizarEstadoBotones);
});
</script>

<template>
  <div class="border rounded overflow-hidden" :class="disabled ? 'bg-light' : 'bg-white'">
    <!-- Barra de herramientas: Modo solo listas (2 niveles) -->
    <div
      v-if="!disabled && soloListas"
      class="bg-light border-bottom px-2 py-1 d-flex flex-wrap align-items-center gap-2"
    >
      <div class="btn-group btn-group-sm" role="group" aria-label="Estructura de lista">
        <button
          type="button"
          :class="['btn', estadoFormato.listaVinetas ? 'btn-secondary' : 'btn-outline-secondary']"
          title="Lista con viñetas"
          @mousedown.prevent="ejecutarComando('insertUnorderedList')"
        >
          <i class="bi bi-list-ul"></i>
        </button>

        <button
          type="button"
          class="btn btn-outline-secondary"
          title="Subnivel / Aumentar sangría (Tab)"
          @mousedown.prevent="ejecutarComando('indent')"
        >
          <i class="bi bi-text-indent-left"></i>
        </button>

        <button
          type="button"
          class="btn btn-outline-secondary"
          title="Nivel principal / Reducir sangría (Shift+Tab)"
          @mousedown.prevent="ejecutarComando('outdent')"
        >
          <i class="bi bi-text-indent-right"></i>
        </button>
      </div>

      <span class="text-muted" style="font-size: 0.74rem;">
        Usa <kbd class="bg-secondary-subtle text-dark border">Tab</kbd> /
        <kbd class="bg-secondary-subtle text-dark border">Shift+Tab</kbd> para subepígrafes (máx. 2 niveles)
      </span>
    </div>

    <!-- Barra de herramientas: Modo enriquecido estándar -->
    <div
      v-else-if="!disabled"
      class="bg-light border-bottom px-2 py-1 d-flex flex-wrap align-items-center gap-1"
    >
      <div class="btn-group btn-group-sm" role="group" aria-label="Formato de texto">
        <button
          type="button"
          :class="['btn', estadoFormato.negrita ? 'btn-secondary' : 'btn-outline-secondary']"
          title="Negrita (Ctrl+B)"
          @mousedown.prevent="ejecutarComando('bold')"
        >
          <i class="bi bi-type-bold"></i>
        </button>

        <button
          type="button"
          :class="['btn', estadoFormato.cursiva ? 'btn-secondary' : 'btn-outline-secondary']"
          title="Cursiva (Ctrl+I)"
          @mousedown.prevent="ejecutarComando('italic')"
        >
          <i class="bi bi-type-italic"></i>
        </button>

        <button
          type="button"
          :class="['btn', estadoFormato.subrayado ? 'btn-secondary' : 'btn-outline-secondary']"
          title="Subrayado (Ctrl+U)"
          @mousedown.prevent="ejecutarComando('underline')"
        >
          <i class="bi bi-type-underline"></i>
        </button>
      </div>

      <div class="btn-group btn-group-sm" role="group" aria-label="Listas">
        <button
          type="button"
          :class="['btn', estadoFormato.listaVinetas ? 'btn-secondary' : 'btn-outline-secondary']"
          title="Lista con viñetas"
          @mousedown.prevent="ejecutarComando('insertUnorderedList')"
        >
          <i class="bi bi-list-ul"></i>
        </button>

        <button
          type="button"
          :class="['btn', estadoFormato.listaNumerada ? 'btn-secondary' : 'btn-outline-secondary']"
          title="Lista numerada"
          @mousedown.prevent="ejecutarComando('insertOrderedList')"
        >
          <i class="bi bi-list-ol"></i>
        </button>
      </div>

      <button
        type="button"
        class="btn btn-outline-secondary btn-sm ms-auto"
        title="Quitar formato"
        @mousedown.prevent="ejecutarComando('removeFormat')"
      >
        <i class="bi bi-eraser"></i>
      </button>
    </div>

    <!-- Área editable -->
    <div
      ref="editorRef"
      class="rich-editor-area p-2 small"
      :style="{ minHeight }"
      :contenteditable="!disabled"
      :data-placeholder="placeholder"
      @focus="alEnfocar"
      @blur="alPerderFoco"
      @input="emitContenidoActual"
      @keydown="alTeclaPresionada"
      @keyup="actualizarEstadoBotones"
      @mouseup="actualizarEstadoBotones"
      @paste="alPegar"
    ></div>
  </div>
</template>

<style scoped>
.rich-editor-area {
  outline: none;
  overflow-y: auto;
  line-height: 1.5;
}

.rich-editor-area:empty::before {
  content: attr(data-placeholder);
  color: #6c757d;
  pointer-events: none;
}

.rich-editor-area :deep(p) {
  margin-bottom: 0.5rem;
}

.rich-editor-area :deep(p:last-child),
.rich-editor-area :deep(ul:last-child),
.rich-editor-area :deep(ol:last-child) {
  margin-bottom: 0;
}

.rich-editor-area :deep(ul),
.rich-editor-area :deep(ol) {
  padding-left: 1.4rem;
  margin-bottom: 0.5rem;
}

.rich-editor-area :deep(ul ul) {
  margin-top: 0.2rem;
  margin-bottom: 0.25rem;
}
</style>