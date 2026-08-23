/* 月子护理站 —— 月子中心医护人员的产妇/新生儿护理记录 PWA */
(function () {
  'use strict';

  /* ---------------- 工具 ---------------- */
  const $ = (sel, el) => (el || document).querySelector(sel);
  const $$ = (sel, el) => Array.from((el || document).querySelectorAll(sel));
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function toLocalInput(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function fmtTime(iso) {
    const d = new Date(iso);
    return pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function fmtDate(iso) {
    const d = new Date(iso);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function fmtDateTime(iso) { return fmtDate(iso) + ' ' + fmtTime(iso); }
  function dayLabel(iso) {
    const d = new Date(iso); const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const that = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const diff = Math.round((today - that) / 86400000);
    if (diff === 0) return '今天 ' + fmtDate(iso);
    if (diff === 1) return '昨天 ' + fmtDate(iso);
    return fmtDate(iso);
  }
  function daysSince(iso) {
    if (!iso) return null;
    const d = new Date(iso + (iso.length <= 10 ? 'T00:00' : ''));
    return Math.floor((Date.now() - d.getTime()) / 86400000) + 1; // 出生/分娩当天算第1天
  }
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast._h);
    toast._h = setTimeout(() => { t.hidden = true; }, 2200);
  }

  /* ---------------- 记录类型配置 ---------------- */
  const RECORD_TYPES = {
    mother: {
      vitals: {
        label: '生命体征', ico: '🌡️',
        fields: [
          { key: 'temp', label: '体温', type: 'number', unit: '℃', step: '0.1', min: 30, max: 45 },
          { key: 'sys', label: '收缩压', type: 'number', unit: 'mmHg', min: 50, max: 260 },
          { key: 'dia', label: '舒张压', type: 'number', unit: 'mmHg', min: 30, max: 160 },
          { key: 'pulse', label: '脉搏', type: 'number', unit: '次/分', min: 20, max: 220 },
        ],
        summary: (d) => [d.temp != null ? d.temp + '℃' : '', d.sys != null && d.dia != null ? d.sys + '/' + d.dia + 'mmHg' : '', d.pulse != null ? '脉搏' + d.pulse : ''].filter(Boolean).join('，'),
        alerts: (d) => {
          const a = [];
          if (d.temp >= 38) a.push({ level: 'danger', msg: '发热 ' + d.temp + '℃' });
          else if (d.temp >= 37.5) a.push({ level: 'warn', msg: '体温偏高 ' + d.temp + '℃' });
          if (d.sys >= 140 || d.dia >= 90) a.push({ level: 'warn', msg: '血压偏高 ' + d.sys + '/' + d.dia });
          if (d.pulse > 110) a.push({ level: 'warn', msg: '心率偏快 ' + d.pulse });
          return a;
        },
      },
      lochia: {
        label: '恶露观察', ico: '🩸',
        fields: [
          { key: 'amount', label: '量', type: 'select', options: ['少量', '中等', '较多'] },
          { key: 'color', label: '颜色', type: 'select', options: ['鲜红色', '暗红色', '浆液性', '白色'] },
          { key: 'odor', label: '气味', type: 'select', options: ['无异味', '有异味'] },
          { key: 'note', label: '备注', type: 'textarea' },
        ],
        summary: (d) => [d.amount, d.color, d.odor === '有异味' ? '有异味' : ''].filter(Boolean).join('，'),
        alerts: (d) => {
          const a = [];
          if (d.odor === '有异味') a.push({ level: 'danger', msg: '恶露有异味，警惕感染' });
          if (d.amount === '较多' && d.color === '鲜红色') a.push({ level: 'warn', msg: '恶露量较多且色鲜红' });
          return a;
        },
      },
      wound: {
        label: '伤口护理', ico: '🩹',
        fields: [
          { key: 'site', label: '部位', type: 'select', options: ['剖宫产腹部切口', '会阴侧切/裂伤', '无伤口'] },
          { key: 'condition', label: '愈合情况', type: 'select', options: ['愈合良好', '轻度红肿', '红肿伴渗液', '裂开'] },
          { key: 'action', label: '处理措施', type: 'text', placeholder: '如：碘伏消毒、更换敷料' },
          { key: 'note', label: '备注', type: 'textarea' },
        ],
        summary: (d) => [d.site, d.condition].filter(Boolean).join('，'),
        alerts: (d) => (d.condition === '红肿伴渗液' || d.condition === '裂开') ? [{ level: 'danger', msg: '伤口' + d.condition + '，请通知医生' }] : (d.condition === '轻度红肿' ? [{ level: 'warn', msg: '伤口轻度红肿' }] : []),
      },
      breast: {
        label: '乳房护理', ico: '🤱',
        fields: [
          { key: 'condition', label: '状况', type: 'select', options: ['正常', '胀奶', '硬块', '乳头皲裂', '红肿热痛（乳腺炎征兆）'] },
          { key: 'action', label: '处理措施', type: 'text', placeholder: '如：热敷按摩、协助排乳' },
          { key: 'note', label: '备注', type: 'textarea' },
        ],
        summary: (d) => [d.condition, d.action].filter(Boolean).join('，'),
        alerts: (d) => d.condition === '红肿热痛（乳腺炎征兆）' ? [{ level: 'danger', msg: '乳腺炎征兆，请通知医生' }] : (d.condition === '硬块' ? [{ level: 'warn', msg: '乳房有硬块' }] : []),
      },
      medication: {
        label: '用药记录', ico: '💊',
        fields: [
          { key: 'drug', label: '药名', type: 'text', required: true },
          { key: 'dose', label: '剂量', type: 'text', placeholder: '如：1片 / 5ml' },
          { key: 'route', label: '途径', type: 'select', options: ['口服', '外用', '静脉', '肌注'] },
          { key: 'note', label: '备注', type: 'textarea' },
        ],
        summary: (d) => [d.drug, d.dose, d.route].filter(Boolean).join(' '),
        alerts: () => [],
      },
      mood: {
        label: '睡眠与情绪', ico: '🌙',
        fields: [
          { key: 'sleep', label: '近24小时睡眠', type: 'number', unit: '小时', step: '0.5', min: 0, max: 24 },
          { key: 'mood', label: '情绪状态', type: 'select', options: ['良好', '一般', '低落', '焦虑', '烦躁易怒'] },
          { key: 'note', label: '备注', type: 'textarea' },
        ],
        summary: (d) => [d.sleep != null ? '睡眠' + d.sleep + 'h' : '', d.mood ? '情绪' + d.mood : ''].filter(Boolean).join('，'),
        alerts: (d) => (['低落', '焦虑', '烦躁易怒'].includes(d.mood)) ? [{ level: 'warn', msg: '情绪' + d.mood + '，注意心理疏导' }] : [],
      },
      note: {
        label: '护理备注', ico: '📝',
        fields: [{ key: 'note', label: '内容', type: 'textarea', required: true }],
        summary: (d) => d.note || '',
        alerts: () => [],
      },
    },
    baby: {
      feeding: {
        label: '喂养', ico: '🍼',
        fields: [
          { key: 'method', label: '方式', type: 'select', options: ['母乳亲喂', '瓶喂母乳', '配方奶', '混合喂养'], required: true },
          { key: 'duration', label: '亲喂时长', type: 'number', unit: '分钟', min: 0, max: 180 },
          { key: 'amount', label: '奶量', type: 'number', unit: 'ml', min: 0, max: 500 },
          { key: 'burp', label: '拍嗝', type: 'select', options: ['已拍嗝', '未拍嗝'] },
          { key: 'note', label: '备注', type: 'textarea', placeholder: '吐奶/呛奶等情况' },
        ],
        summary: (d) => [d.method, d.duration ? d.duration + '分钟' : '', d.amount ? d.amount + 'ml' : ''].filter(Boolean).join('，'),
        alerts: () => [],
      },
      diaper: {
        label: '大小便', ico: '🚼',
        fields: [
          { key: 'pee', label: '小便', type: 'number', unit: '次', min: 0, max: 20, def: 1 },
          { key: 'poo', label: '大便', type: 'number', unit: '次', min: 0, max: 20, def: 0 },
          { key: 'stool', label: '大便性状', type: 'select', options: ['黄色糊状', '金黄色软便', '绿色便', '稀水样', '干结', '胎便', '无大便'] },
          { key: 'note', label: '备注', type: 'textarea' },
        ],
        summary: (d) => ['小便' + (d.pee || 0) + '次', '大便' + (d.poo || 0) + '次', d.poo > 0 && d.stool ? d.stool : ''].filter(Boolean).join('，'),
        alerts: (d) => d.stool === '稀水样' && d.poo > 0 ? [{ level: 'warn', msg: '大便稀水样，注意观察' }] : [],
      },
      vitals: {
        label: '体温', ico: '🌡️',
        fields: [{ key: 'temp', label: '体温', type: 'number', unit: '℃', step: '0.1', min: 30, max: 43, required: true }],
        summary: (d) => d.temp + '℃',
        alerts: (d) => {
          if (d.temp >= 38) return [{ level: 'danger', msg: '发热 ' + d.temp + '℃，请通知医生' }];
          if (d.temp >= 37.5) return [{ level: 'warn', msg: '体温偏高 ' + d.temp + '℃' }];
          if (d.temp < 36) return [{ level: 'danger', msg: '体温偏低 ' + d.temp + '℃，注意保暖复测' }];
          return [];
        },
      },
      jaundice: {
        label: '黄疸监测', ico: '💛',
        fields: [
          { key: 'value', label: '经皮胆红素', type: 'number', unit: 'mg/dL', step: '0.1', min: 0, max: 40, required: true },
          { key: 'site', label: '测量部位', type: 'select', options: ['额头', '面颊', '胸部'] },
          { key: 'note', label: '备注', type: 'textarea' },
        ],
        summary: (d) => d.value + ' mg/dL' + (d.site ? '（' + d.site + '）' : ''),
        alerts: (d) => {
          if (d.value >= 15) return [{ level: 'danger', msg: '黄疸值 ' + d.value + ' 偏高，建议就医评估' }];
          if (d.value >= 12) return [{ level: 'warn', msg: '黄疸值 ' + d.value + '，加强监测' }];
          return [];
        },
      },
      weight: {
        label: '体重', ico: '⚖️',
        fields: [{ key: 'weight', label: '体重', type: 'number', unit: 'g', min: 500, max: 15000, required: true }],
        summary: (d) => d.weight + ' g',
        alerts: () => [],
      },
      care: {
        label: '日常护理', ico: '🛁',
        fields: [
          { key: 'items', label: '项目', type: 'checks', options: ['洗澡', '抚触', '脐带护理', '游泳', '臀部护理', '口腔清洁'] },
          { key: 'cord', label: '脐部情况', type: 'select', options: ['干燥清洁', '少量分泌物', '红肿/渗液', '已脱落'] },
          { key: 'note', label: '备注', type: 'textarea' },
        ],
        summary: (d) => [(d.items || []).join('、'), d.cord && d.cord !== '干燥清洁' ? '脐部' + d.cord : ''].filter(Boolean).join('，'),
        alerts: (d) => d.cord === '红肿/渗液' ? [{ level: 'danger', msg: '脐部红肿/渗液，警惕感染' }] : [],
      },
      note: {
        label: '护理备注', ico: '📝',
        fields: [{ key: 'note', label: '内容', type: 'textarea', required: true }],
        summary: (d) => d.note || '',
        alerts: () => [],
      },
    },
  };

  function recordAlerts(rec) {
    const conf = RECORD_TYPES[rec.subjectType] && RECORD_TYPES[rec.subjectType][rec.type];
    if (!conf || !conf.alerts) return [];
    try { return conf.alerts(rec.data || {}) || []; } catch (e) { return []; }
  }
  function recordSummary(rec) {
    const conf = RECORD_TYPES[rec.subjectType] && RECORD_TYPES[rec.subjectType][rec.type];
    if (!conf) return '';
    try { return conf.summary(rec.data || {}) || ''; } catch (e) { return ''; }
  }
  function recordMeta(rec) {
    return (RECORD_TYPES[rec.subjectType] && RECORD_TYPES[rec.subjectType][rec.type]) || { label: rec.type, ico: '📄' };
  }

  /* ---------------- 全局状态 ---------------- */
  const state = {
    tab: 'home',
    subView: null, // {name:'person', type, id}
    cache: { mothers: [], babies: [], records: [] },
  };

  function getRecorder() { return localStorage.getItem('yz_recorder') || ''; }
  function setRecorder(name) {
    localStorage.setItem('yz_recorder', name || '');
    $('#recorderChip').textContent = '👩‍⚕️ ' + (name || '未选择');
  }

  async function refreshCache() {
    const [mothers, babies, records] = await Promise.all([DB.all('mothers'), DB.all('babies'), DB.all('records')]);
    records.sort((a, b) => (a.time < b.time ? 1 : -1));
    state.cache = { mothers, babies, records };
  }

  function subjectOf(rec) {
    const list = rec.subjectType === 'mother' ? state.cache.mothers : state.cache.babies;
    return list.find((p) => p.id === rec.subjectId);
  }
  function subjectName(rec) {
    const p = subjectOf(rec);
    if (!p) return '（已删除）';
    if (rec.subjectType === 'baby') {
      const m = state.cache.mothers.find((x) => x.id === p.motherId);
      return '👶 ' + p.name + (m ? '（' + m.name + '之宝）' : '');
    }
    return '👩 ' + p.name + (p.room ? ' · ' + p.room : '');
  }

  /* ---------------- 弹窗表单 ---------------- */
  function openModal(html) {
    const bd = $('#modalBackdrop');
    $('#modalSheet').innerHTML = html;
    bd.hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function closeModal() {
    $('#modalBackdrop').hidden = true;
    $('#modalSheet').innerHTML = '';
    document.body.style.overflow = '';
  }
  $('#modalBackdrop').addEventListener('click', (e) => {
    if (e.target === $('#modalBackdrop')) closeModal();
  });

  function fieldHTML(f, val) {
    const v = val != null ? val : (f.def != null ? f.def : '');
    const req = f.required ? ' required' : '';
    const unit = f.unit ? '<span class="unit">' + esc(f.unit) + '</span>' : '';
    if (f.type === 'select') {
      const opts = ['<option value="">请选择</option>'].concat(
        f.options.map((o) => '<option value="' + esc(o) + '"' + (v === o ? ' selected' : '') + '>' + esc(o) + '</option>')
      ).join('');
      return '<label class="fld"><span class="fld-label">' + esc(f.label) + '</span><select name="' + f.key + '"' + req + '>' + opts + '</select></label>';
    }
    if (f.type === 'textarea') {
      return '<label class="fld"><span class="fld-label">' + esc(f.label) + '</span><textarea name="' + f.key + '" rows="2" placeholder="' + esc(f.placeholder || '') + '"' + req + '>' + esc(v) + '</textarea></label>';
    }
    if (f.type === 'checks') {
      const boxes = f.options.map((o) =>
        '<label class="chk"><input type="checkbox" name="' + f.key + '" value="' + esc(o) + '"' + ((v || []).includes(o) ? ' checked' : '') + '><span>' + esc(o) + '</span></label>'
      ).join('');
      return '<div class="fld"><span class="fld-label">' + esc(f.label) + '</span><div class="chk-row">' + boxes + '</div></div>';
    }
    const type = f.type === 'number' ? 'number' : (f.type === 'date' ? 'date' : (f.type === 'datetime' ? 'datetime-local' : 'text'));
    const extra = (f.step ? ' step="' + f.step + '"' : '') + (f.min != null ? ' min="' + f.min + '"' : '') + (f.max != null ? ' max="' + f.max + '"' : '') + (type === 'number' ? ' inputmode="decimal"' : '');
    return '<label class="fld"><span class="fld-label">' + esc(f.label) + '</span><span class="fld-input">' +
      '<input type="' + type + '" name="' + f.key + '" value="' + esc(v) + '" placeholder="' + esc(f.placeholder || '') + '"' + extra + req + '>' + unit + '</span></label>';
  }

  function readForm(form, fields) {
    const data = {};
    for (const f of fields) {
      if (f.type === 'checks') {
        data[f.key] = $$('input[name="' + f.key + '"]:checked', form).map((i) => i.value);
      } else {
        const el = form.elements[f.key];
        if (!el) continue;
        let v = el.value.trim ? el.value.trim() : el.value;
        if (f.type === 'number') v = v === '' ? null : Number(v);
        if (v === '') v = null;
        data[f.key] = v;
      }
    }
    return data;
  }

  /* 通用表单弹窗：title, fields, values, onSave(data) */
  function formModal(title, fields, values, onSave, extraHtml) {
    openModal(
      '<div class="sheet-head"><h3>' + esc(title) + '</h3><button class="icon-btn" data-close>✕</button></div>' +
      '<form id="sheetForm" class="sheet-body">' +
      (extraHtml || '') +
      fields.map((f) => fieldHTML(f, values ? values[f.key] : undefined)).join('') +
      '<div class="sheet-actions"><button type="button" class="btn ghost" data-close>取消</button><button type="submit" class="btn primary">保存</button></div>' +
      '</form>'
    );
    $$('#modalSheet [data-close]').forEach((b) => b.addEventListener('click', closeModal));
    $('#sheetForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const data = readForm(e.target, fields);
      await onSave(data, e.target);
    });
  }

  /* ---------------- 记录新增 ---------------- */
  function openRecordPicker(subjectType, subjectId) {
    const conf = RECORD_TYPES[subjectType];
    const person = (subjectType === 'mother' ? state.cache.mothers : state.cache.babies).find((p) => p.id === subjectId);
    const btns = Object.keys(conf).map((k) =>
      '<button class="type-btn" data-type="' + k + '"><span class="type-ico">' + conf[k].ico + '</span><span>' + conf[k].label + '</span></button>'
    ).join('');
    openModal(
      '<div class="sheet-head"><h3>为 ' + esc(person ? person.name : '') + ' 添加记录</h3><button class="icon-btn" data-close>✕</button></div>' +
      '<div class="sheet-body"><div class="type-grid">' + btns + '</div></div>'
    );
    $$('#modalSheet [data-close]').forEach((b) => b.addEventListener('click', closeModal));
    $$('#modalSheet .type-btn').forEach((b) => b.addEventListener('click', () => {
      openRecordForm(subjectType, subjectId, b.dataset.type);
    }));
  }

  function openRecordForm(subjectType, subjectId, type) {
    const conf = RECORD_TYPES[subjectType][type];
    const timeField = { key: '_time', label: '时间', type: 'datetime', required: true };
    const fields = [timeField].concat(conf.fields);
    const values = { _time: toLocalInput(new Date()) };
    formModal(conf.ico + ' ' + conf.label, fields, values, async (data) => {
      const time = data._time; delete data._time;
      const hasValue = Object.keys(data).some((k) => {
        const v = data[k];
        return Array.isArray(v) ? v.length > 0 : v != null && v !== '';
      });
      if (!hasValue) { toast('请至少填写一项内容'); return; }
      const rec = {
        id: uid(), subjectType, subjectId, type,
        time: new Date(time).toISOString(),
        data, recorder: getRecorder(), createdAt: new Date().toISOString(),
      };
      await DB.put('records', rec);
      const alerts = recordAlerts(rec);
      closeModal();
      await refreshCache();
      render();
      toast(alerts.length ? '⚠️ ' + alerts[0].msg : '已保存');
    });
  }

  /* ---------------- 产妇 / 宝宝 表单 ---------------- */
  const MOTHER_FIELDS = [
    { key: 'name', label: '姓名', type: 'text', required: true },
    { key: 'room', label: '房间号', type: 'text', placeholder: '如 801' },
    { key: 'age', label: '年龄', type: 'number', unit: '岁', min: 14, max: 60 },
    { key: 'deliveryType', label: '分娩方式', type: 'select', options: ['顺产', '剖宫产', '顺转剖'] },
    { key: 'deliveryDate', label: '分娩日期', type: 'date' },
    { key: 'checkIn', label: '入住日期', type: 'date' },
    { key: 'checkOut', label: '预计离店', type: 'date' },
    { key: 'allergies', label: '过敏史', type: 'text', placeholder: '无 / 药物、食物过敏' },
    { key: 'notes', label: '备注', type: 'textarea', placeholder: '基础疾病、特殊注意事项等' },
  ];
  const BABY_FIELDS = [
    { key: 'name', label: '姓名/称呼', type: 'text', required: true, placeholder: '如 王宝 / 大宝' },
    { key: 'sex', label: '性别', type: 'select', options: ['男', '女'] },
    { key: 'birthDate', label: '出生日期', type: 'date', required: true },
    { key: 'birthWeight', label: '出生体重', type: 'number', unit: 'g', min: 500, max: 8000 },
    { key: 'feedType', label: '喂养方式', type: 'select', options: ['母乳', '配方奶', '混合'] },
    { key: 'notes', label: '备注', type: 'textarea' },
  ];

  function openMotherForm(mother) {
    formModal(mother ? '编辑产妇档案' : '新入住产妇', MOTHER_FIELDS, mother, async (data) => {
      const obj = Object.assign({ id: uid(), status: 'active', createdAt: new Date().toISOString() }, mother || {}, data);
      await DB.put('mothers', obj);
      closeModal(); await refreshCache(); render();
      toast(mother ? '已更新' : '已添加产妇：' + obj.name);
    });
  }
  function openBabyForm(motherId, baby) {
    formModal(baby ? '编辑宝宝档案' : '添加宝宝', BABY_FIELDS, baby, async (data) => {
      const obj = Object.assign({ id: uid(), motherId, status: 'active', createdAt: new Date().toISOString() }, baby || {}, data);
      await DB.put('babies', obj);
      closeModal(); await refreshCache(); render();
      toast(baby ? '已更新' : '已添加宝宝：' + obj.name);
    });
  }

  /* ---------------- 视图：总览 ---------------- */
  function last24hAlerts() {
    const cutoff = Date.now() - 24 * 3600 * 1000;
    const out = [];
    for (const rec of state.cache.records) {
      if (new Date(rec.time).getTime() < cutoff) break;
      for (const a of recordAlerts(rec)) out.push({ rec, alert: a });
    }
    return out;
  }

  function viewHome() {
    const mothers = state.cache.mothers.filter((m) => m.status === 'active');
    const babies = state.cache.babies.filter((b) => b.status === 'active');
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const todayRecs = state.cache.records.filter((r) => new Date(r.time) >= today);
    const alerts = last24hAlerts();

    let html = '<section class="stats-row">' +
      stat('👩', mothers.length, '在住产妇') +
      stat('👶', babies.length, '在住宝宝') +
      stat('📋', todayRecs.length, '今日记录') +
      stat(alerts.length ? '⚠️' : '✅', alerts.length, '24h提醒') +
      '</section>';

    if (alerts.length) {
      html += '<section class="card"><h2 class="card-title">⚠️ 异常提醒（近24小时）</h2>' +
        alerts.slice(0, 20).map(({ rec, alert }) =>
          '<div class="alert-item ' + alert.level + '" data-goto="' + rec.subjectType + ':' + rec.subjectId + '">' +
          '<div class="alert-msg">' + esc(alert.msg) + '</div>' +
          '<div class="alert-sub">' + esc(subjectName(rec)) + ' · ' + fmtTime(rec.time) + (rec.recorder ? ' · ' + esc(rec.recorder) : '') + '</div></div>'
        ).join('') + '</section>';
    }

    html += '<section class="card"><h2 class="card-title">⚡ 快速记录</h2>';
    if (!babies.length && !mothers.length) {
      html += '<p class="empty-hint">还没有在住人员，请先到「在住」页添加产妇和宝宝。</p>';
    } else {
      html += '<div class="quick-list">' +
        mothers.map((m) => {
          const bs = babies.filter((b) => b.motherId === m.id);
          return '<div class="quick-row"><div class="quick-name">👩 ' + esc(m.name) + (m.room ? ' <span class="muted">' + esc(m.room) + '</span>' : '') + '</div>' +
            '<div class="quick-btns"><button class="chip" data-quick="mother:' + m.id + ':vitals">🌡️体征</button>' +
            '<button class="chip" data-quick-pick="mother:' + m.id + '">＋更多</button></div></div>' +
            bs.map((b) => '<div class="quick-row sub"><div class="quick-name">👶 ' + esc(b.name) + '</div>' +
              '<div class="quick-btns"><button class="chip" data-quick="baby:' + b.id + ':feeding">🍼喂养</button>' +
              '<button class="chip" data-quick="baby:' + b.id + ':diaper">🚼大小便</button>' +
              '<button class="chip" data-quick-pick="baby:' + b.id + '">＋更多</button></div></div>').join('');
        }).join('') + '</div>';
    }
    html += '</section>';

    const recent = state.cache.records.slice(0, 10);
    html += '<section class="card"><h2 class="card-title">🕐 最近记录</h2>' +
      (recent.length ? recent.map(recordItemHTML).join('') : '<p class="empty-hint">暂无记录</p>') + '</section>';
    return html;
  }
  function stat(ico, num, label) {
    return '<div class="stat"><div class="stat-ico">' + ico + '</div><div class="stat-num">' + num + '</div><div class="stat-label">' + label + '</div></div>';
  }

  function recordItemHTML(rec, opts) {
    const meta = recordMeta(rec);
    const alerts = recordAlerts(rec);
    const badge = alerts.length ? '<span class="badge ' + alerts[0].level + '">' + esc(alerts[0].msg) + '</span>' : '';
    const who = (opts && opts.hideSubject) ? '' : esc(subjectName(rec)) + ' · ';
    const del = (opts && opts.allowDelete) ? '<button class="rec-del" data-del-rec="' + rec.id + '">删除</button>' : '';
    return '<div class="rec-item"><span class="rec-ico">' + meta.ico + '</span>' +
      '<div class="rec-main"><div class="rec-line1">' + esc(meta.label) + ' <span class="rec-sum">' + esc(recordSummary(rec)) + '</span>' + badge + '</div>' +
      '<div class="rec-sub">' + who + fmtDateTime(rec.time) + (rec.recorder ? ' · ' + esc(rec.recorder) : '') + '</div></div>' + del + '</div>';
  }

  /* ---------------- 视图：在住 ---------------- */
  function viewPersons() {
    const mothers = state.cache.mothers.filter((m) => m.status === 'active');
    const discharged = state.cache.mothers.filter((m) => m.status !== 'active');
    let html = '<div class="page-actions"><button class="btn primary" id="addMotherBtn">＋ 新入住产妇</button></div>';
    if (!mothers.length) html += '<p class="empty-hint big">暂无在住产妇</p>';
    for (const m of mothers) {
      const bs = state.cache.babies.filter((b) => b.motherId === m.id && b.status === 'active');
      const dday = daysSince(m.deliveryDate);
      html += '<section class="card person-card">' +
        '<div class="person-head" data-goto="mother:' + m.id + '">' +
        '<div><div class="person-name">👩 ' + esc(m.name) + (m.room ? ' <span class="room-tag">' + esc(m.room) + '</span>' : '') + '</div>' +
        '<div class="person-sub">' + [m.deliveryType, dday ? '产后第' + dday + '天' : '', m.checkOut ? '预计离店 ' + esc(m.checkOut) : ''].filter(Boolean).join(' · ') + '</div></div>' +
        '<span class="chev">›</span></div>' +
        bs.map((b) => {
          const bd = daysSince(b.birthDate);
          return '<div class="baby-row" data-goto="baby:' + b.id + '"><div><div class="person-name sm">👶 ' + esc(b.name) + (b.sex ? '（' + b.sex + '）' : '') + '</div>' +
            '<div class="person-sub">' + [bd ? '出生第' + bd + '天' : '', b.feedType ? b.feedType + '喂养' : ''].filter(Boolean).join(' · ') + '</div></div><span class="chev">›</span></div>';
        }).join('') +
        '<div class="person-actions">' +
        '<button class="chip" data-quick-pick="mother:' + m.id + '">📋 记录</button>' +
        '<button class="chip" data-add-baby="' + m.id + '">＋宝宝</button>' +
        '<button class="chip" data-edit-mother="' + m.id + '">✏️ 编辑</button>' +
        '<button class="chip" data-discharge="' + m.id + '">🏠 离店</button>' +
        '</div></section>';
    }
    if (discharged.length) {
      html += '<details class="card"><summary class="card-title">已离店（' + discharged.length + '）</summary>' +
        discharged.map((m) => '<div class="baby-row" data-goto="mother:' + m.id + '"><div class="person-name sm">👩 ' + esc(m.name) + '</div><span class="chev">›</span></div>').join('') +
        '</details>';
    }
    return html;
  }

  /* ---------------- 视图：个人时间线 ---------------- */
  function viewPerson(type, id) {
    const person = (type === 'mother' ? state.cache.mothers : state.cache.babies).find((p) => p.id === id);
    if (!person) return '<p class="empty-hint big">未找到该档案</p>';
    const recs = state.cache.records.filter((r) => r.subjectType === type && r.subjectId === id);

    let profile = '';
    if (type === 'mother') {
      const dday = daysSince(person.deliveryDate);
      profile = [
        person.room ? '房间 ' + person.room : '', person.age ? person.age + '岁' : '', person.deliveryType,
        person.deliveryDate ? '分娩 ' + person.deliveryDate + (dday ? '（第' + dday + '天）' : '') : '',
        person.checkIn ? '入住 ' + person.checkIn : '', person.checkOut ? '预计离店 ' + person.checkOut : '',
        person.allergies ? '⚠️过敏史：' + person.allergies : '',
      ].filter(Boolean).map(esc).join('<br>');
    } else {
      const bd = daysSince(person.birthDate);
      const mother = state.cache.mothers.find((m) => m.id === person.motherId);
      const weights = recs.filter((r) => r.type === 'weight' && r.data.weight).map((r) => r.data.weight);
      profile = [
        mother ? '妈妈：' + mother.name + (mother.room ? '（' + mother.room + '）' : '') : '',
        person.sex ? '性别 ' + person.sex : '',
        person.birthDate ? '出生 ' + person.birthDate + (bd ? '（第' + bd + '天）' : '') : '',
        person.birthWeight ? '出生体重 ' + person.birthWeight + 'g' : '',
        weights.length ? '最近体重 ' + weights[0] + 'g' : '',
        person.feedType ? '喂养方式 ' + person.feedType : '',
      ].filter(Boolean).map(esc).join('<br>');
    }

    let html = '<div class="page-actions between">' +
      '<button class="btn ghost" id="backBtn">‹ 返回</button>' +
      '<button class="btn primary" data-quick-pick="' + type + ':' + id + '">＋ 添加记录</button></div>' +
      '<section class="card"><h2 class="card-title">' + (type === 'mother' ? '👩 ' : '👶 ') + esc(person.name) +
      (person.status !== 'active' ? ' <span class="badge warn">已离店</span>' : '') + '</h2>' +
      '<p class="profile-text">' + (profile || '暂无档案信息') + '</p>' +
      '<div class="person-actions">' +
      (type === 'mother'
        ? '<button class="chip" data-edit-mother="' + id + '">✏️ 编辑档案</button><button class="chip" data-add-baby="' + id + '">＋宝宝</button>'
        : '<button class="chip" data-edit-baby="' + id + '">✏️ 编辑档案</button>') +
      '</div></section>';

    // 今日汇总（宝宝：喂养奶量/次数、大小便）
    if (type === 'baby') {
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const t = recs.filter((r) => new Date(r.time) >= today);
      const feeds = t.filter((r) => r.type === 'feeding');
      const ml = feeds.reduce((s, r) => s + (Number(r.data.amount) || 0), 0);
      const pees = t.filter((r) => r.type === 'diaper').reduce((s, r) => s + (Number(r.data.pee) || 0), 0);
      const poos = t.filter((r) => r.type === 'diaper').reduce((s, r) => s + (Number(r.data.poo) || 0), 0);
      html += '<section class="stats-row">' +
        stat('🍼', feeds.length, '今日喂养次数') + stat('🥛', ml, '今日奶量ml') +
        stat('💧', pees, '今日小便') + stat('💩', poos, '今日大便') + '</section>';
    }

    // 按日分组时间线
    if (!recs.length) {
      html += '<p class="empty-hint big">暂无记录，点右上「＋添加记录」开始</p>';
    } else {
      const groups = {};
      for (const r of recs) {
        const k = fmtDate(r.time);
        (groups[k] = groups[k] || []).push(r);
      }
      for (const day of Object.keys(groups)) {
        html += '<section class="card"><h2 class="card-title">' + dayLabel(groups[day][0].time) + '</h2>' +
          groups[day].map((r) => recordItemHTML(r, { hideSubject: true, allowDelete: true })).join('') + '</section>';
      }
    }
    return html;
  }

  /* ---------------- 视图：交接班 ---------------- */
  const SHIFTS = [
    { key: 'day', label: '白班 08:00–16:00', start: 8, end: 16 },
    { key: 'evening', label: '小夜 16:00–24:00', start: 16, end: 24 },
    { key: 'night', label: '大夜 00:00–08:00', start: 0, end: 8 },
  ];

  function shiftRange(dateStr, shiftKey) {
    const s = SHIFTS.find((x) => x.key === shiftKey) || SHIFTS[0];
    const d = new Date(dateStr + 'T00:00');
    const start = new Date(d); start.setHours(s.start, 0, 0, 0);
    const end = new Date(d); end.setHours(s.end, 0, 0, 0);
    return { start, end, label: s.label };
  }

  function currentShiftDefault() {
    const h = new Date().getHours();
    if (h >= 8 && h < 16) return 'day';
    if (h >= 16) return 'evening';
    return 'night';
  }

  function buildHandoverSummary(start, end) {
    const recs = state.cache.records.filter((r) => {
      const t = new Date(r.time);
      return t >= start && t < end;
    });
    const bySubject = {};
    for (const r of recs) {
      const k = r.subjectType + ':' + r.subjectId;
      (bySubject[k] = bySubject[k] || []).push(r);
    }
    const sections = [];
    for (const k of Object.keys(bySubject)) {
      const list = bySubject[k];
      const name = subjectName(list[0]);
      const lines = [];
      const alerts = [];
      const feeds = list.filter((r) => r.type === 'feeding');
      if (feeds.length) {
        const ml = feeds.reduce((s, r) => s + (Number(r.data.amount) || 0), 0);
        lines.push('喂养 ' + feeds.length + ' 次' + (ml ? '，共 ' + ml + 'ml' : ''));
      }
      const diapers = list.filter((r) => r.type === 'diaper');
      if (diapers.length) {
        const pee = diapers.reduce((s, r) => s + (Number(r.data.pee) || 0), 0);
        const poo = diapers.reduce((s, r) => s + (Number(r.data.poo) || 0), 0);
        lines.push('小便 ' + pee + ' 次，大便 ' + poo + ' 次');
      }
      for (const r of list) {
        if (['feeding', 'diaper'].includes(r.type)) {
          for (const a of recordAlerts(r)) alerts.push(fmtTime(r.time) + ' ' + a.msg);
          continue;
        }
        const meta = recordMeta(r);
        const sum = recordSummary(r);
        lines.push(fmtTime(r.time) + ' ' + meta.label + (sum ? '：' + sum : ''));
        for (const a of recordAlerts(r)) alerts.push(fmtTime(r.time) + ' ⚠️ ' + a.msg);
      }
      sections.push({ name, lines, alerts, count: list.length });
    }
    return { sections, total: recs.length };
  }

  function viewHandover() {
    const today = fmtDate(new Date().toISOString());
    const hDate = state.hoDate || today;
    const hShift = state.hoShift || currentShiftDefault();
    const { start, end, label } = shiftRange(hDate, hShift);
    const sum = buildHandoverSummary(start, end);

    let html = '<section class="card"><h2 class="card-title">🔄 交接班报告</h2>' +
      '<div class="ho-controls">' +
      '<input type="date" id="hoDate" value="' + hDate + '">' +
      '<select id="hoShift">' + SHIFTS.map((s) => '<option value="' + s.key + '"' + (s.key === hShift ? ' selected' : '') + '>' + s.label + '</option>').join('') + '</select>' +
      '</div>' +
      '<p class="muted">' + esc(hDate) + ' ' + esc(label) + ' · 共 ' + sum.total + ' 条记录</p></section>';

    if (!sum.sections.length) {
      html += '<p class="empty-hint big">该班次暂无记录</p>';
    }
    for (const sec of sum.sections) {
      html += '<section class="card"><h2 class="card-title">' + esc(sec.name) + ' <span class="muted">（' + sec.count + '条）</span></h2>' +
        sec.alerts.map((a) => '<div class="alert-item danger"><div class="alert-msg">' + esc(a) + '</div></div>').join('') +
        '<ul class="ho-lines">' + sec.lines.map((l) => '<li>' + esc(l) + '</li>').join('') + '</ul></section>';
    }

    html += '<section class="card"><h2 class="card-title">📝 交班备注</h2>' +
      '<textarea id="hoNotes" rows="3" placeholder="需要下一班特别注意的事项…"></textarea>' +
      '<div class="page-actions"><button class="btn primary" id="saveHandover">保存交班记录</button></div></section>';

    html += '<section class="card"><h2 class="card-title">📚 历史交班</h2><div id="hoHistory">加载中…</div></section>';
    return html;
  }

  async function renderHandoverHistory() {
    const el = $('#hoHistory');
    if (!el) return;
    const list = (await DB.all('handovers')).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).slice(0, 20);
    el.innerHTML = list.length
      ? list.map((h) => '<div class="rec-item"><span class="rec-ico">🔄</span><div class="rec-main">' +
        '<div class="rec-line1">' + esc(h.date) + ' ' + esc(h.shiftLabel) + '</div>' +
        '<div class="rec-sub">' + esc(h.recorder || '') + ' · ' + fmtDateTime(h.createdAt) + '</div>' +
        (h.notes ? '<div class="ho-note-text">' + esc(h.notes) + '</div>' : '') +
        '</div></div>').join('')
      : '<p class="empty-hint">暂无交班记录</p>';
  }

  /* ---------------- 视图：设置 ---------------- */
  function viewSettings() {
    return '<section class="card"><h2 class="card-title">👩‍⚕️ 记录人</h2>' +
      '<p class="muted">当前记录人：<b>' + esc(getRecorder() || '未选择') + '</b></p>' +
      '<div id="staffList" class="chk-row"></div>' +
      '<div class="ho-controls"><input type="text" id="newStaff" placeholder="添加医护姓名"><button class="btn primary" id="addStaffBtn">添加</button></div></section>' +

      '<section class="card"><h2 class="card-title">💾 数据</h2>' +
      '<p class="muted">所有数据仅保存在本设备浏览器中，请定期导出备份。多设备之间不会自动同步。</p>' +
      '<div class="person-actions">' +
      '<button class="chip" id="exportJson">导出备份(JSON)</button>' +
      '<button class="chip" id="exportCsv">导出记录(CSV)</button>' +
      '<label class="chip" for="importFile" style="cursor:pointer">导入备份</label>' +
      '<input type="file" id="importFile" accept="application/json" hidden>' +
      '<button class="chip danger" id="clearData">清空全部数据</button>' +
      '</div></section>' +

      '<section class="card"><h2 class="card-title">📲 安装到手机</h2>' +
      '<p class="muted"><b>iPhone/iPad：</b>用 Safari 打开本页 → 底部分享按钮 → 「添加到主屏幕」。<br>' +
      '<b>Android：</b>用 Chrome 打开本页 → 右上角菜单 → 「安装应用 / 添加到主屏幕」。</p></section>' +

      '<section class="card"><h2 class="card-title">ℹ️ 关于</h2>' +
      '<p class="muted">月子护理站 v1 · 供月子中心医护人员记录产妇与新生儿护理情况。异常提醒阈值仅供参考，不能替代医生的专业判断。</p></section>';
  }

  async function renderStaffList() {
    const el = $('#staffList');
    if (!el) return;
    const staff = await DB.all('staff');
    const cur = getRecorder();
    el.innerHTML = staff.length
      ? staff.map((s) => '<span class="chip staff-chip' + (s.name === cur ? ' active' : '') + '" data-pick-staff="' + esc(s.name) + '">' + esc(s.name) +
        ' <button class="staff-del" data-del-staff="' + s.id + '">✕</button></span>').join('')
      : '<p class="empty-hint">先添加医护人员名单，再选择当前记录人</p>';
    $$('[data-pick-staff]', el).forEach((c) => c.addEventListener('click', (e) => {
      if (e.target.closest('[data-del-staff]')) return;
      setRecorder(c.dataset.pickStaff);
      renderStaffList();
      toast('当前记录人：' + c.dataset.pickStaff);
    }));
    $$('[data-del-staff]', el).forEach((b) => b.addEventListener('click', async () => {
      await DB.del('staff', b.dataset.delStaff);
      renderStaffList();
    }));
  }

  /* ---------------- 导出 ---------------- */
  function download(filename, text, mime) {
    const blob = new Blob([text], { type: mime || 'application/octet-stream' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  function csvEscape(v) {
    const s = String(v == null ? '' : v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  async function exportCsv() {
    const rows = [['时间', '对象类型', '姓名', '记录类型', '摘要', '详情', '记录人']];
    for (const r of state.cache.records.slice().reverse()) {
      const meta = recordMeta(r);
      rows.push([
        fmtDateTime(r.time), r.subjectType === 'mother' ? '产妇' : '宝宝',
        subjectName(r).replace(/^👩 |^👶 /, ''), meta.label, recordSummary(r),
        JSON.stringify(r.data), r.recorder || '',
      ]);
    }
    const csv = '﻿' + rows.map((row) => row.map(csvEscape).join(',')).join('\n');
    download('护理记录_' + fmtDate(new Date().toISOString()) + '.csv', csv, 'text/csv;charset=utf-8');
  }

  /* ---------------- 渲染与事件 ---------------- */
  function render() {
    const app = $('#app');
    let html = '';
    if (state.subView && state.subView.name === 'person') {
      html = viewPerson(state.subView.type, state.subView.id);
    } else if (state.tab === 'home') html = viewHome();
    else if (state.tab === 'persons') html = viewPersons();
    else if (state.tab === 'handover') html = viewHandover();
    else if (state.tab === 'settings') html = viewSettings();
    app.innerHTML = html;
    bindViewEvents(app);
    window.scrollTo(0, 0);
  }

  function bindViewEvents(root) {
    $$('[data-quick]', root).forEach((b) => b.addEventListener('click', () => {
      const [t, id, type] = b.dataset.quick.split(':');
      openRecordForm(t, id, type);
    }));
    $$('[data-quick-pick]', root).forEach((b) => b.addEventListener('click', () => {
      const [t, id] = b.dataset.quickPick.split(':');
      openRecordPicker(t, id);
    }));
    $$('[data-goto]', root).forEach((el) => el.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      const [t, id] = el.dataset.goto.split(':');
      state.subView = { name: 'person', type: t, id };
      if (state.tab !== 'persons') { state.tab = 'persons'; updateNav(); }
      render();
    }));
    const back = $('#backBtn', root);
    if (back) back.addEventListener('click', () => { state.subView = null; render(); });

    const addMother = $('#addMotherBtn', root);
    if (addMother) addMother.addEventListener('click', () => openMotherForm(null));
    $$('[data-edit-mother]', root).forEach((b) => b.addEventListener('click', () => {
      openMotherForm(state.cache.mothers.find((m) => m.id === b.dataset.editMother));
    }));
    $$('[data-edit-baby]', root).forEach((b) => b.addEventListener('click', () => {
      const baby = state.cache.babies.find((x) => x.id === b.dataset.editBaby);
      if (baby) openBabyForm(baby.motherId, baby);
    }));
    $$('[data-add-baby]', root).forEach((b) => b.addEventListener('click', () => openBabyForm(b.dataset.addBaby, null)));
    $$('[data-discharge]', root).forEach((b) => b.addEventListener('click', async () => {
      const m = state.cache.mothers.find((x) => x.id === b.dataset.discharge);
      if (!m) return;
      if (!confirm('确认为「' + m.name + '」办理离店？档案与记录会保留，可在“已离店”中查看。')) return;
      m.status = 'discharged';
      await DB.put('mothers', m);
      for (const baby of state.cache.babies.filter((x) => x.motherId === m.id)) {
        baby.status = 'discharged';
        await DB.put('babies', baby);
      }
      await refreshCache(); render();
      toast(m.name + ' 已离店');
    }));
    $$('[data-del-rec]', root).forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('删除这条记录？')) return;
      await DB.del('records', b.dataset.delRec);
      await refreshCache(); render();
      toast('已删除');
    }));

    // 交接班
    const hoDate = $('#hoDate', root);
    const hoShift = $('#hoShift', root);
    if (hoDate) hoDate.addEventListener('change', () => { state.hoDate = hoDate.value; render(); });
    if (hoShift) hoShift.addEventListener('change', () => { state.hoShift = hoShift.value; render(); });
    const saveHo = $('#saveHandover', root);
    if (saveHo) saveHo.addEventListener('click', async () => {
      const date = state.hoDate || fmtDate(new Date().toISOString());
      const shiftKey = state.hoShift || currentShiftDefault();
      const s = SHIFTS.find((x) => x.key === shiftKey);
      const notes = ($('#hoNotes') || {}).value || '';
      await DB.put('handovers', {
        id: uid(), date, shift: shiftKey, shiftLabel: s.label,
        notes: notes.trim(), recorder: getRecorder(), createdAt: new Date().toISOString(),
      });
      toast('交班记录已保存');
      renderHandoverHistory();
      if ($('#hoNotes')) $('#hoNotes').value = '';
    });
    if ($('#hoHistory', root)) renderHandoverHistory();

    // 设置
    if ($('#staffList', root)) renderStaffList();
    const addStaff = $('#addStaffBtn', root);
    if (addStaff) addStaff.addEventListener('click', async () => {
      const input = $('#newStaff');
      const name = input.value.trim();
      if (!name) return;
      await DB.put('staff', { id: uid(), name });
      input.value = '';
      if (!getRecorder()) setRecorder(name);
      renderStaffList();
    });
    const ej = $('#exportJson', root);
    if (ej) ej.addEventListener('click', async () => {
      download('月子护理站备份_' + fmtDate(new Date().toISOString()) + '.json', JSON.stringify(await DB.exportAll(), null, 2), 'application/json');
    });
    const ec = $('#exportCsv', root);
    if (ec) ec.addEventListener('click', exportCsv);
    const imp = $('#importFile', root);
    if (imp) imp.addEventListener('change', async () => {
      const file = imp.files[0];
      if (!file) return;
      try {
        const data = JSON.parse(await file.text());
        await DB.importAll(data);
        await refreshCache(); render();
        toast('导入完成');
      } catch (e) { toast('导入失败：文件格式不正确'); }
    });
    const clr = $('#clearData', root);
    if (clr) clr.addEventListener('click', async () => {
      if (!confirm('确定清空全部数据？此操作不可恢复，请先导出备份。')) return;
      if (!confirm('再次确认：将删除所有产妇、宝宝档案和护理记录。')) return;
      await DB.clearAll();
      await refreshCache(); render();
      toast('已清空');
    });
  }

  function updateNav() {
    $$('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === state.tab));
  }

  $('#bottomNav').addEventListener('click', (e) => {
    const btn = e.target.closest('.nav-btn');
    if (!btn) return;
    state.tab = btn.dataset.tab;
    state.subView = null;
    updateNav();
    render();
  });

  $('#recorderChip').addEventListener('click', async () => {
    const staff = await DB.all('staff');
    if (!staff.length) {
      state.tab = 'settings'; state.subView = null; updateNav(); render();
      toast('请先在设置中添加医护名单');
      return;
    }
    openModal(
      '<div class="sheet-head"><h3>选择当前记录人</h3><button class="icon-btn" data-close>✕</button></div>' +
      '<div class="sheet-body"><div class="type-grid">' +
      staff.map((s) => '<button class="type-btn" data-staff="' + esc(s.name) + '"><span class="type-ico">👩‍⚕️</span><span>' + esc(s.name) + '</span></button>').join('') +
      '</div></div>'
    );
    $$('#modalSheet [data-close]').forEach((b) => b.addEventListener('click', closeModal));
    $$('#modalSheet [data-staff]').forEach((b) => b.addEventListener('click', () => {
      setRecorder(b.dataset.staff);
      closeModal();
      toast('当前记录人：' + b.dataset.staff);
    }));
  });

  /* ---------------- 启动 ---------------- */
  (async function init() {
    setRecorder(getRecorder());
    await refreshCache();
    render();
  })();
})();
