let currentBudgetId = null;
let currentBudget = null;
let masterCatalogs = null;
let lastCalc = null;
let activeStep = 1;
let heroCurrency = 'uf';
let isDirty = false;
let avFilters = { videos: '', subtitulos: '' };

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
  document.querySelectorAll('.step-btn').forEach((b) => b.classList.toggle('active', Number(b.dataset.step) === activeStep));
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
  // Facilitators
  const facQ = (document.getElementById('fac-search').value || '').toLowerCase();
  const facItems = masterCatalogs.facilitators.filter((x) => `${x.code} ${x.name}`.toLowerCase().includes(facQ));
  document.getElementById('fac-pills').innerHTML = facItems
    .map((x) => `<button class="pill-btn" data-add-fac="${x.code}"><span>+ ${x.code} ${x.name}</span><span class="pill-price">${x.uf} UF</span></button>`)
    .join('');

  // Audiovisual
  const avItems = masterCatalogs.audiovisual.filter((x) => {
    if (avFilters.videos && x.videos !== avFilters.videos) return false;
    if (avFilters.subtitulos && x.subtitulos !== avFilters.subtitulos) return false;
    return true;
  }).slice(0, 18);
  document.getElementById('av-pills').innerHTML = avItems
    .map((x) => `<button class="pill-btn" data-add-av="${x.code}"><span>+ ${x.code} ${x.videos} ${x.subtitulos} (${x.duracion})</span><span class="pill-price">${fmtCLP(x.clp)}</span></button>`)
    .join('');

  document.getElementById('av-extra-pills').innerHTML = masterCatalogs.audiovisual_extras
    .map((x) => `<button class="pill-btn" data-add-av-extra="${x.code}">+ ${x.name} <span class="pill-price">${fmtCLP(x.clp)}</span></button>`)
    .join('');

  // Materials
  const matQ = (document.getElementById('mat-search').value || '').toLowerCase();
  const matItems = masterCatalogs.materials.filter((x) => `${x.code} ${x.name}`.toLowerCase().includes(matQ));
  document.getElementById('mat-pills').innerHTML = matItems
    .map((x) => `<button class="pill-btn" data-add-mat="${x.code}"><span>+ ${x.name}</span><span class="pill-price">${fmtCLP(x.clp)}</span></button>`)
    .join('');

  // Reports
  document.getElementById('rep-pills').innerHTML = masterCatalogs.reports
    .map((x) => `<button class="pill-btn" data-add-rep="${x.code}"><span>+ ${x.name}</span><span class="pill-price">${fmtCLP(x.clp)}</span></button>`)
    .join('');

  // Travel & Catering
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

function renderLineTable(tbodyId, listKey, isUF = false) {
  const tbody = document.getElementById(tbodyId);
  const items = currentBudget[listKey] || [];
  const priceKey = isUF ? 'uf' : 'clp';
  tbody.innerHTML = items.length === 0
    ? `<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:16px;">Sin ítems agregados. Usa los botones rápidos arriba.</td></tr>`
    : items.map((it, idx) => {
        const sub = Number(it[priceKey] || 0) * Number(it.qty || 0);
        return `
          <tr>
            <td><input type="text" value="${it.code || ''}" data-key="${listKey}" data-idx="${idx}" data-field="code" style="width:74px;" class="mono" /></td>
            <td><input type="text" value="${it.name || ''}" data-key="${listKey}" data-idx="${idx}" data-field="name" /></td>
            <td><input type="number" step="any" value="${it[priceKey] || 0}" data-key="${listKey}" data-idx="${idx}" data-field="${priceKey}" style="width:96px;" class="mono" /></td>
            <td><input type="number" step="any" value="${it.qty || 1}" data-key="${listKey}" data-idx="${idx}" data-field="qty" style="width:64px;" class="mono" /></td>
            <td><select data-key="${listKey}" data-idx="${idx}" data-field="tax">${taxSelectHTML(it.tax || 'EXENTA')}</select></td>
            <td class="mono">${isUF ? fmtUF(sub) : fmtCLP(sub)}</td>
            <td class="no-print"><button class="btn btn-danger btn-sm" data-del="${listKey}" data-idx="${idx}">✕</button></td>
          </tr>
        `;
      }).join('');

  tbody.querySelectorAll('input, select').forEach((el) => {
    el.addEventListener('change', (e) => {
      const { key, idx, field } = e.target.dataset;
      let val = e.target.value;
      if (field === 'uf' || field === 'clp' || field === 'qty') val = parseFloat(val) || 0;
      currentBudget[key][idx][field] = val;
      setDirty(true);
      renderAllTables();
      recalc();
    });
  });

  tbody.querySelectorAll('[data-del]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const key = e.target.dataset.del;
      const idx = parseInt(e.target.dataset.idx, 10);
      currentBudget[key].splice(idx, 1);
      setDirty(true);
      renderAllTables();
      recalc();
    });
  });
}

