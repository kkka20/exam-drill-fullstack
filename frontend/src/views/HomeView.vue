<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { api } from '../api';
import { notify } from '../toast';
import { session } from '../session';
import AppModal from '../components/AppModal.vue';
import ImportDialog from '../components/ImportDialog.vue';

const banks = ref([]);
const summary = ref({ attempts: 0, practiced: 0, accuracy: null, wrong: 0 });
const search = ref('');
const loading = ref(true);
const failure = ref('');
const showImport = ref(false);
const showBankForm = ref(false);
const formError = ref('');
const saving = ref(false);
const bankForm = reactive({ id: null, name: '', description: '', status: 'published', visibility: 'shared' });

const isAdmin = computed(() => session.user?.role === 'admin');
const editableBanks = computed(() => banks.value.filter(canManage));
const today = new Date().toLocaleDateString('zh-CN', {
  year: 'numeric', month: 'long', day: 'numeric', weekday: 'long'
});

function canManage(bank) {
  return bank.visibility === 'private' ? bank.created_by === session.user.id : isAdmin.value;
}

function badge(bank) {
  if (bank.visibility === 'private') {
    return `私有 · 仅自己可见${bank.status === 'draft' ? ' · 已暂停' : ''}`;
  }
  return bank.status === 'draft' ? '共享草稿 · 学生不可见' : '共享 · 已发布';
}

async function load() {
  failure.value = '';
  loading.value = true;
  try {
    const [result, statistics] = await Promise.all([
      api(`/api/banks?search=${encodeURIComponent(search.value.trim())}`),
      api('/api/stats')
    ]);
    banks.value = result.items;
    summary.value = statistics.summary;
  } catch (error) {
    failure.value = error.message;
  } finally {
    loading.value = false;
  }
}

onMounted(load);

function openCreate() {
  Object.assign(bankForm, {
    id: null,
    name: '',
    description: '',
    status: 'published',
    visibility: isAdmin.value ? 'shared' : 'private'
  });
  formError.value = '';
  showBankForm.value = true;
}

function openEdit(bank) {
  Object.assign(bankForm, {
    id: bank.id,
    name: bank.name,
    description: bank.description,
    status: bank.status,
    visibility: bank.visibility
  });
  formError.value = '';
  showBankForm.value = true;
}

async function saveBank() {
  formError.value = '';
  if (!bankForm.name.trim()) {
    formError.value = '题库名称不能为空';
    return;
  }
  saving.value = true;
  try {
    const payload = {
      name: bankForm.name.trim(),
      description: bankForm.description || '',
      status: bankForm.status,
      visibility: bankForm.visibility
    };
    await api(`/api/banks${bankForm.id ? `/${bankForm.id}` : ''}`, bankForm.id ? 'PUT' : 'POST', payload);
    showBankForm.value = false;
    await load();
    notify('题库已保存到数据库');
  } catch (error) {
    formError.value = error.message;
  } finally {
    saving.value = false;
  }
}

async function removeBank(bank) {
  if (!confirm(`删除「${bank.name}」？仅空题库可删除；有历史数据的题库请改为草稿。`)) return;
  try {
    await api(`/api/banks/${bank.id}`, 'DELETE');
    await load();
    notify('题库已删除');
  } catch (error) {
    notify(error.message);
  }
}

async function afterImport() {
  showImport.value = false;
  await load();
}
</script>

