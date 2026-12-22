let currentBudgetId = null;
let currentBudget = null;
let masterCatalogs = null;
let lastCalc = null;
let activeStep = 1;
let heroCurrency = 'uf';
let isDirty = false;
let avFilters = { videos: '', subtitulos: '' };
let selectedBlueprint = 'formativo';
let proposalMode = 'cliente';

const fmtUF = (v) => `${Number(v || 0).toLocaleString('es-CL', { minimumFractionDigits: 4, maximumFractionDigits: 4 })} UF`;
const fmtCLP = (v) => `$${Number(v || 0).toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} CLP`;
const fmtUSD = (v) => `US$${Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function fmtHero(obj) {
  if (!obj) return '—';
  if (heroCurrency === 'clp') return fmtCLP(obj.clp);
  if (heroCurrency === 'usd') return fmtUSD(obj.usd);
  return fmtUF(obj.uf);
}

function showToast(msg) {
  const c = document.getElementById('toast-container');
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  c.appendChild(t);
  setTimeout(() => t.remove(), 3000);
}

function setDirty(dirty) {
  isDirty = dirty;
  const pill = document.getElementById('save-status');
  pill.className = dirty ? 'status-pill dirty' : 'status-pill';
  pill.innerHTML = `<span class="status-dot"></span><span>${dirty ? 'Cambios sin guardar' : 'Guardado'}</span>`;
}

async function api(url, opts = {}) {
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opts });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

function goToStep(step) {
  activeStep = Math.max(1, Math.min(7, Number(step)));
  document.querySelectorAll('#steps-nav .nav-item').forEach((b) => b.classList.toggle('active', Number(b.dataset.step) === activeStep));
  document.querySelectorAll('.step-panel').forEach((p) => p.classList.toggle('active', Number(p.dataset.step) === activeStep));
  document.getElementById('btn-prev-step').disabled = activeStep === 1;
  document.getElementById('btn-next-step').disabled = activeStep === 7;
}

function setupTheme() {
  const saved = localStorage.getItem('vi_theme') || 'light';
  document.documentElement.setAttribute('data-theme', saved);
  document.getElementById('btn-theme').addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('vi_theme', next);
  });
}

function renderQuickPills() {
  const facQ = (document.getElementById('fac-search').value || '').toLowerCase();
  const facItems = masterCatalogs.facilitators.filter((x) => `${x.code} ${x.name}`.toLowerCase().includes(facQ));
  document.getElementById('fac-pills').innerHTML = facItems
    .map((x) => `<button class="pill-btn" data-add-fac="${x.code}"><span>+ ${x.code} ${x.name}</span><span class="pill-price">${x.uf} UF</span></button>`)
    .join('');

  const avItems = masterCatalogs.audiovisual.filter((x) => {
    if (avFilters.videos && x.videos !== avFilters.videos) return false;
    if (avFilters.subtitulos && x.subtitulos !== avFilters.subtitulos) return false;
    return true;
  }).slice(0, 16);
  document.getElementById('av-pills').innerHTML = avItems
    .map((x) => `<button class="pill-btn" data-add-av="${x.code}"><span>+ ${x.code} ${x.videos} ${x.subtitulos} (${x.duracion})</span><span class="pill-price">${fmtCLP(x.clp)}</span></button>`)
    .join('');

  document.getElementById('av-extra-pills').innerHTML = masterCatalogs.audiovisual_extras
    .map((x) => `<button class="pill-btn" data-add-av-extra="${x.code}">+ ${x.name} <span class="pill-price">${fmtCLP(x.clp)}</span></button>`)
    .join('');

  const matQ = (document.getElementById('mat-search').value || '').toLowerCase();
  const matItems = masterCatalogs.materials.filter((x) => `${x.code} ${x.name}`.toLowerCase().includes(matQ));
  document.getElementById('mat-pills').innerHTML = matItems
    .map((x) => `<button class="pill-btn" data-add-mat="${x.code}"><span>+ ${x.name}</span><span class="pill-price">${fmtCLP(x.clp)}</span></button>`)
    .join('');

  document.getElementById('rep-pills').innerHTML = masterCatalogs.reports
    .map((x) => `<button class="pill-btn" data-add-rep="${x.code}"><span>+ ${x.name}</span><span class="pill-price">${fmtCLP(x.clp)}</span></button>`)
    .join('');
  document.getElementById('trv-pills').innerHTML = masterCatalogs.travel
    .map((x) => `<button class="pill-btn" data-add-trv="${x.code}"><span>+ ${x.name}</span><span class="pill-price">${fmtCLP(x.clp)}</span></button>`)
    .join('');
  document.getElementById('cat-pills').innerHTML = masterCatalogs.catering
    .map((x) => `<button class="pill-btn" data-add-cat="${x.code}"><span>+ ${x.name}</span><span class="pill-price">${fmtCLP(x.clp)}</span></button>`)
    .join('');
}

function taxSelectHTML(selected) {
  return masterCatalogs.tax_options
    .map((t) => `<option value="${t.id}" ${t.id === selected ? 'selected' : ''}>${t.label}</option>`)
    .join('');
}

function renderLineList(containerId, listKey, isUF, emptyMsg) {
  const container = document.getElementById(containerId);
  const items = currentBudget[listKey] || [];
  const priceKey = isUF ? 'uf' : 'clp';

  if (items.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="opacity:0.5;margin-bottom:6px;">
          <rect x="3" y="3" width="18" height="18" rx="3"/><path d="M9 12h6M12 9v6"/>
        </svg>
        <div style="font-size:12.5px;">${emptyMsg}</div>
      </div>`;
    return;
  }

  container.innerHTML = items.map((it, idx) => {
    const sub = Number(it[priceKey] || 0) * Number(it.qty || 0);
    return `
      <div class="line-card">
        <input type="text" value="${it.code || ''}" data-key="${listKey}" data-idx="${idx}" data-field="code" class="mono" />
        <input type="text" value="${it.name || ''}" data-key="${listKey}" data-idx="${idx}" data-field="name" />
        <input type="number" step="any" value="${it[priceKey] || 0}" data-key="${listKey}" data-idx="${idx}" data-field="${priceKey}" class="mono" />
        <div class="qty-stepper">
          <button type="button" data-step-qty="-1" data-key="${listKey}" data-idx="${idx}">−</button>
          <input type="number" step="any" value="${it.qty || 1}" data-key="${listKey}" data-idx="${idx}" data-field="qty" class="mono" />
          <button type="button" data-step-qty="1" data-key="${listKey}" data-idx="${idx}">+</button>
        </div>
        <select data-key="${listKey}" data-idx="${idx}" data-field="tax">${taxSelectHTML(it.tax || 'EXENTA')}</select>
        <div class="mono" style="text-align:right;font-weight:600;">${isUF ? fmtUF(sub) : fmtCLP(sub)}</div>
        <button class="btn btn-danger btn-sm no-print" data-del="${listKey}" data-idx="${idx}">✕</button>
      </div>
    `;
  }).join('');

  container.querySelectorAll('input, select').forEach((el) => {
    el.addEventListener('change', (e) => {
      const { key, idx, field } = e.target.dataset;
      let val = e.target.value;
      if (field === 'uf' || field === 'clp' || field === 'qty') val = parseFloat(val) || 0;
      currentBudget[key][idx][field] = val;
      setDirty(true); renderAllLists(); recalc();
    });
  });

  container.querySelectorAll('[data-step-qty]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const { key, idx, stepQty } = btn.dataset;
      const cur = Number(currentBudget[key][idx].qty || 0);
      currentBudget[key][idx].qty = Math.max(0, cur + Number(stepQty));
      setDirty(true); renderAllLists(); recalc();
    });
  });

  container.querySelectorAll('[data-del]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      currentBudget[e.target.dataset.del].splice(parseInt(e.target.dataset.idx, 10), 1);
      setDirty(true); renderAllLists(); recalc();
    });
  });
}