function renderAllTables() {
  renderLineTable('fac-tbody', 'facilitators', true);
  renderLineTable('av-tbody', 'audiovisual', false);
  renderLineTable('mat-tbody', 'materials', false);
  renderLineTable('rep-tbody', 'reports', false);
  renderLineTable('trv-tbody', 'travel', false);
  renderLineTable('cat-tbody', 'catering', false);

  document.getElementById('badge-fac').textContent = currentBudget.facilitators.length;
  document.getElementById('badge-av').textContent = currentBudget.audiovisual.length;
  document.getElementById('badge-mat').textContent = currentBudget.materials.length;
  document.getElementById('badge-rep').textContent = currentBudget.reports.length;
  document.getElementById('badge-trv').textContent = currentBudget.travel.length + currentBudget.catering.length;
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
  document.querySelectorAll('#sale1-cards .option-card').forEach((el) => {
    el.classList.toggle('selected', el.dataset.sale1 === (c.sale1_type || 'renovacion'));
  });
  document.querySelectorAll('#projtype-cards .option-card').forEach((el) => {
    el.classList.toggle('selected', el.dataset.ptype === (c.project_type || 'educativo'));
  });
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
  document.querySelectorAll('#class-cards .option-card').forEach((el) => {
    el.classList.toggle('selected', el.dataset.cls === clsVal);
  });

  renderAllTables();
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
}

function renderCockpit(c) {
  const total = Math.max(c.precio_venta.uf, 0.0001);
  const pct = (v) => `${Math.max(0, (v / total) * 100).toFixed(1)}%`;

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

    <div>
      <div style="font-size:11.5px;font-weight:600;color:var(--text-secondary);">Composición del Precio</div>
      <div class="comp-bar">
        <div class="comp-seg" style="width:${pct(c.variables.uf)};background:#6366f1;" title="Variables"></div>
        <div class="comp-seg" style="width:${pct(c.fijos.uf)};background:#8b5cf6;" title="Fijos"></div>
        <div class="comp-seg" style="width:${pct(c.reserva.uf)};background:#f59e0b;" title="Reserva"></div>
        <div class="comp-seg" style="width:${pct(c.costos_venta.uf)};background:#ec4899;" title="Comisiones"></div>
        <div class="comp-seg" style="width:${pct(c.margen_utilidad.uf)};background:#14b8a6;" title="Utilidad"></div>
      </div>
      <div class="comp-legend">
        <span class="legend-item"><span class="legend-dot" style="background:#6366f1;"></span>Variables</span>
        <span class="legend-item"><span class="legend-dot" style="background:#8b5cf6;"></span>Fijos</span>
        <span class="legend-item"><span class="legend-dot" style="background:#f59e0b;"></span>Reserva</span>
        <span class="legend-item"><span class="legend-dot" style="background:#ec4899;"></span>Comisiones</span>
        <span class="legend-item"><span class="legend-dot" style="background:#14b8a6;"></span>Utilidad</span>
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
  setDirty(false);
}

