<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { esHtmlVacio, limpiarHtmlSeguro } from '../../utils/htmlSanitizer';

const props = withDefaults(
  defineProps<{
    modelValue: string;
    disabled?: boolean;
    placeholder?: string;
    minHeight?: string;
  }>(),
  {
    disabled: false,
    placeholder: 'Escribe aquí el contenido...',
    minHeight: '130px',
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

function sincronizarDomDesdeProp(valor: string): void {
  const el = editorRef.value;
  if (!el) return;

  const htmlEntrante = esHtmlVacio(valor) ? '' : limpiarHtmlSeguro(valor);
  const htmlActual = esHtmlVacio(el.innerHTML) ? '' : limpiarHtmlSeguro(el.innerHTML);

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

function emitirContenidoActual(): void {
  const el = editorRef.value;
  if (!el) return;

  if (esHtmlVacio(el.innerHTML)) {
    emit('update:modelValue', '');
    return;
  }

  emit('update:modelValue', limpiarHtmlSeguro(el.innerHTML));
}

function ejecutarComando(comando: string): void {
  if (props.disabled || !editorRef.value) return;

  editorRef.value.focus();
  try {
    document.execCommand('defaultParagraphSeparator', false, 'p');
  } catch {
    // Ignorado si el navegador no soporta la propiedad
  }
  document.execCommand(comando, false);
  actualizarEstadoBotones();
  emitContenidoActual();
}

function alEnfocar(): void {
  try {
    document.execCommand('defaultParagraphSeparator', false, 'p');
  } catch {
    // Ignorado si el navegador no soporta la propiedad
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

  const limpio = limpiarHtmlSeguro(el.innerHTML);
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
    <!-- Barra de herramientas -->
    <div
      v-if="!disabled"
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
</style>