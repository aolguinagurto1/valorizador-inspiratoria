let currentBudgetId = null;
let currentBudget = null;
let masterCatalogs = null;
let lastCalc = null;
let activeStep = 1;
let heroCurrency = 'uf';
let selectedBlueprint = 'formativo';
let proposalMode = 'cliente';
let drawerType = null;
let lastHeroVal = 0;
let isNewDraftGated = false;
let liveIndicadores = { uf: 38500, usd: 980, cop: 4.3052, date: '', source: 'referencial' };
let currentStatus = 'Borrador';

const fmtUF = (v) => `${Number(v || 0).toLocaleString('es-CL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} UF`;
const fmtCLP = (v) => `$${Number(v || 0).toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
const fmtUSD = (v) => `US$${Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtPct = (v) => `${Number(v || 0).toLocaleString('es-CL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
const fmtDateCL = (iso) => {
  const s = String(iso || '').slice(0, 10);
  const [y, m, d] = s.split('-');
  return y && m && d ? `${d}-${m}-${y}` : s;
};

function fmtHero(obj) {
  if (!obj) return '—';
  if (heroCurrency === 'clp') return fmtCLP(obj.clp);
  if (heroCurrency === 'usd') return fmtUSD(obj.usd);
  return fmtUF(obj.uf);
}

function animateOdometer(el, targetVal, formatter) {
  const startVal = lastHeroVal || targetVal;
  lastHeroVal = targetVal;
  const start = performance.now();
  const dur = 280;
  function frame(now) {
    const t = Math.min(1, (now - start) / dur);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = formatter(startVal + (targetVal - startVal) * eased);
    if (t < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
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
  const pill = document.getElementById('save-status');
  pill.className = dirty ? 'status-pill dirty' : 'status-pill';
  pill.innerHTML = `<span class="status-dot"></span><span>${dirty ? 'Cambios sin guardar' : 'Guardado'}</span>`;
}

async function api(url, opts = {}) {
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opts });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

function isEncuadreComplete() {
  return Boolean(
    currentBudget &&
    (currentBudget.name || '').trim().length > 0 &&
    (currentBudget.client || '').trim().length > 0 &&
    Number(currentBudget.participants || 0) >= 1 &&
    Number(currentBudget.months || 0) > 0
  );
}

function updateChapterLocks() {
  const locked = isNewDraftGated && !isEncuadreComplete();
  document.querySelectorAll('#steps-nav .chapter-btn').forEach((b) => {
    const step = Number(b.dataset.step);
    const isLocked = locked && step > 1;
    b.dataset.locked = isLocked ? '1' : '0';
    b.style.opacity = isLocked ? '0.5' : '1';
    const countEl = b.querySelector('.chapter-count');
    if (countEl && isLocked) countEl.textContent = '🔒';
  });
}

function goToStep(step) {
  const target = Math.max(1, Math.min(7, Number(step)));
  if (target > 1 && isNewDraftGated && !isEncuadreComplete()) {
    showToast('Completa Nombre, Cliente, Participantes y Meses en 01 Encuadre para desbloquear.');
    return;
  }
  activeStep = target;
  document.querySelectorAll('#steps-nav .chapter-btn').forEach((b) => b.classList.toggle('active', Number(b.dataset.step) === activeStep));
  document.querySelectorAll('.step-panel').forEach((p) => p.classList.toggle('active', Number(p.dataset.step) === activeStep));
  document.getElementById('btn-prev-step').disabled = activeStep === 1;
  document.getElementById('btn-next-step').disabled = activeStep === 7;
}

function applyLogoTheme(theme) {
  const src = theme === 'dark' ? '/static/logo-inspiratoria-dark.png' : '/static/logo-inspiratoria.png';
  document.querySelectorAll('img[alt="Inspiratoria"]').forEach((img) => { img.src = src; });
}

function setupTheme() {
  const saved = localStorage.getItem('vi_inspiratoria_theme') || 'light';
  document.documentElement.setAttribute('data-theme', saved);
  applyLogoTheme(saved);
  document.getElementById('btn-theme').addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('vi_inspiratoria_theme', next);
    applyLogoTheme(next);
  });
}

function renderBlueprintStage(c) {
  document.getElementById('stage-title').textContent = currentBudget.name || 'Colección sin título';
  const factorPct = Math.round((c.class_factor || 0.75) * 100);
  document.getElementById('stage-class-emblem').textContent = `CLASE ${c.project_class} · ${factorPct}%`;

  const months = Math.max(1, Math.min(12, Math.round(currentBudget.months || 6)));
  const svg = document.getElementById('blueprint-svg');
  const laneW = 700 / months;
  let lanes = '';
  for (let i = 0; i < months; i++) {
    const x = 30 + i * laneW;
    lanes += `<line x1="${x}" y1="18" x2="${x}" y2="86" stroke="var(--border)" stroke-dasharray="3 3" />`;
    lanes += `<text x="${x + laneW / 2}" y="102" fill="var(--muted)" font-size="9.5" font-family="JetBrains Mono" text-anchor="middle">M${i + 1}</text>`;
  }

  // Nodes for Facilitators, AV, Reports/Travel
  let nodes = '';
  const facCount = Math.min(16, currentBudget.facilitators.length);
  for (let i = 0; i < facCount; i++) {
    const cx = 45 + (i * (670 / Math.max(1, facCount)));
    nodes += `<circle cx="${cx}" cy="36" r="5" fill="var(--gold)" opacity="0.9" />`;
  }
  const avCount = Math.min(10, currentBudget.audiovisual.length);
  for (let i = 0; i < avCount; i++) {
    const cx = 60 + (i * (640 / Math.max(1, avCount)));
    nodes += `<rect x="${cx - 5}" y="52" width="10" height="10" rx="2" fill="var(--accent)" opacity="0.9" />`;
  }
  const logCount = Math.min(8, currentBudget.reports.length + currentBudget.travel.length);
  for (let i = 0; i < logCount; i++) {
    const cx = 80 + (i * (600 / Math.max(1, logCount)));
    nodes += `<polygon points="${cx},68 ${cx + 5},76 ${cx - 5},76" fill="var(--text-secondary)" opacity="0.85" />`;
  }

  svg.innerHTML = `
    <line x1="30" y1="36" x2="730" y2="36" stroke="var(--border)" stroke-width="1.5" />
    <line x1="30" y1="57" x2="730" y2="57" stroke="var(--border)" stroke-width="1.5" />
    <line x1="30" y1="74" x2="730" y2="74" stroke="var(--border)" stroke-width="1.5" />
    ${lanes}
    ${nodes}
  `;
}

function taxSelectHTML(selected) {
  return masterCatalogs.tax_options.map((t) => `<option value="${t.id}" ${t.id === selected ? 'selected' : ''}>${t.label}</option>`).join('');
}

function renderLineList(containerId, listKey, isUF, emptyMsg) {
  const container = document.getElementById(containerId);
  const items = currentBudget[listKey] || [];
  const priceKey = isUF ? 'uf' : 'clp';

  if (items.length === 0) {
    container.innerHTML = `<div class="empty-state"><div style="font-size:12.5px;">${emptyMsg}</div></div>`;
    return;
  }

  container.innerHTML = items.map((it, idx) => {
    const sub = Number(it[priceKey] || 0) * Number(it.qty || 0);
    return `
      <div class="spec-card">
        <input type="text" value="${it.code || ''}" data-key="${listKey}" data-idx="${idx}" data-field="code" class="mono" />
        <input type="text" value="${it.name || ''}" data-key="${listKey}" data-idx="${idx}" data-field="name" />
        <input type="number" step="any" value="${it[priceKey] || 0}" data-key="${listKey}" data-idx="${idx}" data-field="${priceKey}" class="mono" />
        <div class="qty-stepper">
          <button type="button" data-step-qty="-1" data-key="${listKey}" data-idx="${idx}">−</button>
          <input type="number" step="any" value="${it.qty || 1}" data-key="${listKey}" data-idx="${idx}" data-field="qty" class="mono" />
          <button type="button" data-step-qty="1" data-key="${listKey}" data-idx="${idx}">+</button>
        </div>
        <select class="internal-only" data-key="${listKey}" data-idx="${idx}" data-field="tax">${taxSelectHTML(it.tax || 'EXENTA')}</select>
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
  renderLineList('fac-list', 'facilitators', true, 'Sin facilitadores. Abre el catálogo FAC para equipar el programa.');
  renderLineList('av-list', 'audiovisual', false, 'Sin producción audiovisual (0 CLP).');
  renderLineList('mat-list', 'materials', false, 'Sin materiales cargados (0 CLP).');
  renderLineList('rep-list', 'reports', false, 'Sin informes cargados (0 CLP).');
  renderLineList('trv-list', 'travel', false, 'Sin viajes cargados (0 CLP).');
  renderLineList('cat-list', 'catering', false, 'Sin catering cargado (0 CLP).');

  document.getElementById('nav-sub-2').textContent = currentBudget.facilitators.length;
  document.getElementById('nav-sub-3').textContent = currentBudget.audiovisual.length;
  document.getElementById('nav-sub-4').textContent = currentBudget.materials.length;
  document.getElementById('nav-sub-5').textContent = currentBudget.reports.length;
  document.getElementById('nav-sub-6').textContent = currentBudget.travel.length + currentBudget.catering.length;
}