function renderCatalogEditor(tab) {
  const body = document.getElementById('cat-editor-body');
  if (tab === 'json') {
    body.innerHTML = `<textarea id="catalogs-json" style="width:100%;height:360px;font-family:'JetBrains Mono',monospace;font-size:12px;padding:10px;border-radius:8px;border:1px solid var(--border);background:var(--bg-subtle);color:var(--text);">${JSON.stringify(masterCatalogs, null, 2)}</textarea>`;
    return;
  }
  const items = masterCatalogs[tab] || [];
  const isUF = tab === 'facilitators';
  const key = isUF ? 'uf' : 'clp';
  body.innerHTML = `
    <div class="table-wrap" style="max-height:360px;overflow-y:auto;">
      <table>
        <thead><tr><th>Código</th><th>Nombre</th><th>${isUF ? 'UF' : 'CLP'}</th></tr></thead>
        <tbody>
          ${items.map((it, i) => `
            <tr>
              <td class="mono">${it.code}</td>
              <td><input type="text" value="${it.name}" data-cat-tab="${tab}" data-cat-i="${i}" data-cat-f="name" /></td>
              <td><input type="number" step="any" value="${it[key]}" data-cat-tab="${tab}" data-cat-i="${i}" data-cat-f="${key}" class="mono" /></td>
            </tr>
          `).join('')}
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

  // Stepper
  document.querySelectorAll('.step-btn').forEach((b) => b.addEventListener('click', () => goToStep(b.dataset.step)));
  document.getElementById('btn-prev-step').addEventListener('click', () => goToStep(activeStep - 1));
  document.getElementById('btn-next-step').addEventListener('click', () => goToStep(activeStep + 1));

  // Currency toggle
  document.querySelectorAll('#currency-toggle button').forEach((btn) => {
    btn.addEventListener('click', () => {
      heroCurrency = btn.dataset.curr;
      document.querySelectorAll('#currency-toggle button').forEach((b) => b.classList.toggle('active', b === btn));
      if (lastCalc) renderCockpit(lastCalc);
    });
  });

  // Sliders sync
  const bindSlider = (numId, rangeId) => {
    document.getElementById(rangeId).addEventListener('input', (e) => {
      document.getElementById(numId).value = e.target.value;
      setDirty(true);
      recalc();
    });
    document.getElementById(numId).addEventListener('change', (e) => {
      document.getElementById(rangeId).value = e.target.value;
      setDirty(true);
      recalc();
    });
  };
  bindSlider('p-participants', 'p-participants-range');
  bindSlider('p-months', 'p-months-range');
  bindSlider('p-markup', 'p-markup-range');
  bindSlider('p-reserve', 'p-reserve-range');

  // Generic inputs
  document.querySelectorAll('input:not([type="range"]), select').forEach((el) => {
    if (el.id === 'budget-select' || el.id.endsWith('-search')) return;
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
      if (card.dataset.ptype === 'educativo') {
        document.getElementById('c-coord').value = 0.03;
        document.getElementById('c-fin').value = 0.03;
        document.getElementById('c-dg').value = 0.015;
      } else {
        document.getElementById('c-coord').value = 0.02;
        document.getElementById('c-fin').value = 0;
        document.getElementById('c-dg').value = 0;
      }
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
      if (it) currentBudget.facilitators.push({ code: it.code, name: it.name, uf: it.uf, qty: 1, tax: 'BH_14_5' });
    } else if (btn.dataset.addAv) {
      const it = masterCatalogs.audiovisual.find((x) => x.code === btn.dataset.addAv);
      if (it) currentBudget.audiovisual.push({ code: it.code, name: it.name, clp: it.clp, qty: 1, tax: 'FACTURA_19' });
    } else if (btn.dataset.addAvExtra) {
      const it = masterCatalogs.audiovisual_extras.find((x) => x.code === btn.dataset.addAvExtra);
      if (it) currentBudget.audiovisual.push({ code: it.code, name: it.name, clp: it.clp, qty: 1, tax: 'FACTURA_19' });
    } else if (btn.dataset.addMat) {
      const it = masterCatalogs.materials.find((x) => x.code === btn.dataset.addMat);
      if (it) currentBudget.materials.push({ code: it.code, name: it.name, clp: it.clp, qty: 1, tax: 'FACTURA_19' });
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
    setDirty(true); renderAllTables(); recalc();
  });

  // Free items
  document.getElementById('btn-add-fac-free').addEventListener('click', () => {
    currentBudget.facilitators.push({ code: 'LIBRE', name: 'Ítem libre', uf: 1, qty: 1, tax: 'EXENTA' });
    setDirty(true); renderAllTables(); recalc();
  });
  const addFree = (id, key, label) => document.getElementById(id).addEventListener('click', () => {
    currentBudget[key].push({ code: 'LIBRE', name: label, clp: 0, qty: 1, tax: 'EXENTA' });
    setDirty(true); renderAllTables(); recalc();
  });
  addFree('btn-add-av-free', 'audiovisual', 'AV Libre');
  addFree('btn-add-mat-free', 'materials', 'Material Libre');
  addFree('btn-add-rep-free', 'reports', 'Informe Libre');
  addFree('btn-add-trv-free', 'travel', 'Viaje Libre');
  addFree('btn-add-cat-free', 'catering', 'Catering Libre');

  // Topbar actions
  document.getElementById('budget-select').addEventListener('change', (e) => loadBudget(e.target.value));
  document.getElementById('btn-save').addEventListener('click', async () => {
    readFormToBudget();
    await api(`/api/budgets/${currentBudgetId}`, { method: 'PUT', body: JSON.stringify(currentBudget) });
    await loadBudgetsList(currentBudgetId);
    showToast('Presupuesto guardado correctamente');
  });
  document.getElementById('btn-save-new').addEventListener('click', async () => {
    readFormToBudget();
    const res = await api('/api/budgets', { method: 'POST', body: JSON.stringify(currentBudget) });
    await loadBudgetsList(res.id);
    showToast('Nuevo presupuesto creado');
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
    const rows = [
      ['Concepto', 'UF', 'CLP', 'USD'],
      ['Variables', lastCalc.variables.uf, lastCalc.variables.clp, lastCalc.variables.usd],
      ['Reserva', lastCalc.reserva.uf, lastCalc.reserva.clp, lastCalc.reserva.usd],
      ['Fijos', lastCalc.fijos.uf, lastCalc.fijos.clp, lastCalc.fijos.usd],
      ['Precio Neto', lastCalc.precio_neto.uf, lastCalc.precio_neto.clp, lastCalc.precio_neto.usd],
      ['Costos Venta', lastCalc.costos_venta.uf, lastCalc.costos_venta.clp, lastCalc.costos_venta.usd],
      ['Precio Venta', lastCalc.precio_venta.uf, lastCalc.precio_venta.clp, lastCalc.precio_venta.usd],
    ];
    const blob = new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${(currentBudget.name || 'presupuesto').replace(/\s+/g, '_')}.csv`;
    a.click();
    showToast('CSV exportado');
  });
  document.getElementById('btn-print').addEventListener('click', () => window.print());

  // Catalogs modal
  document.getElementById('btn-catalogs').addEventListener('click', () => {
    renderCatalogEditor('facilitators');
    document.getElementById('catalogs-modal').classList.add('open');
  });
  document.getElementById('btn-close-catalogs').addEventListener('click', () => {
    document.getElementById('catalogs-modal').classList.remove('open');
  });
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
