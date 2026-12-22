import { reactive } from 'vue';
import { api, setCsrfToken } from './api';

export const session = reactive({
  user: null,
  ready: false
});

export const labels = {
  single: '单选题',
  multiple: '多选题',
  judge: '判断题',
  blank: '填空题',
  short: '简答题',
  essay: '大题'
};

/** 读取会话并刷新 CSRF 令牌；页面每次启动都先调用一次。 */
export async function loadSession() {
  const data = await api('/api/session');
  setCsrfToken(data.csrf_token);
  session.user = data.user;
  session.ready = true;
  return data.user;
}

export function signOutLocal() {
  session.user = null;
  setCsrfToken('');
}
