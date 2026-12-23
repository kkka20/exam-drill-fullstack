const state = {
  token: ''
};

export function setCsrfToken(token) {
  state.token = token || '';
}

export function csrfToken() {
  return state.token;
}

/**
 * 统一的接口请求：后端固定返回 {ok:true,...} 或 {ok:false,msg}。
 */
export async function api(path, method = 'GET', data) {
  let response;
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': state.token
      },
      ...(data === undefined ? {} : { body: JSON.stringify(data) })
    });
  } catch {
    throw new Error('无法连接服务器，请检查后端是否正在运行。');
  }
  const result = await response.json().catch(() => ({ ok: false, msg: '服务器返回格式异常' }));
  if (response.status === 401 && path !== '/api/login') {
    location.assign('/login');
    throw new Error('登录已失效，请重新登录');
  }
  if (!response.ok || !result.ok) {
    throw new Error(result.msg || '操作失败');
  }
  return result;
}

/** 拼接查询字符串，自动忽略空值。 */
export function link(path, values) {
  const query = new URLSearchParams();
  Object.entries(values || {}).forEach(([key, value]) => {
    if (value !== '' && value !== null && value !== undefined) {
      query.set(key, value);
    }
  });
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}
