<script setup>
import { computed, inject, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router';
import { api } from '../api';
import { notify } from '../toast';
import { labels } from '../session';

const route = useRoute();
const router = useRouter();
const beforeLogout = inject('beforeLogout', null);
const banks = ref([]);
const items = ref([]);
const current = ref(null);
const index = ref(0);
const failure = ref('');
const loadingList = ref(false);
const loadingQuestion = ref(false);
const transitioning = ref(false);
const stateSaving = ref(false);
const submitting = ref(false);
const draftStatus = ref('');
const result = ref(null);
const bookmarked = ref(false);
const mastered = ref(false);
const wrong = ref(false);
const settings = reactive({
  bank_id: route.query.bank_id ? String(route.query.bank_id) : '',
  scope: route.query.scope ? String(route.query.scope) : 'all',
  type: route.query.type ? String(route.query.type) : '',
  order: route.query.order === 'random' ? 'random' : 'id'
});
const answers = reactive({ single: '', multiple: [], judge: '', blanks: [''], text: '' });
const answered = reactive(new Map());
let draftTimer;
let hydrating = false;
let draftRevision = 0;
let pendingDraft = null;
let draftQueue = Promise.resolve(true);
let draftWrites = 0;
const submissionRequests = new Map();
const busy = computed(() => loadingList.value || loadingQuestion.value || transitioning.value
  || stateSaving.value || submitting.value);

const multiple = computed(() => current.value?.type === 'multiple');
const choice = computed(() => current.value?.type === 'single' || current.value?.type === 'multiple');
const subjective = computed(() => current.value?.type === 'short' || current.value?.type === 'essay');
const progress = computed(() => (items.value.length ? ((index.value + 1) / items.value.length) * 100 : 0));

const displayOptions = computed(() => {
  const item = current.value;
  if (!item) return [];
  if (item.type === 'judge') {
    return [{ key: '正确', text: '正确' }, { key: '错误', text: '错误' }];
  }
  return item.options.map((text, position) => ({
    key: String.fromCharCode(65 + position),
    text
  }));
});

const singleValue = computed({
  get: () => (current.value?.type === 'judge' ? answers.judge : answers.single),
  set: (value) => {
    if (current.value?.type === 'judge') answers.judge = value;
    else answers.single = value;
  }
});

const correctLabels = computed(() => {
  if (!result.value) return [];
  const answer = result.value.answer;
  if (Array.isArray(answer)) return answer;
  if (typeof answer === 'string') return [answer];
  return [];
});

const submittedLabels = computed(() => {
  const answer = result.value?.submitted_answer;
  if (Array.isArray(answer)) return answer;
  if (typeof answer === 'string') return [answer];
  return [];
});

const verdict = computed(() => {
  if (!result.value) return '';
  if (result.value.correct === null) return '主观题：请对照参考答案自评';
  return result.value.correct ? '回答正确' : '回答错误，已加入错题本';
});

function optionClass(key) {
  if (!result.value) return {};
  return {
    'is-correct': correctLabels.value.includes(key),
    'is-incorrect': submittedLabels.value.includes(key) && !correctLabels.value.includes(key)
  };
}

function formatAnswer(value) {
  if (Array.isArray(value)) return value.join('、');
  return value == null ? '' : String(value);
}

function newRequestId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = (Math.random() * 16) | 0;
    const value = character === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

function resetAnswers(item) {
  answers.single = '';
  answers.multiple = [];
  answers.judge = '';
  answers.text = '';
  answers.blanks = Array.from({ length: item?.type === 'blank' ? item.blank_count || 1 : 1 }, () => '');
}

function applySaved(answer) {
  const type = current.value?.type;
  if (type === 'multiple' || type === 'blank') {
    if (Array.isArray(answer)) {
      const values = answer.map(String);
      if (type === 'blank') {
        answers.blanks = values.length ? values : [''];
      } else {
        answers.multiple = values;
      }
    }
  } else if (type === 'single') {
    answers.single = typeof answer === 'string' ? answer : '';
  } else if (type === 'judge') {
    answers.judge = answer === '错误' ? '错误' : (answer === '正确' ? '正确' : '');
  } else {
    answers.text = typeof answer === 'string' ? answer : '';
  }
}

function currentAnswer() {
  const item = current.value;
  if (!item) return null;
  if (item.type === 'single') return answers.single || null;
  if (item.type === 'multiple') return answers.multiple.length ? [...answers.multiple] : null;
  if (item.type === 'judge') return answers.judge || null;
  if (item.type === 'blank') {
    return answers.blanks.some((value) => !value.trim())
      ? null
      : answers.blanks.map((value) => value.trim());
  }
  return answers.text.trim() || null;
}

async function loadBanks() {
  try {
    const result = await api('/api/banks');
    banks.value = result.items.filter((bank) => bank.status === 'published');
  } catch (error) {
    failure.value = error.message;
  }
}

async function loadList() {
  if (loadingList.value || submitting.value || stateSaving.value || loadingQuestion.value) return;
  loadingList.value = true;
  if (!await flushDraft()) {
    loadingList.value = false;
    return;
  }
  failure.value = '';
  try {
    const query = new URLSearchParams({ practice: '1', size: '100' });
    if (settings.bank_id) query.set('bank_id', settings.bank_id);
    if (settings.scope && settings.scope !== 'all') query.set('scope', settings.scope);
    if (settings.type) query.set('type', settings.type);
    let page = 1;
    let data = await api(`/api/questions?${query}`);
    const collected = [...data.items];
    while (page * data.size < data.total) {
      page++;
      query.set('page', String(page));
      data = await api(`/api/questions?${query}`);
      if (data.page !== page) break;
      collected.push(...data.items);
    }
    let list = [...new Map(collected.map((item) => [item.id, item])).values()];
    if (settings.order === 'random') {
      for (let position = list.length - 1; position > 0; position--) {
        const other = Math.floor(Math.random() * (position + 1));
        [list[position], list[other]] = [list[other], list[position]];
      }
    }
    items.value = list;
    index.value = 0;
    answered.clear();
    submissionRequests.clear();
    await loadCurrent();
  } catch (error) {
    failure.value = error.message;
    items.value = [];
    current.value = null;
  } finally {
    loadingList.value = false;
  }
}

async function loadCurrent() {
  current.value = null;
  result.value = null;
  draftStatus.value = '';
  if (!items.value.length) {
    return;
  }
  loadingQuestion.value = true;
  hydrating = true;
  try {
    const data = await api(`/api/questions/${items.value[index.value].id}`);
    const item = data.item;
    current.value = item;
    const state = item.state || {};
    bookmarked.value = !!state.is_bookmarked;
    mastered.value = !!state.is_mastered;
    wrong.value = !!state.is_wrong;
    resetAnswers(item);
    const cached = answered.get(item.id);
    if (cached) {
      applySaved(cached.submitted_answer);
      result.value = cached;
      return;
    }
    result.value = null;
    const draft = state.draft;
    let saved = null;
    let version = null;
    if (draft && typeof draft === 'object' && !Array.isArray(draft)) {
      if ('answer' in draft) {
        saved = draft.answer;
        version = draft.version ?? null;
      }
    } else if (draft != null) {
      saved = draft;
    }
    if (saved != null && (version == null || version === item.version)) {
      applySaved(saved);
      draftStatus.value = '已恢复数据库草稿';
    } else if (saved != null) {
      draftStatus.value = '题目已更新，旧版草稿未恢复';
    }
  } catch (error) {
    failure.value = error.message;
    current.value = null;
  } finally {
    hydrating = false;
    loadingQuestion.value = false;
  }
}

async function go(next) {
  if (busy.value || next === index.value || next < 0 || next >= items.value.length) return;
  transitioning.value = true;
  try {
    if (!await flushDraft()) return;
    index.value = next;
    await loadCurrent();
  } finally {
    transitioning.value = false;
  }
}

function saveDraft() {
  clearTimeout(draftTimer);
  const snapshot = pendingDraft;
  if (!snapshot) return draftQueue;
  pendingDraft = null;
  draftWrites++;
  draftQueue = draftQueue.then(async () => {
    if (snapshot.revision === draftRevision) draftStatus.value = '正在保存草稿…';
    try {
      await api(`/api/questions/${snapshot.id}/state`, 'PATCH', { draft: snapshot.draft });
      if (snapshot.revision === draftRevision) draftStatus.value = '已保存到数据库';
      return true;
    } catch (error) {
      if (snapshot.revision === draftRevision) {
        pendingDraft = snapshot;
        draftStatus.value = `草稿保存失败：${error.message}`;
      }
      return false;
    } finally {
      draftWrites--;
    }
  });
  return draftQueue;
}

async function flushDraft() {
  const saved = await saveDraft();
  if (!saved) notify('草稿尚未保存，请重试保存后再切换或提交');
  return saved;
}

async function discardDraft() {
  if (busy.value || !confirm('放弃尚未保存的更改，并恢复数据库中的题目与草稿？')) return;
  transitioning.value = true;
  try {
    clearTimeout(draftTimer);
    await draftQueue;
    pendingDraft = null;
    draftRevision++;
    draftQueue = Promise.resolve(true);
    await loadCurrent();
  } finally {
    transitioning.value = false;
  }
}

watch(answers, () => {
  if (hydrating || !current.value || result.value || submitting.value) return;
  const type = current.value.type;
  const answer = type === 'blank' ? [...answers.blanks]
    : type === 'multiple' ? [...answers.multiple]
      : type === 'single' ? answers.single : type === 'judge' ? answers.judge : answers.text;
  const empty = Array.isArray(answer) ? answer.every((value) => !value.trim()) : !answer.trim();
  pendingDraft = {
    id: current.value.id,
    revision: ++draftRevision,
    draft: empty ? null : { version: current.value.version, answer }
  };
  draftStatus.value = '草稿待保存…';
  clearTimeout(draftTimer);
  draftTimer = setTimeout(saveDraft, 700);
}, { deep: true, flush: 'sync' });

watch(() => answers.judge, (value) => {
  if (!hydrating && value && current.value?.type === 'judge' && !busy.value && !result.value) submit();
}, { flush: 'sync' });

async function submit() {
  const item = current.value;
  if (!item || result.value || busy.value) return;
  const answer = currentAnswer();
  if (answer == null) {
    notify(item.type === 'blank' ? '请填写全部空格' : '请先作答');
    return;
  }
  submitting.value = true;
  try {
    if (!await flushDraft()) return;
    const signature = JSON.stringify([item.id, item.version, answer]);
    if (!submissionRequests.has(signature)) submissionRequests.set(signature, newRequestId());
    const saved = await api(`/api/questions/${item.id}/answers`, 'POST', {
      request_id: submissionRequests.get(signature),
      version: item.version,
      answer
    });
    answered.set(item.id, saved);
    result.value = saved;
    submissionRequests.delete(signature);
    draftStatus.value = '';
    if (saved.correct !== null) {
      wrong.value = saved.correct === 0;
      mastered.value = false;
    }
    notify(saved.correct === null ? '已提交，主观题请对照参考答案自评'
      : (saved.correct ? '回答正确' : '回答错误，已加入错题本'));
  } catch (error) {
    notify(error.message);
  } finally {
    submitting.value = false;
  }
}

async function toggleBookmark() {
  const item = current.value;
  if (!item || busy.value) return;
  stateSaving.value = true;
  try {
    await api(`/api/questions/${item.id}/state`, 'PATCH', { is_bookmarked: !bookmarked.value });
    bookmarked.value = !bookmarked.value;
    notify(bookmarked.value ? '已标记' : '已取消标记');
  } catch (error) {
    notify(error.message);
  } finally {
    stateSaving.value = false;
  }
}

async function markMastered(value) {
  const item = current.value;
  if (!item || busy.value) return;
  stateSaving.value = true;
  const payload = { is_mastered: value };
  if (subjective.value) payload.is_wrong = !value;
  try {
    await api(`/api/questions/${item.id}/state`, 'PATCH', payload);
    mastered.value = value;
    if (subjective.value) wrong.value = !value;
    notify(value ? '已标记为掌握' : '已取消掌握');
  } catch (error) {
    notify(error.message);
  } finally {
    stateSaving.value = false;
  }
}

async function applySettings() {
  if (busy.value) return;
  transitioning.value = true;
  try {
    if (!await flushDraft()) return;
    const query = {};
    if (settings.bank_id) query.bank_id = settings.bank_id;
    if (settings.scope !== 'all') query.scope = settings.scope;
    if (settings.type) query.type = settings.type;
    if (settings.order === 'random') query.order = 'random';
    await router.replace({ path: '/practice', query });
    await loadList();
  } finally {
    transitioning.value = false;
  }
}

function warnUnsaved(event) {
  if (!pendingDraft && !draftWrites && !submitting.value && !stateSaving.value) return;
  event.preventDefault();
  event.returnValue = '';
}

async function canLeavePractice() {
  if (submitting.value || stateSaving.value) {
    notify('正在保存，请稍候');
    return false;
  }
  return flushDraft();
}

onBeforeRouteLeave(canLeavePractice);

onBeforeUnmount(() => {
  clearTimeout(draftTimer);
  window.removeEventListener('beforeunload', warnUnsaved);
  if (beforeLogout?.value === canLeavePractice) beforeLogout.value = null;
});

onMounted(async () => {
  window.addEventListener('beforeunload', warnUnsaved);
  if (beforeLogout) beforeLogout.value = canLeavePractice;
  await loadBanks();
  await loadList();
});
</script>

<template>
  <div class="practice-layout">
    <aside class="practice-side panel">
      <strong>练习设置</strong>
      <form @submit.prevent="applySettings">
        <div class="field">
          <label for="practice-bank">题库</label>
          <select id="practice-bank" v-model="settings.bank_id" :disabled="busy">
            <option value="">全部可见题库</option>
            <option v-for="bank in banks" :key="bank.id" :value="String(bank.id)">{{ bank.name }}</option>
          </select>
        </div>
        <div class="field">
          <label for="practice-scope">范围</label>
          <select id="practice-scope" v-model="settings.scope" :disabled="busy">
            <option value="all">全部题目</option>
            <option value="wrong">错题本</option>
            <option value="bookmarked">已标记</option>
            <option value="unanswered">未作答</option>
          </select>
        </div>
        <div class="field">
          <label for="practice-type">题型</label>
          <select id="practice-type" v-model="settings.type" :disabled="busy">
            <option value="">全部题型</option>
            <option v-for="(text, value) in labels" :key="value" :value="value">{{ text }}</option>
          </select>
        </div>
        <div class="field">
          <label for="practice-order">顺序</label>
          <select id="practice-order" v-model="settings.order" :disabled="busy">
            <option value="id">按题号顺序</option>
            <option value="random">随机练习</option>
          </select>
        </div>
        <button class="primary-btn practice-load" type="submit" :disabled="busy">载入题目</button>
      </form>

      <div class="mini-progress"><i :style="{ width: `${progress}%` }"></i></div>
      <p class="subtle">
        {{ items.length ? `第 ${index + 1} / ${items.length} 题` : '当前范围暂无题目' }}
      </p>
      <div class="card-grid">
        <button v-for="(item, position) in items" :key="item.id" type="button"
                :class="{ current: position === index }" :disabled="busy" @click="go(position)">
          {{ position + 1 }}
        </button>
      </div>
    </aside>

    <div id="practice-body">
      <div v-if="failure" class="panel empty">
        <h2>加载失败</h2>
        <p class="form-error">{{ failure }}</p>
        <button class="primary-btn" type="button" style="margin-top:16px" @click="loadList">重试</button>
      </div>
      <div v-else-if="loadingList || loadingQuestion" class="panel empty">正在读取题目…</div>
      <div v-else-if="!current" class="panel empty">
        这个范围里还没有题目。可以换个题库，或先去首页导入题库、复习错题。
      </div>
      <article v-else class="panel question-card">
        <div class="actions">
          <span class="badge">{{ labels[current.type] }}</span>
          <span class="badge">{{ current.bank_name }}</span>
          <span v-if="wrong" class="badge draft">错题</span>
        </div>
        <h2 class="question-title">{{ current.question }}</h2>

        <div v-if="choice || current.type === 'judge'">
          <label v-for="option in displayOptions" :key="option.key" class="answer-option"
                 :class="optionClass(option.key)">
            <input v-if="multiple" v-model="answers.multiple" type="checkbox" :value="option.key"
                   :disabled="!!result || busy">
            <input v-else v-model="singleValue" type="radio" :value="option.key" :disabled="!!result || busy">
            <span>
              <b v-if="current.type !== 'judge'">{{ option.key }}.</b>
              {{ option.text }}
            </span>
            <span v-if="result && correctLabels.includes(option.key)" class="answer-verdict">正确答案</span>
          </label>
        </div>

        <div v-else-if="current.type === 'blank'" class="blank-fields">
          <label v-for="(value, position) in answers.blanks" :key="position" class="field">
            <span>第 {{ position + 1 }} 空</span>
            <input v-model="answers.blanks[position]" maxlength="2000" :disabled="!!result || busy"
                   placeholder="填写答案">
          </label>
        </div>

        <div v-else class="field">
          <label for="practice-text">你的作答</label>
          <textarea id="practice-text" v-model="answers.text" rows="6" maxlength="10000"
                    :disabled="!!result || busy" placeholder="主观题请写完后提交，再对照参考答案自评"></textarea>
        </div>

        <div v-if="!result" class="actions status-line" role="status" aria-live="polite">
          <span>{{ draftStatus }}</span>
          <button v-if="draftStatus.startsWith('草稿保存失败')" class="text-btn" type="button"
                  :disabled="busy" @click="saveDraft">重试保存</button>
          <button v-if="draftStatus.startsWith('草稿保存失败')" class="text-btn" type="button"
                  :disabled="busy" @click="discardDraft">放弃未保存更改</button>
        </div>

        <div v-if="result" id="answer-result" class="result"
             :class="{ wrong: result.correct === 0, subjective: result.correct === null }">
          <strong>{{ verdict }}</strong>
          <p v-if="result.answer != null"><b>标准答案：</b>{{ formatAnswer(result.answer) }}</p>
          <p v-if="result.analysis"><b>解析：</b>{{ result.analysis }}</p>
          <p v-if="result.submitted_answer != null"><b>你的作答：</b>{{ formatAnswer(result.submitted_answer) }}</p>
          <div v-if="subjective" class="actions" style="margin-top:14px">
            <button class="mini-btn" type="button" :disabled="busy" @click="markMastered(true)">我已掌握</button>
            <button class="mini-btn" type="button" :disabled="busy" @click="markMastered(false)">仍需复习</button>
          </div>
        </div>

        <div class="practice-bottom">
          <div class="actions">
            <button class="mini-btn" type="button" :disabled="busy || index <= 0" @click="go(index - 1)">← 上一题</button>
            <button class="mini-btn" type="button" :disabled="busy || index >= items.length - 1" @click="go(index + 1)">
              下一题 →
            </button>
          </div>
          <div class="actions">
            <button class="mini-btn" type="button" :disabled="busy" @click="toggleBookmark">
              {{ bookmarked ? '取消标记' : '标记本题' }}
            </button>
            <button class="mini-btn" type="button" :disabled="busy" @click="markMastered(!mastered)">
              {{ mastered ? '取消掌握' : '标记已掌握' }}
            </button>
            <button v-if="!result" class="primary-btn" type="button" :disabled="busy" @click="submit">
              {{ submitting ? '提交中…' : '提交答案' }}
            </button>
          </div>
        </div>
      </article>
    </div>
  </div>
</template>

<style scoped>
.card-grid {
  max-height: 260px;
  overflow-y: auto;
}

@media (max-width: 650px) {
  .card-grid {
    max-height: 90px;
  }
}
</style>
