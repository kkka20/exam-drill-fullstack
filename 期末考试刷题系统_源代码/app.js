/* ================= 应用逻辑 ================= */
"use strict";

/* ---------- 常量与状态 ---------- */
const TYPE = {
  single:   { label:'单选题', short:'单选' },
  multiple: { label:'多选题', short:'多选' },
  judge:    { label:'判断题', short:'判断' },
  blank:    { label:'填空题', short:'填空' },
  short:    { label:'简答题', short:'简答' },
  essay:    { label:'大题',   short:'大题' }
};
const STORE_KEY = 'brush_bank_v1';         // 旧版单题库（仅用于迁移）
const PROG_KEY  = 'brush_progress_v1';     // 旧版进度（仅用于迁移）
const CFG_KEY   = 'brush_cfg_v1';          // 旧版配置（仅用于迁移）
const LIBS_KEY  = 'brush_libraries_v1';    // 多题库：{libs:[], activeId}

let libraries = [];     // [{id, name, bank, order, idx, answers, cfg, updatedAt}]
let activeId = null;    // 当前题库 id

let bank = [];          // [{id,type,question,options,answer,analysis}]
let order = [];         // 当前刷题顺序（题目 id 数组）
let idx = 0;            // 当前题号
let answers = {};       // id -> {picked:[], text:'', correct:bool|null, done:bool, flagged:bool}
let cfg = { wrongOnly:false, filter:'all', search:'' };

