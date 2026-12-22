<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api } from '../api';
import { notify } from '../toast';
import { labels } from '../session';

const route = useRoute();
const router = useRouter();
const banks = ref([]);
const form = reactive({
  id: null,
  bank_id: '',
  type: 'single',
  question: '',
  analysis: '',
  status: 'active',
  version: null
});
const options = ref(['', '', '']);
const correctSingle = ref('');
const correctMultiple = ref([]);
const judgeAnswer = ref('正确');
const blankAnswers = ref(['']);
const shortAnswer = ref('');
const failure = ref('');
const busy = ref(false);
const loading = ref(true);

const choice = computed(() => form.type === 'single' || form.type === 'multiple');
const editing = computed(() => form.id !== null);

function label(index) {
  return String.fromCharCode(65 + index);
}

function addOption() {
  if (options.value.length >= 8) return;
  options.value.push('');
}

function removeOption(index) {
  if (options.value.length <= 2) return;
  const removed = label(index);
  options.value.splice(index, 1);
  if (correctSingle.value === removed) correctSingle.value = '';
  correctMultiple.value = correctMultiple.value
    .filter((item) => item !== removed)
    .map((item) => (item > removed ? String.fromCharCode(item.charCodeAt(0) - 1) : item));
}

function addBlank() {
  if (blankAnswers.value.length >= 30) return;
  blankAnswers.value.push('');
}

function removeBlank(index) {
  if (blankAnswers.value.length <= 1) return;
  blankAnswers.value.splice(index, 1);
}

function resetAnswers() {
  correctSingle.value = '';
  correctMultiple.value = [];
  judgeAnswer.value = '正确';
  if (form.type === 'blank') {
    blankAnswers.value = [''];
  } else {
    blankAnswers.value = [''];
    shortAnswer.value = '';
  }
}

watch(() => form.type, (value, previous) => {
  if (value === previous) return;
  if (value === 'single' || value === 'multiple') {
    if (options.value.length < 2) options.value = ['', '', ''];
  }
  resetAnswers();
});

async function loadBanks() {
  try {
    const result = await api('/api/banks?manage=1');
    banks.value = result.items;
    if (!form.bank_id && banks.value.length) {
      const preferred = route.query.bank_id ? String(route.query.bank_id) : '';
      form.bank_id = banks.value.some((bank) => String(bank.id) === preferred)
        ? preferred
        : String(banks.value[0].id);
    }
  } catch (error) {
    failure.value = error.message;
  }
}

async function loadQuestion() {
  const id = Number(route.query.id);
  if (!id) return;
  loading.value = true;
  try {
    const result = await api(`/api/questions/${id}?edit=1`);
    const item = result.item;
    form.id = item.id;
    form.bank_id = String(item.bank_id);
    form.type = item.type;
    form.question = item.question;
    form.analysis = item.analysis || '';
    form.status = item.status;
    form.version = item.version;
    if (item.type === 'single' || item.type === 'multiple') {
      options.value = item.options.length ? [...item.options] : ['', '', ''];
      if (item.type === 'single') correctSingle.value = item.answer || '';
      else correctMultiple.value = Array.isArray(item.answer) ? [...item.answer] : [];
    } else if (item.type === 'judge') {
      judgeAnswer.value = item.answer === '错误' ? '错误' : '正确';
    } else if (item.type === 'blank') {
      blankAnswers.value = Array.isArray(item.answer) ? [...item.answer] : [''];
    } else {
      shortAnswer.value = typeof item.answer === 'string' ? item.answer : '';
    }
  } catch (error) {
    failure.value = error.message;
  } finally {
    loading.value = false;
  }
}

async function save() {
  failure.value = '';
  if (!form.bank_id) {
    failure.value = '请选择题库';
    return;
  }
  if (!form.question.trim()) {
    failure.value = '题干不能为空';
    return;
  }
  let answer;
  if (choice.value) {
    if (options.value.length < 2 || options.value.length > 8) {
      failure.value = '选择题需要 2 至 8 个选项';
      return;
    }
    if (options.value.some((option) => !option.trim())) {
      failure.value = '每个选项都不能为空';
      return;
    }
    if (form.type === 'single') {
      if (!correctSingle.value) {
        failure.value = '请选择正确答案';
        return;
      }
      answer = correctSingle.value;
    } else {
      if (correctMultiple.value.length < 2) {
        failure.value = '多选题至少选择两个正确答案';
        return;
      }
      answer = [...correctMultiple.value];
    }
  } else if (form.type === 'judge') {
    answer = judgeAnswer.value;
  } else if (form.type === 'blank') {
    if (!blankAnswers.value.length || blankAnswers.value.some((item) => !item.trim())) {
      failure.value = '每个填空答案都不能为空';
      return;
    }
    answer = blankAnswers.value.map((item) => item.trim());
  } else {
    if (!shortAnswer.value.trim()) {
      failure.value = '请填写参考答案';
      return;
    }
    answer = shortAnswer.value.trim();
  }

  busy.value = true;
  try {
    const payload = {
      bank_id: Number(form.bank_id),
      type: form.type,
      question: form.question.trim(),
      options: choice.value ? options.value.map((option) => option.trim()) : [],
      answer,
      analysis: form.analysis.trim(),
      status: form.status
    };
    if (editing.value) {
      payload.version = form.version;
      await api(`/api/questions/${form.id}`, 'PUT', payload);
      notify('题目已更新');
    } else {
      await api('/api/questions', 'POST', payload);
      notify('题目已保存');
    }
    router.push(`/manage?bank_id=${form.bank_id}`);
  } catch (error) {
    failure.value = error.message;
  } finally {
    busy.value = false;
  }
}

