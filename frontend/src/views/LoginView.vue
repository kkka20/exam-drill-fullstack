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
const sessionReady = ref(false);

onMounted(async () => {
  try {
    await loadSession();
    if (session.user) await router.replace('/');
  } catch (error) {
    messages.login = error.message;
    messages.loginType = 'fail';
  } finally {
    sessionReady.value = true;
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
  if (!sessionReady.value || busy.login) return;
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
  if (!sessionReady.value || busy.register) return;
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
    <section class="auth-story" aria-label="欢迎来到刷题宝典">
      <div class="story-brand"><img src="/assets/study-mark.svg" width="42" height="42" alt="">刷题宝典<span>YOUR STUDY CORNER</span></div>
      <div class="story-copy">
        <p class="story-eyebrow">A LITTLE EVERY DAY.</p>
        <h1>翻开新一页。<br>从这一题<span>开始。</span></h1>
        <p>把零散的知识收进书架，<br>让每一次认真，都留下自己的回响。</p>
      </div>
      <img class="story-art" src="/assets/study-corner.svg" width="560" height="400" alt="窗边的书桌，摆着书本和一杯热茶">
      <p class="story-bottom">属于你的片刻专注 <span>THE STUDY JOURNAL ／ 01</span></p>
    </section>
    <div class="auth-card">
      <div class="auth-logo">
        <div class="auth-kicker">WELCOME TO YOUR CORNER</div>
        <h2>{{ pane === 'login' ? '欢迎回来。' : '从这里，开始积累。' }}</h2>
        <p>{{ pane === 'login' ? '登录账号，接着上一次的收获。' : '创建账号，拥有自己的知识书架。' }}</p>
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
        <button type="submit" class="btn-submit" :disabled="busy.login || !sessionReady">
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
        <button type="submit" class="btn-submit" :disabled="busy.register || !sessionReady">
          {{ busy.register ? '注册中...' : '注 册' }}
        </button>
        <div class="auth-msg" :class="messages.registerType">{{ messages.register }}</div>
      </form>

      <div class="switch-hint">
        <span v-if="pane === 'login'">还没有账号？<button type="button" @click="switchPane('register')">立即注册 →</button></span>
        <span v-else>已有账号？<button type="button" @click="switchPane('login')">返回登录 →</button></span>
      </div>
      <details class="demo-accounts">
        <summary>查看本机演示账号</summary>
        <p>管理员：admin / admin12345<br>学生：test / 123456</p>
      </details>
    </div>
  </div>
</template>

<style scoped>
.auth-screen {
  min-height: 100vh;
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  align-items: center;
  background: var(--paper);
}
.auth-story {
  min-height: 100vh;
  padding: 38px clamp(32px, 5vw, 80px) 26px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  background: #eee6d8;
}
.story-brand { display: flex; align-items: center; gap: 12px; font: 600 21px var(--serif); letter-spacing: 2px; }
.story-brand span { margin-left: auto; color: #8b7e69; font: 8px monospace; letter-spacing: 1px; }
.story-copy { margin-top: 54px; }
.story-eyebrow { color: #a17c58; font: 10px monospace; letter-spacing: 2px; }
.story-copy h1 { margin: 20px 0; font: 600 clamp(30px, 3.3vw, 46px)/1.6 var(--serif); }
.story-copy h1 span { color: var(--brand); }
.story-copy > p:last-child { color: #827968; font-size: 12px; line-height: 2; }
.story-art { width: 100%; max-width: 470px; height: auto; margin: -24px 0 -6px auto; }
.story-bottom { display: flex; justify-content: space-between; gap: 12px; margin-top: auto; padding-top: 16px; border-top: 1px solid #d9cdbb; color: #8d7d66; font-size: 10px; }
.story-bottom span { font: 8px monospace; letter-spacing: 1px; }
.auth-kicker { color: #a17c58; font: 9px monospace; letter-spacing: 1.5px; }
.auth-logo h2 { margin: 15px 0 8px; font: 600 30px/1.6 var(--serif); color: var(--ink); }
.auth-logo p { color: var(--muted); font-size: 12px; }
.auth-logo { margin-bottom: 30px; }
.auth-card { width: min(100%, 440px); justify-self: center; padding: 40px; }
.auth-card .tabs { display: flex; margin-bottom: 28px; padding: 4px; border-radius: 7px; background: #eee8de; }
.tab {
  flex: 1; padding: 9px; background: transparent; border: none; border-radius: 5px;
  font-size: 13px; color: var(--muted); cursor: pointer; min-height: 40px;
}
.auth-card .tab.active { color: var(--brand); background: var(--paper); box-shadow: 0 1px 4px #51402a0a; font-weight: 600; }
.form-group { margin-bottom: 13px; }
.form-group label { display: block; font-size: 12px; color: var(--ink); margin-bottom: 8px; }
.form-group input {
  width: 100%; padding: 12px 14px; font-size: 13px; border: 1px solid var(--line);
  border-radius: 7px; background: var(--paper); transition: border-color .2s;
}
.form-group input:focus { border-color: var(--brand); }
.form-group .err { color: var(--bad); font-size: 11px; margin-top: 4px; min-height: 16px; display: block; }
.btn-submit {
  width: 100%; padding: 13px; background: var(--brand); color: #fffaf2; border: none; border-radius: 7px;
  font-size: 14px; cursor: pointer; margin-top: 6px; min-height: 46px;
}
.btn-submit:hover:enabled { background: var(--brand-d); }
.btn-submit:disabled { opacity: .55; cursor: not-allowed; }
.auth-msg { text-align: center; font-size: 13px; margin-top: 12px; min-height: 18px; }
.auth-msg.ok { color: var(--ok); }
.auth-msg.fail { color: var(--bad); }
.switch-hint { text-align: center; font-size: 12px; color: var(--muted); margin-top: 10px; }
.switch-hint button { padding: 4px; background: transparent; border: 0; color: var(--brand); font-size: inherit; cursor: pointer; }
.demo-accounts { margin-top: 30px; padding-top: 18px; border-top: 1px solid var(--line); color: var(--muted); font-size: 11px; }
.demo-accounts summary { cursor: pointer; }
.demo-accounts p { margin-top: 10px; line-height: 2; }
@media (min-width: 1600px) {
  .auth-story { padding-left: max(80px, calc((100vw - 1300px) / 2)); }
}
@media (max-width: 850px) {
  .auth-story { padding: 30px; }
  .story-brand span { display: none; }
  .story-copy h1 { font-size: 33px; }
  .story-bottom span { display: none; }
  .auth-card { padding: 32px; }
}
@media (max-width: 650px) {
  .auth-screen { grid-template-columns: minmax(0, 1fr); align-content: start; }
  .auth-story { min-height: auto; padding: 25px 28px; }
  .story-brand { font-size: 20px; }
  .story-brand span { display: block; font-size: 7px; }
  .story-copy { margin-top: 25px; }
  .story-copy h1 { margin: 10px 0 0; font-size: 28px; }
  .story-copy h1 br { display: none; }
  .story-eyebrow { font-size: 8px; }
  .story-copy > p:last-child, .story-art, .story-bottom { display: none; }
  .auth-card { max-width: 440px; padding: 32px 28px; }
  .auth-logo h2 { font-size: 26px; }
}
</style>
