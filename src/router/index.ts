import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '../stores/auth';
import MainLayout from '../layouts/MainLayout.vue';
import LoginView from '../views/LoginView.vue';
import ProgramacionEditorView from '../views/ProgramacionEditorView.vue';
import ProgramacionesListView from '../views/ProgramacionesListView.vue';
import UsuariosView from '../views/UsuariosView.vue';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: LoginView,
      meta: { publica: true },
    },
    {
      path: '/',
      component: MainLayout,
      children: [
        {
          path: '',
          redirect: '/programaciones',
        },
        {
          path: 'programaciones',
          name: 'programaciones',
          component: ProgramacionesListView,
        },
        {
          path: 'programaciones/:id',
          name: 'programacion-editor',
          component: ProgramacionEditorView,
        },
        {
          path: 'usuarios',
          name: 'usuarios',
          component: UsuariosView,
          meta: { requiresAdmin: true },
        },
      ],
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/programaciones',
    },
  ],
});

router.beforeEach(async (to) => {
  const authStore = useAuthStore();

  if (!authStore.inicializado) {
    await authStore.inicializarSesion();
  }

  if (!to.meta.publica && !authStore.estaAutenticado) {
    return {
      name: 'login',
      query: { redirect: to.fullPath },
    };
  }

  if (to.name === 'login' && authStore.estaAutenticado) {
    return { name: 'programaciones' };
  }

  if (to.meta.requiresAdmin && !authStore.esAdmin) {
    return { name: 'programaciones' };
  }
});

export default router;