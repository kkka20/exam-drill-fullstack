<script setup>
import { reactive, ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { api } from '../api';
import { loadSession, session } from '../session';

const router = useRouter();
const pane = ref('login');
const loginForm = reactive({ username: '', password: '' });
const registerForm = reactive({ username: '', password: '', confirm: '' });
const errors = reactive({ loginUser: '', loginPass: '', regUser: '', regPass: '', regPass2: '' });
const messages = reactive({ login: '', loginType: '', register: '', registerType: '' });
const busy = reactive({ login: false, register: false });

onMounted(() => {
  if (session.user) {
    router.replace('/');
  }
});

function clearFeedback() {
  Object.keys(errors).forEach((key) => { errors[key] = ''; });
  Object.assign(messages, { login: '', loginType: '', register: '', registerType: '' });
}

function switchPane(name) {
  pane.value = name;
  clearFeedback();
}

async function submitLogin() {
  errors.loginUser = '';
  errors.loginPass = '';
  messages.login = '';
  messages.loginType = '';
  if (!loginForm.username.trim()) errors.loginUser = '请输入用户名';
  if (!loginForm.password) errors.loginPass = '请输入密码';
  if (errors.loginUser || errors.loginPass) return;
  busy.login = true;
  try {
    await api('/api/login', 'POST', {
      username: loginForm.username.trim(),
      password: loginForm.password
    });
    await loadSession();
    messages.login = '登录成功，正在跳转...';
    messages.loginType = 'ok';
    await router.replace('/');
  } catch (failure) {
    messages.login = failure.message || '登录失败';
    messages.loginType = 'fail';
  } finally {
    busy.login = false;
  }
}

async function submitRegister() {
  errors.regUser = '';
  errors.regPass = '';
  errors.regPass2 = '';
  messages.register = '';
  messages.registerType = '';
  if (registerForm.username.trim().length < 3) errors.regUser = '用户名至少 3 个字符';
  if (registerForm.password.length < 6) errors.regPass = '密码至少 6 位';
  if (registerForm.password !== registerForm.confirm) errors.regPass2 = '两次密码不一致';
  if (errors.regUser || errors.regPass || errors.regPass2) return;
  busy.register = true;
  try {
    await api('/api/register', 'POST', {
      username: registerForm.username.trim(),
      password: registerForm.password
    });
    messages.register = '注册成功，请登录';
    messages.registerType = 'ok';
    loginForm.username = registerForm.username.trim();
    setTimeout(() => switchPane('login'), 800);
  } catch (failure) {
    messages.register = failure.message || '注册失败';
    messages.registerType = 'fail';
  } finally {
    busy.register = false;
  }
}
</script>

<template>
  <div class="auth-screen">
    <div class="auth-card">
      <div class="auth-logo">
        <img src="/assets/app-icon.svg" width="48" height="48" alt="">
        <h1>刷题宝典</h1>
        <p>数据库实训版 · 让每一次练习都有迹可循</p>
      </div>

      <div class="tabs">
        <button class="tab" :class="{ active: pane === 'login' }" type="button" @click="switchPane('login')">登录</button>
        <button class="tab" :class="{ active: pane === 'register' }" type="button" @click="switchPane('register')">注册</button>
      </div>

      <form v-show="pane === 'login'" autocomplete="off" @submit.prevent="submitLogin">
        <div class="form-group">
          <label for="login-user">用户名</label>
          <input id="login-user" v-model="loginForm.username" type="text" placeholder="请输入用户名"
                 maxlength="50" autocomplete="username">
          <span class="err">{{ errors.loginUser }}</span>
        </div>
        <div class="form-group">
          <label for="login-pass">密码</label>
          <input id="login-pass" v-model="loginForm.password" type="password" placeholder="请输入密码"
                 maxlength="128" autocomplete="current-password">
          <span class="err">{{ errors.loginPass }}</span>
        </div>
        <button type="submit" class="btn-submit" :disabled="busy.login">
          {{ busy.login ? '登录中...' : '登 录' }}
        </button>
        <div class="auth-msg" :class="messages.loginType">{{ messages.login }}</div>
      </form>

      <form v-show="pane === 'register'" autocomplete="off" @submit.prevent="submitRegister">
        <div class="form-group">
          <label for="reg-user">用户名</label>
          <input id="reg-user" v-model="registerForm.username" type="text" placeholder="3-50 个字符"
                 minlength="3" maxlength="50" autocomplete="username">
          <span class="err">{{ errors.regUser }}</span>
        </div>
        <div class="form-group">
          <label for="reg-pass">密码</label>
          <input id="reg-pass" v-model="registerForm.password" type="password" placeholder="至少 6 位"
                 minlength="6" maxlength="128" autocomplete="new-password">
          <span class="err">{{ errors.regPass }}</span>
        </div>
        <div class="form-group">
          <label for="reg-pass2">确认密码</label>
          <input id="reg-pass2" v-model="registerForm.confirm" type="password" placeholder="再次输入密码"
                 minlength="6" maxlength="128" autocomplete="new-password">
          <span class="err">{{ errors.regPass2 }}</span>
        </div>
        <button type="submit" class="btn-submit" :disabled="busy.register">
          {{ busy.register ? '注册中...' : '注 册' }}
        </button>
        <div class="auth-msg" :class="messages.registerType">{{ messages.register }}</div>
      </form>

      <div class="switch-hint">
        <span v-if="pane === 'login'">还没有账号？<a @click="switchPane('register')">立即注册</a></span>
        <span v-else>已有账号？<a @click="switchPane('login')">返回登录</a></span>
      </div>
      <p class="switch-hint">
        本机演示账号<br>
        管理员：admin / admin12345<br>
        学生：test / 123456
      </p>
    </div>
  </div>
</template>

<style scoped>
.auth-screen {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: linear-gradient(135deg, #f7f9f6 0%, #e8f3ee 100%);
}
.auth-card {
  background: #fff;
  border-radius: 18px;
  box-shadow: 0 12px 40px rgba(24, 118, 91, .15);
  width: 100%;
  max-width: 400px;
  padding: 36px 32px;
}
.auth-logo { text-align: center; margin-bottom: 22px; }
.auth-logo img { display: block; margin: 0 auto 10px; }
.auth-logo h1 { font-size: 22px; color: #18765b; margin: 0; }
.auth-logo p { color: #8a9a93; font-size: 13px; margin: 4px 0 0; }
.tabs { display: flex; margin-bottom: 20px; border-bottom: 2px solid #eef2f0; }
.tab {
  flex: 1; padding: 10px; background: none; border: none; font-size: 15px; color: #8a9a93;
  cursor: pointer; border-bottom: 2px solid transparent; margin-bottom: -2px; min-height: 0;
}
.tab.active { color: #18765b; border-bottom-color: #18765b; font-weight: 600; }
.form-group { margin-bottom: 16px; }
.form-group label { display: block; font-size: 13px; color: #4a5a53; margin-bottom: 6px; }
.form-group input {
  width: 100%; padding: 11px 13px; font-size: 14px; border: 1px solid #d6e0db;
  border-radius: 9px; outline: none; transition: border-color .2s;
}
.form-group input:focus { border-color: #18765b; }
.form-group .err { color: #d9534f; font-size: 12px; margin-top: 4px; min-height: 16px; display: block; }
.btn-submit {
  width: 100%; padding: 12px; background: #18765b; color: #fff; border: none; border-radius: 9px;
  font-size: 15px; cursor: pointer; margin-top: 6px; min-height: 0;
}
.btn-submit:hover:enabled { background: #135f49; }
.btn-submit:disabled { background: #a8c4ba; cursor: not-allowed; }
.auth-msg { text-align: center; font-size: 13px; margin-top: 12px; min-height: 18px; }
.auth-msg.ok { color: #2e9e6b; }
.auth-msg.fail { color: #d9534f; }
.switch-hint { text-align: center; font-size: 13px; color: #8a9a93; margin-top: 16px; }
.switch-hint a { color: #18765b; cursor: pointer; }
</style>