function renderAllLists() {
  renderLineList('fac-list', 'facilitators', true, 'Sin facilitadores cargados. Usa la calculadora o las píldoras rápidas arriba.');
  renderLineList('av-list', 'audiovisual', false, 'Sin producción audiovisual (0 CLP). Agrega un paquete AV o extra si aplica.');
  renderLineList('mat-list', 'materials', false, 'Sin materiales cargados (0 CLP).');
  renderLineList('rep-list', 'reports', false, 'Sin informes cargados (0 CLP).');
  renderLineList('trv-list', 'travel', false, 'Sin viajes cargados (0 CLP).');
  renderLineList('cat-list', 'catering', false, 'Sin catering cargado (0 CLP).');

  document.getElementById('nav-sub-2').textContent = `${currentBudget.facilitators.length} ítems`;
  document.getElementById('nav-sub-3').textContent = `${currentBudget.audiovisual.length} ítems`;
  document.getElementById('nav-sub-4').textContent = `${currentBudget.materials.length} ítems`;
  document.getElementById('nav-sub-5').textContent = `${currentBudget.reports.length} ítems`;
  document.getElementById('nav-sub-6').textContent = `${currentBudget.travel.length + currentBudget.catering.length} ítems`;
}

function syncSlider(numId, rangeId, val) {
  document.getElementById(numId).value = val;
  document.getElementById(rangeId).value = val;
}

