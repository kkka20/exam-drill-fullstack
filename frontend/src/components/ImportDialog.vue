<script setup>
import { computed, ref } from 'vue';
import { api } from '../api';
import { notify } from '../toast';
import { labels } from '../session';
import AppModal from './AppModal.vue';

const props = defineProps({
  banks: { type: Array, default: () => [] },
  initialBankId: { type: [String, Number], default: null },
  isAdmin: { type: Boolean, default: false }
});
const emit = defineEmits(['close', 'done']);

const guide = window.QuizImportGuide || { prompt: '', examplesText: '' };
const target = ref('new');
const name = ref('');
const text = ref('');
const filename = ref('questions.txt');
const preview = ref([]);
const error = ref('');
const busy = ref(false);
const copyStatus = ref('');
const promptOpen = ref(false);
const promptBox = ref(null);

const initial = String(props.initialBankId ?? '');
if (props.banks.some((bank) => String(bank.id) === initial)) {
  target.value = initial;
} else if (props.isAdmin && props.banks.length) {
  target.value = String(props.banks[0].id);
}

const creating = computed(() => target.value === 'new');
const privacy = computed(() => {
  const selected = props.banks.find((bank) => String(bank.id) === target.value);
  return creating.value || selected?.visibility === 'private'
    ? '仅当前账号可见。不会发布给其他学生或管理员；导入失败时不会留下空题库。'
    : '正在导入共享题库，发布后所有学生均可练习。';
});

function invalidate() {
  preview.value = [];
}

async function copyPrompt() {
  copyStatus.value = '';
  try {
    if (!navigator.clipboard?.writeText) throw new Error('无法自动复制');
    await navigator.clipboard.writeText(guide.prompt);
    copyStatus.value = '已复制，去豆包粘贴提示词，再发送题库。';
  } catch {
    promptOpen.value = true;
    requestAnimationFrame(() => {
      promptBox.value?.focus();
      promptBox.value?.select();
    });
    copyStatus.value = '自动复制不可用，已选中完整提示词，请按 Ctrl+C 或长按复制。';
  }
}

async function readFile(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  error.value = '';
  invalidate();
  try {
    if (file.size > 10 * 1024 * 1024) throw new Error('单次请选择 10MB 以内文件');
    const word = /\.docx?$/i.test(file.name);
    filename.value = word ? 'questions.txt' : file.name;
    text.value = word ? await window.WordReader.extract(file) : await file.text();
  } catch (failure) {
    error.value = failure.message;
  }
}