function openDrawer(type) {
  drawerType = type;
  const titles = {
    facilitators: 'Catálogo Facilitadores (FAC01–FAC33)',
    audiovisual: 'Catálogo Audiovisual (AV01–AV52)',
    materials: 'Catálogo Materiales',
    reports: 'Catálogo Informes',
    travel: 'Packs de Viajes',
    catering: 'Catálogo Catering',
  };
  document.getElementById('drawer-title').textContent = titles[type] || 'Catálogo';
  document.getElementById('drawer-search').value = '';
  renderDrawerList();
  document.getElementById('catalog-drawer').classList.add('open');
}

function renderDrawerList() {
  const q = (document.getElementById('drawer-search').value || '').toLowerCase();
  const isUF = drawerType === 'facilitators';
  let items = masterCatalogs[drawerType] || [];
  if (drawerType === 'audiovisual') items = [...items, ...(masterCatalogs.audiovisual_extras || [])];
  const filtered = items.filter((x) => `${x.code} ${x.name}`.toLowerCase().includes(q));
  document.getElementById('drawer-list').innerHTML = filtered.map((x) => `
    <div class="drawer-item" data-pick-code="${x.code}">
      <div>
        <div style="font-weight:600;font-size:13px;"><span class="mono" style="color:var(--gold);">${x.code}</span> · ${x.name}</div>
      </div>
      <div class="mono" style="font-weight:700;font-size:12px;color:var(--gold);">${isUF ? `${x.uf} UF` : fmtCLP(x.clp)}</div>
    </div>
  `).join('');

  document.querySelectorAll('.drawer-item').forEach((el) => {
    el.addEventListener('click', () => {
      const code = el.dataset.pickCode;
      const it = filtered.find((x) => x.code === code);
      if (!it) return;
      if (drawerType === 'facilitators') currentBudget.facilitators.push({ code: it.code, name: it.name, uf: it.uf, qty: 1, tax: 'BH_14_5' });
      else if (drawerType === 'audiovisual') currentBudget.audiovisual.push({ code: it.code, name: it.name, clp: it.clp, qty: 1, tax: 'FACTURA_19' });
      else if (drawerType === 'materials') currentBudget.materials.push({ code: it.code, name: it.name, clp: it.clp, qty: currentBudget.participants || 1, tax: 'FACTURA_19' });
      else if (drawerType === 'reports') currentBudget.reports.push({ code: it.code, name: it.name, clp: it.clp, qty: 1, tax: 'FACTURA_19' });
      else if (drawerType === 'travel') currentBudget.travel.push({ code: it.code, name: it.name, clp: it.clp, qty: 1, tax: 'EXENTA' });
      else if (drawerType === 'catering') currentBudget.catering.push({ code: it.code, name: it.name, clp: it.clp, qty: 1, tax: 'FACTURA_19' });
      setDirty(true); renderAllLists(); recalc();
      showToast(`Agregado: ${it.name}`);
    });
  });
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
  document.getElementById('p-clp-inf').value = b.clp_inflation_pct ?? 0;
  document.getElementById('p-margin-mode').value = b.margin_mode || 'markup';
  document.getElementById('p-exec-year').value = String(b.execution_year || 2027);
  document.getElementById('p-tax-regime').value = b.tax_regime || 'exento_otec';
  document.getElementById('p-validity').value = b.validity_days ?? 30;
  document.getElementById('p-contract-curr').value = b.contract_currency || 'UF';
  document.getElementById('p-billing').value = b.billing_milestones || '40% / 30% / 30%';

  const c = b.commissions || {};
  const s1Type = c.sale1_type || 'renovacion';
  document.querySelectorAll('#sale1-cards .option-card').forEach((el) => el.classList.toggle('selected', el.dataset.sale1 === s1Type));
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
  b.clp_inflation_pct = parseFloat(document.getElementById('p-clp-inf').value) || 0;
  b.margin_mode = document.getElementById('p-margin-mode').value || 'markup';
  b.execution_year = parseInt(document.getElementById('p-exec-year').value, 10) || 2027;
  b.tax_regime = document.getElementById('p-tax-regime').value || 'exento_otec';
  b.validity_days = parseInt(document.getElementById('p-validity').value, 10) || 30;
  b.contract_currency = document.getElementById('p-contract-curr').value || 'UF';
  b.billing_milestones = document.getElementById('p-billing').value || '40% / 30% / 30%';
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
  updateChapterLocks();
  lastCalc = await api('/api/calculate', { method: 'POST', body: JSON.stringify(currentBudget) });
  renderCockpit(lastCalc);
  renderBlueprintStage(lastCalc);
  renderDealHealth(lastCalc);
}

