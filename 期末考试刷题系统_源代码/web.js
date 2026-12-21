(function () {
  'use strict';
  const root = document.querySelector('#app');
  const modal = document.querySelector('#dialog');
  const params = new URLSearchParams(location.search);
  const labels = {single:'单选题',multiple:'多选题',judge:'判断题',blank:'填空题',short:'简答题',essay:'大题'};
  const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
  const optionHTML = (value, label, current) => `<option value="${escapeHTML(value)}" ${String(current) === String(value) ? 'selected' : ''}>${escapeHTML(label)}</option>`;
  const typeOptions = current => Object.entries(labels).map(([value,label]) => optionHTML(value,label,current)).join('');
  const link = (path, values) => path + '?' + new URLSearchParams(Object.entries(values).filter(([,value]) => value !== '' && value != null));
  let csrfToken = '';
  let user = null;
  let banks = [];
  let toastTimer;

  function toast(message) {
    const target = document.querySelector('#toast');
    target.textContent = message;
    target.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => target.classList.remove('show'), 3500);
  }

  async function api(path, method = 'GET', data) {
    let response;
    try {
      response = await fetch(path, {method, headers:{'Content-Type':'application/json','X-CSRF-Token':csrfToken},
        ...(data === undefined ? {} : {body:JSON.stringify(data)})});
    } catch {
      throw new Error('无法连接服务器，请检查后端是否正在运行。');
    }
    const result = await response.json().catch(() => ({ok:false,msg:'服务器返回格式异常'}));
    if (response.status === 401) {
      location.assign('/login');
      throw new Error('登录已失效，请重新登录');
    }
    if (!response.ok || !result.ok) throw new Error(result.msg || '操作失败');
    return result;
  }

  function dialog(title, content) {
    document.querySelector('#dialog-content').innerHTML = `<div class="dialog-head"><h2>${escapeHTML(title)}</h2><button type="button" aria-label="关闭" data-close>×</button></div>${content}`;
    modal.querySelector('[data-close]').addEventListener('click', () => modal.close());
    modal.showModal();
  }

  function bindAsyncForm(form, operation) {
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const button = event.submitter || form.querySelector('[type=submit]');
      const error = form.querySelector('.form-error');
      if (form.dataset.busy === '1' || form.dataset.complete === '1') return;
      error.textContent = '';
      if (!form.reportValidity()) return;
      form.dataset.busy = '1';
      button.disabled = true;
      try { await operation(new FormData(form)); }
      catch (failure) { error.textContent = failure.message; }
      finally {
        delete form.dataset.busy;
        button.disabled = form.dataset.complete === '1';
      }
    });
  }

  function statsHTML(summary) {
    return `<div class="stat-grid">
      <div class="stat"><span>累计作答</span><strong>${summary.attempts}<small> 次</small></strong></div>
      <div class="stat"><span>已练习题目</span><strong>${summary.practiced}<small> 道</small></strong></div>
      <div class="stat"><span>客观题正确率</span><strong>${summary.accuracy == null ? '—' : summary.accuracy + '%'}</strong></div>
      <div class="stat"><span>${user.role === 'admin' ? '个人待复习错题' : '待复习错题'}</span><strong>${summary.wrong}<small> 道</small></strong></div>
    </div>`;
  }

  function pageHeading(title, description, actions = '') {
    return `<div class="page-heading"><div><div class="eyebrow">EXAM DRILL / ${user.role === 'admin' ? 'ADMIN' : 'STUDY'}</div><h2>${title}</h2><p>${description}</p></div><div class="actions">${actions}</div></div>`;
  }

  function bankChoices(current, all = true) {
    return (all ? optionHTML('','全部题库',current) : '') + banks.map(bank => optionHTML(bank.id,bank.name,current)).join('');
  }

  function canManageBank(bank) {
    return bank.visibility === 'private' ? bank.created_by === user.id : user.role === 'admin';
  }

  function bankBadge(bank) {
    if (bank.visibility === 'private') return `私有 · 仅自己可见${bank.status === 'draft' ? ' · 已暂停' : ''}`;
    return bank.status === 'draft' ? '共享草稿 · 学生不可见' : '共享 · 已发布';
  }

  function paginationHTML(total, size, page) {
    const pages = Math.max(1,Math.ceil(total / size));
    const previous = new URLSearchParams(location.search);
    const next = new URLSearchParams(location.search);
    previous.set('page',Math.max(1,page-1));
    next.set('page',Math.min(pages,page+1));
    return `<div class="pagination"><span>共 ${total} 条 · 第 ${page} / ${pages} 页</span><div class="actions">${page > 1 ? `<a class="mini-btn" href="?${escapeHTML(previous)}">上一页</a>` : ''}${page < pages ? `<a class="mini-btn" href="?${escapeHTML(next)}">下一页</a>` : ''}</div></div>`;
  }

  async function home() {
    const [result, statistics] = await Promise.all([api(link('/api/banks',{search:params.get('search') || ''})),api('/api/stats')]);
    banks = result.items;
    root.innerHTML = `<section class="home-hero"><img class="scene" src="/assets/forest.svg" alt=""><div class="hero-copy"><div class="hero-date">${new Date().toLocaleDateString('zh-CN',{year:'numeric',month:'long',day:'numeric',weekday:'long'})}</div><h1>今天，<span>刷点题</span>吧！</h1><p>${escapeHTML(user.username)}，欢迎回来。${user.role === 'admin' ? '管理优质题库，让学习有据可循。' : '每一次认真练习，都在靠近更好的自己。'}</p><div class="hero-actions"><a class="primary-btn" href="/practice?scope=wrong">复习我的错题 →</a><a href="/records">查看学习记录</a></div></div></section>
      ${statsHTML(statistics.summary)}
      <section><div class="page-heading"><div><h2>${user.role === 'admin' ? '题库管理' : '发现题库'} <span class="badge">${banks.length} 个题库</span></h2><p>共享题库可共同练习；私有题库仅自己可见，学习进度独立保存。</p></div><div class="actions"><button class="mini-btn" id="home-import">${user.role === 'admin' ? '导入题库' : '导入私有题库'}</button><button class="primary-btn" id="new-bank">${user.role === 'admin' ? '＋ 新建共享题库' : '＋ 新建私有题库'}</button></div></div>
      <form action="/" method="get" class="toolbar"><label class="grow">搜索题库<input name="search" maxlength="100" placeholder="输入题库名称…" value="${escapeHTML(params.get('search') || '')}"></label><button class="mini-btn" type="submit">搜索</button><a class="mini-btn" href="/">重置</a></form>
      <div class="lib-grid">${banks.length ? banks.map(bank => `<article class="panel bank-card"><div class="actions"><div class="cover">▤</div><span class="badge ${bank.status === 'draft' ? 'draft' : ''}">${bankBadge(bank)}</span></div><div><h3>${escapeHTML(bank.name)}</h3><p>${escapeHTML(bank.description || '暂未填写题库说明')}</p></div><div class="bank-meta"><span>${bank.question_count} 道题 · 已练 ${bank.practiced_count} 道</span><span>${escapeHTML(bank.creator)}</span></div><div class="actions">${bank.status === 'published' ? `<a class="primary-btn" href="/practice?bank_id=${bank.id}">开始练习 →</a>` : ''}${canManageBank(bank) ? `<a class="mini-btn" href="/manage?bank_id=${bank.id}">管理</a><button class="text-btn" data-edit-bank="${bank.id}">编辑</button><button class="text-btn danger" data-delete-bank="${bank.id}">删除</button>` : ''}</div></article>`).join('') : '<div class="panel empty">没有找到题库，可以换个关键词试试，或导入自己的私有题库。</div>'}</div></section>`;
    document.querySelector('#new-bank')?.addEventListener('click', () => bankEditor());
    document.querySelector('#home-import').addEventListener('click', importDialog);
    root.querySelectorAll('[data-edit-bank]').forEach(button => button.addEventListener('click', () => bankEditor(banks.find(bank => bank.id === Number(button.dataset.editBank)))));
    root.querySelectorAll('[data-delete-bank]').forEach(button => button.addEventListener('click', async () => {
      const bank = banks.find(item => item.id === Number(button.dataset.deleteBank));
      if (!confirm(`删除「${bank.name}」？仅空题库可删除；有历史数据的题库请改为草稿。`)) return;
      button.disabled = true;
      try { await api('/api/banks/' + bank.id,'DELETE'); await home(); toast('题库已删除'); }
      catch (failure) { toast(failure.message); button.disabled = false; }
    }));
  }

  function bankEditor(bank) {
    const visibility = bank?.visibility || (user.role === 'admin' ? 'shared' : 'private');
    const privateBank = visibility === 'private';
    dialog(bank ? '编辑题库' : (privateBank ? '新建私有题库' : '新建共享题库'), `<form id="bank-form"><p class="notice">${privateBank ? '私有题库仅当前账号可见，不会发布给其他学生或管理员。' : '共享题库发布后，所有学生均可练习。'}</p><div class="form-grid"><div class="field full"><label for="bank-name">题库名称 *</label><input id="bank-name" name="name" required maxlength="100" value="${escapeHTML(bank?.name || '')}" placeholder="例如：数据库原理期末复习"></div><div class="field full"><label for="bank-description">题库说明</label><textarea id="bank-description" name="description" maxlength="2000" rows="3">${escapeHTML(bank?.description || '')}</textarea></div><div class="field full"><label for="bank-status">${privateBank ? '练习状态' : '发布状态'} *</label><select id="bank-status" name="status">${optionHTML('published',privateBank ? '启用 · 仅自己可练习' : '已发布 · 学生可练习',bank?.status || 'published')}${optionHTML('draft',privateBank ? '暂停练习 · 仍仅自己可见' : '草稿 · 仅管理员可见',bank?.status)}</select></div></div><p class="form-error" role="alert"></p><div class="form-actions"><button type="button" class="ghost-btn" id="cancel-bank">取消</button><button class="primary-btn" type="submit">保存题库</button></div></form>`);
    document.querySelector('#cancel-bank').addEventListener('click', () => modal.close());
    bindAsyncForm(document.querySelector('#bank-form'), async form => {
      const data = Object.fromEntries(form);
      data.visibility = visibility;
      if (!data.name.trim()) throw new Error('题库名称不能为空');
      await api('/api/banks' + (bank ? '/' + bank.id : ''),bank ? 'PUT' : 'POST',data);
      modal.close();
      await home();
      toast('题库已保存到数据库');
    });
  }

  async function manage() {
    const result = await api(link('/api/questions',{manage:1,bank_id:params.get('bank_id'),type:params.get('type'),search:params.get('search'),page:params.get('page') || 1}));
    root.innerHTML = pageHeading(user.role === 'admin' ? '题目管理' : '我的私有题库',user.role === 'admin' ? '维护共享题库及自己的私有题库，所有修改即时保存到 MySQL。' : '这里只管理你自己的私有题库；其他学生和管理员无法查看。',`<button class="mini-btn" id="import-button">${user.role === 'admin' ? '批量导入' : '导入私有题库'}</button><a class="primary-btn" href="${link('/editor',{bank_id:params.get('bank_id')})}">＋ 新增题目</a>`)+
      `<form class="toolbar" method="get" action="/manage"><label>所属题库<select name="bank_id">${bankChoices(params.get('bank_id'))}</select></label><label>题型<select name="type"><option value="">全部题型</option>${typeOptions(params.get('type'))}</select></label><label class="grow">题干关键词<input name="search" maxlength="100" value="${escapeHTML(params.get('search') || '')}" placeholder="搜索题目内容…"></label><button class="primary-btn" type="submit">查询</button><a class="mini-btn" href="/manage">重置</a></form>
      <section class="panel"><div class="table-wrap"><table><thead><tr><th>编号</th><th>题型</th><th>题目内容</th><th>所属题库</th><th>状态</th><th>操作</th></tr></thead><tbody>${result.items.length ? result.items.map(item => `<tr><td>${item.id}</td><td><span class="badge">${labels[item.type]}</span></td><td class="stem">${escapeHTML(item.question)}</td><td>${escapeHTML(item.bank_name)}</td><td>${item.status === 'active' ? '启用' : '已停用'}</td><td><div class="actions"><a class="text-btn" href="/editor?id=${item.id}">编辑</a><button class="text-btn danger" data-delete="${item.id}">删除</button></div></td></tr>`).join('') : '<tr><td colspan="6" class="empty">暂无题目，请新增或导入。</td></tr>'}</tbody></table></div>${paginationHTML(result.total,result.size,result.page)}</section>
      <p class="subtle">有作答记录的题目受外键保护，不允许删除；可在编辑页设为停用。题目修改后，历史记录保留提交时的题目快照。</p>`;
    root.querySelectorAll('[data-delete]').forEach(button => button.addEventListener('click', async () => {
      if (!confirm('确认删除此题？有历史作答的题目将拒绝删除。')) return;
      button.disabled = true;
      try { await api('/api/questions/' + button.dataset.delete,'DELETE'); await manage(); toast('题目已删除'); }
      catch (failure) { toast(failure.message); button.disabled = false; }
    }));
    document.querySelector('#import-button').addEventListener('click', importDialog);
  }

  async function editor() {
    const existing = params.get('id') ? (await api('/api/questions/' + params.get('id') + '?edit=1')).item : null;
    if (!banks.length) {
      root.innerHTML = pageHeading('新增题目','请先创建题库。','<a href="/" class="primary-btn">返回创建题库</a>');
      return;
    }
    const selectedBank = existing?.bank_id || params.get('bank_id') || banks[0].id;
    const answer = Array.isArray(existing?.answer) ? existing.answer.join('|') : existing?.answer || '';
    root.innerHTML = pageHeading(existing ? '编辑题目' : '新增题目','按题型填写选项和参考答案，带 * 的内容为必填。','<a class="mini-btn" href="/manage">返回管理</a>')+
      `<section class="panel"><form id="question-form"><div class="form-grid"><div class="field"><label for="question-bank">所属题库 *</label><select id="question-bank" name="bank_id" required ${existing ? 'disabled' : ''}>${bankChoices(selectedBank,false)}</select></div><div class="field"><label for="question-type">题型 *</label><select id="question-type" name="type">${typeOptions(existing?.type || 'single')}</select></div><div class="field full"><label for="question-stem">题干 *</label><textarea id="question-stem" name="question" rows="4" maxlength="10000" required placeholder="请输入完整题干">${escapeHTML(existing?.question || '')}</textarea></div><div class="field full" id="options-field"><label for="question-options">选项 *</label><textarea id="question-options" name="options" rows="5" placeholder="每行一个选项，无需填写 A. B.">${escapeHTML(existing?.options?.join('\n') || '')}</textarea><small>选择题需要 2—8 个非空选项。</small></div><div class="field full"><label for="question-answer">正确／参考答案 *</label><textarea id="question-answer" name="answer" rows="3" maxlength="10000" required>${escapeHTML(answer)}</textarea><small id="answer-hint"></small></div><div class="field full"><label for="question-analysis">答案解析</label><textarea id="question-analysis" name="analysis" rows="3" maxlength="10000">${escapeHTML(existing?.analysis || '')}</textarea></div><div class="field"><label for="question-status">题目状态</label><select id="question-status" name="status">${optionHTML('active','启用',existing?.status || 'active')}${optionHTML('disabled','停用 · 不参与练习',existing?.status)}</select></div></div><p class="form-error" role="alert"></p><div class="form-actions"><a class="ghost-btn" href="/manage">取消</a><button class="primary-btn" type="submit">保存题目</button></div></form></section>`;
    const kind = document.querySelector('#question-type');
    const updateFields = () => {
      const choice = ['single','multiple'].includes(kind.value);
      document.querySelector('#options-field').hidden = !choice;
      document.querySelector('#question-options').required = choice;
      document.querySelector('#answer-hint').textContent = {single:'填写一个选项字母，例如 A。',multiple:'用 | 分隔至少两个字母，例如 A|C；也支持 AC。',judge:'只填写“正确”或“错误”。',blank:'多个空的答案用 | 分隔，例如 SELECT|WHERE。',short:'填写参考答案；学生提交后自行对照，不自动判分。',essay:'填写参考答案；不计入客观题正确率。'}[kind.value];
    };
    kind.addEventListener('change',updateFields);
    updateFields();
    bindAsyncForm(document.querySelector('#question-form'),async form => {
      const data = Object.fromEntries(form);
      data.bank_id = Number(selectedBank);
      if (!existing) data.bank_id = Number(form.get('bank_id'));
      data.options = data.options.split('\n').map(value => value.trim()).filter(Boolean);
      data.answer = data.answer.trim();
      if (!data.question.trim()) throw new Error('题干不能为空');
      if (!data.answer) throw new Error('答案不能为空');
      if (data.type === 'multiple') data.answer = data.answer.toUpperCase().replace(/[\s|,，、]/g,'').split('');
      else if (data.type === 'single') data.answer = data.answer.toUpperCase();
      else if (data.type === 'blank') data.answer = data.answer.split('|').map(value => value.trim());
      if (existing) data.version = existing.version;
      await api('/api/questions' + (existing ? '/' + existing.id : ''),existing ? 'PUT' : 'POST',data);
      location.assign('/manage?bank_id=' + data.bank_id);
    });
  }

  function importGuideHTML() {
    return `<section class="import-guide" aria-labelledby="import-guide-title"><h3 id="import-guide-title">题库格式不规范？先让豆包帮你整理</h3><ol><li>点击下方按钮复制提示词，粘贴到豆包，再发送需要整理的题库。</li><li>核对整理结果，只复制第一个 text 代码块内的题目，不要复制“待核对清单”。</li><li>回到本页粘贴，点击“预览识别结果”，确认无误后再入库；超过 500 题请分批。</li></ol><div class="actions"><button type="button" class="mini-btn" id="copy-import-prompt">复制豆包整理提示词</button><span class="status-line" id="import-copy-status" role="status" aria-live="polite"></span></div><details class="import-guide-details"><summary>查看六种题型的标准格式</summary><pre><code>${escapeHTML(QuizImportGuide.examplesText)}</code></pre></details><details class="import-guide-details" id="import-prompt-details"><summary>查看完整提示词（也可手动复制）</summary><label class="subtle" for="import-ai-prompt">复制此提示词给豆包，再附上你要整理的题库。</label><textarea id="import-ai-prompt" rows="8" readonly spellcheck="false">${escapeHTML(QuizImportGuide.prompt)}</textarea></details><p class="import-guide-note">这里只复制提示词，不会自动上传题库。交给豆包前请移除个人信息和保密内容；AI 整理后仍需核对，缺失或冲突的答案不能直接入库。</p></section>`;
  }

  function bindImportGuide() {
    const button = document.querySelector('#copy-import-prompt');
    const status = document.querySelector('#import-copy-status');
    button.addEventListener('click', async () => {
      if (button.disabled) return;
      button.disabled = true;
      status.textContent = '';
      try {
        if (!navigator.clipboard?.writeText) throw new Error('无法自动复制');
        await navigator.clipboard.writeText(QuizImportGuide.prompt);
        status.textContent = '已复制，去豆包粘贴提示词，再发送题库。';
      } catch {
        document.querySelector('#import-prompt-details').open = true;
        const promptInput = document.querySelector('#import-ai-prompt');
        promptInput.focus();
        promptInput.select();
        status.textContent = '自动复制不可用，已选中完整提示词，请按 Ctrl+C 或长按复制。';
      } finally { button.disabled = false; }
    });
  }

  function importDialog() {
    let preview = [];
    let filename = 'questions.txt';
    const editableBanks = banks.filter(canManageBank);
    const current = editableBanks.some(bank => String(bank.id) === params.get('bank_id')) ? params.get('bank_id') : (user.role === 'admin' ? editableBanks[0]?.id || 'new' : 'new');
    dialog(user.role === 'admin' ? '批量导入题目' : '导入私有题库',`<form id="import-form"><p class="notice" id="import-privacy"></p>${importGuideHTML()}<div class="form-grid"><div class="field full"><label for="import-bank">导入到题库 *</label><select id="import-bank" required>${optionHTML('new','＋ 新建私有题库（仅自己可见）',current)}${editableBanks.map(bank => optionHTML(bank.id,`${bank.name}（${bank.visibility === 'private' ? '私有' : '共享'}）`,current)).join('')}</select></div><div class="field full" id="import-name-field"><label for="import-name">新题库名称 *</label><input id="import-name" maxlength="100" placeholder="例如：我的毛概复习题库"></div><div class="field full"><label for="import-file">读取文件（也可直接粘贴文本）</label><input id="import-file" type="file" accept=".doc,.docx,.json,.txt,.md,.csv,.tsv"><small>支持 DOC、DOCX、JSON、CSV、TSV、文本。每道题都需要标明标准答案，例如“答案：正确”。</small></div><div class="field full"><label for="import-text">题目文本／JSON</label><textarea id="import-text" rows="7" placeholder="[单选] SQL 查询使用哪个关键字？&#10;A. SELECT&#10;B. DELETE&#10;答案：A"></textarea></div></div><p class="form-error" role="alert"></p><div id="import-preview" class="preview-list"></div><div class="form-actions"><button type="button" class="mini-btn" id="preview-button">预览识别结果</button><button type="submit" class="primary-btn" id="confirm-import" disabled>确认入库</button></div></form>`);
    bindImportGuide();
    const form = document.querySelector('#import-form');
    const bankSelect = document.querySelector('#import-bank');
    const nameInput = document.querySelector('#import-name');
    const updateTarget = () => {
      const creating = bankSelect.value === 'new';
      document.querySelector('#import-name-field').hidden = !creating;
      nameInput.required = creating;
      const selected = editableBanks.find(bank => String(bank.id) === bankSelect.value);
      document.querySelector('#import-privacy').textContent = creating || selected?.visibility === 'private' ? '仅当前账号可见。不会发布给其他学生或管理员；导入失败时不会留下空题库。' : '正在导入共享题库，发布后所有学生均可练习。';
    };
    bankSelect.addEventListener('change', updateTarget);
    updateTarget();
    const input = document.querySelector('#import-text');
    const previewBox = document.querySelector('#import-preview');
    const confirmButton = document.querySelector('#confirm-import');
    const invalidate = () => { preview = []; confirmButton.disabled = true; previewBox.textContent = ''; };
    input.addEventListener('input',() => { filename = 'questions.txt'; invalidate(); });
    document.querySelector('#import-file').addEventListener('change',async event => {
      const file = event.target.files[0];
      if (!file) return;
      invalidate();
      const errorBox = form.querySelector('.form-error');
      errorBox.textContent = '';
      try {
        if (file.size > 10 * 1024 * 1024) throw new Error('单次请选择 10MB 以内文件');
        filename = /\.docx?$/i.test(file.name) ? 'questions.txt' : file.name;
        input.value = /\.docx?$/i.test(file.name) ? await WordReader.extract(file) : await file.text();
      } catch (failure) { errorBox.textContent = failure.message; }
    });
    document.querySelector('#preview-button').addEventListener('click',() => {
      invalidate();
      form.querySelector('.form-error').textContent = '';
      try {
        let source = input.value.trim();
        if (!source) throw new Error('请选择文件或粘贴题目');
        if (source.startsWith('{')) {
          const object = JSON.parse(source);
          if (Array.isArray(object.libs)) source = JSON.stringify(object.libs.flatMap(library => library.bank || []));
        }
        preview = QuizParser.parse(source,/^\s*(?:\[\s*\{|\{)/.test(source) ? 'questions.json' : filename);
        if (!preview.length) throw new Error('没有识别出题目，请检查题号、选项和答案标记');
        if (preview.length > 500) throw new Error('每次最多导入 500 道题，请分批导入');
        const issues = preview.flatMap((question,position) => QuizParser.issues(question).map(issue => `第 ${position+1} 题：${issue}`));
        if (issues.length) throw new Error(issues.slice(0,10).join('\n'));
        previewBox.innerHTML = `<strong>识别到 ${preview.length} 道题；确认后整批入库，完全重复题会跳过。</strong>` + preview.slice(0,30).map((question,position) => `<p>${position+1}. [${labels[question.type]}] ${escapeHTML(question.question)}</p>`).join('');
        confirmButton.disabled = false;
      } catch (failure) { form.querySelector('.form-error').textContent = failure.message + '\n可使用上方“复制豆包整理提示词”，整理并核对后重新预览。'; }
    });
    bindAsyncForm(form,async () => {
      if (!preview.length) throw new Error('请先预览');
      const creating = bankSelect.value === 'new';
      if (creating && !nameInput.value.trim()) throw new Error('请填写新题库名称');
      const result = await api(creating ? '/api/banks/import' : '/api/banks/' + bankSelect.value + '/import','POST',
        {questions:preview,...(creating ? {name:nameInput.value.trim()} : {})});
      form.dataset.complete = '1';
      modal.close();
      if (location.pathname === '/manage') {
        banks = (await api('/api/banks?manage=1')).items;
        await manage();
      } else await home();
      toast(`成功导入 ${result.added} 道，跳过重复 ${result.duplicates} 道`);
    });
  }

  async function practice() {
    const scope = params.get('scope') || 'all';
    const bankId = params.get('bank_id') || '';
    const random = params.get('order') === 'random';
    let items = [];
    let page = 1;
    let total;
    do {
      const response = await api(link('/api/questions',{bank_id:bankId,scope,practice:1,size:100,page}));
      items.push(...response.items);
      total = response.total;
      page += 1;
    } while (items.length < total && items.length < 5000);
    if (random) {
      for (let position = items.length-1; position > 0; position -= 1) {
        const other = Math.floor(Math.random() * (position+1));
        [items[position],items[other]] = [items[other],items[position]];
      }
    }
    let index = 0;
    let current = null;
    let result = null;
    let requestId = '';
    let draftTimer;
    let draftPending = false;
    let draftFlight = Promise.resolve();
    let submitting = false;
    let navigating = false;
    const results = new Map();
    root.innerHTML = pageHeading({all:'开始练习',wrong:'错题复习',bookmarked:'标记题目',unanswered:'未做题练习'}[scope] || '开始练习','客观题由服务器判分；主观题对照参考答案，不计入正确率。','<a class="mini-btn" href="/">返回题库</a>')+
      `<div class="practice-layout"><aside class="panel practice-side"><form id="practice-settings"><div class="field"><label for="practice-bank">当前题库</label><select id="practice-bank" name="bank_id">${bankChoices(bankId)}</select></div><div class="field"><label for="practice-scope">练习范围</label><select id="practice-scope" name="scope">${[['all','全部题目'],['wrong','错题复习'],['bookmarked','已标记'],['unanswered','未做题']].map(([value,label]) => optionHTML(value,label,scope)).join('')}</select></div><div class="field"><label for="practice-order">题目顺序</label><select id="practice-order" name="order">${optionHTML('sequential','顺序练习',random ? 'random' : 'sequential')}${optionHTML('random','随机练习',random ? 'random' : 'sequential')}</select></div><button type="submit" class="mini-btn" style="width:100%;margin-top:16px">开始新一轮</button></form><div class="mini-progress"><i id="practice-progress"></i></div><p id="position" class="subtle"></p><div class="card-grid" id="question-card-nav"></div><p class="subtle">当前轮次保持题序，提交后不会跳题。${total > 5000 ? '本轮仅加载前 5000 道，请按题库分批练习。' : ''}</p></aside><section id="practice-body"></section></div>`;
    document.querySelector('#practice-settings').action = '/practice';
    if (!items.length) {
      document.querySelector('#practice-body').innerHTML = '<div class="panel empty"><h3>当前范围暂无题目</h3><p>可以切换题库或练习范围。</p></div>';
      return;
    }

    function readAnswer() {
      const form = document.querySelector('#answer-form');
      if (!form) return null;
      if (current.type === 'multiple') return [...form.querySelectorAll('[name=choice]:checked')].map(input => input.value);
      if (['single','judge'].includes(current.type)) return form.querySelector('[name=choice]:checked')?.value || '';
      if (current.type === 'blank') return [...form.querySelectorAll('[name=blank]')].map(input => input.value);
      return form.querySelector('[name=answer]').value;
    }

    function restoreAnswer(answer) {
      const form = document.querySelector('#answer-form');
      if (['single','multiple','judge'].includes(current.type)) {
        const selected = Array.isArray(answer) ? answer : [answer];
        form.querySelectorAll('[name=choice]').forEach(input => { input.checked = selected.includes(input.value); });
      } else if (current.type === 'blank') {
        form.querySelectorAll('[name=blank]').forEach((input,position) => { input.value = Array.isArray(answer) ? answer[position] || '' : ''; });
      } else form.querySelector('[name=answer]').value = typeof answer === 'string' ? answer : '';
    }

    async function saveDraft() {
      clearTimeout(draftTimer);
      if (!draftPending || !current || result) return draftFlight;
      draftPending = false;
      const questionId = current.id;
      const draft = {version:current.version,answer:readAnswer()};
      draftFlight = draftFlight.catch(() => {}).then(() => api('/api/questions/' + questionId + '/state','PATCH',{draft}));
      try {
        await draftFlight;
        if (current?.id === questionId) document.querySelector('#draft-status').textContent = '草稿已保存到数据库';
      } catch (failure) {
        if (current?.id === questionId) {
          draftPending = true;
          document.querySelector('#draft-status').textContent = '草稿未保存：' + failure.message;
        }
        throw failure;
      }
    }

    function showResult(reveal = false) {
      if (!result) return;
      const target = document.querySelector('#answer-result');
      const answer = Array.isArray(result.answer) ? result.answer.join('、') : result.answer;
      const judge = current.type === 'judge';
      const picked = readAnswer();
      target.innerHTML = `<div class="result ${result.correct === 0 ? 'wrong' : result.correct == null ? 'subjective' : ''}" role="status"><strong>${result.correct == null ? '已记录 · 请对照参考答案' : result.correct ? '回答正确，继续保持！' : '这道题需要再练习，已加入错题本'}</strong>${judge ? `<p><b>你的选择：</b>${escapeHTML(picked)}</p>` : ''}<p><b>${judge ? '正确答案' : '参考答案'}：</b>${escapeHTML(answer)}</p><p><b>解析：</b>${escapeHTML(result.analysis || '暂无解析')}</p></div>`;
      if (judge) {
        document.querySelectorAll('#answer-form .answer-option').forEach(option => {
          const input = option.querySelector('input');
          const correct = input.value === answer;
          option.classList.toggle('is-correct', correct);
          option.classList.toggle('is-incorrect', input.checked && !correct);
          if (correct || input.checked) {
            const verdict = document.createElement('span');
            verdict.className = 'answer-verdict';
            verdict.textContent = correct ? '正确答案' : '你的选择';
            option.append(verdict);
          }
        });
      }
      document.querySelector('#answer-form').querySelectorAll('input,textarea,button[type=submit]').forEach(input => { input.disabled = true; });
      document.querySelector('#answer-form').dataset.complete = '1';
      document.querySelector('#draft-status').textContent = '本次作答已持久化保存';
      if (judge && reveal) target.scrollIntoView({behavior:'smooth',block:'nearest'});
    }

    async function displayQuestion(nextIndex = index) {
      const question = (await api('/api/questions/' + items[nextIndex].id)).item;
      current = question;
      index = nextIndex;
      let stored = results.get(current.id);
      if (stored && stored.version !== current.version) {
        results.delete(current.id);
        stored = null;
      }
      result = stored?.result || null;
      requestId = crypto.randomUUID();
      draftPending = false;
      const navStart = Math.max(0,index-20);
      document.querySelector('#question-card-nav').innerHTML = items.slice(navStart,navStart+50).map((item,position) => `<button class="${position+navStart === index ? 'current' : ''}" data-jump="${position+navStart}" aria-label="第 ${position+navStart+1} 题">${position+navStart+1}</button>`).join('');
      document.querySelector('#position').textContent = `第 ${index+1} / ${items.length} 题`;
      document.querySelector('#practice-progress').style.width = (index+1)/items.length*100 + '%';
      let fields;
      if (['single','multiple','judge'].includes(current.type)) {
        fields = current.options.map((option,position) => {
          const value = current.type === 'judge' ? option : String.fromCharCode(65+position);
          return `<label class="answer-option"><input type="${current.type === 'multiple' ? 'checkbox' : 'radio'}" name="choice" value="${escapeHTML(value)}"><b>${current.type === 'judge' ? '' : value+'. '}</b><span>${escapeHTML(option)}</span></label>`;
        }).join('');
      } else if (current.type === 'blank') {
        fields = `<div class="blank-fields">${Array.from({length:current.blank_count},(_,position) => `<label class="field">第 ${position+1} 空<input name="blank" required maxlength="2000" autocomplete="off"></label>`).join('')}</div>`;
      } else fields = '<label class="field">我的作答<textarea name="answer" rows="7" maxlength="10000" required placeholder="先写下自己的思路，再对照参考答案…"></textarea></label>';
      document.querySelector('#practice-body').innerHTML = `<article class="panel question-card"><div class="actions"><span class="badge">${labels[current.type]}</span><span class="subtle">${escapeHTML(current.bank_name)}</span></div><h3 class="question-title">${escapeHTML(current.question)}</h3><form id="answer-form">${fields}<p class="form-error" role="alert"></p><div class="practice-bottom"><span id="draft-status" class="status-line"></span><button type="submit" class="primary-btn">${['short','essay'].includes(current.type) ? '提交并查看参考答案' : '提交答案'}</button></div></form><div id="answer-result"></div><div class="practice-bottom"><div class="actions"><button id="bookmark" class="mini-btn">${current.state.is_bookmarked ? '★ 已标记' : '☆ 标记此题'}</button>${['short','essay'].includes(current.type) ? `<button id="subjective-wrong" class="mini-btn">${current.state.is_wrong ? '移出错题本' : '加入错题本'}</button>` : ''}${scope === 'wrong' ? '<button id="mastered" class="mini-btn">标为已掌握</button>' : ''}</div><div class="actions"><button id="previous" class="mini-btn" ${index === 0 ? 'disabled' : ''}>← 上一题</button><button id="next" class="primary-btn" ${index === items.length-1 ? 'disabled' : ''}>下一题 →</button></div></div></article>`;
      if (stored) restoreAnswer(stored.answer);
      else if (current.state.draft?.version === current.version) restoreAnswer(current.state.draft.answer);
      const form = document.querySelector('#answer-form');
      if (current.type === 'judge') {
        const hint = document.createElement('p');
        hint.className = 'subtle';
        hint.textContent = '判断题选择后自动提交，显示正确答案与解析。';
        form.before(hint);
        form.addEventListener('change',event => {
          if (event.target.matches('input[name="choice"]') && !submitting && !navigating && !result) form.requestSubmit();
        });
      }
      form.addEventListener('input',() => {
        if (result || submitting || navigating) return;
        draftPending = true;
        document.querySelector('#draft-status').textContent = '正在保存草稿…';
        clearTimeout(draftTimer);
        draftTimer = setTimeout(() => saveDraft().catch(() => {}),500);
      });
      bindAsyncForm(form,async () => {
        if (submitting || navigating || result) return;
        submitting = true;
        const answer = readAnswer();
        const fields = form.querySelectorAll('input,textarea');
        fields.forEach(input => { input.disabled = true; });
        document.querySelector('#draft-status').textContent = '正在提交并获取答案…';
        try {
          await saveDraft();
          await draftFlight;
          const saved = await api('/api/questions/' + current.id + '/answers','POST',{answer,version:current.version,request_id:requestId});
          if (!Object.hasOwn(saved,'submitted_answer') || !Object.hasOwn(saved,'question_version')) throw new Error('前后端版本不一致，请重启后端服务并刷新网页');
          if (saved.question_version !== current.version) throw new Error('该次提交对应旧版本题目，请刷新查看历史记录');
          result = saved;
          restoreAnswer(saved.submitted_answer);
          results.set(current.id,{answer:saved.submitted_answer,result,version:current.version});
          showResult(true);
        } finally {
          submitting = false;
          if (!result) {
            fields.forEach(input => { input.disabled = false; });
            document.querySelector('#draft-status').textContent = '提交未完成，请点击“提交答案”重试';
          }
        }
      });
      document.querySelector('#bookmark').addEventListener('click',async event => {
        const button = event.currentTarget;
        button.disabled = true;
        try {
          const value = !current.state.is_bookmarked;
          await api('/api/questions/' + current.id + '/state','PATCH',{is_bookmarked:value});
          current.state.is_bookmarked = value;
          button.textContent = value ? '★ 已标记' : '☆ 标记此题';
        } catch (failure) { toast(failure.message); }
        finally { button.disabled = false; }
      });
      document.querySelector('#subjective-wrong')?.addEventListener('click',async event => {
        const button = event.currentTarget;
        button.disabled = true;
        try {
          const value = !current.state.is_wrong;
          await api('/api/questions/' + current.id + '/state','PATCH',{is_wrong:value,is_mastered:false});
          current.state.is_wrong = value;
          button.textContent = value ? '移出错题本' : '加入错题本';
        } catch (failure) { toast(failure.message); }
        finally { button.disabled = false; }
      });
      document.querySelector('#mastered')?.addEventListener('click',async event => {
        const button = event.currentTarget;
        button.disabled = true;
        try { await api('/api/questions/' + current.id + '/state','PATCH',{is_mastered:true}); toast('已标为掌握，下一轮错题复习不再出现'); }
        catch (failure) { toast(failure.message); button.disabled = false; }
      });
      const move = async next => {
        if (submitting || navigating || next < 0 || next >= items.length || next === index) return;
        navigating = true;
        const controls = [...document.querySelectorAll('#practice-body input,#practice-body textarea,#practice-body button,[data-jump]')]
          .map(element => ({element,disabled:element.disabled}));
        controls.forEach(({element}) => { element.disabled = true; });
        try { await saveDraft(); await displayQuestion(next); }
        catch (failure) { toast(failure.message + '；已保留当前作答，请稍后重试'); }
        finally {
          navigating = false;
          controls.forEach(({element,disabled}) => { if (element.isConnected) element.disabled = disabled; });
        }
      };
      document.querySelector('#previous').addEventListener('click',() => move(index-1));
      document.querySelector('#next').addEventListener('click',() => move(index+1));
      document.querySelectorAll('[data-jump]').forEach(button => button.addEventListener('click',() => move(Number(button.dataset.jump))));
      showResult();
    }
    await displayQuestion();
  }

  async function records() {
    const filters = Object.fromEntries(params);
    const [result, statistics] = await Promise.all([api(link('/api/records',filters)),api(link('/api/stats',filters))]);
    const users = user.role === 'admin' ? (await api('/api/users')).items : [];
    root.innerHTML = pageHeading(user.role === 'admin' ? '学习记录与统计' : '我的学习记录','每次提交独立留档。正确率按客观题作答次数计算，主观题不计入分母。')+
      `<form class="toolbar" method="get" action="/records"><label>题库<select name="bank_id">${bankChoices(params.get('bank_id'))}</select></label>${user.role === 'admin' ? `<label>学生／用户<select name="user_id"><option value="">全部用户</option>${users.map(item => optionHTML(item.id,item.username,params.get('user_id'))).join('')}</select></label>` : ''}<label>结果<select name="result">${[['','全部结果'],['correct','正确'],['wrong','错误'],['subjective','主观题未判分']].map(([value,label]) => optionHTML(value,label,params.get('result') || '')).join('')}</select></label><label>开始日期<input type="date" name="start" value="${escapeHTML(params.get('start') || '')}"></label><label>结束日期<input type="date" name="end" value="${escapeHTML(params.get('end') || '')}"></label><button type="submit" class="primary-btn">筛选</button><a href="/records" class="mini-btn">重置</a></form>
      ${statsHTML(statistics.summary)}
      ${statistics.by_bank.length ? `<section class="panel" style="margin-bottom:22px"><h3>按题库统计练习次数</h3>${statistics.by_bank.map(bank => `<div class="chart-row"><span>${escapeHTML(bank.name)}</span><div class="chart-track"><span style="width:${bank.attempts/Math.max(...statistics.by_bank.map(item => item.attempts))*100}%"></span></div><span>${bank.attempts} 次 · ${bank.graded ? Math.round(bank.correct/bank.graded*100)+'%' : '未判分'}</span></div>`).join('')}</section>` : ''}
      <section class="panel"><div class="table-wrap"><table><thead><tr><th>时间</th>${user.role === 'admin' ? '<th>用户</th>' : ''}<th>题目</th><th>题库</th><th>结果</th><th>详情</th></tr></thead><tbody>${result.items.length ? result.items.map(item => `<tr><td>${escapeHTML(item.submitted_at)}</td>${user.role === 'admin' ? `<td>${escapeHTML(item.username)}</td>` : ''}<td class="stem">${escapeHTML(item.question_snapshot.question)}</td><td>${escapeHTML(item.bank_name)}</td><td><span class="badge ${item.is_correct === 0 ? 'draft' : ''}">${item.is_correct == null ? '未判分' : item.is_correct ? '正确' : '错误'}</span></td><td><button class="text-btn" data-record="${item.id}">查看</button></td></tr>`).join('') : `<tr><td colspan="${user.role === 'admin' ? 6 : 5}" class="empty">暂无符合条件的作答记录，去完成第一道练习吧。</td></tr>`}</tbody></table></div>${paginationHTML(result.total,result.size,result.page)}</section>`;
    root.querySelectorAll('[data-record]').forEach(button => button.addEventListener('click',() => {
      const record = result.items.find(item => item.id === Number(button.dataset.record));
      const format = value => escapeHTML(Array.isArray(value) ? value.join('、') : value);
      dialog('作答详情',`<div class="record-detail"><span class="badge">${labels[record.question_snapshot.type]}</span><h3>${escapeHTML(record.question_snapshot.question)}</h3><p>${record.question_snapshot.options.map((option,position) => escapeHTML(String.fromCharCode(65+position)+'. '+option)).join('<br>')}</p><h3>我的答案</h3><p>${format(record.submitted_answer)}</p><h3>参考答案</h3><p>${format(record.question_snapshot.answer)}</p><h3>解析</h3><p>${escapeHTML(record.question_snapshot.analysis || '暂无解析')}</p><p class="subtle">${escapeHTML(record.username)} · ${escapeHTML(record.submitted_at)} · 题目版本 ${record.question_snapshot.version}</p></div>`);
    }));
  }

  async function init() {
    const session = await api('/api/session');
    csrfToken = session.csrf_token;
    user = session.user;
    if (!user) { location.assign('/login'); return; }
    document.querySelector('#account').textContent = (user.role === 'admin' ? '管理员 · ' : '学生 · ') + user.username;
    document.querySelector('#manage-nav').textContent = user.role === 'admin' ? '题目管理' : '我的题库';
    document.querySelectorAll('.web-nav a').forEach(anchor => anchor.classList.toggle('active',anchor.pathname === location.pathname || (location.pathname === '/editor' && anchor.pathname === '/manage')));
    document.querySelector('#logout').addEventListener('click',async () => {
      try { await api('/api/logout','POST',{}); location.assign('/login'); }
      catch (failure) { toast(failure.message); }
    });
    if (location.pathname !== '/') banks = (await api(['/manage','/editor'].includes(location.pathname) ? '/api/banks?manage=1' : '/api/banks')).items;
    const pages = {'/':home,'/manage':manage,'/editor':editor,'/practice':practice,'/records':records};
    await (pages[location.pathname] || home)();
  }

  init().catch(failure => {
    root.innerHTML = `<section class="panel empty"><h2>暂时无法加载</h2><p class="form-error">${escapeHTML(failure.message)}</p><div class="actions" style="justify-content:center;margin-top:20px"><button class="primary-btn" id="reload">重新加载</button><a class="mini-btn" href="/">返回首页</a></div></section>`;
    document.querySelector('#reload').addEventListener('click',() => location.reload());
  });
})();
