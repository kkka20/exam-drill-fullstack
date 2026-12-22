<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api } from '../api';
import { notify } from '../toast';
import { labels, session } from '../session';
import ImportDialog from '../components/ImportDialog.vue';

const route = useRoute();
const router = useRouter();
const banks = ref([]);
const items = ref([]);
const total = ref(0);
const page = ref(Number(route.query.page) || 1);
const size = 10;
const filters = reactive({
  bank_id: route.query.bank_id ? String(route.query.bank_id) : '',
  type: route.query.type ? String(route.query.type) : '',
  search: route.query.search ? String(route.query.search) : ''
});
const loading = ref(true);
const failure = ref('');
const showImport = ref(false);

const isAdmin = computed(() => session.user?.role === 'admin');
const pages = computed(() => Math.max(1, Math.ceil(total.value / size)));

async function loadBanks() {
  try {
    const result = await api('/api/banks?manage=1');
    banks.value = result.items;
  } catch (error) {
    failure.value = error.message;
  }
}

async function loadQuestions() {
  failure.value = '';
  loading.value = true;
  try {
    const query = new URLSearchParams({ manage: '1', page: String(page.value), size: String(size) });
    if (filters.bank_id) query.set('bank_id', filters.bank_id);
    if (filters.type) query.set('type', filters.type);
    if (filters.search.trim()) query.set('search', filters.search.trim());
    const result = await api(`/api/questions?${query}`);
    items.value = result.items;
    total.value = result.total;
    page.value = result.page;
    syncUrl();
  } catch (error) {
    failure.value = error.message;
  } finally {
    loading.value = false;
  }
}

function syncUrl() {
  const query = {};
  if (filters.bank_id) query.bank_id = filters.bank_id;
  if (filters.type) query.type = filters.type;
  if (filters.search.trim()) query.search = filters.search.trim();
  if (page.value > 1) query.page = String(page.value);
  router.replace({ path: '/manage', query });
}

function applyFilters() {
  page.value = 1;
  loadQuestions();
}

function resetFilters() {
  filters.bank_id = '';
  filters.type = '';
  filters.search = '';
  page.value = 1;
  loadQuestions();
}

function goPage(next) {
  page.value = next;
  loadQuestions();
}

async function removeQuestion(question) {
  if (!confirm('确认删除这道题？已有作答记录的题目建议改为停用。')) return;
  try {
    await api(`/api/questions/${question.id}`, 'DELETE');
    notify('题目已删除');
    await loadQuestions();
  } catch (error) {
    notify(error.message);
  }
}

async function afterImport(payload) {
  showImport.value = false;
  await loadBanks();
  if (payload?.bankId) {
    filters.bank_id = String(payload.bankId);
  }
  page.value = 1;
  await loadQuestions();
}

onMounted(async () => {
  await loadBanks();
  await loadQuestions();
});
</script>

<template>
  <section>
    <div class="page-heading">
      <div>
        <div class="eyebrow">EXAM DRILL / {{ isAdmin ? 'ADMIN' : 'MY BANKS' }}</div>
        <h2>{{ isAdmin ? '题目管理' : '我的题库' }}</h2>
        <p>在这里维护题目：新建、编辑、停用或删除；已有作答记录的题目请改为停用。</p>
      </div>
      <div class="actions">
        <button class="mini-btn" type="button" @click="showImport = true">批量导入</button>
        <router-link class="primary-btn" :to="`/editor${filters.bank_id ? `?bank_id=${filters.bank_id}` : ''}`">
          ＋ 新建题目
        </router-link>
      </div>
    </div>

    <form class="toolbar panel" @submit.prevent="applyFilters">
      <label>题库
        <select v-model="filters.bank_id">
          <option value="">全部题库</option>
          <option v-for="bank in banks" :key="bank.id" :value="String(bank.id)">{{ bank.name }}</option>
        </select>
      </label>
      <label>题型
        <select v-model="filters.type">
          <option value="">全部题型</option>
          <option v-for="(label, value) in labels" :key="value" :value="value">{{ label }}</option>
        </select>
      </label>
      <label class="grow">搜索题干
        <input v-model="filters.search" maxlength="100" placeholder="输入题干关键词…">
      </label>
      <button class="primary-btn" type="submit">筛选</button>
      <button class="mini-btn" type="button" @click="resetFilters">重置</button>
    </form>

    <p v-if="failure" class="form-error">{{ failure }}</p>
    <div class="panel">
      <div v-if="loading" class="empty">正在读取题目…</div>
      <div v-else-if="!items.length" class="empty">还没有题目，先新建或批量导入吧。</div>
      <div v-else class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>题目</th>
              <th>题型</th>
              <th>题库</th>
              <th>状态</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="question in items" :key="question.id">
              <td class="stem">{{ question.question }}</td>
              <td>{{ labels[question.type] }}</td>
              <td>{{ question.bank_name }}</td>
              <td>
                <span class="badge" :class="{ draft: question.status === 'disabled' }">
                  {{ question.status === 'active' ? '启用' : '停用' }}
                </span>
              </td>
              <td>
                <div class="actions">
                  <router-link class="mini-btn" :to="`/editor?id=${question.id}`">编辑</router-link>
                  <button class="text-btn danger" type="button" @click="removeQuestion(question)">删除</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-if="!loading && total" class="pagination">
        <span>共 {{ total }} 道 · 第 {{ page }} / {{ pages }} 页</span>
        <div class="actions">
          <button class="mini-btn" type="button" :disabled="page <= 1" @click="goPage(page - 1)">上一页</button>
          <button class="mini-btn" type="button" :disabled="page >= pages" @click="goPage(page + 1)">下一页</button>
        </div>
      </div>
    </div>

    <ImportDialog v-if="showImport" :banks="banks" :initial-bank-id="filters.bank_id" :is-admin="isAdmin"
                  @close="showImport = false" @done="afterImport" />
  </section>
</template>