function bindBudgetToForm() {
  const b = currentBudget;
  document.getElementById('p-name').value = b.name || '';
  document.getElementById('p-client').value = b.client || '';
  syncSlider('p-participants', 'p-participants-range', b.participants || 15);
  syncSlider('p-months', 'p-months-range', b.months || 6);
  syncSlider('p-markup', 'p-markup-range', b.markup ?? 0.61);
  syncSlider('p-reserve', 'p-reserve-range', b.reserve_rate ?? 0.10);
  document.getElementById('p-milestones').value = b.payment_milestones || 1;
  document.getElementById('r-uf').value = b.rates?.uf ?? 44051.25;
  document.getElementById('r-usd').value = b.rates?.usd ?? 1040;
  document.getElementById('r-cop').value = b.rates?.cop ?? 4.3052;

  const c = b.commissions || {};
  document.querySelectorAll('#sale1-cards .option-card').forEach((el) => el.classList.toggle('selected', el.dataset.sale1 === (c.sale1_type || 'renovacion')));
  document.querySelectorAll('#projtype-cards .option-card').forEach((el) => el.classList.toggle('selected', el.dataset.ptype === (c.project_type || 'educativo')));
  document.getElementById('c-sale1-rate').value = c.sale1_rate ?? 0.035;
  document.getElementById('c-sale2-rate').value = c.sale2_rate ?? 0;
  document.getElementById('c-jp').value = c.jefe_proyecto ?? 0.10;
  document.getElementById('c-coord').value = c.coordinacion ?? 0.03;
  document.getElementById('c-fin').value = c.finanzas ?? 0.03;
  document.getElementById('c-com').value = c.comunicaciones ?? 0.02;
  document.getElementById('c-dg').value = c.diseno_grafico ?? 0.015;

  const f = b.fixed_costs || {};
  document.getElementById('f-sw-annual').value = f.software_annual ?? 5952000;
  document.getElementById('f-sw-proj').value = f.software_projects ?? 10;
  document.getElementById('f-str-annual').value = f.structure_annual ?? 91011432.68;
  document.getElementById('f-str-proj').value = f.structure_projects ?? 10;
  const clsVal = f.class_override || '';
  document.querySelectorAll('#class-cards .option-card').forEach((el) => el.classList.toggle('selected', el.dataset.cls === clsVal));
  renderAllLists();
}

function readFormToBudget() {
  const b = currentBudget;
  b.name = document.getElementById('p-name').value;
  b.client = document.getElementById('p-client').value;
  b.participants = parseInt(document.getElementById('p-participants').value, 10) || 1;
  b.months = parseFloat(document.getElementById('p-months').value) || 1;
  b.markup = parseFloat(document.getElementById('p-markup').value) || 0;
  b.reserve_rate = parseFloat(document.getElementById('p-reserve').value) || 0;
  b.payment_milestones = parseInt(document.getElementById('p-milestones').value, 10) || 1;
  b.rates = {
    uf: parseFloat(document.getElementById('r-uf').value) || 44051.25,
    usd: parseFloat(document.getElementById('r-usd').value) || 1040,
    cop: parseFloat(document.getElementById('r-cop').value) || 4.3052,
  };
  const selSale1 = document.querySelector('#sale1-cards .option-card.selected');
  const selPtype = document.querySelector('#projtype-cards .option-card.selected');
  b.commissions = {
    sale1_type: selSale1 ? selSale1.dataset.sale1 : 'renovacion',
    sale1_rate: parseFloat(document.getElementById('c-sale1-rate').value) || 0,
    sale2_rate: parseFloat(document.getElementById('c-sale2-rate').value) || 0,
    project_type: selPtype ? selPtype.dataset.ptype : 'educativo',
    jefe_proyecto: parseFloat(document.getElementById('c-jp').value) || 0,
    coordinacion: parseFloat(document.getElementById('c-coord').value) || 0,
    finanzas: parseFloat(document.getElementById('c-fin').value) || 0,
    comunicaciones: parseFloat(document.getElementById('c-com').value) || 0,
    diseno_grafico: parseFloat(document.getElementById('c-dg').value) || 0,
  };
  const selCls = document.querySelector('#class-cards .option-card.selected');
  b.fixed_costs = {
    software_annual: parseFloat(document.getElementById('f-sw-annual').value) || 0,
    software_projects: parseInt(document.getElementById('f-sw-proj').value, 10) || 10,
    structure_annual: parseFloat(document.getElementById('f-str-annual').value) || 0,
    structure_projects: parseInt(document.getElementById('f-str-proj').value, 10) || 10,
    class_override: selCls && selCls.dataset.cls ? selCls.dataset.cls : null,
  };
}

async function recalc() {
  readFormToBudget();
  lastCalc = await api('/api/calculate', { method: 'POST', body: JSON.stringify(currentBudget) });
  renderCockpit(lastCalc);
  renderDealHealth(lastCalc);
}

function renderDealHealth(c) {
  const hasMeta = Boolean(currentBudget.name && currentBudget.client);
  const hasFac = currentBudget.facilitators.length > 0;
  const margin = c.margen_utilidad.pct_precio_venta;
  const marginCls = margin >= 25 ? 'health-ok' : (margin >= 15 ? 'health-warn' : 'health-bad');
  document.getElementById('deal-health').innerHTML = `
    <div class="health-item"><span class="health-dot ${hasMeta ? 'health-ok' : 'health-warn'}"></span><span>Cliente y proyecto definidos</span></div>
    <div class="health-item"><span class="health-dot ${hasFac ? 'health-ok' : 'health-warn'}"></span><span>Facilitadores (${currentBudget.facilitators.length} ítems)</span></div>
    <div class="health-item"><span class="health-dot ${marginCls}"></span><span>Margen: <strong class="mono">${margin}%</strong></span></div>
  `;
  document.getElementById('nav-sub-7').textContent = `Clase ${c.project_class}`;
}