function renderDealHealth(c) {
  const hasMeta = Boolean(currentBudget.name && currentBudget.client);
  const hasFac = currentBudget.facilitators.length > 0;
  const margin = c.margen_utilidad.pct_precio_venta;
  const dot = (ok) => `<span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:${ok ? 'var(--accent)' : 'var(--warning)'};margin-right:7px;"></span>`;
  document.getElementById('deal-health').innerHTML = `
    <div style="padding:3px 0;">${dot(hasMeta)}Cliente y proyecto</div>
    <div style="padding:3px 0;">${dot(hasFac)}Facilitadores (${currentBudget.facilitators.length})</div>
    <div style="padding:3px 0;">${dot(margin >= 25)}Margen: <strong class="mono">${margin}%</strong></div>
  `;
  document.getElementById('nav-sub-7').textContent = `C-${c.project_class}`;
}

function renderCockpit(c) {
  const total = Math.max(c.precio_venta.uf, 0.0001);
  const segs = [
    { val: c.variables.uf, color: '#a8a6a0', label: 'Variables' },
    { val: c.fijos.uf, color: '#6e6d68', label: 'Fijos' },
    { val: c.reserva.uf, color: '#fbbf24', label: 'Reserva' },
    { val: c.costos_venta.uf, color: '#f87171', label: 'Comisiones' },
    { val: c.margen_utilidad.uf, color: '#e85d3f', label: 'Utilidad' },
  ];
  let offset = 0;
  const circles = segs.map((s) => {
    const pct = Math.max(0, (s.val / total) * 100);
    const el = `<circle r="15.915" cx="20" cy="20" fill="transparent" stroke="${s.color}" stroke-width="5" stroke-dasharray="${pct} ${100 - pct}" stroke-dashoffset="${-offset}" />`;
    offset += pct;
    return el;
  }).join('');

  document.getElementById('live-cockpit').innerHTML = `
    <div class="hero-kpi">
      <div class="micro">Inversión Total del Programa</div>
      <div class="hero-value mono" id="hero-odometer">${fmtHero(c.precio_venta)}</div>
      <div class="hero-eq mono">${fmtUF(c.precio_venta.uf)} · ${fmtCLP(c.precio_venta.clp)} · ${fmtUSD(c.precio_venta.usd)}</div>
    </div>

    <div class="kpi-mini-grid">
      <div class="kpi-mini">
        <div class="micro">Por Participante (${currentBudget.participants})</div>
        <div class="kpi-mini-val mono">${fmtHero(c.costo_participante)}</div>
      </div>
      <div class="kpi-mini internal-only">
        <div class="micro">Margen Utilidad</div>
        <div class="kpi-mini-val serif-italic" style="color:var(--accent);font-size:18px;">${fmtPct(c.margen_utilidad.pct_precio_venta)}</div>
      </div>
    </div>

    <div class="internal-only" style="display:flex;align-items:center;gap:14px;padding:6px 0;">
      <svg width="74" height="74" viewBox="0 0 40 40" style="transform:rotate(-90deg);flex-shrink:0;">${circles}</svg>
      <div style="display:flex;flex-direction:column;gap:3px;font-size:11.5px;flex:1;">
        ${segs.map((s) => `<div style="display:flex;justify-content:space-between;"><span><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${s.color};margin-right:6px;"></span>${s.label}</span><span class="mono">${((s.val / total) * 100).toFixed(1)}%</span></div>`).join('')}
      </div>
    </div>

    <div class="internal-only">
      <div class="summary-line"><span>Variables</span><span class="mono">${fmtHero(c.variables)}</span></div>
      <div class="summary-line"><span>Reserva (${(currentBudget.reserve_rate * 100).toFixed(0)}%)</span><span class="mono">${fmtHero(c.reserva)}</span></div>
      <div class="summary-line"><span>Fijos (Clase ${c.project_class})</span><span class="mono">${fmtHero(c.fijos)}</span></div>
      <div class="summary-line"><span>Precio Neto</span><span class="mono"><strong>${fmtHero(c.precio_neto)}</strong></span></div>
      <div class="summary-line"><span>Comisiones (${(c.total_comm_rate * 100).toFixed(2)}%)</span><span class="mono">${fmtHero(c.costos_venta)}</span></div>
    </div>

    <div class="internal-only" style="font-size:11.5px;color:var(--muted);background:var(--bg-subtle);padding:10px;border-radius:10px;">
      <div><strong>Venta / hito (${currentBudget.payment_milestones}):</strong> <span class="mono">${fmtCLP(c.commissions_detail.venta_por_hito_clp)}</span></div>
      <div><strong>Operación / mes (${currentBudget.months}m):</strong> <span class="mono">${fmtCLP(c.commissions_detail.ops_por_mes_clp)}</span></div>
      <div style="margin-top:4px;"><strong>Costo real:</strong> <span>${currentBudget.real_costs_clp > 0 ? fmtCLP(currentBudget.real_costs_clp) : 'Sin costos reales registrados'}</span></div>
    </div>
  `;

  const heroEl = document.getElementById('hero-odometer');
  const targetNum = heroCurrency === 'clp' ? c.precio_venta.clp : (heroCurrency === 'usd' ? c.precio_venta.usd : c.precio_venta.uf);
  const fn = heroCurrency === 'clp' ? fmtCLP : (heroCurrency === 'usd' ? fmtUSD : fmtUF);
  animateOdometer(heroEl, targetNum, fn);
}

function renderProposal() {
  const c = lastCalc;
  const isComite = proposalMode === 'comite';
  document.getElementById('proposal-body').innerHTML = `
    <div style="padding:10px 4px;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:1px solid var(--border);padding-bottom:16px;margin-bottom:16px;">
        <div>
          <img src="/static/logo-inspiratoria.png" alt="Inspiratoria" style="height:24px;width:auto;margin-bottom:6px;" />
          <div class="micro" style="color:var(--accent);">Dossier Ejecutivo · Personas, aprendizaje y tecnología</div>
          <h2 class="serif" style="font-size:30px;margin:4px 0;">${currentBudget.name}</h2>
          <div style="color:var(--text-secondary);font-size:13px;">Cliente: <strong>${currentBudget.client || 'Por definir'}</strong> · ${currentBudget.participants} participantes · ${currentBudget.months} meses</div>
        </div>
        <div style="text-align:right;">
          <div class="micro">Inversión Total</div>
          <div class="mono" style="font-size:24px;font-weight:700;color:var(--gold);">${fmtUF(c.precio_venta.uf)}</div>
          <div class="mono" style="font-size:12px;color:var(--muted);">${fmtCLP(c.precio_venta.clp)} · ${fmtUSD(c.precio_venta.usd)}</div>
        </div>
      </div>
      <div class="grid-3" style="margin-bottom:16px;">
        <div class="kpi-mini"><div class="micro">Por Participante</div><div class="kpi-mini-val mono">${fmtUF(c.costo_participante.uf)}</div></div>
        <div class="kpi-mini"><div class="micro">Hitos de Pago</div><div class="kpi-mini-val mono">${currentBudget.payment_milestones} cuotas</div></div>
        <div class="kpi-mini"><div class="micro">${isComite ? 'Margen Utilidad' : 'Cuota Estimada'}</div><div class="kpi-mini-val mono">${isComite ? `${c.margen_utilidad.pct_precio_venta}%` : fmtUF(c.precio_venta.uf / currentBudget.payment_milestones)}</div></div>
      </div>
      ${isComite ? `
        <div class="micro" style="margin-bottom:8px;">Desglose Comité Interno</div>
        <div class="summary-line"><span>Variables</span><span class="mono">${fmtUF(c.variables.uf)}</span></div>
        <div class="summary-line"><span>Reserva</span><span class="mono">${fmtUF(c.reserva.uf)}</span></div>
        <div class="summary-line"><span>Fijos (Clase ${c.project_class})</span><span class="mono">${fmtUF(c.fijos.uf)}</span></div>
        <div class="summary-line"><span>Precio Neto</span><span class="mono">${fmtUF(c.precio_neto.uf)}</span></div>
        <div class="summary-line"><span>Comisiones</span><span class="mono">${fmtUF(c.costos_venta.uf)}</span></div>
      ` : `<p style="color:var(--text-secondary);font-size:13px;">Propuesta comercial expresada en UF, CLP y USD (UF=${currentBudget.rates.uf} CLP).</p>`}
    </div>
  `;
}

function showHub() {
  document.getElementById('hub-view').style.display = 'block';
  document.getElementById('editor-view').style.display = 'none';
  renderHubTable();
}

function showEditor() {
  document.getElementById('hub-view').style.display = 'none';
  document.getElementById('editor-view').style.display = 'block';
}

let allBudgetsCache = [];

function statusBadgeHTML(st) {
  const map = {
    'Borrador': 'background:var(--bg-subtle);color:var(--text-secondary);',
    'Enviada al cliente': 'background:var(--gold);color:#111;',
    'Aprobada': 'background:var(--accent-soft);color:var(--accent);',
    'Rechazada': 'background:var(--danger-soft);color:var(--danger);',
    'Archivada': 'background:var(--bg-hover);color:var(--muted);',
  };
  return `<span style="display:inline-block;padding:3px 10px;border-radius:50px;font-size:11px;font-weight:700;${map[st] || map['Borrador']}">${st || 'Borrador'}</span>`;
}

function renderHubTable() {
  const q = (document.getElementById('hub-filter-client').value || '').toLowerCase();
  const stFilter = document.getElementById('hub-filter-status').value;
  const dateFilter = document.getElementById('hub-filter-date').value;
  const now = Date.now();

  const filtered = allBudgetsCache.filter((b) => {
    const st = b.status || 'Borrador';
    if (stFilter === 'active' && st === 'Archivada') return false;
    else if (stFilter !== 'active' && stFilter !== 'all' && st !== stFilter) return false;
    if (q && !`${b.client} ${b.name}`.toLowerCase().includes(q)) return false;
    if (dateFilter !== 'all') {
      const days = (now - new Date(b.updated_at).getTime()) / 86400000;
      if (days > Number(dateFilter)) return false;
    }
    return true;
  });

  const tbody = document.getElementById('hub-table-body');
  tbody.innerHTML = filtered.length === 0
    ? `<tr><td colspan="8" style="text-align:center;padding:28px;color:var(--muted);">No hay valorizaciones que coincidan con los filtros.</td></tr>`
    : filtered.map((b, idx) => {
        const isArch = (b.status || 'Borrador') === 'Archivada';
        const ver = b.name.includes('(Copia)') ? 'v2' : 'v1';
        const dt = (b.updated_at || '').slice(0, 10);
        return `
          <tr style="border-bottom:1px solid var(--border);">
            <td style="padding:12px 16px;font-weight:600;">${b.client || '—'}</td>
            <td style="padding:12px 16px;">${b.name}</td>
            <td style="padding:12px 16px;">${statusBadgeHTML(b.status)}</td>
            <td style="padding:12px 16px;" class="mono">${fmtUF(b.precio_venta_uf)}<div style="font-size:11px;color:var(--muted);">${fmtCLP(b.precio_venta_clp)}</div></td>
            <td style="padding:12px 16px;" class="mono">${fmtPct(b.margen_pct || 0)}</td>
            <td style="padding:12px 16px;font-size:12px;color:var(--muted);" class="mono">${fmtDateCL(dt)}</td>
            <td style="padding:12px 16px;" class="mono">${ver}</td>
            <td style="padding:12px 16px;text-align:right;white-space:nowrap;">
              <button class="btn btn-gold btn-sm" data-hub-open="${b.id}">Abrir</button>
              <button class="btn btn-sm" data-hub-dup="${b.id}">Duplicar</button>
              <button class="btn btn-sm" data-hub-arch="${b.id}" data-arch-cur="${isArch ? '1' : '0'}">${isArch ? 'Desarchivar' : 'Archivar'}</button>
            </td>
          </tr>
        `;
      }).join('');

  tbody.querySelectorAll('[data-hub-open]').forEach((btn) => btn.addEventListener('click', async () => {
    await loadBudget(btn.dataset.hubOpen);
    showEditor();
  }));
  tbody.querySelectorAll('[data-hub-dup]').forEach((btn) => btn.addEventListener('click', async () => {
    await api(`/api/budgets/${btn.dataset.hubDup}/duplicate`, { method: 'POST' });
    await loadBudgetsList();
    renderHubTable();
    showToast('Valorización duplicada');
  }));
  tbody.querySelectorAll('[data-hub-arch]').forEach((btn) => btn.addEventListener('click', async () => {
    const id = btn.dataset.hubArch;
    const isArch = btn.dataset.archCur === '1';
    const full = await api(`/api/budgets/${id}`);
    full.data.status = isArch ? 'Borrador' : 'Archivada';
    await api(`/api/budgets/${id}`, { method: 'PUT', body: JSON.stringify(full.data) });
    await loadBudgetsList();
    renderHubTable();
    showToast(isArch ? 'Valorización restaurada' : 'Valorización archivada');
  }));
}

async function loadBudgetsList(selectId = null) {
  const list = await api('/api/budgets');
  allBudgetsCache = list;
  const sel = document.getElementById('budget-select');
  sel.innerHTML = list.map((b) => `<option value="${b.id}">${b.name}</option>`).join('');
  const targetId = selectId || (list[0] && list[0].id);
  if (targetId) {
    sel.value = targetId;
    await loadBudget(targetId);
  }
}

function updateIndMetaLabel() {
  const indMeta = document.getElementById('ind-meta');
  if (!indMeta || !currentBudget) return;
  const savedUf = Number(currentBudget.rates?.uf || 0);
  if (liveIndicadores.source === 'mindicador.cl') {
    if (Math.abs(savedUf - liveIndicadores.uf) < 1) {
      const [y, m, d] = (liveIndicadores.date || '').split('-');
      const fmtDate = y && m && d ? `${d}/${m}/${y}` : 'hoy';
      indMeta.textContent = `Fuente: mindicador.cl (en vivo · ${fmtDate})`;
    } else {
      indMeta.textContent = 'Fuente: valor guardado (verificar manualmente)';
    }
  } else {
    indMeta.textContent = 'Fuente: referencial, verificar manualmente';
  }
}

async function loadBudget(id) {
  const res = await api(`/api/budgets/${id}`);
  currentBudgetId = res.id;
  currentBudget = res.data;
  currentStatus = res.status || 'Borrador';
  const stSel = document.getElementById('budget-status');
  if (stSel) stSel.value = currentStatus;
  isNewDraftGated = false;
  bindBudgetToForm();
  updateIndMetaLabel();
  updateChapterLocks();
  lastCalc = res.calculation;
  renderCockpit(lastCalc);
  renderBlueprintStage(lastCalc);
  renderDealHealth(lastCalc);
  setDirty(false);
}

function renderCatalogEditor(tab) {
  const body = document.getElementById('cat-editor-body');
  if (tab === 'json') {
    body.innerHTML = `<textarea id="catalogs-json" style="width:100%;height:320px;font-family:'JetBrains Mono',monospace;font-size:12px;padding:10px;border-radius:8px;border:1px solid var(--border);background:var(--bg-subtle);color:var(--text);">${JSON.stringify(masterCatalogs, null, 2)}</textarea>`;
    return;
  }
  const items = masterCatalogs[tab] || [];
  const isUF = tab === 'facilitators';
  const key = isUF ? 'uf' : 'clp';
  body.innerHTML = `<div style="max-height:320px;overflow-y:auto;"><table style="width:100%;border-collapse:collapse;"><thead><tr><th>Código</th><th>Nombre</th><th>${isUF ? 'UF' : 'CLP'}</th></tr></thead><tbody>${items.map((it, i) => `<tr><td class="mono">${it.code}</td><td><input type="text" value="${it.name}" data-cat-tab="${tab}" data-cat-i="${i}" data-cat-f="name" /></td><td><input type="number" step="any" value="${it[key]}" data-cat-tab="${tab}" data-cat-i="${i}" data-cat-f="${key}" class="mono" /></td></tr>`).join('')}</tbody></table></div>`;
  body.querySelectorAll('input').forEach((inp) => {
    inp.addEventListener('change', (e) => {
      const { catTab, catI, catF } = e.target.dataset;
      masterCatalogs[catTab][catI][catF] = catF === 'name' ? e.target.value : (parseFloat(e.target.value) || 0);
    });
  });
}

async function init() {
  setupTheme();

  // Public share link mode (?share=<token>)
  const shareToken = new URLSearchParams(window.location.search).get('share');
  if (shareToken) {
    const pub = await api(`/api/public/quotes/${shareToken}`);
    document.body.innerHTML = `
      <main style="max-width:820px;margin:32px auto;padding:24px;background:var(--bg-elevated);border:1px solid var(--border);border-radius:14px;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:1px solid var(--border);padding-bottom:16px;margin-bottom:18px;">
          <div>
            <img src="/static/logo-inspiratoria.png" alt="Inspiratoria" style="height:26px;width:auto;margin-bottom:6px;" />
            <div class="micro" style="color:var(--accent);">Propuesta Comercial · Personas, aprendizaje y tecnología</div>
            <h2 style="margin:4px 0;">${pub.name}</h2>
            <div style="color:var(--text-secondary);">Cliente: <strong>${pub.client || 'Por definir'}</strong> · ${pub.participants} participantes · ${pub.months} meses</div>
          </div>
          <div style="text-align:right;">
            <div class="micro">Inversión Total</div>
            <div class="mono" style="font-size:26px;font-weight:800;">${fmtUF(pub.precio_venta.uf)}</div>
            <div class="mono" style="font-size:12px;color:var(--muted);">${fmtCLP(pub.precio_venta.clp)} · ${fmtUSD(pub.precio_venta.usd)}</div>
          </div>
        </div>
        <div class="grid-3">
          <div class="kpi-mini"><div class="micro">Por Participante</div><div class="kpi-mini-val mono">${fmtUF(pub.costo_participante.uf)}</div></div>
          <div class="kpi-mini"><div class="micro">Hitos Facturación</div><div class="kpi-mini-val mono">${pub.billing_milestones}</div></div>
          <div class="kpi-mini"><div class="micro">Vigencia</div><div class="kpi-mini-val mono">${pub.validity_days} días</div></div>
        </div>
      </main>`;
    return;
  }

  // Optional APP_ACCESS_CODE
  const auth = await api('/api/auth/status');
  if (auth.required && sessionStorage.getItem('vi_auth_ok') !== '1') {
    document.getElementById('auth-modal').classList.add('open');
    await new Promise((resolve) => {
      document.getElementById('btn-auth-submit').addEventListener('click', async () => {
        try {
          await api('/api/auth/verify', { method: 'POST', body: JSON.stringify({ code: document.getElementById('auth-code-input').value }) });
          sessionStorage.setItem('vi_auth_ok', '1');
          document.getElementById('auth-modal').classList.remove('open');
          resolve();
        } catch { showToast('Código incorrecto'); }
      });
    });
  }

  masterCatalogs = await api('/api/catalogs');
  // Fetch mindicador.cl (UF/USD) + open.er-api.com (COP) with same-day localStorage cache
  try {
    const todayStr = new Date().toISOString().slice(0, 10);
    const cached = JSON.parse(localStorage.getItem('vi_mindicador_cache') || 'null');
    if (cached && cached.day === todayStr && cached.data?.source === 'mindicador.cl') {
      liveIndicadores = cached.data;
    } else {
      const [rMind, rCop] = await Promise.all([
        fetch('https://mindicador.cl/api'),
        fetch('https://open.er-api.com/v6/latest/USD').catch(() => null),
      ]);
      const raw = await rMind.json();
      let copRate = 4.3052;
      if (rCop && rCop.ok) {
        const copJson = await rCop.json();
        if (copJson?.rates?.COP && raw?.dolar?.valor) {
          copRate = Number((copJson.rates.COP / raw.dolar.valor).toFixed(4));
        }
      }
      liveIndicadores = {
        uf: Number(raw.uf.valor),
        usd: Number(raw.dolar.valor),
        cop: copRate,
        date: (raw.uf.fecha || todayStr).slice(0, 10),
        source: 'mindicador.cl',
      };
      localStorage.setItem('vi_mindicador_cache', JSON.stringify({ day: todayStr, data: liveIndicadores }));
    }
  } catch { /* keep referencial fallback */ }
  updateIndMetaLabel();

  const toggleManual = document.getElementById('toggle-manual-rates');
  if (toggleManual) {
    toggleManual.addEventListener('change', (e) => {
      const ro = !e.target.checked;
      ['r-uf', 'r-usd', 'r-cop'].forEach((id) => { document.getElementById(id).readOnly = ro; });
    });
  }

  const s1Select = document.getElementById('c-sale1-select');
  if (s1Select) {
    s1Select.addEventListener('change', (e) => {
      const map = { nuevo: 0.07, antiguo: 0.05, renovacion: 0.035 };
      document.getElementById('c-sale1-rate').value = map[e.target.value] ?? 0.035;
      document.querySelectorAll('#sale1-cards .option-card').forEach((c) => c.classList.toggle('selected', c.dataset.sale1 === e.target.value));
      setDirty(true); recalc();
    });
  }

  // Hub navigation & filters (bound BEFORE data fetch so buttons always work)
  document.getElementById('btn-back-hub').addEventListener('click', async () => { await loadBudgetsList().catch(() => {}); showHub(); });
  document.getElementById('hub-btn-theme').addEventListener('click', () => document.getElementById('btn-theme').click());
  document.getElementById('hub-btn-new').addEventListener('click', () => { showEditor(); document.getElementById('btn-wizard').click(); });
  document.getElementById('hub-btn-compare').addEventListener('click', () => document.getElementById('btn-compare').click());
  ['hub-filter-client', 'hub-filter-status', 'hub-filter-date'].forEach((id) => {
    document.getElementById(id).addEventListener('input', renderHubTable);
    document.getElementById(id).addEventListener('change', renderHubTable);
  });

  try {
    await loadBudgetsList();
    showHub();
  } catch (err) {
    console.error('Error cargando valorizaciones:', err);
    document.getElementById('hub-table-body').innerHTML = `<tr><td colspan="8" style="text-align:center;padding:28px;color:var(--danger);">Error al cargar valorizaciones. Puedes crear una nueva con "+ Nueva Valorización".</td></tr>`;
  }

  // More menu (⋯) & Share
  document.getElementById('btn-more').addEventListener('click', () => document.getElementById('more-menu').classList.toggle('open'));
  document.getElementById('btn-share').addEventListener('click', async () => {
    const res = await api(`/api/budgets/${currentBudgetId}`);
    const url = `${window.location.origin}/?share=${res.share_token}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    showToast('Link seguro copiado al portapapeles');
  });

  // Compare modal
  document.getElementById('btn-compare').addEventListener('click', async () => {
    document.getElementById('more-menu').classList.remove('open');
    const list = await api('/api/budgets');
    const opts = list.map((b) => `<option value="${b.id}">${b.name}</option>`).join('');
    document.getElementById('cmp-a').innerHTML = opts;
    document.getElementById('cmp-b').innerHTML = opts;
    if (list.length > 1) document.getElementById('cmp-b').value = list[1].id;
    const renderCmp = async () => {
      const [a, b] = await Promise.all([api(`/api/budgets/${document.getElementById('cmp-a').value}`), api(`/api/budgets/${document.getElementById('cmp-b').value}`)]);
      const dUF = b.calculation.precio_venta.uf - a.calculation.precio_venta.uf;
      document.getElementById('compare-body').innerHTML = `
        <div class="summary-line"><span>Precio Venta</span><span class="mono">${fmtUF(a.calculation.precio_venta.uf)} vs ${fmtUF(b.calculation.precio_venta.uf)} (Δ ${dUF >= 0 ? '+' : ''}${dUF.toFixed(2)} UF)</span></div>
        <div class="summary-line"><span>Por Participante</span><span class="mono">${fmtUF(a.calculation.costo_participante.uf)} vs ${fmtUF(b.calculation.costo_participante.uf)}</span></div>
        <div class="summary-line"><span>Margen %</span><span class="mono">${a.calculation.margen_utilidad.pct_precio_venta}% vs ${b.calculation.margen_utilidad.pct_precio_venta}%</span></div>
      `;
    };
    document.getElementById('cmp-a').onchange = renderCmp;
    document.getElementById('cmp-b').onchange = renderCmp;
    await renderCmp();
    document.getElementById('compare-modal').classList.add('open');
  });
  document.getElementById('btn-close-compare').addEventListener('click', () => document.getElementById('compare-modal').classList.remove('open'));

  document.querySelectorAll('#steps-nav .chapter-btn').forEach((b) => b.addEventListener('click', () => goToStep(b.dataset.step)));
  document.getElementById('btn-prev-step').addEventListener('click', () => goToStep(activeStep - 1));
  document.getElementById('btn-next-step').addEventListener('click', () => goToStep(activeStep + 1));

  // Showroom mode
  document.getElementById('btn-showroom').addEventListener('click', (e) => {
    const active = document.body.classList.toggle('showroom-mode');
    e.target.classList.toggle('btn-gold', active);
    showToast(active ? 'Modo Showroom (Cliente) activado' : 'Modo Atelier Interno');
  });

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
    if (el.id === 'budget-select' || el.id.startsWith('wiz-') || el.id === 'sim-target-uf' || el.id === 'drawer-search') return;
    el.addEventListener('change', () => { setDirty(true); recalc(); });
  });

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

  // Drawer
  document.querySelectorAll('[data-open-drawer]').forEach((b) => b.addEventListener('click', () => openDrawer(b.dataset.openDrawer)));
  document.getElementById('btn-close-drawer').addEventListener('click', () => document.getElementById('catalog-drawer').classList.remove('open'));
  document.getElementById('drawer-search').addEventListener('input', renderDrawerList);

  // Scale & Simulator
  document.getElementById('btn-scale-mat').addEventListener('click', () => {
    const n = currentBudget.participants || 1;
    currentBudget.materials.forEach((m) => { m.qty = n; });
    setDirty(true); renderAllLists(); recalc(); showToast(`Materiales escalados a ${n}`);
  });
  document.getElementById('btn-scale-cat').addEventListener('click', () => {
    const n = currentBudget.participants || 1;
    currentBudget.catering.forEach((m) => { m.qty = n; });
    setDirty(true); renderAllLists(); recalc(); showToast(`Catering escalado a ${n}`);
  });
  document.getElementById('btn-apply-target-uf').addEventListener('click', () => {
    const target = parseFloat(document.getElementById('sim-target-uf').value);
    if (!target || !lastCalc) return;
    const base = lastCalc.variables.uf + lastCalc.fijos.uf + lastCalc.reserva.uf;
    const needed = Math.max(0, (target / (base * (1 + lastCalc.total_comm_rate))) - 1);
    syncSlider('p-markup', 'p-markup-range', needed.toFixed(4));
    setDirty(true); recalc(); showToast(`Mark-up ajustado a ${(needed * 100).toFixed(2)}%`);
  });
  document.getElementById('btn-disc-5').addEventListener('click', () => { if (!lastCalc) return; document.getElementById('sim-target-uf').value = (lastCalc.precio_venta.uf * 0.95).toFixed(2); document.getElementById('btn-apply-target-uf').click(); });
  document.getElementById('btn-disc-10').addEventListener('click', () => { if (!lastCalc) return; document.getElementById('sim-target-uf').value = (lastCalc.precio_venta.uf * 0.90).toFixed(2); document.getElementById('btn-apply-target-uf').click(); });

  // Free items
  document.getElementById('btn-add-fac-free').addEventListener('click', () => { currentBudget.facilitators.push({ code: 'LIBRE', name: 'Ítem libre', uf: 1, qty: 1, tax: 'EXENTA' }); setDirty(true); renderAllLists(); recalc(); });
  document.getElementById('btn-add-av-free').addEventListener('click', () => { currentBudget.audiovisual.push({ code: 'LIBRE', name: 'AV Libre', clp: 0, qty: 1, tax: 'EXENTA' }); setDirty(true); renderAllLists(); recalc(); });
  document.getElementById('btn-add-mat-free').addEventListener('click', () => { currentBudget.materials.push({ code: 'LIBRE', name: 'Material Libre', clp: 0, qty: 1, tax: 'EXENTA' }); setDirty(true); renderAllLists(); recalc(); });
  document.getElementById('btn-add-rep-free').addEventListener('click', () => { currentBudget.reports.push({ code: 'LIBRE', name: 'Informe Libre', clp: 0, qty: 1, tax: 'EXENTA' }); setDirty(true); renderAllLists(); recalc(); });

  // + Nueva Valorización -> directo a 01 Encuadre con capítulos 02-07 bloqueados
  const startNewGated = () => {
    currentBudgetId = null;
    isNewDraftGated = true;
    currentStatus = 'Borrador';
    document.getElementById('budget-status').value = 'Borrador';
    currentBudget = {
      name: '', client: '', participants: 15, months: 4, markup: 0.61, margin_mode: 'markup',
      reserve_rate: 0.10, payment_milestones: 3, clp_inflation_pct: 0, execution_year: 2027,
      bh_gross_up: false, tax_regime: 'exento_otec', validity_days: 30, contract_currency: 'UF',
      billing_milestones: '40% / 30% / 30%',
      rates: { uf: liveIndicadores.uf, usd: liveIndicadores.usd, cop: liveIndicadores.cop },
      commissions: { sale1_type: 'nuevo', sale1_rate: 0.07, sale2_rate: 0, project_type: 'educativo', jefe_proyecto: 0.10, coordinacion: 0.03, finanzas: 0.03, comunicaciones: 0.02, diseno_grafico: 0.015 },
      facilitators: [], audiovisual: [], materials: [], reports: [], travel: [], catering: [],
      fixed_costs: { software_annual: 5952000, software_projects: 10, structure_annual: 91011432.68, structure_projects: 10, class_override: null },
    };
    bindBudgetToForm();
    updateIndMetaLabel();
    updateChapterLocks();
    goToStep(1);
    lastHeroVal = 0;
    document.getElementById('live-cockpit').innerHTML = `
      <div class="hero-kpi">
        <div class="micro">Inversión Total del Programa</div>
        <div class="hero-value mono" id="hero-odometer">0,00 UF</div>
        <div class="hero-eq mono">$0 CLP · US$0.00</div>
      </div>
      <div class="kpi-mini-grid">
        <div class="kpi-mini"><div class="micro">Por Participante</div><div class="kpi-mini-val mono">—</div></div>
        <div class="kpi-mini internal-only"><div class="micro">Margen Utilidad</div><div class="kpi-mini-val serif-italic" style="color:var(--accent);font-size:18px;">—</div></div>
      </div>
      <div style="font-size:12px;color:var(--muted);padding:8px 0;">Completa <strong>01 Encuadre</strong> y agrega ítems para calcular.</div>
    `;
    renderDealHealth({ margen_utilidad: { pct_precio_venta: 0 } });
    showToast('Completa 01 Encuadre para desbloquear los capítulos');
  };
  document.getElementById('btn-wizard').addEventListener('click', startNewGated);
  document.getElementById('btn-close-wizard').addEventListener('click', () => document.getElementById('wizard-modal').classList.remove('open'));
  document.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); startNewGated(); } });

  // Estado + Modal único de revisión final (Bloque 3)
  const openReviewModal = () => {
    const c = lastCalc;
    const isManualUF = Math.abs(currentBudget.rates.uf - liveIndicadores.uf) > 100;
    const zeroItems = [];
    ['facilitators', 'audiovisual', 'materials', 'reports', 'travel', 'catering'].forEach((k) => {
      (currentBudget[k] || []).forEach((it) => {
        const val = k === 'facilitators' ? Number(it.uf || 0) : Number(it.clp || 0);
        if (val <= 0) zeroItems.push(`${it.code || 'LIBRE'} ${it.name}`);
      });
    });
    const hasWarns = isManualUF || zeroItems.length > 0 || c.margen_utilidad.pct_precio_venta < 15;
    document.getElementById('review-checks').innerHTML = `
      <div class="summary-line"><span>${isManualUF ? '⚠️' : '✓'} Valor UF usado</span><span class="mono">${fmtCLP(currentBudget.rates.uf)} (${isManualUF ? 'Proyectada / Manual' : 'En vivo'})</span></div>
      <div class="summary-line"><span>✓ Tipo de cliente</span><span class="mono">${currentBudget.commissions.sale1_type} (${(currentBudget.commissions.sale1_rate * 100).toFixed(1)}%)</span></div>
      <div class="summary-line"><span>${c.margen_utilidad.pct_precio_venta < 15 ? '⚠️' : '✓'} Margen Real</span><span class="mono">${fmtUF(c.precio_venta.uf)} − ${fmtUF(c.variables.uf)} − ${fmtUF(c.fijos.uf)} − ${fmtUF(c.reserva.uf)} − ${fmtUF(c.costos_venta.uf)} = <strong>${fmtUF(c.margen_utilidad.uf)} (${c.margen_utilidad.pct_precio_venta}%)</strong></span></div>
      <div class="summary-line"><span>✓ Participantes y duración</span><span class="mono">${currentBudget.participants} pax · ${currentBudget.months} meses</span></div>
      <div class="summary-line" style="${zeroItems.length ? 'color:var(--danger);font-weight:700;' : ''}"><span>${zeroItems.length ? '🔴 Ítems con costo $0 / 0 UF' : '✓ Sin ítems en $0'}</span><span class="mono">${zeroItems.length ? zeroItems.join(', ') : 'OK'}</span></div>
    `;
    const warnBox = document.getElementById('review-warn-box');
    const confirmBtn = document.getElementById('btn-confirm-send');
    warnBox.style.display = hasWarns ? 'block' : 'none';
    document.getElementById('review-by-input').value = '';
    document.getElementById('review-accept-chk').checked = false;
    const syncBtn = () => {
      confirmBtn.disabled = hasWarns && !(document.getElementById('review-by-input').value.trim() && document.getElementById('review-accept-chk').checked);
    };
    document.getElementById('review-by-input').oninput = syncBtn;
    document.getElementById('review-accept-chk').onchange = syncBtn;
    syncBtn();
    document.getElementById('review-modal').classList.add('open');
  };

  document.getElementById('budget-status').addEventListener('change', async (e) => {
    const nextStatus = e.target.value;
    if (currentStatus === 'Borrador' && nextStatus === 'Enviada al cliente') {
      e.target.value = currentStatus;
      openReviewModal();
      return;
    }
    if (currentBudgetId) {
      readFormToBudget();
      currentBudget.status = nextStatus;
      await api(`/api/budgets/${currentBudgetId}`, { method: 'PUT', body: JSON.stringify(currentBudget) });
      currentStatus = nextStatus;
      showToast(`Estado actualizado a ${nextStatus}`);
    }
  });
  document.getElementById('btn-close-review').addEventListener('click', () => document.getElementById('review-modal').classList.remove('open'));
  document.getElementById('btn-confirm-send').addEventListener('click', async () => {
    const revBy = document.getElementById('review-by-input').value.trim() || 'Equipo Comercial';
    if (currentBudgetId) {
      readFormToBudget();
      currentBudget.status = 'Enviada al cliente';
      currentBudget.reviewed_by = revBy;
      currentBudget.reviewed_at = new Date().toISOString();
      await api(`/api/budgets/${currentBudgetId}`, { method: 'PUT', body: JSON.stringify(currentBudget) });
    }
    currentStatus = 'Enviada al cliente';
    document.getElementById('budget-status').value = 'Enviada al cliente';
    document.getElementById('review-modal').classList.remove('open');
    showToast('Marcada como Enviada al cliente');
  });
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
      commissions: { sale1_type: sale1Type, sale1_rate: sale1Map[sale1Type], sale2_rate: 0, project_type: isOneShot ? 'oneshot' : 'educativo', jefe_proyecto: 0.10, coordinacion: isOneShot ? 0.02 : 0.03, finanzas: isOneShot ? 0 : 0.03, comunicaciones: 0.02, diseno_grafico: isOneShot ? 0 : 0.015 },
      facilitators: selectedBlueprint === 'blanco' ? [] : (isOneShot ? [{ code: 'FAC06', name: 'Taller Único', uf: 8.0, qty: 1, tax: 'BH_14_5' }] : [{ code: 'FAC01', name: 'Relatoría Online Edu', uf: 2.5, qty: 8, tax: 'BH_14_5' }]),
      audiovisual: selectedBlueprint === 'hibrido' ? [{ code: 'AV01', name: 'AV01 Video <=6 c/Subt', clp: 180000, qty: 1, tax: 'FACTURA_19' }] : [],
      materials: selectedBlueprint === 'hibrido' ? [{ code: 'MAT01', name: 'Test DISC', clp: 23392, qty: pax, tax: 'FACTURA_19' }] : [],
      reports: selectedBlueprint === 'formativo' ? [{ code: 'INF01', name: 'Sesión imagen', clp: 350000, qty: 1, tax: 'FACTURA_19' }] : [],
      travel: [], catering: [],
      fixed_costs: { software_annual: 5952000, software_projects: 10, structure_annual: 91011432.68, structure_projects: 10, class_override: null },
    };
    const res = await api('/api/budgets', { method: 'POST', body: JSON.stringify(newB) });
    document.getElementById('wizard-modal').classList.remove('open');
    await loadBudgetsList(res.id);
    showToast(`Colección "${newB.name}" creada`);
  });

  // Topbar actions
  document.getElementById('budget-select').addEventListener('change', (e) => loadBudget(e.target.value));
  document.getElementById('btn-save').addEventListener('click', async () => { readFormToBudget(); await api(`/api/budgets/${currentBudgetId}`, { method: 'PUT', body: JSON.stringify(currentBudget) }); await loadBudgetsList(currentBudgetId); showToast('Guardado'); });
  document.getElementById('btn-duplicate').addEventListener('click', async () => { const res = await api(`/api/budgets/${currentBudgetId}/duplicate`, { method: 'POST' }); await loadBudgetsList(res.id); showToast('Duplicado'); });
  document.getElementById('btn-delete').addEventListener('click', async () => { await api(`/api/budgets/${currentBudgetId}`, { method: 'DELETE' }); await loadBudgetsList(); showToast('Eliminado'); });
  document.getElementById('btn-csv').addEventListener('click', () => {
    if (!lastCalc) return;
    const rows = [['Concepto', 'UF', 'CLP', 'USD'], ['Variables', lastCalc.variables.uf, lastCalc.variables.clp, lastCalc.variables.usd], ['Precio Venta', lastCalc.precio_venta.uf, lastCalc.precio_venta.clp, lastCalc.precio_venta.usd]];
    const blob = new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${(currentBudget.name || 'presupuesto').replace(/\s+/g, '_')}.csv`; a.click();
  });

  // Dossier A4 Modal
  document.getElementById('btn-proposal').addEventListener('click', () => { renderProposal(); document.getElementById('proposal-modal').classList.add('open'); });
  document.getElementById('btn-close-proposal').addEventListener('click', () => document.getElementById('proposal-modal').classList.remove('open'));
  document.querySelectorAll('#proposal-mode button').forEach((b) => {
    b.addEventListener('click', () => { proposalMode = b.dataset.pmode; document.querySelectorAll('#proposal-mode button').forEach((x) => x.classList.toggle('active', x === b)); renderProposal(); });
  });

  // Catalogs modal
  document.getElementById('btn-catalogs').addEventListener('click', () => { renderCatalogEditor('facilitators'); document.getElementById('catalogs-modal').classList.add('open'); });
  document.getElementById('btn-close-catalogs').addEventListener('click', () => document.getElementById('catalogs-modal').classList.remove('open'));
  document.querySelectorAll('#cat-tabs button').forEach((btn) => {
    btn.addEventListener('click', () => { document.querySelectorAll('#cat-tabs button').forEach((b) => b.classList.remove('active')); btn.classList.add('active'); renderCatalogEditor(btn.dataset.tab); });
  });
  document.getElementById('btn-save-catalogs').addEventListener('click', async () => {
    const jsonEl = document.getElementById('catalogs-json');
    if (jsonEl) masterCatalogs = JSON.parse(jsonEl.value);
    masterCatalogs = await api('/api/catalogs', { method: 'PUT', body: JSON.stringify(masterCatalogs) });
    document.getElementById('catalogs-modal').classList.remove('open');
    showToast('Catálogos actualizados');
  });
}

init();
