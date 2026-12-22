<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { api } from '../api';
import { labels, session } from '../session';
import AppModal from '../components/AppModal.vue';

const banks = ref([]);
const users = ref([]);
const items = ref([]);
const total = ref(0);
const page = ref(1);
const size = 10;
const summary = ref({ attempts: 0, practiced: 0, accuracy: null, wrong: 0 });
const byBank = ref([]);
const filters = reactive({ bank_id: '', user_id: '', result: '', start: '', end: '' });
const loading = ref(true);
const failure = ref('');
const detail = ref(null);

const isAdmin = computed(() => session.user?.role === 'admin');
const pages = computed(() => Math.max(1, Math.ceil(total.value / size)));

function query(includePage) {
  const params = new URLSearchParams();
  if (filters.bank_id) params.set('bank_id', filters.bank_id);
  if (filters.user_id) params.set('user_id', filters.user_id);
  if (filters.result) params.set('result', filters.result);
  if (filters.start) params.set('start', filters.start);
  if (filters.end) params.set('end', filters.end);
  if (includePage) {
    params.set('page', String(page.value));
    params.set('size', String(size));
  }
  return params.toString();
}

async function load() {
  failure.value = '';
  loading.value = true;
  try {
    const [records, statistics] = await Promise.all([
      api(`/api/records?${query(true)}`),
      api(`/api/stats?${query(false)}`)
    ]);
    items.value = records.items;
    total.value = records.total;
    page.value = records.page;
    summary.value = statistics.summary;
    byBank.value = statistics.by_bank;
  } catch (error) {
    failure.value = error.message;
  } finally {
    loading.value = false;
  }
}

function applyFilters() {
  page.value = 1;
  load();
}

function resetFilters() {
  Object.assign(filters, { bank_id: '', user_id: '', result: '', start: '', end: '' });
  page.value = 1;
  load();
}

function goPage(next) {
  page.value = next;
  load();
}

function resultText(value) {
  if (value === 1) return '正确';
  if (value === 0) return '错误';
  return '待自评';
}

function resultClass(value) {
  return value === 0 ? 'draft' : '';
}

function formatAnswer(value) {
  if (Array.isArray(value)) return value.join('、');
  return value == null ? '—' : String(value);
}

function percent(row) {
  return row.graded ? Math.round((Number(row.correct) / Number(row.graded)) * 100) : 0;
}

onMounted(async () => {
  try {
    const [bankList, userList] = await Promise.all([
      api('/api/banks'),
      isAdmin.value ? api('/api/users') : Promise.resolve({ items: [] })
    ]);
    banks.value = bankList.items;
    users.value = userList.items;
  } catch (error) {
    failure.value = error.message;
  }
  await load();
});
</script>

<template>
  <section>
    <div class="page-heading">
      <div>
        <div class="eyebrow">EXAM DRILL / RECORDS</div>
        <h2>学习记录</h2>
        <p>每次提交都会写入作答记录表；这里按题库、结果和日期统计正确率与错题。</p>
      </div>
    </div>

    <div class="stat-grid">
      <div class="stat"><span>累计作答</span><strong>{{ summary.attempts }}<small> 次</small></strong></div>
      <div class="stat"><span>已练习题目</span><strong>{{ summary.practiced }}<small> 道</small></strong></div>
      <div class="stat"><span>客观题正确率</span><strong>{{ summary.accuracy == null ? '—' : summary.accuracy + '%' }}</strong></div>
      <div class="stat"><span>待复习错题</span><strong>{{ summary.wrong }}<small> 道</small></strong></div>
    </div>

    <div v-if="byBank.length" class="panel" style="margin-bottom:22px">
      <h3>各题库正确率</h3>
      <div v-for="row in byBank" :key="row.id" class="chart-row">
        <span>{{ row.name }}</span>
        <div class="chart-track"><span :style="{ width: `${percent(row)}%` }"></span></div>
        <span>{{ percent(row) }}% · {{ row.attempts }} 次</span>
      </div>
    </div>

    <form class="toolbar panel" @submit.prevent="applyFilters">
      <label>题库
        <select v-model="filters.bank_id">
          <option value="">全部题库</option>
          <option v-for="bank in banks" :key="bank.id" :value="String(bank.id)">{{ bank.name }}</option>
        </select>
      </label>
      <label v-if="isAdmin">用户
        <select v-model="filters.user_id">
          <option value="">全部用户</option>
          <option v-for="user in users" :key="user.id" :value="String(user.id)">
            {{ user.username }}（{{ user.role === 'admin' ? '管理员' : '学生' }}）
          </option>
        </select>
      </label>
      <label>结果
        <select v-model="filters.result">
          <option value="">全部</option>
          <option value="correct">正确</option>
          <option value="wrong">错误</option>
          <option value="subjective">主观题</option>
        </select>
      </label>
      <label>开始日期
        <input v-model="filters.start" type="date">
      </label>
      <label>结束日期
        <input v-model="filters.end" type="date">
      </label>
      <button class="primary-btn" type="submit">查询</button>
      <button class="mini-btn" type="button" @click="resetFilters">重置</button>
    </form>

    <p v-if="failure" class="form-error">{{ failure }}</p>
    <div class="panel">
      <div v-if="loading" class="empty">正在统计…</div>
      <div v-else-if="!items.length" class="empty">还没有符合条件的作答记录，先去练习几题吧。</div>
      <div v-else class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>提交时间</th>
              <th v-if="isAdmin">用户</th>
              <th>题库</th>
              <th>题目</th>
              <th>结果</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in items" :key="row.id">
              <td>{{ row.submitted_at }}</td>
              <td v-if="isAdmin">{{ row.username }}</td>
              <td>{{ row.bank_name }}</td>
              <td class="stem">{{ row.question_snapshot?.question }}</td>
              <td><span class="badge" :class="resultClass(row.is_correct)">{{ resultText(row.is_correct) }}</span></td>
              <td><button class="text-btn" type="button" @click="detail = row">详情</button></td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-if="!loading && total" class="pagination">
        <span>共 {{ total }} 条 · 第 {{ page }} / {{ pages }} 页</span>
        <div class="actions">
          <button class="mini-btn" type="button" :disabled="page <= 1" @click="goPage(page - 1)">上一页</button>
          <button class="mini-btn" type="button" :disabled="page >= pages" @click="goPage(page + 1)">下一页</button>
        </div>
      </div>
    </div>

    <AppModal v-if="detail" title="作答详情" @close="detail = null">
      <div class="record-detail">
        <p><b>提交时间：</b>{{ detail.submitted_at }}</p>
        <p><b>题库：</b>{{ detail.bank_name }}</p>
        <p><b>题型：</b>{{ labels[detail.question_snapshot?.type] }}</p>
        <p><b>题目：</b>{{ detail.question_snapshot?.question }}</p>
        <p><b>你的作答：</b>{{ formatAnswer(detail.submitted_answer) }}</p>
        <p><b>标准答案：</b>{{ formatAnswer(detail.question_snapshot?.answer) }}</p>
        <p><b>结果：</b>{{ resultText(detail.is_correct) }}</p>
        <div v-if="detail.question_snapshot?.analysis">
          <h3>解析</h3>
          <p>{{ detail.question_snapshot.analysis }}</p>
        </div>
      </div>
      <div class="form-actions">
        <button class="mini-btn" type="button" @click="detail = null">关闭</button>
      </div>
    </AppModal>
  </section>
</template>
