// Подсказки AI для шаблонов/рекомендаций/сохранения, далее ручная доработка.

(function () {
  const defaultTemplates = {
    thanks: {
      label: "Благодарность/принятие",
      body: "Спасибо за обращение. {{summary}}\n\nГотовы двигаться дальше. Если нужны материалы — дайте знать.\n\nДам обратную связь после короткой проверки в течение недели."
    },
    meeting: {
      label: "Предложить встречу",
      body: "Принял к сведению. {{summary}}\nПредлагаю короткий созвон 15–30 минут.\n- Доступное время: сегодня/завтра 14–17 или предложите своё.\nНапишите удобное время, пришлю инвайт."
    },
    decline: {
      label: "Вежливый отказ",
      body: "Спасибо за интерес. {{summary}}\n\nСейчас не сможем взяться из‑за приоритетов и сроков.\n\nЕсли окно появится, вернусь первым делом."
    },
    followup: {
      label: "Фоллоу‑ап/напоминание",
      body: "{{summary}}\n\nНапоминаю о прошлой просьбе — получится ли быстро проверить?\nЕсли нужны данные, скажите, пришлю сразу."
    },
    info: {
      label: "Запрос информации",
      body: "{{summary}}\nНужна точность, прошу подсказать:\n- Цель/использование\n- Формат и дедлайн\n- Полезные материалы\nПроверю и отвечу сразу после получения."
    }
  };

  const defaultKeywordMap = [
    { id: "meeting", keywords: ["meeting", "встреча", "созвон", "call", "время", "slot"] },
    { id: "thanks", keywords: ["thanks", "спасибо", "благодарю", "confirm", "ok"] },
    { id: "decline", keywords: ["sorry", "отказ", "не могу", "busy", "нельзя"] },
    { id: "followup", keywords: ["follow", "remind", "напомнить", "повтор", "проверить"] },
    { id: "info", keywords: ["инфо", "информация", "данные", "запрос", "detail", "spec"] }
  ];

  const state = {
    selectedTemplate: "",
    recentKey: "email_drafts_v1",
    customTplKey: "email_custom_templates_v1",
    templates: {},
    keywordMap: []
  };

  const el = (id) => document.getElementById(id);

  function loadCustomTemplates() {
    try {
      const raw = localStorage.getItem(state.customTplKey);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed;
    } catch (e) {
      return {};
    }
  }

  function saveCustomTemplates(data) {
    localStorage.setItem(state.customTplKey, JSON.stringify(data || {}));
  }

  function refreshTemplates() {
    const custom = loadCustomTemplates();
    state.templates = { ...defaultTemplates, ...custom };
    state.keywordMap = [...defaultKeywordMap];
    Object.entries(custom).forEach(([id, tpl]) => {
      if (tpl.keywords && tpl.keywords.length) state.keywordMap.push({ id, keywords: tpl.keywords });
    });
    renderTemplateButtons();
    renderTemplateSelect(custom);
    highlightTemplate(state.selectedTemplate);
  }

  function renderTemplateButtons() {
    const row = el("templateRow");
    if (!row) return;
    row.innerHTML = "";
    const addBtn = (id, label, isCustom) => {
      const btn = document.createElement("button");
      btn.className = "pill";
      btn.dataset.template = id;
      btn.textContent = isCustom ? `${label} (кастом)` : label;
      btn.addEventListener("click", () => {
        state.selectedTemplate = id;
        if (el("tplSelect")) el("tplSelect").value = id;
        loadTemplateToForm(id);
        highlightTemplate(id);
        showSuggestion("Выбрано: " + getTemplateLabel(id));
      });
      row.appendChild(btn);
    };
    const baseOrder = Object.keys(defaultTemplates);
    baseOrder.forEach(id => addBtn(id, state.templates[id]?.label || id, false));
    const customStore = loadCustomTemplates();
    const customIds = Object.keys(customStore).filter(id => !defaultTemplates[id]).sort((a, b) => {
      const la = (state.templates[a]?.label || a).toLowerCase();
      const lb = (state.templates[b]?.label || b).toLowerCase();
      return la.localeCompare(lb);
    });
    customIds.forEach(id => addBtn(id, state.templates[id]?.label || id, true));
  }

  function renderTemplateSelect(custom) {
    const select = el("tplSelect");
    if (!select) return;
    select.innerHTML = "<option value=\"\">(Не выбрано)</option>";
    const items = [
      ...Object.entries(defaultTemplates).map(([id, tpl]) => ({ id, tpl, type: "default" })),
      ...Object.entries(custom || loadCustomTemplates()).map(([id, tpl]) => ({ id, tpl, type: "custom" }))
    ].sort((a, b) => (a.tpl.label || a.id).toLowerCase().localeCompare((b.tpl.label || b.id).toLowerCase()));
    items.forEach(({ id, tpl, type }) => {
      const opt = document.createElement("option");
      opt.value = id;
      opt.textContent = `${tpl.label || id} (${type === "custom" ? "кастом" : "базовый"})`;
      select.appendChild(opt);
    });
    if (state.selectedTemplate) select.value = state.selectedTemplate;
  }

  function summarize(text) {
    if (!text || !text.trim()) return "Запрос получен, принял к сведению.";
    const clean = text.replace(/\s+/g, " ").trim();
    return clean.slice(0, 260) + (clean.length > 260 ? "..." : "");
  }

  function buildBody(tpl, summary) {
    if (!tpl) return summary;
    if (typeof tpl.body === "function") return tpl.body({ summary });
    const body = tpl.body || "{{summary}}";
    return body.replace("{{summary}}", summary);
  }

  function recommendTemplate(text) {
    const lower = (text || "").toLowerCase();
    let best = { id: "thanks", score: 0 };
    state.keywordMap.forEach(entry => {
      const score = entry.keywords.reduce((acc, k) => acc + (lower.includes(k.toLowerCase()) ? 1 : 0), 0);
      if (score > best.score) best = { id: entry.id, score };
    });
    return best.score === 0 ? "thanks" : best.id;
  }

  function getTemplateLabel(id) {
    return state.templates[id]?.label || id || "Шаблон";
  }

  function generateDraft() {
    const tplId = state.selectedTemplate || recommendTemplate(el("sourceInput").value);
    state.selectedTemplate = tplId;
    highlightTemplate(tplId);
    const tpl = state.templates[tplId];
    const summary = summarize(el("sourceInput").value);
    const draft = buildBody(tpl, summary);
    el("draftOutput").value = draft;
    persistDraft({ templateId: tplId, source: summary, draft });
    showToast("Черновик создан: " + getTemplateLabel(tplId));
  }

  function highlightTemplate(id) {
    document.querySelectorAll("#templateRow .pill").forEach(b => {
      b.classList.toggle("active", b.dataset.template === id);
    });
  }

  function showSuggestion(text) {
    el("suggestion").textContent = text;
  }

  function handleSuggest() {
    const id = recommendTemplate(el("sourceInput").value);
    state.selectedTemplate = id;
    highlightTemplate(id);
    showSuggestion("Рекомендовано: " + getTemplateLabel(id));
    showToast("Выбран рекомендованный шаблон.");
  }

  function handleCopy() {
    const value = el("draftOutput").value;
    if (!value.trim()) return showToast("Нет черновика для копирования.");
    if (!navigator.clipboard) return showToast("Доступ к буферу обмена заблокирован.");
    navigator.clipboard.writeText(value).then(() => showToast("Скопировано в буфер обмена."));
  }

  function persistDraft(entry) {
    const list = loadRecent();
    list.unshift({ ...entry, ts: Date.now() });
    const trimmed = list.slice(0, 5);
    localStorage.setItem(state.recentKey, JSON.stringify(trimmed));
    renderRecent(trimmed);
  }

  function loadRecent() {
    try {
      const raw = localStorage.getItem(state.recentKey);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function renderRecent(list = loadRecent()) {
    const ul = el("recentList");
    if (!ul) return;
    ul.innerHTML = "";
    if (!list.length) {
      ul.innerHTML = "<li class='small'>Пока нет сохранённых черновиков.</li>";
      return;
    }
    list.forEach(item => {
      const li = document.createElement("li");
      li.className = "list-item";
      const date = new Date(item.ts);
      li.innerHTML = `
        <div class="row" style="justify-content:space-between;">
          <div class="small">${getTemplateLabel(item.templateId)} · ${date.toLocaleString()}</div>
          <button class="btn secondary btn-mini">Загрузить</button>
        </div>
        <div class="small" style="margin-top:6px;">${item.draft.slice(0, 140)}${item.draft.length > 140 ? "..." : ""}</div>
      `;
      li.querySelector(".btn-mini").addEventListener("click", () => {
        el("draftOutput").value = item.draft;
        state.selectedTemplate = item.templateId;
        highlightTemplate(item.templateId);
        showToast("Черновик загружен.");
      });
      ul.appendChild(li);
    });
  }

  function showToast(msg) {
    const toast = el("toast");
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add("show");
    setTimeout(() => toast.classList.remove("show"), 2000);
  }

  function loadSample() {
    const sample = [
      "Здравствуйте! Нужен ответ по улучшению скорости API, о котором спрашивали на прошлой неделе.",
      "Можем ли созвониться на 15–20 минут?",
      "Напишите удобное время и что подготовить."
    ].join("\n");
    el("sourceInput").value = sample;
  }

  // CRUD для шаблонов
  function resetTemplateForm() {
    el("tplId").value = "";
    el("tplLabel").value = "";
    el("tplBody").value = "";
    el("tplKeywords").value = "";
    el("tplSelect").value = "";
  }

  function loadTemplateToForm(id) {
    const custom = loadCustomTemplates();
    const tpl = custom[id] || defaultTemplates[id];
    if (!tpl) return;
    el("tplId").value = id;
    el("tplLabel").value = tpl.label || "";
    el("tplBody").value = tpl.body || "";
    el("tplKeywords").value = (tpl.keywords || []).join(",");
  }

  function handleTemplateSave() {
    const id = el("tplId").value.trim();
    const label = el("tplLabel").value.trim();
    const body = el("tplBody").value.trim();
    const keywords = el("tplKeywords").value.split(",").map(k => k.trim()).filter(Boolean);
    if (!id || !/^[a-zA-Z0-9_-]+$/.test(id)) return showToast("ID: латиница/цифры/-,_.");
    if (!label) return showToast("Укажите имя шаблона.");
    if (!body) return showToast("Введите текст шаблона.");
    const custom = loadCustomTemplates();
    custom[id] = { label, body, keywords };
    saveCustomTemplates(custom);
    refreshTemplates();
    highlightTemplate(id);
    showSuggestion("Выбрано: " + getTemplateLabel(id));
    showToast("Шаблон сохранён.");
    el("tplSelect").value = id;
  }

  function handleTemplateDelete() {
    const id = el("tplSelect").value || el("tplId").value.trim();
    if (!id) return showToast("Выберите кастомный шаблон для удаления.");
    const custom = loadCustomTemplates();
    if (!custom[id]) return showToast("Это не кастомный шаблон.");
    delete custom[id];
    saveCustomTemplates(custom);
    resetTemplateForm();
    refreshTemplates();
    showToast("Шаблон удалён.");
  }

  // Экспорт / импорт (скрытый блок)
  function exportData() {
    const payload = {
      version: 1,
      customTemplates: loadCustomTemplates(),
      recentDrafts: loadRecent()
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "email-helper-export.json";
    a.click();
    URL.revokeObjectURL(url);
    showToast("Экспортировано в JSON.");
  }

  function importFromText(text) {
    try {
      const payload = JSON.parse(text);
      if (payload.customTemplates) saveCustomTemplates(payload.customTemplates);
      if (payload.recentDrafts) localStorage.setItem(state.recentKey, JSON.stringify(payload.recentDrafts.slice(0, 5)));
      refreshTemplates();
      renderRecent();
      showToast("Импорт завершён.");
    } catch (e) {
      showToast("Импорт не выполнен: проверьте JSON.");
    }
  }

  function handleFileImport() {
    const file = el("importFile").files?.[0];
    if (!file) return showToast("Выберите файл для загрузки.");
    const reader = new FileReader();
    reader.onload = (e) => importFromText(e.target.result);
    reader.readAsText(file);
  }

  function init() {
    refreshTemplates();
    renderRecent();
    el("suggestBtn").addEventListener("click", handleSuggest);
    el("generateBtn").addEventListener("click", generateDraft);
    el("copyBtn").addEventListener("click", handleCopy);
    el("loadSample").addEventListener("click", () => {
      loadSample();
      showToast("Пример загружен.");
    });
    el("clearInput").addEventListener("click", () => {
      el("sourceInput").value = "";
      showToast("Поле ввода очищено.");
    });
    el("tplReset").addEventListener("click", resetTemplateForm);
    el("tplSave").addEventListener("click", handleTemplateSave);
    el("tplDelete").addEventListener("click", handleTemplateDelete);
    el("tplSelect").addEventListener("change", () => {
      const id = el("tplSelect").value;
      if (!id) return resetTemplateForm();
      state.selectedTemplate = id;
      loadTemplateToForm(id);
    });
    el("tplLoadCurrent").addEventListener("click", () => {
      const id = state.selectedTemplate || el("tplSelect").value;
      if (!id) return showToast("Сначала выберите шаблон.");
      el("tplSelect").value = id;
      loadTemplateToForm(id);
      showToast("Шаблон загружен.");
    });
    el("exportBtn").addEventListener("click", exportData);
    el("importTextBtn").addEventListener("click", () => importFromText(el("importText").value));
    el("importFileBtn").addEventListener("click", handleFileImport);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