function runPreview() {
  error.value = '';
  invalidate();
  try {
    let source = text.value.trim();
    if (!source) throw new Error('请选择文件或粘贴题目');
    if (source.startsWith('{')) {
      const object = JSON.parse(source);
      if (Array.isArray(object.libs)) {
        source = JSON.stringify(object.libs.flatMap((library) => library.bank || []));
      }
    }
    const json = /^\s*(?:\[\s*\{|\{)/.test(source);
    const parsed = window.QuizParser.parse(source, json ? 'questions.json' : filename.value);
    if (!parsed.length) throw new Error('没有识别出题目，请检查题号、选项和答案标记');
    if (parsed.length > 500) throw new Error('每次最多导入 500 道题，请分批导入');
    const issues = parsed.flatMap((question, position) =>
      window.QuizParser.issues(question).map((issue) => `第 ${position + 1} 题：${issue}`));
    if (issues.length) throw new Error(issues.slice(0, 10).join('\n'));
    preview.value = parsed;
  } catch (failure) {
    error.value = `${failure.message}\n可使用上方“复制豆包整理提示词”，整理并核对后重新预览。`;
  }
}

async function submit() {
  error.value = '';
  if (!preview.value.length) {
    error.value = '请先预览';
    return;
  }
  if (creating.value && !name.value.trim()) {
    error.value = '请填写新题库名称';
    return;
  }
  busy.value = true;
  try {
    const path = creating.value ? '/api/banks/import' : `/api/banks/${target.value}/import`;
    const payload = creating.value
      ? { questions: preview.value, name: name.value.trim() }
      : { questions: preview.value };
    const result = await api(path, 'POST', payload);
    notify(`成功导入 ${result.added} 道，跳过重复 ${result.duplicates} 道`);
    emit('done', { bankId: result.id || target.value });
  } catch (failure) {
    error.value = failure.message;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <AppModal :title="isAdmin ? '批量导入题目' : '导入私有题库'" @close="$emit('close')">
    <p class="notice">{{ privacy }}</p>

    <section class="import-guide" aria-labelledby="import-guide-title">
      <h3 id="import-guide-title">题库格式不规范？先让豆包帮你整理</h3>
      <ol>
        <li>点击下方按钮复制提示词，粘贴到豆包，再发送需要整理的题库。</li>
        <li>核对整理结果，只复制第一个 text 代码块内的题目，不要复制“待核对清单”。</li>
        <li>回到本页粘贴，点击“预览识别结果”，确认无误后再入库；超过 500 题请分批。</li>
      </ol>
      <div class="actions">
        <button type="button" class="mini-btn" @click="copyPrompt">复制豆包整理提示词</button>
        <span class="status-line" role="status" aria-live="polite">{{ copyStatus }}</span>
      </div>
      <details class="import-guide-details">
        <summary>查看六种题型的标准格式</summary>
        <pre><code>{{ guide.examplesText }}</code></pre>
      </details>
      <details class="import-guide-details" :open="promptOpen" @toggle="promptOpen = $event.target.open">
        <summary>查看完整提示词（也可手动复制）</summary>
        <label class="subtle" for="import-ai-prompt">复制此提示词给豆包，再附上你要整理的题库。</label>
        <textarea id="import-ai-prompt" ref="promptBox" rows="8" readonly spellcheck="false"
                  :value="guide.prompt"></textarea>
      </details>
      <p class="import-guide-note">这里只复制提示词，不会自动上传题库。交给豆包前请移除个人信息和保密内容；AI 整理后仍需核对，缺失或冲突的答案不能直接入库。</p>
    </section>

    <div class="form-grid">
      <div class="field full">
        <label for="import-bank">导入到题库 *</label>
        <select id="import-bank" v-model="target">
          <option value="new">＋ 新建私有题库（仅自己可见）</option>
          <option v-for="bank in banks" :key="bank.id" :value="String(bank.id)">
            {{ bank.name }}（{{ bank.visibility === 'private' ? '私有' : '共享' }}）
          </option>
        </select>
      </div>
      <div v-show="creating" class="field full">
        <label for="import-name">新题库名称 *</label>
        <input id="import-name" v-model="name" maxlength="100" placeholder="例如：我的毛概复习题库">
      </div>
      <div class="field full">
        <label for="import-file">读取文件（也可直接粘贴文本）</label>
        <input id="import-file" type="file" accept=".doc,.docx,.json,.txt,.md,.csv,.tsv" @change="readFile">
        <small>支持 DOC、DOCX、JSON、CSV、TSV、文本。每道题都需要标明标准答案，例如“答案：正确”。</small>
      </div>
      <div class="field full">
        <label for="import-text">题目文本／JSON</label>
        <textarea id="import-text" v-model="text" rows="7"
                  placeholder="[单选] SQL 查询使用哪个关键字？&#10;A. SELECT&#10;B. DELETE&#10;答案：A"
                  @input="invalidate"></textarea>
      </div>
    </div>

    <p class="form-error" role="alert">{{ error }}</p>
    <div v-if="preview.length" class="preview-list">
      <strong>识别到 {{ preview.length }} 道题；确认后整批入库，完全重复题会跳过。</strong>
      <p v-for="(question, position) in preview.slice(0, 30)" :key="position">
        {{ position + 1 }}. [{{ labels[question.type] }}] {{ question.question }}
      </p>
    </div>
    <div class="form-actions">
      <button type="button" class="mini-btn" @click="$emit('close')">取消</button>
      <button type="button" class="mini-btn" @click="runPreview">预览识别结果</button>
      <button type="button" class="primary-btn" :disabled="!preview.length || busy" @click="submit">
        {{ busy ? '正在入库…' : '确认入库' }}
      </button>
    </div>
  </AppModal>
</template>