function renderCockpit(c) {
  const total = Math.max(c.precio_venta.uf, 0.0001);
  const segs = [
    { val: c.variables.uf, color: '#5e6ad2', label: 'Variables' },
    { val: c.fijos.uf, color: '#8b5cf6', label: 'Fijos' },
    { val: c.reserva.uf, color: '#f59e0b', label: 'Reserva' },
    { val: c.costos_venta.uf, color: '#ec4899', label: 'Comisiones' },
    { val: c.margen_utilidad.uf, color: '#10b981', label: 'Utilidad' },
  ];
  let offset = 0;
  const circles = segs.map((s) => {
    const pct = Math.max(0, (s.val / total) * 100);
    const dash = `${pct} ${100 - pct}`;
    const el = `<circle r="15.915" cx="20" cy="20" fill="transparent" stroke="${s.color}" stroke-width="5.5" stroke-dasharray="${dash}" stroke-dashoffset="${-offset}" />`;
    offset += pct;
    return el;
  }).join('');

  document.getElementById('live-cockpit').innerHTML = `
    <div class="hero-kpi">
      <div class="hero-label">Precio de Venta Total</div>
      <div class="hero-value mono">${fmtHero(c.precio_venta)}</div>
      <div class="hero-eq mono">${fmtUF(c.precio_venta.uf)} · ${fmtCLP(c.precio_venta.clp)} · ${fmtUSD(c.precio_venta.usd)}</div>
    </div>

    <div class="kpi-mini-grid">
      <div class="kpi-mini">
        <div class="kpi-mini-label">Costo / Participante (${currentBudget.participants})</div>
        <div class="kpi-mini-val mono">${fmtHero(c.costo_participante)}</div>
      </div>
      <div class="kpi-mini">
        <div class="kpi-mini-label">Margen Utilidad</div>
        <div class="kpi-mini-val mono" style="color:var(--accent);">${c.margen_utilidad.pct_precio_venta}% (${fmtUF(c.margen_utilidad.uf)})</div>
      </div>
    </div>

    <div style="display:flex;align-items:center;gap:14px;padding:6px 0;">
      <svg width="78" height="78" viewBox="0 0 40 40" style="transform:rotate(-90deg);flex-shrink:0;">${circles}</svg>
      <div style="display:flex;flex-direction:column;gap:3px;font-size:11.5px;flex:1;">
        ${segs.map((s) => `<div style="display:flex;justify-content:space-between;"><span><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${s.color};margin-right:5px;"></span>${s.label}</span><span class="mono">${((s.val / total) * 100).toFixed(1)}%</span></div>`).join('')}
      </div>
    </div>

    <div>
      <div class="summary-line"><span>Variables</span><span class="mono">${fmtHero(c.variables)}</span></div>
      <div class="summary-line"><span>Reserva (${(currentBudget.reserve_rate * 100).toFixed(0)}%)</span><span class="mono">${fmtHero(c.reserva)}</span></div>
      <div class="summary-line"><span>Fijos (Clase ${c.project_class})</span><span class="mono">${fmtHero(c.fijos)}</span></div>
      <div class="summary-line"><span>Precio Neto</span><span class="mono"><strong>${fmtHero(c.precio_neto)}</strong></span></div>
      <div class="summary-line"><span>Comisiones (${(c.total_comm_rate * 100).toFixed(2)}%)</span><span class="mono">${fmtHero(c.costos_venta)}</span></div>
    </div>

    <div style="font-size:11.5px;color:var(--muted);background:var(--bg-subtle);padding:10px;border-radius:8px;">
      <div><strong>Venta / hito (${currentBudget.payment_milestones}):</strong> <span class="mono">${fmtCLP(c.commissions_detail.venta_por_hito_clp)}</span></div>
      <div><strong>Operación / mes (${currentBudget.months}m):</strong> <span class="mono">${fmtCLP(c.commissions_detail.ops_por_mes_clp)}</span></div>
    </div>
  `;
}

function renderProposal() {
  const c = lastCalc;
  const isComite = proposalMode === 'comite';
  document.getElementById('proposal-body').innerHTML = `
    <div style="padding:10px 4px;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid var(--border);padding-bottom:12px;margin-bottom:14px;">
        <div>
          <h2 style="margin:0;">${currentBudget.name}</h2>
          <div style="color:var(--muted);font-size:13px;">Cliente: <strong>${currentBudget.client || 'Por definir'}</strong> · ${currentBudget.participants} participantes · ${currentBudget.months} meses</div>
        </div>
        <div style="text-align:right;">
          <div style="font-size:11px;color:var(--muted);text-transform:uppercase;">Inversión Total</div>
          <div class="mono" style="font-size:22px;font-weight:800;color:var(--primary);">${fmtUF(c.precio_venta.uf)}</div>
          <div class="mono" style="font-size:12px;color:var(--muted);">${fmtCLP(c.precio_venta.clp)} · ${fmtUSD(c.precio_venta.usd)}</div>
        </div>
      </div>
      <div class="grid-3" style="margin-bottom:14px;">
        <div class="kpi-mini"><div class="kpi-mini-label">Inversión / Participante</div><div class="kpi-mini-val mono">${fmtUF(c.costo_participante.uf)}</div></div>
        <div class="kpi-mini"><div class="kpi-mini-label">Hitos de Pago</div><div class="kpi-mini-val mono">${currentBudget.payment_milestones} cuotas</div></div>
        <div class="kpi-mini"><div class="kpi-mini-label">${isComite ? 'Margen Utilidad' : 'Valor Cuota Estimada'}</div><div class="kpi-mini-val mono">${isComite ? `${c.margen_utilidad.pct_precio_venta}% (${fmtUF(c.margen_utilidad.uf)})` : fmtUF(c.precio_venta.uf / currentBudget.payment_milestones)}</div></div>
      </div>
      ${isComite ? `
        <h4>Desglose Interno (Comité)</h4>
        <div class="summary-line"><span>Costos Variables</span><span class="mono">${fmtUF(c.variables.uf)}</span></div>
        <div class="summary-line"><span>Reserva (${(currentBudget.reserve_rate * 100).toFixed(0)}%)</span><span class="mono">${fmtUF(c.reserva.uf)}</span></div>
        <div class="summary-line"><span>Costos Fijos (Clase ${c.project_class})</span><span class="mono">${fmtUF(c.fijos.uf)}</span></div>
        <div class="summary-line"><span>Precio Neto</span><span class="mono">${fmtUF(c.precio_neto.uf)}</span></div>
        <div class="summary-line"><span>Comisiones</span><span class="mono">${fmtUF(c.costos_venta.uf)}</span></div>
      ` : `<p style="color:var(--text-secondary);font-size:13px;">Propuesta comercial expresada en UF, CLP y USD según tasas vigentes (UF=${currentBudget.rates.uf} CLP).</p>`}
    </div>
  `;
}

async function loadBudgetsList(selectId = null) {
  const list = await api('/api/budgets');
  const sel = document.getElementById('budget-select');
  sel.innerHTML = list.map((b) => `<option value="${b.id}">${b.name}</option>`).join('');
  const targetId = selectId || (list[0] && list[0].id);
  if (targetId) {
    sel.value = targetId;
    await loadBudget(targetId);
  }
}

async function loadBudget(id) {
  const res = await api(`/api/budgets/${id}`);
  currentBudgetId = res.id;
  currentBudget = res.data;
  bindBudgetToForm();
  lastCalc = res.calculation;
  renderCockpit(lastCalc);
  renderDealHealth(lastCalc);
  setDirty(false);
}

function renderCatalogEditor(tab) {
  const body = document.getElementById('cat-editor-body');
  if (tab === 'json') {
    body.innerHTML = `<textarea id="catalogs-json" style="width:100%;height:340px;font-family:'JetBrains Mono',monospace;font-size:12px;padding:10px;border-radius:8px;border:1px solid var(--border);background:var(--bg-subtle);color:var(--text);">${JSON.stringify(masterCatalogs, null, 2)}</textarea>`;
    return;
  }
  const items = masterCatalogs[tab] || [];
  const isUF = tab === 'facilitators';
  const key = isUF ? 'uf' : 'clp';
  body.innerHTML = `
    <div style="max-height:340px;overflow-y:auto;">
      <table style="width:100%;border-collapse:collapse;">
        <thead><tr><th>Código</th><th>Nombre</th><th>${isUF ? 'UF' : 'CLP'}</th></tr></thead>
        <tbody>
          ${items.map((it, i) => `<tr><td class="mono">${it.code}</td><td><input type="text" value="${it.name}" data-cat-tab="${tab}" data-cat-i="${i}" data-cat-f="name" /></td><td><input type="number" step="any" value="${it[key]}" data-cat-tab="${tab}" data-cat-i="${i}" data-cat-f="${key}" class="mono" /></td></tr>`).join('')}
        </tbody>
      </table>
    </div>
  `;
  body.querySelectorAll('input').forEach((inp) => {
    inp.addEventListener('change', (e) => {
      const { catTab, catI, catF } = e.target.dataset;
      masterCatalogs[catTab][catI][catF] = catF === 'name' ? e.target.value : (parseFloat(e.target.value) || 0);
    });
  });
}

async function init() {
  setupTheme();
  masterCatalogs = await api('/api/catalogs');
  renderQuickPills();
  await loadBudgetsList();

  document.querySelectorAll('#steps-nav .nav-item').forEach((b) => b.addEventListener('click', () => goToStep(b.dataset.step)));
  document.getElementById('btn-prev-step').addEventListener('click', () => goToStep(activeStep - 1));
  document.getElementById('btn-next-step').addEventListener('click', () => goToStep(activeStep + 1));

  document.querySelectorAll('#currency-toggle button').forEach((btn) => {
    btn.addEventListener('click', () => {
      heroCurrency = btn.dataset.curr;
      document.querySelectorAll('#currency-toggle button').forEach((b) => b.classList.toggle('active', b === btn));
      if (lastCalc) renderCockpit(lastCalc);
    });
  });

  const bindSlider = (numId, rangeId) => {
    document.getElementById(rangeId).addEventListener('input', (e) => { document.getElementById(numId).value = e.target.value; setDirty(true); recalc(); });
    document.getElementById(numId).addEventListener('change', (e) => { document.getElementById(rangeId).value = e.target.value; setDirty(true); recalc(); });
  };
  bindSlider('p-participants', 'p-participants-range');
  bindSlider('p-months', 'p-months-range');
  bindSlider('p-markup', 'p-markup-range');
  bindSlider('p-reserve', 'p-reserve-range');

  document.querySelectorAll('input:not([type="range"]), select').forEach((el) => {
    if (el.id === 'budget-select' || el.id.endsWith('-search') || el.id.startsWith('wiz-') || el.id.startsWith('calc-') || el.id === 'sim-target-uf') return;
    el.addEventListener('change', () => { setDirty(true); recalc(); });
  });

  // Sizing calculator
  const updateCalcQty = () => {
    const g = Number(document.getElementById('calc-grupos').value || 1);
    const s = Number(document.getElementById('calc-sesiones').value || 1);
    const h = Number(document.getElementById('calc-horas').value || 1);
    document.getElementById('calc-total-qty').textContent = `= ${g * s * h} u.`;
  };
  ['calc-grupos', 'calc-sesiones', 'calc-horas'].forEach((id) => document.getElementById(id).addEventListener('input', updateCalcQty));

  // Selectable cards
  document.querySelectorAll('#sale1-cards .option-card').forEach((card) => {
    card.addEventListener('click', () => {
      document.querySelectorAll('#sale1-cards .option-card').forEach((c) => c.classList.remove('selected'));
      card.classList.add('selected');
      document.getElementById('c-sale1-rate').value = card.dataset.rate;
      setDirty(true); recalc();
    });
  });
  document.querySelectorAll('#projtype-cards .option-card').forEach((card) => {
    card.addEventListener('click', () => {
      document.querySelectorAll('#projtype-cards .option-card').forEach((c) => c.classList.remove('selected'));
      card.classList.add('selected');
      const isEdu = card.dataset.ptype === 'educativo';
      document.getElementById('c-coord').value = isEdu ? 0.03 : 0.02;
      document.getElementById('c-fin').value = isEdu ? 0.03 : 0;
      document.getElementById('c-dg').value = isEdu ? 0.015 : 0;
      setDirty(true); recalc();
    });
  });
  document.querySelectorAll('#class-cards .option-card').forEach((card) => {
    card.addEventListener('click', () => {
      document.querySelectorAll('#class-cards .option-card').forEach((c) => c.classList.remove('selected'));
      card.classList.add('selected');
      setDirty(true); recalc();
    });
  });

  // Scale to N participants
  document.getElementById('btn-scale-mat').addEventListener('click', () => {
    const n = currentBudget.participants || 1;
    currentBudget.materials.forEach((m) => { m.qty = n; });
    setDirty(true); renderAllLists(); recalc();
    showToast(`Materiales escalados a ${n} participantes`);
  });
  document.getElementById('btn-scale-cat').addEventListener('click', () => {
    const n = currentBudget.participants || 1;
    currentBudget.catering.forEach((m) => { m.qty = n; });
    setDirty(true); renderAllLists(); recalc();
    showToast(`Catering escalado a ${n} participantes`);
  });

  // Target Price / Discount Simulator
  document.getElementById('btn-apply-target-uf').addEventListener('click', () => {
    const target = parseFloat(document.getElementById('sim-target-uf').value);
    if (!target || !lastCalc) return;
    const base = lastCalc.variables.uf + lastCalc.fijos.uf + lastCalc.reserva.uf;
    const commFactor = 1 + lastCalc.total_comm_rate;
    const neededMarkup = Math.max(0, (target / (base * commFactor)) - 1);
    syncSlider('p-markup', 'p-markup-range', neededMarkup.toFixed(4));
    setDirty(true); recalc();
    showToast(`Mark-up ajustado a ${(neededMarkup * 100).toFixed(2)}%`);
  });
  const applyDisc = (pct) => {
    if (!lastCalc) return;
    document.getElementById('sim-target-uf').value = (lastCalc.precio_venta.uf * (1 - pct)).toFixed(2);
    document.getElementById('btn-apply-target-uf').click();
  };
  document.getElementById('btn-disc-5').addEventListener('click', () => applyDisc(0.05));
  document.getElementById('btn-disc-10').addEventListener('click', () => applyDisc(0.10));

  // Search & AV chips
  document.getElementById('fac-search').addEventListener('input', renderQuickPills);
  document.getElementById('mat-search').addEventListener('input', renderQuickPills);
  document.querySelectorAll('[data-av-filter]').forEach((grp) => {
    const key = grp.dataset.avFilter;
    grp.querySelectorAll('.chip').forEach((ch) => {
      ch.addEventListener('click', () => {
        grp.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
        ch.classList.add('active');
        avFilters[key] = ch.dataset.val;
        renderQuickPills();
      });
    });
  });

  // Quick-add delegation
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.pill-btn');
    if (!btn) return;
    if (btn.dataset.addFac) {
      const it = masterCatalogs.facilitators.find((x) => x.code === btn.dataset.addFac);
      const qty = Number(document.getElementById('calc-grupos').value || 1) * Number(document.getElementById('calc-sesiones').value || 1) * Number(document.getElementById('calc-horas').value || 1);
      if (it) currentBudget.facilitators.push({ code: it.code, name: it.name, uf: it.uf, qty, tax: 'BH_14_5' });
    } else if (btn.dataset.addAv) {
      const it = masterCatalogs.audiovisual.find((x) => x.code === btn.dataset.addAv);
      if (it) currentBudget.audiovisual.push({ code: it.code, name: it.name, clp: it.clp, qty: 1, tax: 'FACTURA_19' });
    } else if (btn.dataset.addAvExtra) {
      const it = masterCatalogs.audiovisual_extras.find((x) => x.code === btn.dataset.addAvExtra);
      if (it) currentBudget.audiovisual.push({ code: it.code, name: it.name, clp: it.clp, qty: 1, tax: 'FACTURA_19' });
    } else if (btn.dataset.addMat) {
      const it = masterCatalogs.materials.find((x) => x.code === btn.dataset.addMat);
      if (it) currentBudget.materials.push({ code: it.code, name: it.name, clp: it.clp, qty: currentBudget.participants || 1, tax: 'FACTURA_19' });
    } else if (btn.dataset.addRep) {
      const it = masterCatalogs.reports.find((x) => x.code === btn.dataset.addRep);
      if (it) currentBudget.reports.push({ code: it.code, name: it.name, clp: it.clp, qty: 1, tax: 'FACTURA_19' });
    } else if (btn.dataset.addTrv) {
      const it = masterCatalogs.travel.find((x) => x.code === btn.dataset.addTrv);
      if (it) currentBudget.travel.push({ code: it.code, name: it.name, clp: it.clp, qty: 1, tax: 'EXENTA' });
    } else if (btn.dataset.addCat) {
      const it = masterCatalogs.catering.find((x) => x.code === btn.dataset.addCat);
      if (it) currentBudget.catering.push({ code: it.code, name: it.name, clp: it.clp, qty: 1, tax: 'FACTURA_19' });
    }
    setDirty(true); renderAllLists(); recalc();
  });

  // Free items
  document.getElementById('btn-add-fac-free').addEventListener('click', () => {
    currentBudget.facilitators.push({ code: 'LIBRE', name: 'Ítem libre', uf: 1, qty: 1, tax: 'EXENTA' });
    setDirty(true); renderAllLists(); recalc();
  });
  const addFree = (id, key, label) => document.getElementById(id).addEventListener('click', () => {
    currentBudget[key].push({ code: 'LIBRE', name: label, clp: 0, qty: 1, tax: 'EXENTA' });
    setDirty(true); renderAllLists(); recalc();
  });
  addFree('btn-add-av-free', 'audiovisual', 'AV Libre');
  addFree('btn-add-mat-free', 'materials', 'Material Libre');
  addFree('btn-add-rep-free', 'reports', 'Informe Libre');
  addFree('btn-add-trv-free', 'travel', 'Viaje Libre');
  addFree('btn-add-cat-free', 'catering', 'Catering Libre');

  // Wizard Modal & Cmd+K
  const openWizard = () => document.getElementById('wizard-modal').classList.add('open');
  document.getElementById('btn-wizard').addEventListener('click', openWizard);
  document.getElementById('btn-close-wizard').addEventListener('click', () => document.getElementById('wizard-modal').classList.remove('open'));
  document.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openWizard(); } });
  document.querySelectorAll('#wiz-blueprints .option-card').forEach((c) => {
    c.addEventListener('click', () => {
      document.querySelectorAll('#wiz-blueprints .option-card').forEach((x) => x.classList.remove('selected'));
      c.classList.add('selected');
      selectedBlueprint = c.dataset.bp;
    });
  });
  document.getElementById('btn-create-from-wizard').addEventListener('click', async () => {
    const sale1Type = document.getElementById('wiz-sale1').value;
    const sale1Map = { nuevo: 0.07, antiguo: 0.05, renovacion: 0.035 };
    const pax = parseInt(document.getElementById('wiz-pax').value, 10) || 20;
    const months = parseFloat(document.getElementById('wiz-months').value) || 4;
    const isOneShot = selectedBlueprint === 'oneshot';
    const newB = {
      name: document.getElementById('wiz-name').value || 'Nueva Valorización',
      client: document.getElementById('wiz-client').value || '',
      participants: pax, months: isOneShot ? 1 : months, markup: 0.61, reserve_rate: 0.10, payment_milestones: isOneShot ? 1 : 3,
      rates: { uf: 44051.25, usd: 1040, cop: 4.3052 },
      commissions: {
        sale1_type: sale1Type, sale1_rate: sale1Map[sale1Type], sale2_rate: 0,
        project_type: isOneShot ? 'oneshot' : 'educativo',
        jefe_proyecto: 0.10, coordinacion: isOneShot ? 0.02 : 0.03, finanzas: isOneShot ? 0 : 0.03, comunicaciones: 0.02, diseno_grafico: isOneShot ? 0 : 0.015,
      },
      facilitators: selectedBlueprint === 'blanco' ? [] : (isOneShot ? [{ code: 'FAC06', name: 'Taller Único', uf: 8.0, qty: 1, tax: 'BH_14_5' }] : [{ code: 'FAC01', name: 'Relatoría Online Edu', uf: 2.5, qty: 8, tax: 'BH_14_5' }, { code: 'FAC16', name: 'Coaching', uf: 3.5, qty: 4, tax: 'BH_14_5' }]),
      audiovisual: selectedBlueprint === 'hibrido' ? [{ code: 'AV01', name: 'AV01 Video <=6 c/Subt', clp: 180000, qty: 1, tax: 'FACTURA_19' }] : [],
      materials: selectedBlueprint === 'hibrido' ? [{ code: 'MAT01', name: 'Test DISC', clp: 23392, qty: pax, tax: 'FACTURA_19' }] : [],
      reports: selectedBlueprint === 'formativo' ? [{ code: 'INF01', name: 'Sesión imagen', clp: 350000, qty: 1, tax: 'FACTURA_19' }] : [],
      travel: [], catering: [],
      fixed_costs: { software_annual: 5952000, software_projects: 10, structure_annual: 91011432.68, structure_projects: 10, class_override: null },
    };
    const res = await api('/api/budgets', { method: 'POST', body: JSON.stringify(newB) });
    document.getElementById('wizard-modal').classList.remove('open');
    await loadBudgetsList(res.id);
    showToast(`Valorización "${newB.name}" creada`);
  });

  // Topbar actions
  document.getElementById('budget-select').addEventListener('change', (e) => loadBudget(e.target.value));
  document.getElementById('btn-save').addEventListener('click', async () => {
    readFormToBudget();
    await api(`/api/budgets/${currentBudgetId}`, { method: 'PUT', body: JSON.stringify(currentBudget) });
    await loadBudgetsList(currentBudgetId);
    showToast('Presupuesto guardado');
  });
  document.getElementById('btn-duplicate').addEventListener('click', async () => {
    const res = await api(`/api/budgets/${currentBudgetId}/duplicate`, { method: 'POST' });
    await loadBudgetsList(res.id);
    showToast('Presupuesto duplicado');
  });
  document.getElementById('btn-delete').addEventListener('click', async () => {
    await api(`/api/budgets/${currentBudgetId}`, { method: 'DELETE' });
    await loadBudgetsList();
    showToast('Presupuesto eliminado');
  });
  document.getElementById('btn-csv').addEventListener('click', () => {
    if (!lastCalc) return;
    const rows = [['Concepto', 'UF', 'CLP', 'USD'], ['Variables', lastCalc.variables.uf, lastCalc.variables.clp, lastCalc.variables.usd], ['Reserva', lastCalc.reserva.uf, lastCalc.reserva.clp, lastCalc.reserva.usd], ['Fijos', lastCalc.fijos.uf, lastCalc.fijos.clp, lastCalc.fijos.usd], ['Precio Neto', lastCalc.precio_neto.uf, lastCalc.precio_neto.clp, lastCalc.precio_neto.usd], ['Costos Venta', lastCalc.costos_venta.uf, lastCalc.costos_venta.clp, lastCalc.costos_venta.usd], ['Precio Venta', lastCalc.precio_venta.uf, lastCalc.precio_venta.clp, lastCalc.precio_venta.usd]];
    const blob = new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${(currentBudget.name || 'presupuesto').replace(/\s+/g, '_')}.csv`; a.click();
    showToast('CSV exportado');
  });

  // Proposal A4 Modal
  document.getElementById('btn-proposal').addEventListener('click', () => { renderProposal(); document.getElementById('proposal-modal').classList.add('open'); });
  document.getElementById('btn-close-proposal').addEventListener('click', () => document.getElementById('proposal-modal').classList.remove('open'));
  document.querySelectorAll('#proposal-mode button').forEach((b) => {
    b.addEventListener('click', () => {
      proposalMode = b.dataset.pmode;
      document.querySelectorAll('#proposal-mode button').forEach((x) => x.classList.toggle('active', x === b));
      renderProposal();
    });
  });

  // Catalogs modal
  document.getElementById('btn-catalogs').addEventListener('click', () => { renderCatalogEditor('facilitators'); document.getElementById('catalogs-modal').classList.add('open'); });
  document.getElementById('btn-close-catalogs').addEventListener('click', () => document.getElementById('catalogs-modal').classList.remove('open'));
  document.querySelectorAll('#cat-tabs button').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#cat-tabs button').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      renderCatalogEditor(btn.dataset.tab);
    });
  });
  document.getElementById('btn-save-catalogs').addEventListener('click', async () => {
    const jsonEl = document.getElementById('catalogs-json');
    if (jsonEl) masterCatalogs = JSON.parse(jsonEl.value);
    masterCatalogs = await api('/api/catalogs', { method: 'PUT', body: JSON.stringify(masterCatalogs) });
    renderQuickPills();
    document.getElementById('catalogs-modal').classList.remove('open');
    showToast('Catálogos maestros actualizados');
  });
}

init();