<template>
  <div v-if="failure" class="panel empty">
    <h2>暂时无法加载</h2>
    <p class="form-error">{{ failure }}</p>
    <div class="actions" style="justify-content:center;margin-top:20px">
      <button class="primary-btn" type="button" @click="load">重新加载</button>
    </div>
  </div>

  <template v-else>
    <section class="home-hero">
      <img class="scene" src="/assets/forest.svg" alt="">
      <div class="hero-copy">
        <div class="hero-date">{{ today }}</div>
        <h1>今天，<span>刷点题</span>吧！</h1>
        <p>
          {{ session.user?.username }}，欢迎回来。
          {{ isAdmin ? '管理优质题库，让学习有据可循。' : '每一次认真练习，都在靠近更好的自己。' }}
        </p>
        <div class="hero-actions">
          <router-link class="primary-btn" to="/practice?scope=wrong">复习我的错题 →</router-link>
          <router-link to="/records">查看学习记录</router-link>
        </div>
      </div>
    </section>

    <div class="stat-grid">
      <div class="stat"><span>累计作答</span><strong>{{ summary.attempts }}<small> 次</small></strong></div>
      <div class="stat"><span>已练习题目</span><strong>{{ summary.practiced }}<small> 道</small></strong></div>
      <div class="stat"><span>客观题正确率</span><strong>{{ summary.accuracy == null ? '—' : summary.accuracy + '%' }}</strong></div>
      <div class="stat">
        <span>{{ isAdmin ? '个人待复习错题' : '待复习错题' }}</span>
        <strong>{{ summary.wrong }}<small> 道</small></strong>
      </div>
    </div>

    <section>
      <div class="page-heading">
        <div>
          <h2>{{ isAdmin ? '题库管理' : '发现题库' }} <span class="badge">{{ banks.length }} 个题库</span></h2>
          <p>共享题库可共同练习；私有题库仅自己可见，学习进度独立保存。</p>
        </div>
        <div class="actions">
          <button class="mini-btn" type="button" @click="showImport = true">
            {{ isAdmin ? '导入题库' : '导入私有题库' }}
          </button>
          <button class="primary-btn" type="button" @click="openCreate">
            {{ isAdmin ? '＋ 新建共享题库' : '＋ 新建私有题库' }}
          </button>
        </div>
      </div>

      <form class="toolbar" @submit.prevent="load">
        <label class="grow">搜索题库
          <input v-model="search" maxlength="100" placeholder="输入题库名称…">
        </label>
        <button class="mini-btn" type="submit">搜索</button>
        <button class="mini-btn" type="button" @click="search = ''; load()">重置</button>
      </form>

      <div v-if="loading" class="panel empty">正在读取数据库，请稍候…</div>
      <div v-else class="lib-grid">
        <article v-for="bank in banks" :key="bank.id" class="panel bank-card">
          <div class="actions">
            <div class="cover">▤</div>
            <span class="badge" :class="{ draft: bank.status === 'draft' && bank.visibility === 'shared' }">
              {{ badge(bank) }}
            </span>
          </div>
          <div>
            <h3>{{ bank.name }}</h3>
            <p>{{ bank.description || '暂未填写题库说明' }}</p>
          </div>
          <div class="bank-meta">
            <span>{{ bank.question_count }} 道题 · 已练 {{ bank.practiced_count }} 道</span>
            <span>{{ bank.creator }}</span>
          </div>
          <div class="actions">
            <router-link v-if="bank.status === 'published'" class="primary-btn" :to="`/practice?bank_id=${bank.id}`">
              开始练习 →
            </router-link>
            <template v-if="canManage(bank)">
              <router-link class="mini-btn" :to="`/manage?bank_id=${bank.id}`">管理</router-link>
              <button class="text-btn" type="button" @click="openEdit(bank)">编辑</button>
              <button class="text-btn danger" type="button" @click="removeBank(bank)">删除</button>
            </template>
          </div>
        </article>
        <div v-if="!banks.length" class="panel empty">
          没有找到题库，可以换个关键词试试，或导入自己的私有题库。
        </div>
      </div>
    </section>

    <AppModal v-if="showBankForm" :title="bankForm.id ? '编辑题库' : (bankForm.visibility === 'private' ? '新建私有题库' : '新建共享题库')"
              @close="showBankForm = false">
      <form @submit.prevent="saveBank">
        <p class="notice">
          {{ bankForm.visibility === 'private'
            ? '私有题库仅当前账号可见，不会发布给其他学生或管理员。'
            : '共享题库发布后，所有学生均可练习。' }}
        </p>
        <div class="form-grid">
          <div class="field full">
            <label for="bank-name">题库名称 *</label>
            <input id="bank-name" v-model="bankForm.name" required maxlength="100"
                   placeholder="例如：数据库原理期末复习">
          </div>
          <div class="field full">
            <label for="bank-description">题库说明</label>
            <textarea id="bank-description" v-model="bankForm.description" maxlength="2000" rows="3"></textarea>
          </div>
          <div class="field full">
            <label for="bank-status">{{ bankForm.visibility === 'private' ? '练习状态' : '发布状态' }} *</label>
            <select id="bank-status" v-model="bankForm.status">
              <option value="published">{{ bankForm.visibility === 'private' ? '启用 · 仅自己可练习' : '已发布 · 学生可练习' }}</option>
              <option value="draft">{{ bankForm.visibility === 'private' ? '暂停练习 · 仍仅自己可见' : '草稿 · 仅管理员可见' }}</option>
            </select>
          </div>
        </div>
        <p class="form-error" role="alert">{{ formError }}</p>
        <div class="form-actions">
          <button type="button" class="ghost-btn" @click="showBankForm = false">取消</button>
          <button class="primary-btn" type="submit" :disabled="saving">保存题库</button>
        </div>
      </form>
    </AppModal>

    <ImportDialog v-if="showImport" :banks="editableBanks" :is-admin="isAdmin"
                  @close="showImport = false" @done="afterImport" />
  </template>
</template>