onMounted(async () => {
  await loadBanks();
  await loadQuestion();
  loading.value = false;
});
</script>

<template>
  <section>
    <div class="page-heading">
      <div>
        <div class="eyebrow">EXAM DRILL / EDITOR</div>
        <h2>{{ editing ? '编辑题目' : '新建题目' }}</h2>
        <p>支持单选、多选、判断、填空、简答和大题；题干与答案都会写入 MySQL。</p>
      </div>
      <div class="actions">
        <router-link class="mini-btn" to="/manage">返回管理</router-link>
      </div>
    </div>

    <div v-if="!banks.length && !loading" class="panel empty">
      还没有可管理的题库，请先到
      <router-link to="/">首页</router-link>
      新建题库。
    </div>

    <form v-else class="panel" @submit.prevent="save">
      <div class="form-grid">
        <div class="field">
          <label for="editor-bank">所属题库 *</label>
          <select id="editor-bank" v-model="form.bank_id" :disabled="editing" required>
            <option value="">请选择题库</option>
            <option v-for="bank in banks" :key="bank.id" :value="String(bank.id)">{{ bank.name }}</option>
          </select>
          <small v-if="editing">编辑时不可改变所属题库。</small>
        </div>
        <div class="field">
          <label for="editor-type">题型 *</label>
          <select id="editor-type" v-model="form.type" required>
            <option v-for="(text, value) in labels" :key="value" :value="value">{{ text }}</option>
          </select>
        </div>
        <div class="field full">
          <label for="editor-question">题干 *</label>
          <textarea id="editor-question" v-model="form.question" rows="4" maxlength="10000"
                    placeholder="请输入题干，可换行" required></textarea>
        </div>

        <div v-if="choice" class="field full">
          <label>选项与正确答案 *</label>
          <div v-for="(option, index) in options" :key="index" class="option-row">
            <label class="option-correct">
              <input v-if="form.type === 'single'" v-model="correctSingle" type="radio" :value="label(index)">
              <input v-else v-model="correctMultiple" type="checkbox" :value="label(index)">
              <b>{{ label(index) }}</b>
            </label>
            <input v-model="options[index]" maxlength="2000" :placeholder="`选项 ${label(index)} 内容`" required>
            <button class="text-btn danger" type="button" @click="removeOption(index)">移除</button>
          </div>
          <div class="actions">
            <button class="mini-btn" type="button" :disabled="options.length >= 8" @click="addOption">＋ 添加选项</button>
            <small>勾选或选中正确选项；多选题至少两个答案。</small>
          </div>
        </div>

        <div v-else-if="form.type === 'judge'" class="field full">
          <label for="editor-judge">正确答案 *</label>
          <select id="editor-judge" v-model="judgeAnswer">
            <option value="正确">正确</option>
            <option value="错误">错误</option>
          </select>
        </div>

        <div v-else-if="form.type === 'blank'" class="field full">
          <label>填空答案 *</label>
          <div v-for="(item, index) in blankAnswers" :key="index" class="option-row">
            <b>第 {{ index + 1 }} 空</b>
            <input v-model="blankAnswers[index]" maxlength="2000" placeholder="填写标准答案" required>
            <button class="text-btn danger" type="button" @click="removeBlank(index)">移除</button>
          </div>
          <div class="actions">
            <button class="mini-btn" type="button" :disabled="blankAnswers.length >= 30" @click="addBlank">＋ 添加填空</button>
            <small>判分时忽略空格和大小写。</small>
          </div>
        </div>

        <div v-else class="field full">
          <label for="editor-answer">参考答案 *</label>
          <textarea id="editor-answer" v-model="shortAnswer" rows="5" maxlength="10000"
                    placeholder="主观题提交后由学生对照参考答案自评" required></textarea>
        </div>

        <div class="field">
          <label for="editor-status">状态</label>
          <select id="editor-status" v-model="form.status">
            <option value="active">启用 · 学生可练习</option>
            <option value="disabled">停用 · 保留历史记录</option>
          </select>
        </div>
        <div class="field full">
          <label for="editor-analysis">解析</label>
          <textarea id="editor-analysis" v-model="form.analysis" rows="3" maxlength="10000"
                    placeholder="可选，提交后展示给学生"></textarea>
        </div>
      </div>

      <p class="form-error" role="alert">{{ failure }}</p>
      <div class="form-actions">
        <router-link class="ghost-btn" to="/manage">取消</router-link>
        <button class="primary-btn" type="submit" :disabled="busy">{{ busy ? '正在保存…' : '保存题目' }}</button>
      </div>
    </form>
  </section>
</template>

<style scoped>
.option-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}
.option-row > input[type=text],
.option-row > input:not([type]) {
  flex: 1;
  min-width: 0;
}
.option-correct {
  display: flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
  cursor: pointer;
}
.option-correct b { font-weight: 600; }
</style>