/* ---------- 工具函数 ---------- */
const $  = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,8);
const esc = s => String(s==null?'':s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const paths = {
  books:'M4 4v16m4-16v16m4-14v14m3-16 5 16',
  book:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  error:'M16 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v6M8 8h7m-7 4h3m4 3 6 6m0-6-6 6',
  mark:'M6 21V5q0-2 2-2h8q2 0 2 2v16l-6-4Z',
  database:'M3 6a9 3.5 0 1 0 18 0 9 3.5 0 1 0-18 0v12a9 3.5 0 0 0 18 0V6M3 12a9 3.5 0 0 0 18 0',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2c-1 1-2 1-2 3m0 3v.1',
  down:'m6 9 6 6 6-6',right:'m9 6 6 6-6 6',left:'m15 6-6 6 6 6',arrow:'M4 12h16m-6-6 6 6-6 6',
  upload:'M3 15v4q0 2 2 2h14q2 0 2-2v-4M12 16V3M6 9l6-6 6 6',download:'M3 15v4q0 2 2 2h14q2 0 2-2v-4M12 3v13m-6-6 6 6 6-6',
  settings:'M3 7h3m4 0h11M3 17h11m4 0h3M6 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M14 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',rows:'M4 5h16M4 12h16M4 19h16',
  plus:'M12 4v16M4 12h16',play:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M10 8l6 4-6 4z',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4',
  file:'M6 2h8l5 5v13q0 2-2 2H6q-2 0-2-2V4q0-2 2-2Zm7 1v5h5M8 12h7m-7 4h5',
  text:'M4 7V4h16v3M12 5v15m-4 0h8',
  shield:'M12 2Q7 5 4 5v7q0 6 8 10 8-4 8-10V5q-3 0-8-3ZM8 12l3 3 5-6',
  shuffle:'M3 6h2q3 0 7 6t7 6h2m-3-3 3 3-3 3M3 18h2q2 0 4-3m6-6q2-3 4-3h2m-3-3 3 3-3 3',
  folder:'M4 5h5l2 2h9q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V7q0-2 2-2Z',
  stack:'m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  check:'M21 11v1a9 9 0 1 1-6-8M9 11l3 3 9-10',target:'M21 12a9 9 0 1 1-9-9m5 9a5 5 0 1 1-5-5m0 5 5-5V4l4-3v3h3l-4 3h-3',
  more:'M5 12v.1m7-.1v.1m7-.1v.1',edit:'M4 16 17 3l4 4L8 20l-5 1Zm10-10 4 4',trash:'M3 6h18M9 6V3h6v3M5 7l1 14h12l1-14m-9 3v7m4-7v7'
};
function glyph(name){
  return `<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${name==='more'?3.5:1.8}" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
}
let toastTimer;
let draftTimer;
function toast(msg){
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(()=>t.classList.remove('show'), 2200);
}
function shuffle(arr){
  const a = arr.slice();
  for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; }
  return a;
}
function load(key, fallback){
  try{ const v = localStorage.getItem(key); return v?JSON.parse(v):fallback; }catch(e){ return fallback; }
}
// 把当前工作区（bank/answers/order/idx/cfg）写回当前题库对象
function syncActiveLib(){
  if(!activeId) return;
  let lib = libraries.find(l=>l.id===activeId);
  if(!lib){ lib={id:activeId, name:'未命名题库'}; libraries.push(lib); }
  lib.bank = bank; lib.answers = answers; lib.order = order; lib.idx = idx; lib.cfg = cfg;
  lib.updatedAt = Date.now();
}
function saveLibraries(){
  try{
    syncActiveLib();
    localStorage.setItem(LIBS_KEY, JSON.stringify({libs:libraries, activeId}));
    $('#storage-warning').classList.add('hidden');
    return true;
  }catch(e){
    console.warn('本地存储失败', e);
    $('#storage-warning').textContent='当前进度未能保存，可能是浏览器存储已满或被禁用。请立即点击「备份全部」保存到文件。';
    $('#storage-warning').classList.remove('hidden');
    return false;
  }
}
function save(){ saveLibraries(); }
function saveDraft(){ clearTimeout(draftTimer); draftTimer=setTimeout(save,350); }

// 切换/载入某个题库：先把当前工作区存回去，再把目标题库载入工作区
function activateLib(id){
  syncActiveLib();
  const lib = libraries.find(l=>l.id===id);
  if(!lib) return false;
  activeId = id;
  bank = lib.bank || []; answers = lib.answers || {}; order = lib.order || []; idx = lib.idx || 0;
  cfg = Object.assign({wrongOnly:false, filter:'all', search:''}, lib.cfg || {});
  saveLibraries();
  return true;
}
function activeLib(){ return libraries.find(l=>l.id===activeId); }
function isSubjective(question){
  return question?.type==='short' || question?.type==='essay';
}
function isGraded(question,record){
  return !isSubjective(question) && record?.done && typeof record.correct==='boolean';
}
function isWrong(question,record){
  if(!record || record.known) return false;
  if(record.manualWrong && record.correct==null) return true;
  return isSubjective(question) ? record.manualWrong===true || (record.manualWrong==null && record.done && record.correct===false) : record.done && record.correct===false;
}
function answerStatus(question,record){
  if(!record?.done) return '';
  return isGraded(question,record) ? record.correct ? 'ok' : 'bad' : 'done';
}
function normalizeSavedQuestions(lib){
  let repaired=0;
  (lib.bank || []).forEach((question,index)=>{
    if(!isSubjective(question)) return;
    const record=lib.answers?.[question.id];
    if(record){
      if(typeof record.manualWrong!=='boolean') record.manualWrong=record.correct===false;
      record.correct=null;
    }
    const choice=QuizParser.recoverChoice(question);
    if(!choice) return;
    lib.bank[index]=choice;
    repaired++;
    if(record) Object.assign(record,{picked:[],done:false,skipped:false});
  });
  return repaired;
}
function libStats(lib){
  const b = lib.bank||[];
  const a = lib.answers||{};
  const done = b.filter(q=>a[q.id]&&a[q.id].done).length;
  const pct = b.length ? Math.round(done/b.length*100) : 0;
  const correct=b.filter(q=>isGraded(q,a[q.id]) && a[q.id].correct).length;
  const graded=b.filter(q=>isGraded(q,a[q.id])).length;
  const wrong=b.filter(q=>isWrong(q,a[q.id])).length;
  return {total:b.length, done, pct, correct, graded, wrong};
}

const parseText = text => QuizParser.parseText(text);
const parseJSONText = text => QuizParser.parseJSON(text);
const parseAny = (text, filename) => QuizParser.parse(text, filename);
function buildQuestion(raw){
  return QuizParser.normalize({...raw, question:raw.stem, analysis:Array.isArray(raw.analysis) ? raw.analysis.join('\n') : raw.analysis});
}

/* ================= 刷题主流程 ================= */
function emptyHTML(icon, title, desc, btnId, btnText){
  return `<div class="empty-state"><div class="big">${icon}</div><h2>${title}</h2><p>${desc}</p><button class="primary-btn" id="${btnId}">${btnText}</button></div>`;
}
function visibleIds(){
  let questions=bank;
  const mode=practiceMode();
  if(mode==='wrong') questions=questions.filter(question=>isWrong(question,answers[question.id]));
  if(mode==='unanswered') questions=questions.filter(question=>!answers[question.id]?.done);
  if(mode==='flagged') questions=questions.filter(question=>answers[question.id]?.flagged);
  return questions.map(question=>question.id);
}
function practiceMode(){ return cfg.practiceMode || (cfg.wrongOnly ? 'wrong' : 'all'); }
function setPracticeMode(mode){
  cfg.practiceMode=mode; cfg.wrongOnly=mode==='wrong'; order=[]; idx=0;
  startSession(cfg.orderMode==='random');
}
function startSession(reshuffle){
  const ids = visibleIds();
  if(reshuffle){
    order = shuffle(ids); idx = 0;
  }else{
    const valid = new Set(ids);
    order = order.filter(id=>valid.has(id));
    const existing=new Set(order);
    ids.forEach(id=>{ if(!existing.has(id)) order.push(id); });
    if(idx>=order.length) idx = 0;
  }
  renderQuiz(); save();
}
// 自愈：非错题库模式下，若 order 与题库数量不一致（如导入后未同步），自动对齐
function syncOrderIfNeeded(){
  if(practiceMode()!=='all') return;
  const ids = bank.map(q=>q.id);
  const existing=new Set(order);
  if(order.length !== ids.length || ids.some(id=>!existing.has(id))){
    const valid = new Set(ids);
    order = order.filter(id=>valid.has(id));
    ids.forEach(id=>{ if(!existing.has(id)) order.push(id); });
    if(idx>=order.length) idx = 0;
  }
}
function qById(id){ return bank.find(q=>q.id===id); }

function optClass(q, rec, key){
  if(rec.done){
    if(!QuizParser.hasAnswer(q)) return rec.picked.includes(key) ? 'selected' : '';
    const correctSet = q.type==='multiple' ? (q.answer||[]) : [q.answer];
    const isCorrect = correctSet.includes(key);
    const picked = rec.picked.includes(key);
    if(isCorrect) return 'correct';
    if(picked && !isCorrect) return 'wrongsel';
    return '';
  }
  return rec.picked.includes(key) ? 'selected' : '';
}
function optionsHTML(q, rec){
  if(q.type==='judge'){
    return ['正确','错误'].map(k=>{
      const key = k==='正确'?'✓':(k==='错误'?'✗':k);
      return `<button class="opt ${optClass(q,rec,k)}" data-opt="${k}"><span class="key">${key}</span><span class="txt">${k}</span></button>`;
    }).join('');
  }
  return (q.options||[]).map((text,i)=>{
    const k = String.fromCharCode(65+i);
    return `<button class="opt ${optClass(q,rec,k)}" data-opt="${k}"><span class="key">${k}</span><span class="txt">${esc(text)}</span></button>`;
  }).join('');
}
function blanksHTML(q, rec){
  const ans = Array.isArray(q.answer) ? q.answer : [];
  const marks = (String(q.question).match(/_{2,}|＿+|□/g)||[]).length;
  const n = Math.max(ans.length, marks, 1);
  let h = '';
  for(let i=0;i<n;i++){
    h += `<div class="blank-row"><label>第 ${i+1} 空</label><input class="blank-input" data-blank="${i}" value="${esc((rec.blanks||[])[i]||'')}" placeholder="请输入答案" ${rec.done?'disabled':''}></div>`;
  }
  return h;
}
function answerText(q){
  if(q.type==='single'){
    const k = q.answer || '';
    const t = (q.options||[])[k.charCodeAt(0)-65] || '';
    return k + (t ? '．' + t : '');
  }
  if(q.type==='multiple') return (q.answer||[]).join('、');
  if(q.type==='judge') return q.answer || '—';
  if(q.type==='blank') return (q.answer||[]).join(' / ');
  return q.answer || '原题未提供参考答案';
}
function resultHTML(q, rec){
  const subjective=isSubjective(q);
  let verdict, icon, cls;
  if(rec.correct===true){ verdict='回答正确'; icon='✓'; cls='ok'; }
  else if(rec.correct===false){ verdict='回答错误'; icon='✗'; cls='bad'; }
  else { verdict=QuizParser.hasAnswer(q) ? '请对照参考答案自评' : '缺少有效答案，暂不判分'; icon='i'; cls='neutral'; }
  let sel='';
  if((q.type==='single'||q.type==='multiple'||q.type==='judge')){
    sel = `<div class="ans-line"><span class="lbl">你的答案</span>${esc(rec.picked.join('、')||'未作答')}</div>`;
  }
  let self = '';
  if(!subjective && rec.correct===null && QuizParser.hasAnswer(q)){
    self = `<div class="submit-row"><button class="primary-btn" data-self="1">✓ 我答对了</button><button class="ghost-btn" data-self="0">✗ 我答错了</button></div>`;
  }
  if(subjective){
    const added=isWrong(q,rec);
    self=`<div class="manual-review"><div><strong>${added ? '已加入错题本' : '这道题需要再练一遍吗？'}</strong><p>${added ? '之后可以在错题本中继续复习，也可随时移出。' : '可以手动加入错题本；直接点击下一题不会自动加入。'}</p></div><button class="${added ? 'ghost-btn' : 'primary-btn'}" id="btn-toggle-wrong" aria-pressed="${added}">${glyph(added ? 'check' : 'plus')}${added ? '移出错题本' : '加入错题本'}</button></div>`;
  }
  return `<div class="result-box">
    ${subjective ? '' : `<div class="verdict ${cls}"><span class="icon">${icon}</span>${verdict}</div>`}
    ${sel}
    <div class="ans-line"><span class="lbl">参考答案</span>${QuizParser.hasAnswer(q) ? esc(answerText(q)) : subjective ? '原题未提供参考答案，可在题库管理中补充。' : '原题未提供有效答案，请在题库管理中补充，暂不计入对错统计。'}</div>
    ${q.analysis?`<div class="analysis-line"><span class="lbl" style="font-weight:700;color:#475569">解析：</span>${esc(q.analysis)}</div>`:''}
    ${self}
    <div class="submit-row"><button class="ghost-btn" id="btn-redo">↺ 重做本题</button></div>
  </div>`;
}
function questionHTML(q, rec){
  const btn = rec.done ? '' : `<div class="submit-row">
      ${['single','judge'].includes(q.type) ? '<small>选择后立即显示答案</small>' : `<button class="primary-btn" id="btn-submit">${isSubjective(q) ? '查看参考答案' : '提交答案'}</button>`}
      <button class="ghost-btn" id="btn-reveal">直接看答案</button>
    </div>`;
  let area='';
  if(q.type==='single'||q.type==='multiple'||q.type==='judge') area = `<div class="options">${optionsHTML(q,rec)}</div>`;
  else if(q.type==='blank') area = blanksHTML(q,rec);
  else area = `<textarea class="answer-input" id="subjective" rows="5" placeholder="在这里写下你的答案，提交后对照参考答案…" ${rec.done?'disabled':''}>${esc(rec.text||'')}</textarea>`;

  return `<div class="qcard">
    <div class="qmeta">
      <div class="qnum">第 ${idx+1} 题</div>
      <span class="qtype ${q.type}">${TYPE[q.type].label}</span>
      <span class="qflag"><button id="btn-flag" aria-pressed="${!!rec.flagged}" class="${rec.flagged?'on':''}">${glyph('mark')}${rec.flagged?'已标记':'标记本题'}</button></span>
    </div>
    <div class="qstem">${esc(q.question)}</div>
    ${q.source ? `<div class="question-source">来源：${esc(q.source)}</div>` : ''}
    ${!isSubjective(q) && rec.text ? `<details class="hint"><summary>查看修正题型前的作答</summary><div class="ans-line">${esc(rec.text)}</div></details>` : ''}
    ${area}
    ${btn}
    ${rec.done?resultHTML(q,rec):''}
    <div class="submit-row ${!isSubjective(q) && (isWrong(q,rec) || rec.known) ? '' : 'hidden'}">
      <label style="font-size:12px;color:var(--muted);display:flex;align-items:center;gap:6px;cursor:pointer">
        <input type="checkbox" id="chk-known" ${rec.known?'checked':''}> 标为已掌握，从错题复习中排除
      </label>
    </div>
  </div>`;
}

function renderQuiz(){
  $('#view-manage').classList.add('hidden');
  syncOrderIfNeeded();
  const box = $('#question-container');
  $('#view-home').classList.add('hidden');
  $('#view-quiz').classList.remove('hidden');
  setQuizChrome(true);
  const crumbLib = activeLib();
  $('#view-quiz').classList.toggle('no-order',!order.length || !bank.length);
  if($('#crumb-name')) $('#crumb-name').textContent = crumbLib ? crumbLib.name : '当前题库';

  if(!bank.length){
    $('#quiz-toolbar').classList.add('hidden'); $('#nav-bar').classList.add('hidden');
    box.innerHTML = emptyHTML(glyph('book'),esc(crumbLib.name),'这个题库还没有题目，导入后即可开始练习。','btn-empty-import','＋ 导入题目');
    $('#btn-empty-import').onclick = ()=>openImport();
    updateProgress(); updateWrongBadge(); return;
  }
  if(practiceMode()!=='all' && !order.length){
    $('#quiz-toolbar').classList.add('hidden'); $('#nav-bar').classList.add('hidden');
    const messages={wrong:['暂无待复习错题','客观题答错后自动收录，简答题和大题可手动加入。已掌握的题目会排除。'],unanswered:['全部题目都练过了','可以回到全部题目重做，或到题库管理重置练习进度。'],flagged:['还没有标记题目','练习时点击「标记本题」，方便考前集中回顾。']};
    const message=messages[practiceMode()] || messages.wrong;
    box.innerHTML = emptyHTML(glyph('check'),message[0],message[1],'btn-back-all','← 返回全部题目');
    $('#btn-back-all').onclick = ()=>setPracticeMode('all');
    updateProgress(); updateWrongBadge(); return;
  }
  $('#quiz-toolbar').classList.remove('hidden'); $('#nav-bar').classList.remove('hidden');

  const q = qById(order[idx]);
  if(!q){ startSession(true); return; }
  const rec = answers[q.id] || (answers[q.id]={picked:[], blanks:[], text:'', correct:null, done:false, flagged:false, known:false});
  rec.blanks = rec.blanks || [];
  rec.picked = rec.picked || [];
  box.innerHTML = questionHTML(q, rec);
  bindQuestion(q, rec);
  updateProgress(); updateWrongBadge();
}

function bindQuestion(q, rec){
  $$('.opt').forEach(btn=>{
    btn.onclick = ()=>{
      if(rec.done) return;
      const v = btn.dataset.opt;
      if(q.type==='multiple'){
        const p = rec.picked;
        const at = p.indexOf(v);
        if(at>=0) p.splice(at,1); else p.push(v);
        btn.classList.toggle('selected', at<0);
        saveDraft();
      }else{
        rec.picked = [v];
        submitAnswer(q, rec);   // 单选/判断：选完即出答案（驾考宝典式）
        return;
      }
    };
  });
  $$('.blank-input').forEach(inp=>{
    inp.oninput = ()=>{ rec.blanks[+inp.dataset.blank] = inp.value; saveDraft(); };
  });
  const subj = $('#subjective');
  if(subj) subj.oninput = ()=>{ rec.text = subj.value; saveDraft(); };

  const submit = $('#btn-submit');
  if(submit) submit.onclick = ()=>submitAnswer(q,rec);
  const reveal = $('#btn-reveal');
  if(reveal) reveal.onclick = ()=>{ rec.done=true; rec.correct=null; rec.skipped=true; save(); renderQuiz(); };
  const redo = $('#btn-redo');
  if(redo) redo.onclick = ()=>{
    answers[q.id] = {picked:[], blanks:[], text:'', correct:null, done:false, flagged:rec.flagged, known:isSubjective(q) ? !!rec.known : false, manualWrong:isSubjective(q) && isWrong(q,rec)};
    save(); renderQuiz();
  };
  const flag = $('#btn-flag');
  if(flag) flag.onclick = ()=>{ rec.flagged=!rec.flagged; save(); renderQuiz(); };
  $$('[data-self]').forEach(b=>{
    b.onclick = ()=>{ rec.correct = b.dataset.self==='1'; save(); renderQuiz(); };
  });
  const manualWrong=$('#btn-toggle-wrong');
  if(manualWrong) manualWrong.onclick=()=>{
    rec.manualWrong=!isWrong(q,rec);
    rec.correct=null;
    rec.known=false;
    save(); renderQuiz();
    toast(rec.manualWrong ? '已加入错题本' : '已移出错题本');
  };
  const known = $('#chk-known');
  if(known) known.onchange = ()=>{
    rec.known = known.checked;
    save(); updateWrongBadge(); renderQuiz();
  };
}

function normBlank(s){ return String(s||'').replace(/\s/g,'').toLowerCase(); }
function submitAnswer(q, rec){
  if(rec.done) return;
  if(isSubjective(q)){
    if(!String(rec.text||'').trim()){ toast('请先写下你的答案，或点击「直接看答案」'); return; }
    rec.done=true; rec.correct=null; save(); renderQuiz(); return;
  }
  if(!QuizParser.hasAnswer(q)){
    rec.done=true; rec.correct=null; save(); renderQuiz(); return;
  }
  if(q.type==='single'||q.type==='multiple'||q.type==='judge'){
    if(!rec.picked.length){ toast('请先选择答案'); return; }
    const correctSet = q.type==='multiple' ? (q.answer||[]) : [q.answer];
    const a = rec.picked.slice().sort().join('|');
    const b = correctSet.slice().sort().join('|');
    rec.correct = (a===b);
  }else if(q.type==='blank'){
    const ans = Array.isArray(q.answer)?q.answer:[];
    const blanks = rec.blanks||[];
    if(!blanks.some(x=>String(x||'').trim())){ toast('请先填写答案'); return; }
    rec.correct = ans.length===blanks.length && ans.every((x,i)=>normBlank(x)===normBlank(blanks[i]));
  }
  rec.done = true;
  save(); renderQuiz();
}

function updateProgress(){
  syncOrderIfNeeded();
  const total = order.length;
  const done = order.filter(id=>answers[id]&&answers[id].done).length;
  const pct = total? Math.round(done/total*100):0;
  $('#pnum').textContent=`已做 ${done} / ${total}`;
  $('#pfill').style.width = pct+'%';
  $('#ppct').textContent = pct+'%';
  $('#btn-prev').disabled=idx<=0;
  $('#btn-next').disabled=idx>=total-1;
  $('#practice-order').value=cfg.orderMode || 'sequential';
  $$('#practice-modes button').forEach(button=>{
    button.classList.toggle('active',button.dataset.mode===practiceMode());
    button.setAttribute('aria-pressed',String(button.dataset.mode===practiceMode()));
  });
  const questions=new Map(bank.map(question=>[question.id,question]));
  const gradedIds=order.filter(id=>isGraded(questions.get(id),answers[id]));
  const correct=gradedIds.filter(id=>answers[id].correct).length;
  const graded=gradedIds.length;
  const wrong=graded-correct;
  $('#session-stats').innerHTML=`<span>答对<b class="stat-ok">${correct}</b></span><span>答错<b class="stat-bad">${wrong}</b></span><span>正确率<b>${graded ? Math.round(correct/graded*100)+'%' : '—'}</b></span>`;
  const offset=Math.floor(idx/25)*25;
  $('#mini-card').innerHTML=`<h3>答题卡 <button id="full-card">查看全部 ${glyph('right')}</button></h3><div class="card-grid">${order.slice(offset,offset+25).map((id,index)=>{
    const record=answers[id];
    const status=answerStatus(questions.get(id),record);
    const position=index+offset;
    return `<button class="card-cell ${status} ${position===idx?'cur':''}" data-jump="${position}">${position+1}</button>`;
  }).join('')}</div>`;
  $('#full-card').onclick=openCard;
  $$('[data-jump]').forEach(button=>button.onclick=()=>goTo(+button.dataset.jump));
}
function updateWrongBadge(){
  const n = bank.filter(q=>isWrong(q,answers[q.id])).length;
  $('#wrong-badge').textContent = n;
  $('#btn-wrong').classList.toggle('active',practiceMode()==='wrong');
}
function goTo(i){
  if(i<0 || i>=order.length) return;
  idx=i; save(); renderQuiz();
}

/* ---------- 答题卡 ---------- */
function openCard(){
  const g = $('#card-grid');
  const questions=new Map(bank.map(question=>[question.id,question]));
  g.innerHTML = order.map((id,i)=>{
    const rec = answers[id]||{};
    const cls=i===idx ? 'cur' : answerStatus(questions.get(id),rec);
    return `<button class="card-cell ${cls}" data-i="${i}">${i+1}</button>`;
  }).join('');
  $$('#card-grid .card-cell').forEach(b=> b.onclick=()=>{ goTo(+b.dataset.i); closeModal('modal-card'); });
  openModal('modal-card');
}

/* ================= 题库管理 ================= */
let managePage=1;
const MANAGE_PAGE_SIZE=50;
function renderChips(){
  const counts = {all:bank.length};
  Object.keys(TYPE).forEach(t=>counts[t]=bank.filter(q=>q.type===t).length);
  const labels = {all:'全部'}; Object.keys(TYPE).forEach(t=>labels[t]=TYPE[t].label);
  $('#stat-chips').innerHTML = ['all',...Object.keys(TYPE)].map(t=>
    `<button class="chip" data-f="${t}" style="${cfg.filter===t?'border-color:var(--brand);color:var(--brand-d)':''}">${labels[t]} <b>${counts[t]}</b></button>`
  ).join('');
  $$('#stat-chips .chip').forEach(b=> b.onclick=()=>{ cfg.filter=b.dataset.f; managePage=1; save(); renderManage(); });
}
function renderList(){
  let arr = bank.map((q,i)=>({q,i}));
  if(cfg.filter!=='all') arr = arr.filter(x=>x.q.type===cfg.filter);
  if(cfg.search) arr = arr.filter(x=> (x.q.question+' '+x.q.answer+' '+(x.q.analysis||'')).toLowerCase().includes(cfg.search.toLowerCase()));
  const pages=Math.max(1,Math.ceil(arr.length/MANAGE_PAGE_SIZE));
  managePage=Math.max(1,Math.min(managePage,pages));
  $('#manage-pagination').innerHTML=`<span>共 ${arr.length} 道 · 第 ${managePage} / ${pages} 页</span><button class="mini-btn" id="manage-prev" ${managePage<=1 ? 'disabled' : ''}>上一页</button><button class="mini-btn" id="manage-next" ${managePage>=pages ? 'disabled' : ''}>下一页</button>`;
  $('#manage-prev').onclick=()=>{managePage--;renderList();};
  $('#manage-next').onclick=()=>{managePage++;renderList();};
  if(!arr.length){
    $('#tlist').innerHTML = `<div style="padding:50px;text-align:center;color:var(--muted)">没有符合条件的题目</div>`;
    return;
  }
  $('#tlist').innerHTML = arr.slice((managePage-1)*MANAGE_PAGE_SIZE,managePage*MANAGE_PAGE_SIZE).map(({q,i})=>{
    const ansTxt = (q.type==='single'||q.type==='multiple') ? (Array.isArray(q.answer)?q.answer.join('、'):q.answer) : (Array.isArray(q.answer)?q.answer.join(' / '):q.answer);
    return `<div class="titem">
      <div class="idx">${i+1}</div>
      <div class="body"><div class="q"><span class="qtype ${q.type}" style="margin-right:8px">${TYPE[q.type].short}</span>${esc(q.question)}</div>
      <div class="a">答案：${esc(ansTxt||'—')}</div></div>
      <div class="ops"><button data-edit="${q.id}">编辑</button><button data-del="${q.id}">删除</button></div>
    </div>`;
  }).join('');
  $$('[data-edit]').forEach(b=> b.onclick=()=>openEditor(b.dataset.edit));
  $$('[data-del]').forEach(b=> b.onclick=()=>{
    if(!confirm('确定删除这道题吗？')) return;
    bank = bank.filter(q=>q.id!==b.dataset.del);
    delete answers[b.dataset.del];
    order=order.filter(id=>id!==b.dataset.del);
    save(); renderManage(); toast('已删除');
  });
}
function renderManage(){
  $('#view-home').classList.add('hidden');
  $('#view-quiz').classList.add('hidden');
  $('#view-manage').classList.remove('hidden');
  $('#search-box').value = cfg.search||'';
  renderChips(); renderList(); updateWrongBadge();
}

/* ================= 单题编辑 ================= */
let editId = null;
function openEditor(id){
  editId = id || null;
  const q = id ? qById(id) : null;
  $('#edit-title').textContent = q?'编辑题目':'添加题目';
  const opts = (q&&q.options||[]).join('\n');
  const ans = q ? (Array.isArray(q.answer)?q.answer.join('|'):q.answer) : '';
  $('#edit-body').innerHTML = `
    <div style="display:flex;flex-direction:column;gap:14px">
      <div><label style="font-weight:600;font-size:13px">题型</label>
        <select id="ed-type" style="width:100%;padding:9px;border:1px solid var(--line);border-radius:9px;margin-top:5px">
          ${Object.keys(TYPE).map(t=>`<option value="${t}" ${q&&q.type===t?'selected':''}>${TYPE[t].label}</option>`).join('')}
        </select></div>
      <div><label style="font-weight:600;font-size:13px">题干</label>
        <textarea id="ed-q" rows="3" style="width:100%;padding:10px;border:1px solid var(--line);border-radius:9px;margin-top:5px;font-family:inherit;resize:vertical">${esc(q?q.question:'')}</textarea></div>
      <div id="ed-opt-wrap"><label style="font-weight:600;font-size:13px">选项（每行一个，无需写 A. B.）</label>
        <textarea id="ed-opt" rows="4" style="width:100%;padding:10px;border:1px solid var(--line);border-radius:9px;margin-top:5px;font-family:inherit;resize:vertical" placeholder="第一个选项&#10;第二个选项&#10;第三个选项&#10;第四个选项">${esc(opts)}</textarea></div>
      <div><label style="font-weight:600;font-size:13px">答案</label>
        <input id="ed-a" value="${esc(ans)}" style="width:100%;padding:10px;border:1px solid var(--line);border-radius:9px;margin-top:5px" placeholder="单选填 A；多选填 ABC；判断填 正确/错误；填空用 | 分隔；主观题填参考答案"></div>
      <div><label style="font-weight:600;font-size:13px">解析（选填）</label>
        <textarea id="ed-an" rows="3" style="width:100%;padding:10px;border:1px solid var(--line);border-radius:9px;margin-top:5px;font-family:inherit;resize:vertical">${esc(q?q.analysis:'')}</textarea></div>
    </div>`;
  openModal('modal-edit');
}
function saveEdit(){
  const type = $('#ed-type').value;
  const stem = $('#ed-q').value.trim();
  const options = $('#ed-opt').value.split('\n').map(x=>x.trim()).filter(Boolean);
  const answer = $('#ed-a').value.trim();
  const analysis = $('#ed-an').value.trim();
  const built = buildQuestion({type, stem, options, answer, analysis:analysis?[analysis]:[]});
  if(!built){ toast('题干不能为空'); return; }
  if(editId){
    const index=bank.findIndex(question=>question.id===editId);
    if(index>=0){
      const original=bank[index];
      built.id=editId;
      if(original.source) built.source=original.source;
      if(QuizParser.fingerprint(original)!==QuizParser.fingerprint(built)){
        const previous=answers[editId] || {};
        answers[editId]={picked:[],blanks:[],text:'',correct:null,done:false,flagged:!!previous.flagged,known:!!previous.known};
      }
      bank[index]=built;
    }
  }
  else bank.push(built);
  save(); closeModal('modal-edit'); renderManage(); toast('已保存');
}

/* ================= 导入交互 ================= */
let fileTexts = [];
let sessionAdded = 0;
let importBusy = false;
let modalFocus = null;
function openModal(id){
  modalFocus=document.activeElement;
  const modal=$('#'+id);
  modal.classList.remove('hidden');
  modal.setAttribute('role','dialog');
  modal.setAttribute('aria-modal','true');
  modal.setAttribute('aria-label',modal.querySelector('h3')?.textContent || '对话框');
  document.body.classList.add('modal-open');
  const firstInput=Array.from(modal.querySelectorAll('input:not(.file-input),textarea,select')).find(element=>element.getClientRects().length);
  (firstInput || modal.querySelector('button'))?.focus();
}
function closeModal(id){
  if(id==='modal-import' && importBusy){ toast('文件正在处理中，请稍候'); return; }
  $('#'+id).classList.add('hidden');
  if(!$$('.modal:not(.hidden)').length) document.body.classList.remove('modal-open');
  if(modalFocus?.isConnected) modalFocus.focus();
}
function setImportBusy(busy){
  importBusy=busy;
  ['#btn-import-more','#btn-import-done','#btn-preview-import'].forEach(selector=>$(selector).disabled=busy);
}
function switchTab(name){
  $$('.tab').forEach(t=>t.classList.toggle('active', t.dataset.tab===name));
  $$('.tab-pane').forEach(p=>p.classList.toggle('hidden', p.dataset.pane!==name));
  $('#import-preview').classList.add('hidden');
}
function openImport(){
  fileTexts = []; sessionAdded = 0;
  $('#file-names').textContent=''; $('#doc-status').textContent='';
  $('#paste-area').value=''; $('#json-area').value='';
  $('#import-preview').innerHTML='';
  if($('#file-input')) $('#file-input').value='';
  if($('#folder-input')) $('#folder-input').value='';
  $('#session-count').textContent='0'; $('#session-total').textContent=bank.length;
  $('#import-session').classList.add('hidden');
  const rep=$('#chk-replace'); rep.disabled=false; rep.checked=false;
  $('#replace-label-text').textContent='清空旧题库（仅首次）';
  switchTab('paste'); openModal('modal-import');
}
async function loadScript(src){
  return new Promise((res,rej)=>{
    const s=document.createElement('script');
    const timer=setTimeout(()=>{ s.remove(); rej(new Error('组件加载超时，请检查网络后重试')); },25000);
    s.src=src;
    s.onload=()=>{clearTimeout(timer);res();};
    s.onerror=()=>{clearTimeout(timer);s.remove();rej(new Error('组件加载失败，请检查网络后重试'));};
    document.head.appendChild(s);
  });
}
async function parseWord(file){
  return WordReader.extract(file);
}
async function parsePdf(file){
  if(!window.pdfjsLib){
    await loadScript('https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js');
    pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
  }
  const buf = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({data:buf,isEvalSupported:false}).promise;
  try{
    let out='';
    for(let pageNumber=1;pageNumber<=pdf.numPages;pageNumber++){
      const page=await pdf.getPage(pageNumber);
      const content=await page.getTextContent();
      let previousY=null;
      for(const item of content.items){
        if(typeof item.str!=='string') continue;
        const currentY=item.transform?.[5];
        if(previousY!=null && currentY!=null && Math.abs(currentY-previousY)>5) out+='\n';
        out+=item.str+(item.hasEOL ? '\n' : ' ');
        previousY=currentY;
      }
      out+='\n';
    }
    return out;
  }finally{ await pdf.destroy(); }
}
async function parseExcel(file){
  if(!window.XLSX) await loadScript('https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js');
  const workbook=XLSX.read(await file.arrayBuffer(),{type:'array'});
  return workbook.SheetNames.flatMap(name=>{
    const rows=XLSX.utils.sheet_to_json(workbook.Sheets[name],{header:1,defval:'',raw:false,blankrows:false});
    return QuizParser.fromRows(rows).map(question=>({...question,source:file.name+' / '+name}));
  });
}
// 只负责提取文字，不碰界面——单个上传和批量导入共用，避免批量时互相覆盖
async function extractDocText(file){
  const word=/\.docx?$/i.test(file.name || '');
  const text=word ? await parseWord(file) : await parsePdf(file);
  if(!text?.trim()) throw new Error(word ? '没有提取到正文，请使用含可复制文字的 Word 文档，或复制文档文字后粘贴' : '没有提取到文字，请使用可复制文字的 PDF，暂不支持扫描版 PDF');
  return text;
}
async function handleDoc(file){
  if(importBusy) return;
  if(!/\.(doc|docx|pdf)$/i.test(file.name)){ toast('请选择 .doc、.docx 或 .pdf 文件'); return; }
  setImportBusy(true);
  const st = $('#doc-status');
  st.textContent = '正在解析 '+file.name+' …';
  try{
    const text=await extractDocText(file);
    $('#paste-area').value += ($('#paste-area').value.trim() ? '\n\n' : '')+text;
    switchTab('paste');
    st.textContent = '已提取文字并填入「粘贴文本」，请核对排版后导入。';
    toast('解析完成，已填入「粘贴文本」，核对后导入');
    previewImport();
  }catch(error){
    st.textContent='解析失败：'+error.message;
    toast(error.message);
  }finally{
    setImportBusy(false);
  }
}
async function handleFiles(files){
  if(importBusy) return;
  setImportBusy(true);
  const SUPPORTED = /\.(txt|md|json|csv|tsv|xlsx|xls|doc|docx|pdf)$/i;
  let failCount = 0, skipped = 0, folderHint = false;
  try{
  for(const f of Array.from(files)){
    const nm = (f.name||'').toLowerCase();
    $('#file-names').textContent='正在读取：'+(f.webkitRelativePath || f.name);
    // 直接拖进来的文件夹：没有扩展名、没有大小、没有 MIME 类型
    if(!nm.includes('.') && !f.size && !f.type){ folderHint = true; continue; }
    if(!SUPPORTED.test(nm)){ skipped++; continue; }
    // Word / PDF：提取文字后加入待导入列表，绝不填进粘贴框（否则多个文档会互相覆盖）
    if(/\.(xlsx|xls)$/.test(nm)){
      try{ fileTexts.push({name:f.webkitRelativePath || f.name,questions:await parseExcel(f)}); }
      catch(error){ fileTexts.push({name:f.name,error:'Excel 读取失败：'+error.message}); failCount++; }
      continue;
    }
    if(/\.(doc|docx|pdf)$/.test(nm)){
      try{
        const text=await extractDocText(f);
        const label = f.webkitRelativePath || f.name;
        fileTexts.push({name:label, text});
      }catch(error){
        failCount++;
        fileTexts.push({name:f.webkitRelativePath || f.name,error:error.message});
      }
      continue;
    }
    try{
      const bytes=new Uint8Array(await f.arrayBuffer());
      let text;
      if(bytes[0]===0xFF && bytes[1]===0xFE) text=new TextDecoder('utf-16le').decode(bytes);
      else if(bytes[0]===0xFE && bytes[1]===0xFF) text=new TextDecoder('utf-16be').decode(bytes);
      else{
        try{ text=new TextDecoder('utf-8',{fatal:true}).decode(bytes); }
        catch(error){ text=new TextDecoder('gb18030').decode(bytes); }
      }
      // 从文件夹选入时带上相对路径，方便区分各子文件夹的来源
      const label = f.webkitRelativePath || f.name;
      fileTexts.push({name:label, text});
    }catch(e){ fileTexts.push({name:f.name,error:'文件读取失败：'+e.message}); }
  }
  if(folderHint) toast('不能直接读取文件夹，请点下方的「选择整个文件夹」按钮');
  if(failCount) toast(failCount+' 个文件读取失败，请查看文件列表中的具体原因');
  if(skipped) toast('已跳过 '+skipped+' 个不支持的文件（只认题目文本和 Word/PDF）');
  renderFileNames();
  previewImport();
  }finally{ setImportBusy(false); }
}
function renderFileNames(){
  $('#file-names').innerHTML=fileTexts.map((file,index)=>`<div class="file-row"><span>${esc(file.name)}${file.error ? ' · '+esc(file.error) : ''}</span><button class="mini-btn" data-remove-file="${index}">移除</button></div>`).join('') || '未选择文件';
  $$('[data-remove-file]').forEach(button=>button.onclick=()=>{
    if(importBusy) return;
    fileTexts.splice(Number(button.dataset.removeFile),1); renderFileNames(); previewImport();
  });
}
function collectImport(){
  const tab=$('.tab.active').dataset.tab;
  let parsed=[];
  const errors=[];
  const sources=[];
  const read=(text,name,questions)=>{
    try{
      const result=questions || parseAny(text,name);
      if(!result.length){ errors.push((name || '输入内容')+'：没有识别到题目'); return; }
      parsed.push(...result.map(question=>({...question,...(question.source ? {} : name ? {source:name} : {})})));
      sources.push({name:name || '粘贴内容',count:result.length});
    }catch(error){ errors.push((name || '输入内容')+'：'+error.message); }
  };
  if(tab==='paste' || tab==='json'){
    const text=$(tab==='paste' ? '#paste-area' : '#json-area').value.trim();
    if(text) read(text,tab==='json' ? '粘贴的 JSON.json' : '');
  }else if(tab==='file'){
    fileTexts.forEach(file=>file.error ? errors.push(file.name+'：'+file.error) : read(file.text,file.name,file.questions));
  }else errors.push('请先提取文字，再到「粘贴文本」核对并导入');
  const replace=$('#chk-replace').checked;
  const seen=new Set((replace ? [] : bank).map(QuizParser.fingerprint));
  let duplicates=0;
  if($('#chk-dedupe').checked) parsed=parsed.filter(question=>{
    const fingerprint=QuizParser.fingerprint(question);
    if(seen.has(fingerprint)){duplicates++;return false;}
    seen.add(fingerprint);return true;
  });
  return {questions:parsed,errors,duplicates,sources};
}
function renderImportPreview(result){
  const box=$('#import-preview');
  box.classList.remove('hidden');
  const warnings=result.questions.filter(question=>QuizParser.issues(question).length);
  box.innerHTML=`<div class="preview-heading"><b>待导入 ${result.questions.length} 道题</b><span>跳过重复 ${result.duplicates} 道 · 需核对 ${warnings.length} 道</span></div>
    ${result.sources.map(source=>`<div class="preview-source">${esc(source.name)} · 识别 ${source.count} 道</div>`).join('')}
    ${result.errors.map(error=>`<p class="import-error">${esc(error)}</p>`).join('')}
    ${warnings.length ? '<p class="import-warning">缺少答案的题目可导入练习，但不会自动判分。请在题库管理中补充答案。</p>' : ''}
    <div class="preview-questions">${result.questions.slice(0,20).map((question,index)=>`<details class="preview-item"><summary>${index+1}. <span class="qtype ${question.type}">${TYPE[question.type].short}</span> ${esc(question.question.slice(0,90))}${QuizParser.issues(question).length ? '<span class="warning-tag">需核对</span>' : ''}</summary><div class="preview-detail"><p>${esc(question.question)}</p>${question.options.map((option,optionIndex)=>`<p>${String.fromCharCode(65+optionIndex)}. ${esc(option)}</p>`).join('')}<p><b>答案：</b>${esc(answerText(question)) || '未提供'}</p>${question.analysis ? `<p><b>解析：</b>${esc(question.analysis)}</p>` : ''}${QuizParser.issues(question).map(warning=>`<p class="import-warning">${esc(warning)}</p>`).join('')}</div></details>`).join('')}</div>
    ${result.questions.length>20 ? '<p class="preview-source">此处预览前 20 道，导入后可在题库管理中核对全部题目。</p>' : ''}`;
}
function previewImport(){
  const result=collectImport();
  renderImportPreview(result);
  return result;
}
function doImport(finish){
  if(importBusy) return;
  const result=previewImport();
  if(result.errors.length){ toast('请先处理预览中的错误；失败文件可移除后单独重试'); return; }
  if(!result.questions.length){
    if(result.duplicates){ toast('这些题目已存在，已全部跳过'); return; }
    if(finish && sessionAdded){ finishImport(); return; }
    toast('请先输入或选择题目，再核对预览'); return;
  }
  if($('#chk-replace').checked && bank.length && !confirm('将替换当前题库的 '+bank.length+' 道题及练习进度，确定继续？建议先备份。')) return;
  if($('#chk-replace').checked){ bank=[]; answers={}; order=[]; idx=0; sessionAdded=0; }
  bank=bank.concat(result.questions);
  sessionAdded+=result.questions.length;
  cfg.wrongOnly=false; cfg.practiceMode='all';
  startSession(cfg.orderMode==='random');
  const replace=$('#chk-replace'); replace.checked=false; replace.disabled=true;
  $('#replace-label-text').textContent='本次会话后续均为追加';
  $('#session-count').textContent=sessionAdded;
  $('#session-total').textContent=bank.length;
  $('#import-session').classList.remove('hidden');
  $('#paste-area').value=''; $('#json-area').value='';
  fileTexts=[]; $('#file-names').textContent='';
  ['#file-input','#folder-input'].forEach(selector=>$(selector).value='');
  $('#import-preview').classList.add('hidden');
  if(finish) finishImport();
  else toast('已导入 '+result.questions.length+' 道，跳过重复 '+result.duplicates+' 道，可继续选择文件');
}
function finishImport(){
  closeModal('modal-import');
  startSession(false);
  toast(sessionAdded ? '导入完成，本次共新增 '+sessionAdded+' 道题' : '已结束导入');
}

/* ================= 示例题库 ================= */
const DEMO_TEXT = `[单选] 下列哪一项是 Python 中正确的单行注释符号？
A. //
B. #
C. /* */
D. --
答案：B
解析：Python 使用 # 作为单行注释符号，// 是 C/Java 的注释。

[多选] 下面哪些属于前端开发的三要素？
A. HTML
B. CSS
C. JavaScript
D. Python
答案：ABC
解析：前端三要素是 HTML（结构）、CSS（样式）、JavaScript（行为）。

[判断] 光在空气中的传播速度大于声音的传播速度。
答案：正确
解析：光速约 3×10⁸ m/s，空气中声速约 340 m/s。

[填空] 水的化学式是___，二氧化碳的化学式是___。
答案：H2O|CO2
解析：常见物质的化学式需要牢记。

[简答] 简述牛顿第一定律的内容。
答案：任何物体都要保持匀速直线运动或静止状态，直到外力迫使它改变这种状态为止。
解析：牛顿第一定律又称惯性定律。

[大题] 论述绿色植物光合作用的重要意义。
答案：将无机物合成有机物；把光能转化为化学能储存起来；释放氧气维持大气碳氧平衡；为生物圈提供物质和能量基础。
解析：从物质合成、能量转化、生态平衡三个角度展开。

[单选] 地球自转一周大约需要多长时间？
A. 12 小时
B. 24 小时
C. 30 天
D. 1 年
答案：B
解析：地球自转周期约为 24 小时，即一个太阳日。`;

function loadDemo(){
  $('#paste-area').value=DEMO_TEXT; switchTab('paste'); previewImport();
  toast('已填入示例，请预览后导入');
}

function downloadJSON(filename,data){
  const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json;charset=utf-8'});
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a'); link.href=url; link.download=filename;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function backupLibraries(){
  syncActiveLib();
  downloadJSON('刷题宝典-完整备份-'+new Date().toLocaleDateString('sv-SE')+'.json',{
    format:'brush-backup',version:1,exportedAt:new Date().toISOString(),libs:libraries,activeId
  });
}
function exportBank(){
  downloadJSON((activeLib()?.name || '题库').replace(/[<>:"/\\|?*]/g,'_')+'.json',bank.map(({type,question,options,answer,analysis,source})=>({type,question,options,answer,analysis,source})));
}
async function restoreLibraries(file){
  if(!file) return;
  try{
    const data=JSON.parse(await file.text());
    if(data.format!=='brush-backup' || data.version!==1 || !Array.isArray(data.libs)) throw new Error('请选择「备份全部」生成的完整备份文件');
    if(!data.libs.length) throw new Error('备份中没有题库');
    const restored=data.libs.map(saved=>{
      if(!saved || !Array.isArray(saved.bank) || typeof saved.name!=='string') throw new Error('题库数据格式有误');
      const idMap=new Map();
      const restoredBank=saved.bank.map(question=>{
        const normalized=QuizParser.normalize(question);
        if(!normalized || typeof question.id!=='string' || idMap.has(question.id)) throw new Error('备份存在无效题目或重复编号');
        idMap.set(question.id,normalized.id); return normalized;
      });
      const restoredAnswers={};
      idMap.forEach((newId,oldId)=>{
        const record=saved.answers?.[oldId];
        if(!record || typeof record!=='object') return;
        restoredAnswers[newId]={
          picked:Array.isArray(record.picked) ? record.picked.filter(value=>typeof value==='string') : [],
          blanks:Array.isArray(record.blanks) ? record.blanks.map(value=>String(value ?? '')) : [],
          text:typeof record.text==='string' ? record.text : '',
          correct:typeof record.correct==='boolean' ? record.correct : null,
          done:!!record.done,flagged:!!record.flagged,known:!!record.known,
          ...(typeof record.manualWrong==='boolean' ? {manualWrong:record.manualWrong} : {})
        };
      });
      const restoredOrder=Array.isArray(saved.order) ? [...new Set(saved.order.filter(id=>idMap.has(id)).map(id=>idMap.get(id)))] : [];
      const savedConfig=saved.cfg || {};
      return {
        id:uid(),name:String(saved.name || '恢复的题库').slice(0,40),bank:restoredBank,answers:restoredAnswers,
        order:restoredOrder,idx:Number.isInteger(saved.idx) ? Math.max(0,Math.min(saved.idx,restoredOrder.length-1)) : 0,
        cfg:{wrongOnly:!!savedConfig.wrongOnly,practiceMode:['all','wrong','unanswered','flagged'].includes(savedConfig.practiceMode) ? savedConfig.practiceMode : savedConfig.wrongOnly ? 'wrong' : 'all',orderMode:savedConfig.orderMode==='random' ? 'random' : 'sequential',filter:'all',search:''},
        updatedAt:Date.now()
      };
    });
    const repaired=restored.reduce((count,lib)=>count+normalizeSavedQuestions(lib),0);
    syncActiveLib(); libraries.push(...restored);
    if(!activeId) activateLib(restored[0].id);
    save(); showHome(); toast('已恢复 '+restored.length+' 个题库，'+(repaired ? '已修正 '+repaired+' 道选择题' : '原有题库保留'));
  }catch(error){ toast('恢复失败：'+error.message); }
}

/* ================= 多题库管理 ================= */
function setQuizChrome(visible){
  document.body.classList.toggle('in-practice',visible);
  ['#btn-import','#btn-manage','#btn-export'].forEach(s=>{
    const el=$(s); if(el) el.classList.toggle('hidden', !visible);
  });
}
function showHome(){
  syncActiveLib(); saveLibraries();
  $('#view-home').classList.remove('hidden');
  $('#view-quiz').classList.add('hidden');
  $('#view-manage').classList.add('hidden');
  setQuizChrome(false);
  renderHome();
}
function enterQuizView(){
  $('#view-home').classList.add('hidden');
  $('#view-manage').classList.add('hidden');
  $('#view-quiz').classList.remove('hidden');
  setQuizChrome(true);
  const lib = activeLib();
  $('#crumb-name').textContent = lib ? lib.name : '当前题库';
  startSession(false);
}
function renderHome(){
  const grid = $('#lib-grid');
  const recent=activeLib();
  $('#today').textContent=new Date().toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'long'}).replace('星期','  ·  星期');
  $('#welcome').textContent=recent ? `最近练习：${recent.name} · 已做 ${libStats(recent).done} / ${recent.bank.length} 题` : '导入老师的题库，答完一题就能看解析。';
  $('#hero-start').innerHTML=recent ? `继续练习 ${glyph('arrow')}` : `${glyph('plus')} 新建题库`;
  $('#hero-start').onclick=()=>recent ? openLib(recent.id) : openLibModal(null);
  $('#hero-demo').classList.toggle('hidden',!!recent);
  $('#library-section').classList.toggle('fresh',!recent);
  $('#lib-count').textContent=libraries.length;
  const totals=libraries.reduce((total,lib)=>{
    const stats=libStats(lib);
    ['total','done','wrong'].forEach(key=>total[key]+=stats[key]);
    return total;
  },{total:0,done:0,wrong:0});
  $('#dashboard').innerHTML=[['科目题库',libraries.length,'books'],['题目总数',totals.total,'stack'],['已练习',totals.done,'check'],['待复习错题',totals.wrong,'error']].map(([label,value,icon],index)=>`<div class="dashboard-card tone-${index}"><i>${glyph(icon)}</i><div><span>${label}</span><strong>${value.toLocaleString()}</strong></div></div>`).join('');
  grid.innerHTML = libraries.map((lib,index)=>{
    const st = libStats(lib);
    const cur = lib.id===activeId;
    return `<div class="lib-card tone-${index%4}" data-lib="${esc(lib.id)}">
      <button class="lib-open" aria-label="练习${esc(lib.name)}">
        <span class="cover">${glyph('book')}</span>
        <span class="lib-title"><strong>${esc(lib.name)}</strong><small>${st.total} 道题 · ${st.wrong} 道错题${cur?' · 最近练习':''}</small></span>
        <span class="lib-progress"><span>已做 ${st.done} / ${st.total}<b>${st.pct}%</b></span><span class="lib-bar"><i style="width:${st.pct}%"></i></span></span>
        <span class="lib-foot"><span>正确率 ${st.graded ? Math.round(st.correct/st.graded*100)+'%' : '—'}</span><b>${st.total ? st.done?'继续练习':'开始练习':'进入题库'} ${glyph('arrow')}</b></span>
      </button>
      <details class="menu"><summary aria-label="题库操作">${glyph('more')}</summary><div class="menu-list">
        <button data-act="rename">${glyph('edit')}重命名</button><button class="danger" data-act="delete">${glyph('trash')}删除</button>
      </div></details>
    </div>`;
  }).join('');
  $$('#lib-grid [data-lib]').forEach(card=>{
    const id=card.dataset.lib;
    card.querySelector('.lib-open').onclick=()=>openLib(id);
    card.querySelector('[data-act="rename"]').onclick=()=>openLibModal(id);
    card.querySelector('[data-act="delete"]').onclick=()=>deleteLib(id);
  });
}
function openLib(id){
  if(!activateLib(id)){ toast('题库不存在'); return; }
  enterQuizView();
  window.scrollTo(0,0);
}
let editingLibId = null;
let importTarget='paste';
function openLibModal(id,tab){
  importTarget=tab || 'paste';
  editingLibId = id || null;
  const lib = id ? libraries.find(l=>l.id===id) : null;
  $('#lib-modal-title').textContent = lib ? '重命名题库' : tab ? '导入到题库' : '新建题库';
  $('#btn-save-lib').textContent = lib ? '保存' : '创建并导入';
  $('#existing-libs').innerHTML=tab && libraries.length ? '<h4>或选择已有题库</h4>'+libraryChoices(libraries) : '';
  $$('#existing-libs button').forEach(button=>button.onclick=()=>{
    closeModal('modal-lib');openLib(button.dataset.choose);openImport();switchTab(tab);
  });
  $('#lib-name-input').value = lib ? lib.name : '';
  openModal('modal-lib');
  // 弹窗刚显示时焦点容易被面板框架抢走，延迟两帧再聚焦，确保输入框真正拿到键盘焦点
  const el = $('#lib-name-input');
  setTimeout(()=>{ try{ el.focus({preventScroll:true}); }catch(_){ el.focus(); } }, 0);
  requestAnimationFrame(()=>requestAnimationFrame(()=>{ try{ el.focus({preventScroll:true}); }catch(_){ el.focus(); } }));
}
function saveLib(){
  const name = $('#lib-name-input').value.trim();
  if(!name){ toast('请输入题库名称'); return; }
  if(editingLibId){
    const lib = libraries.find(l=>l.id===editingLibId);
    if(lib){ lib.name = name; lib.updatedAt = Date.now(); }
    saveLibraries(); closeModal('modal-lib'); renderHome();
    if(!$('#view-quiz').classList.contains('hidden')) $('#crumb-name').textContent = name;
    toast('已重命名为「'+name+'」');
  }else{
    syncActiveLib();
    const id = uid();
    libraries.push({id, name, bank:[], answers:{}, order:[], idx:0, cfg:{wrongOnly:false,filter:'all',search:''}, updatedAt:Date.now()});
    saveLibraries(); closeModal('modal-lib');
    activateLib(id); renderHome(); enterQuizView();
    openImport();switchTab(importTarget);
  }
  editingLibId = null;
}
function deleteLib(id){
  const lib = libraries.find(l=>l.id===id);
  if(!lib) return;
  if(!confirm('确定删除题库「'+lib.name+'」吗？该题库的题目和刷题进度都会一起删除，无法恢复。')) return;
  const wasActive = (id===activeId);
  libraries = libraries.filter(l=>l.id!==id);
  if(wasActive){
    activeId = null;
    if(libraries.length){
      activateLib(libraries[0].id);
    }else{
      bank=[]; answers={}; order=[]; idx=0; cfg={wrongOnly:false,filter:'all',search:''};
    }
  }
  saveLibraries(); renderHome();
  toast('已删除题库「'+lib.name+'」');
}

/* ================= 事件绑定与初始化 ================= */
function libraryChoices(items,match){
  return items.map(lib=>{
    const count=match ? lib.bank.filter(question=>match(lib.answers?.[question.id],question)).length : lib.bank.length;
    return count || !match ? `<button class="choice" data-choose="${esc(lib.id)}">${glyph('book')}<span>${esc(lib.name)}</span><small>${count} 题</small>${glyph('right')}</button>` : '';
  }).join('');
}
function showReview(mode){
  syncActiveLib();
  const wrong=mode==='wrong';
  $('#info-title').textContent=wrong?'错题本':'我的标记';
  $('#info-body').innerHTML=libraryChoices(libraries,(record,question)=>wrong ? isWrong(question,record) : record?.flagged)
    || `<div class="empty-state">${glyph(wrong?'check':'mark')}<p>${wrong?'暂时没有错题。客观题答错后自动收录，简答题和大题可手动加入。':'还没有标记。在练习中点击「标记本题」即可收藏。'}</p></div>`;
  $$('#info-body button').forEach(button=>button.onclick=()=>{
    closeModal('modal-info');activateLib(button.dataset.choose);setPracticeMode(mode);window.scrollTo(0,0);
  });
  openModal('modal-info');
}
function showHelp(){
  $('#info-title').textContent='使用帮助与格式说明';
  $('#info-body').innerHTML=`<h4>导入题库</h4><p>新建题库后可粘贴文本，或上传 Word（.doc / .docx）、PDF 和表格。Word 正文解析无需联网，文档需包含可复制的文字。导入前请预览题目和答案。</p>
  <pre>[多选] 下列哪些属于编程语言？\nA. Python\nB. Java\nC. Photoshop\n答案：AB\n解析：前两项是编程语言。</pre>
  <p>表格首行可用：题型、题干、选项A～H、答案、解析。多空答案用 | 分隔。</p>
  <h4>练习与复习</h4><p>单选和判断题点选后立即判分，多选和填空题点提交。客观题答错后自动进入错题本。简答题和大题只展示参考答案，不判断对错、不计入正确率；可点击「加入错题本」手动收录，直接下一题不会自动加入。点击「重做本题」可再次练习。</p>
  <h4>保存进度</h4><p>数据保存在本机浏览器。清理缓存或更换设备前，请在「数据管理」中备份全部题库。</p>`;
  openModal('modal-info');
}
function bindEvents(){
  $$('[data-icon]').forEach(element=>element.insertAdjacentHTML('afterbegin',glyph(element.dataset.icon)));
  $$('.x').forEach(button=>button.setAttribute('aria-label','关闭'));
  $('#brand-home').onclick=showHome;
  $('#nav-errors').onclick=()=>showReview('wrong');
  $('#nav-marks').onclick=()=>showReview('flagged');
  $('#btn-help').onclick=$('#import-guide').onclick=showHelp;
  $('#hero-demo').onclick=()=>{
    const id=uid();
    libraries.push({id,name:'综合练习 · 示例',bank:parseText(DEMO_TEXT),order:[],idx:0,answers:{},cfg:{}});
    openLib(id);
  };
  $$('[data-quick]').forEach(button=>button.onclick=()=>openLibModal(null,button.dataset.quick));
  function layout(rows){
    $('#lib-grid').classList.toggle('rows',rows);
    $('#view-grid').setAttribute('aria-pressed',String(!rows));
    $('#view-rows').setAttribute('aria-pressed',String(rows));
  }
  layout(false);
  $('#view-grid').onclick=()=>layout(false);
  $('#view-rows').onclick=()=>layout(true);
  document.addEventListener('click',event=>{
    $$('.menu[open]').forEach(menu=>{if(!menu.querySelector('summary').contains(event.target)) menu.open=false;});
  });
  $('#btn-backup').onclick=backupLibraries;
  $('#btn-export').onclick=exportBank;
  $('#btn-restore').onclick=()=>$('#restore-input').click();
  $('#restore-input').onchange=async event=>{ await restoreLibraries(event.target.files[0]); event.target.value=''; };
  $('#btn-preview-import').onclick=previewImport;
  ['#chk-dedupe','#chk-replace'].forEach(selector=>$(selector).onchange=()=>{
    if(!$('#import-preview').classList.contains('hidden')) previewImport();
  });
  ['#paste-area','#json-area'].forEach(selector=>$(selector).addEventListener('input',()=>$('#import-preview').classList.add('hidden')));
  $$('#practice-modes button').forEach(button=>button.onclick=()=>setPracticeMode(button.dataset.mode));
  $('#practice-order').onchange=event=>{
    cfg.orderMode=event.target.value; order=[]; idx=0;
    startSession(cfg.orderMode==='random');
  };
  $('#btn-reset-progress').onclick=()=>{
    if(!confirm('重置当前题库的作答、标记和已掌握状态？题目会保留。')) return;
    answers={}; order=[]; idx=0; cfg.practiceMode='all'; cfg.wrongOnly=false;
    save(); renderManage(); toast('练习进度已重置');
  };
  window.addEventListener('pagehide',()=>{clearTimeout(draftTimer);save();});
  $('#btn-home').onclick = showHome;
  $('#btn-crumb').onclick = showHome;
  $('#btn-new-lib').onclick = ()=>openLibModal(null);
  $('#btn-save-lib').onclick = saveLib;
  $('#lib-name-input').onkeydown = e=>{ if(e.key==='Enter'){ e.preventDefault(); e.stopPropagation(); saveLib(); } };

  // 内嵌预览面板里，首次点击常只激活面板、焦点没落到输入框（表现为光标变了却打不了字）。
  // 点击任意输入框/文本域时，除默认行为外再延迟补一次 focus，把焦点抢回来。
  document.addEventListener('mousedown', e=>{
    const t = e.target;
    if(t && (t.tagName==='INPUT' || t.tagName==='TEXTAREA') && !t.disabled){
      setTimeout(()=>{ try{ if(document.activeElement!==t) t.focus({preventScroll:true}); }catch(_){ } }, 0);
    }
  }, true);
  $('#btn-import').onclick = openImport;
  $('#btn-manage').onclick = renderManage;
  $('#btn-back-quiz').onclick = ()=>{ $('#view-manage').classList.add('hidden'); renderQuiz(); };
  $('#btn-shuffle').onclick = ()=>{ cfg.orderMode='random'; startSession(true); toast('已重新打乱题目'); };
  $('#btn-card').onclick = openCard;
  $('#btn-prev').onclick = ()=>goTo(idx-1);
  $('#btn-next').onclick = ()=>goTo(idx+1);

  $$('[data-close]').forEach(b=> b.onclick=()=>closeModal(b.dataset.close));
  $$('.modal').forEach(m=> m.addEventListener('click', e=>{ if(e.target===m) closeModal(m.id); }));
  $$('.tab').forEach(t=> t.onclick=()=>switchTab(t.dataset.tab));

  $('#btn-insert-demo').onclick = ()=>{ $('#paste-area').value = DEMO_TEXT; toast('已填入示例格式，可在此基础上修改'); };
  $('#btn-load-example').onclick = loadDemo;
  $('#btn-import-more').onclick = ()=>doImport(false);
  $('#btn-import-done').onclick = ()=>doImport(true);

  const fi=$('#file-input'), dz=$('#drop-zone');
  dz.onclick = ()=>fi.click();
  fi.onchange = ()=>handleFiles(fi.files);
  const folderInput=$('#folder-input');
  if(folderInput){
    $('#btn-folder').onclick = ()=>folderInput.click();
    folderInput.onchange = ()=>handleFiles(folderInput.files);
  }
  ['dragover','dragenter'].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.style.borderColor='var(--brand)';}));
  ['dragleave','drop'].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.style.borderColor='';}));
  dz.addEventListener('drop', e=>handleFiles(e.dataTransfer.files));

  const di=$('#doc-input'), dz2=$('#drop-zone-doc');
  dz2.onclick = ()=>di.click();
  di.onchange = ()=>{ if(di.files[0]) handleDoc(di.files[0]); };
  ['dragover','dragenter'].forEach(ev=>dz2.addEventListener(ev,e=>{e.preventDefault();dz2.style.borderColor='var(--brand)';}));
  ['dragleave','drop'].forEach(ev=>dz2.addEventListener(ev,e=>{e.preventDefault();dz2.style.borderColor='';}));
  dz2.addEventListener('drop', e=>{ if(e.dataTransfer.files[0]) handleDoc(e.dataTransfer.files[0]); });

  $('#btn-add-one').onclick = ()=>openEditor(null);
  $('#btn-save-edit').onclick = saveEdit;
  $('#btn-clear').onclick = ()=>{
    if(!confirm('确定清空整个题库吗？此操作不可恢复。')) return;
    bank=[]; answers={}; order=[]; idx=0; save(); renderManage(); toast('题库已清空');
  };
  let st;
  $('#search-box').oninput = e=>{ cfg.search=e.target.value; managePage=1; clearTimeout(st); st=setTimeout(renderList,150); };

  document.addEventListener('keydown', e=>{
    const menu=$('.menu[open]');
    if(menu){if(e.key==='Escape'){menu.open=false;menu.querySelector('summary').focus();}return;}
    const modal=$('.modal:not(.hidden)');
    if(modal){
      if(e.key==='Escape'){e.preventDefault();closeModal(modal.id);}
      if(e.key==='Tab'){
        const focusable=Array.from(modal.querySelectorAll('button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled),[tabindex="0"]')).filter(element=>element.getClientRects().length);
        const first=focusable[0], last=focusable[focusable.length-1];
        if(e.shiftKey && document.activeElement===first){ e.preventDefault();last?.focus(); }
        else if(!e.shiftKey && document.activeElement===last){e.preventDefault();first?.focus();}
      }
      return;
    }
    if($('#view-quiz').classList.contains('hidden') || e.ctrlKey || e.metaKey || e.altKey) return;
    if(['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName)) return;
    if(['BUTTON','SUMMARY'].includes(document.activeElement.tagName) && ['Enter',' '].includes(e.key) && !document.activeElement.matches('.opt')) return;
    if(e.key==='ArrowLeft'){e.preventDefault();goTo(idx-1);}
    if(e.key==='ArrowRight'){e.preventDefault();goTo(idx+1);}
    if(/^[a-h]$/i.test(e.key)){
      const question=qById(order[idx]);
      const key=question?.type==='judge' ? ({A:'正确',B:'错误'}[e.key.toUpperCase()]) : e.key.toUpperCase();
      if(key) $(`[data-opt="${key}"]`)?.click();
    }
    if(e.key==='Enter'){
      e.preventDefault();
      if(answers[order[idx]]?.done) goTo(idx+1); else $('#btn-submit')?.click();
    }
    if(e.key===' '){e.preventDefault();$('#btn-reveal')?.click();}
  });
}
function init(){
  const data = load(LIBS_KEY, null);
  if(data && Array.isArray(data.libs)){
    libraries = data.libs;
    activeId = data.activeId;
  }else{
    // 迁移旧版单题库数据：保留原有题目和进度，命名为「默认题库」
    const oldBank = load(STORE_KEY, []) || [];
    const prog = load(PROG_KEY, {}) || {};
    const oldCfg = load(CFG_KEY, {}) || {};
    if(oldBank.length || Object.keys(prog).length){
      const id = uid();
      libraries = [{ id, name:'默认题库', bank:oldBank, answers:prog.answers||{}, order:prog.order||[], idx:prog.idx||0,
        cfg:Object.assign({wrongOnly:false,filter:'all',search:''}, oldCfg), updatedAt:Date.now() }];
      activeId = id;
    }else{
      libraries = []; activeId = null;
    }
  }
  // 直接把目标题库载入工作区。此处不能调用 activateLib——那会先用空工作区
  // 覆盖刚读出的存档。activateLib 只用于「在有效工作区状态下切换题库」。
  const repaired=libraries.reduce((count,lib)=>count+normalizeSavedQuestions(lib),0);
  const target = libraries.find(l=>l.id===activeId) || libraries[0];
  if(target){
    activeId = target.id;
    bank = target.bank || []; answers = target.answers || {};
    order = target.order || []; idx = target.idx || 0;
    cfg = Object.assign({wrongOnly:false,filter:'all',search:''}, target.cfg || {});
  }else{
    bank=[]; answers={}; order=[]; idx=0; cfg={wrongOnly:false,filter:'all',search:''}; activeId=null;
  }
  bindEvents();
  showHome();   // 启动进入主页，用户选择题库后再刷题
  if(repaired) toast('已从旧题干中拆出选项，修正了 '+repaired+' 道选择题');
}
init();
