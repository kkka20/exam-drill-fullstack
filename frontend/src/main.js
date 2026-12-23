import { createApp } from 'vue';
import { createRouter, createWebHistory } from 'vue-router';
import App from './App.vue';
import { loadSession } from './session';
import './styles/base.css';
import './styles/app.css';
import './styles/study-theme.css';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', component: () => import('./views/HomeView.vue') },
    { path: '/login', component: () => import('./views/LoginView.vue') },
    { path: '/manage', component: () => import('./views/ManageView.vue') },
    { path: '/editor', component: () => import('./views/EditorView.vue') },
    { path: '/practice', component: () => import('./views/PracticeView.vue') },
    { path: '/records', component: () => import('./views/RecordsView.vue') },
    { path: '/:pathMatch(.*)*', redirect: '/' }
  ]
});

loadSession()
  .catch(() => {})
  .finally(() => {
    createApp(App).use(router).mount('#root');
  });
