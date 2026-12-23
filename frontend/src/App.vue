<script setup>
import { computed, provide, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api } from './api';
import { notify, toast } from './toast';
import { session, signOutLocal } from './session';

const route = useRoute();
const router = useRouter();
const beforeLogout = ref(null);
const loggingOut = ref(false);
provide('beforeLogout', beforeLogout);

const authLayout = computed(() => route.path === '/login');
const account = computed(() => (session.user
  ? `${session.user.role === 'admin' ? '管理员' : '学生'} · ${session.user.username}`
  : '连接中…'));
const manageLabel = computed(() => (session.user?.role === 'admin' ? '题目管理' : '我的题库'));
const active = computed(() => route.path);

function isActive(path) {
  if (path === '/manage') {
    return active.value === '/manage' || active.value === '/editor';
  }
  return active.value === path;
}

async function logout() {
  if (loggingOut.value) return;
  loggingOut.value = true;
  try {
    if (beforeLogout.value && !await beforeLogout.value()) return;
    await api('/api/logout', 'POST', {});
    signOutLocal();
    await router.replace('/login');
  } catch (failure) {
    notify(failure.message);
  } finally {
    loggingOut.value = false;
  }
}
</script>

<template>
  <router-view v-if="authLayout" />
  <template v-else>
    <header class="web-header">
      <router-link class="brand" to="/">
        <img src="/assets/study-mark.svg" width="40" height="40" alt="">
        <span>刷题宝典<small>YOUR STUDY CORNER</small></span>
      </router-link>
      <nav class="web-nav" aria-label="主导航">
        <router-link to="/" :class="{ active: isActive('/') }">题库首页</router-link>
        <router-link to="/manage" :class="{ active: isActive('/manage') }">{{ manageLabel }}</router-link>
        <router-link to="/records" :class="{ active: isActive('/records') }">学习记录</router-link>
      </nav>
      <div class="web-account">
        <span class="account-dot" aria-hidden="true"></span>
        <span>{{ account }}</span>
        <button class="mini-btn" type="button" :disabled="loggingOut" @click="logout">退出</button>
      </div>
    </header>

    <main id="app" aria-live="polite">
      <router-view />
    </main>

    <footer class="web-footer">
      <span class="footer-brand">刷题宝典 <i>／</i> 留一点时间，给认真学习的自己。</span>
      <span class="footer-note">A LITTLE EVERY DAY.</span>
    </footer>
    <div id="toast" role="status" aria-live="polite" :class="{ show: toast.visible }">{{ toast.message }}</div>
  </template>
</template>
