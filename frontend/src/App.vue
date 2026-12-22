<script setup>
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api } from './api';
import { notify, toast } from './toast';
import { session, signOutLocal } from './session';

const route = useRoute();
const router = useRouter();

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
  try {
    await api('/api/logout', 'POST', {});
    signOutLocal();
    await router.replace('/login');
  } catch (failure) {
    notify(failure.message);
  }
}
</script>

<template>
  <router-view v-if="authLayout" />
  <template v-else>
    <header class="web-header">
      <a class="brand" href="/">
        <img src="/assets/app-icon.svg" width="38" height="38" alt="">
        <span>刷题宝典<small>数据库实训版</small></span>
      </a>
      <nav class="web-nav" aria-label="主导航">
        <a href="/" :class="{ active: isActive('/') }">题库首页</a>
        <a href="/manage" :class="{ active: isActive('/manage') }">{{ manageLabel }}</a>
        <a href="/records" :class="{ active: isActive('/records') }">学习记录</a>
      </nav>
      <div class="web-account">
        <span>{{ account }}</span>
        <button class="mini-btn" type="button" @click="logout">退出</button>
      </div>
    </header>

    <main id="app" aria-live="polite">
      <router-view />
    </main>

    <footer class="web-footer">
      刷题宝典 · Spring Boot / Vue / MySQL 实训应用
      <span>题库与学习记录存储于数据库</span>
    </footer>
    <div id="toast" role="status" aria-live="polite" :class="{ show: toast.visible }">{{ toast.message }}</div>
  </template>
</template>
