let currentBudgetId = null;
let currentBudget = null;
let masterCatalogs = null;
let lastCalc = null;

const fmtUF = (v) => `${Number(v || 0).toLocaleString('es-CL', { minimumFractionDigits: 4, maximumFractionDigits: 4 })} UF`;
const fmtCLP = (v) => `$${Number(v || 0).toLocaleString('es-CL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} CLP`;
const fmtUSD = (v) => `US$${Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

async function api(url, opts = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

function setupSteps() {
  document.querySelectorAll('.step-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const step = btn.dataset.step;
      document.querySelectorAll('.step-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.step-panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      document.querySelector(`.step-panel[data-step="${step}"]`).classList.add('active');
    });
  });
}

function populateCatalogSelects() {
  const fill = (id, items, labelFn) => {
    const sel = document.getElementById(id);
    sel.innerHTML = items.map((it, idx) => `<option value="${idx}">${labelFn(it)}</option>`).join('');
  };
  fill('fac-catalog-select', masterCatalogs.facilitators, (x) => `${x.code} - ${x.name} (${x.uf} UF)`);
  fill('av-extra-select', masterCatalogs.audiovisual_extras, (x) => `${x.name} (${fmtCLP(x.clp)})`);
  fill('mat-catalog-select', masterCatalogs.materials, (x) => `${x.code} - ${x.name} (${fmtCLP(x.clp)})`);
  fill('rep-catalog-select', masterCatalogs.reports, (x) => `${x.code} - ${x.name} (${fmtCLP(x.clp)})`);
  fill('trv-catalog-select', masterCatalogs.travel, (x) => `${x.code} - ${x.name} (${fmtCLP(x.clp)})`);
  fill('cat-catalog-select', masterCatalogs.catering, (x) => `${x.code} - ${x.name} (${fmtCLP(x.clp)})`);
  filterAVSelect();
}

function filterAVSelect() {
  const v = document.getElementById('av-f-videos').value;
  const s = document.getElementById('av-f-subt').value;
  const sal = document.getElementById('av-f-salida').value;
  const d = document.getElementById('av-f-dur').value;
  const filtered = masterCatalogs.audiovisual.filter((x) => {
    if (v && x.videos !== v) return false;
    if (s && x.subtitulos !== s) return false;
    if (sal && x.salida !== sal) return false;
    if (d && x.duracion !== d) return false;
    return true;
  });
  const sel = document.getElementById('av-catalog-select');
  sel.innerHTML = filtered.map((x) => `<option value="${x.code}">${x.name} (${fmtCLP(x.clp)})</option>`).join('');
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
  tbody.innerHTML = items
    .map((it, idx) => {
      const sub = (Number(it[priceKey] || 0) * Number(it.qty || 0));
      return `
        <tr>
          <td><input type="text" value="${it.code || ''}" data-key="${listKey}" data-idx="${idx}" data-field="code" style="width:72px;" /></td>
          <td><input type="text" value="${it.name || ''}" data-key="${listKey}" data-idx="${idx}" data-field="name" /></td>
          <td><input type="number" step="any" value="${it[priceKey] || 0}" data-key="${listKey}" data-idx="${idx}" data-field="${priceKey}" style="width:95px;" /></td>
          <td><input type="number" step="any" value="${it.qty || 1}" data-key="${listKey}" data-idx="${idx}" data-field="qty" style="width:65px;" /></td>
          <td><select data-key="${listKey}" data-idx="${idx}" data-field="tax">${taxSelectHTML(it.tax || 'EXENTA')}</select></td>
          <td>${isUF ? fmtUF(sub) : fmtCLP(sub)}</td>
          <td class="no-print"><button class="btn btn-danger btn-sm" data-del="${listKey}" data-idx="${idx}">✕</button></td>
        </tr>
      `;
    })
    .join('');

  tbody.querySelectorAll('input, select').forEach((el) => {
    el.addEventListener('change', (e) => {
      const { key, idx, field } = e.target.dataset;
      let val = e.target.value;
      if (field === 'uf' || field === 'clp' || field === 'qty') val = parseFloat(val) || 0;
      currentBudget[key][idx][field] = val;
      renderAllTables();
      recalc();
    });
  });

  tbody.querySelectorAll('[data-del]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const key = e.target.dataset.del;
      const idx = parseInt(e.target.dataset.idx, 10);
      currentBudget[key].splice(idx, 1);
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
}

function bindBudgetToForm() {
  const b = currentBudget;
  document.getElementById('p-name').value = b.name || '';
  document.getElementById('p-client').value = b.client || '';
  document.getElementById('p-participants').value = b.participants || 15;
  document.getElementById('p-months').value = b.months || 6;
  document.getElementById('p-markup').value = b.markup ?? 0.61;
  document.getElementById('p-reserve').value = b.reserve_rate ?? 0.10;
  document.getElementById('p-milestones').value = b.payment_milestones || 1;
  document.getElementById('r-uf').value = b.rates?.uf ?? 44051.25;
  document.getElementById('r-usd').value = b.rates?.usd ?? 1040;
  document.getElementById('r-cop').value = b.rates?.cop ?? 4.3052;

  const c = b.commissions || {};
  document.getElementById('c-sale1-type').value = c.sale1_type || 'renovacion';
  document.getElementById('c-sale1-rate').value = c.sale1_rate ?? 0.035;
  document.getElementById('c-sale2-rate').value = c.sale2_rate ?? 0;
  document.getElementById('c-project-type').value = c.project_type || 'educativo';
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
  document.getElementById('f-class-override').value = f.class_override || '';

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
  b.commissions = {
    sale1_type: document.getElementById('c-sale1-type').value,
    sale1_rate: parseFloat(document.getElementById('c-sale1-rate').value) || 0,
    sale2_rate: parseFloat(document.getElementById('c-sale2-rate').value) || 0,
    project_type: document.getElementById('c-project-type').value,
    jefe_proyecto: parseFloat(document.getElementById('c-jp').value) || 0,
    coordinacion: parseFloat(document.getElementById('c-coord').value) || 0,
    finanzas: parseFloat(document.getElementById('c-fin').value) || 0,
    comunicaciones: parseFloat(document.getElementById('c-com').value) || 0,
    diseno_grafico: parseFloat(document.getElementById('c-dg').value) || 0,
  };
  b.fixed_costs = {
    software_annual: parseFloat(document.getElementById('f-sw-annual').value) || 0,
    software_projects: parseInt(document.getElementById('f-sw-proj').value, 10) || 10,
    structure_annual: parseFloat(document.getElementById('f-str-annual').value) || 0,
    structure_projects: parseInt(document.getElementById('f-str-proj').value, 10) || 10,
    class_override: document.getElementById('f-class-override').value || null,
  };
}

async function recalc() {
  readFormToBudget();
  lastCalc = await api('/api/calculate', {
    method: 'POST',
    body: JSON.stringify(currentBudget),
  });
  renderSummary(lastCalc);
}

function renderSummary(c) {
  const el = document.getElementById('live-summary');
  el.innerHTML = `
    <div class="summary-row">
      <span class="summary-label">Variables</span>
      <div class="summary-vals">
        <div class="summary-uf">${fmtUF(c.variables.uf)}</div>
        <div class="summary-clp">${fmtCLP(c.variables.clp)} | ${fmtUSD(c.variables.usd)}</div>
      </div>
    </div>
    <div class="summary-row">
      <span class="summary-label">Reserva (${(currentBudget.reserve_rate * 100).toFixed(0)}%)</span>
      <div class="summary-vals">
        <div class="summary-uf">${fmtUF(c.reserva.uf)}</div>
        <div class="summary-clp">${fmtCLP(c.reserva.clp)}</div>
      </div>
    </div>
    <div class="summary-row">
      <span class="summary-label">Fijos <span class="badge">Clase ${c.project_class}</span></span>
      <div class="summary-vals">
        <div class="summary-uf">${fmtUF(c.fijos.uf)}</div>
        <div class="summary-clp">${fmtCLP(c.fijos.clp)}</div>
      </div>
    </div>
    <div class="summary-row">
      <span class="summary-label">Precio Neto</span>
      <div class="summary-vals">
        <div class="summary-uf">${fmtUF(c.precio_neto.uf)}</div>
        <div class="summary-clp">${fmtCLP(c.precio_neto.clp)} | ${fmtUSD(c.precio_neto.usd)}</div>
      </div>
    </div>
    <div class="summary-row">
      <span class="summary-label">Costos Venta (${(c.total_comm_rate * 100).toFixed(2)}%)</span>
      <div class="summary-vals">
        <div class="summary-uf">${fmtUF(c.costos_venta.uf)}</div>
        <div class="summary-clp">${fmtCLP(c.costos_venta.clp)}</div>
      </div>
    </div>
    <div class="summary-row highlight">
      <span class="summary-label">Precio Venta</span>
      <div class="summary-vals">
        <div class="summary-uf" style="font-size:16px;">${fmtUF(c.precio_venta.uf)}</div>
        <div class="summary-clp">${fmtCLP(c.precio_venta.clp)} | ${fmtUSD(c.precio_venta.usd)}</div>
      </div>
    </div>
    <div class="summary-row">
      <span class="summary-label">Costo / Participante (${currentBudget.participants})</span>
      <div class="summary-vals">
        <div class="summary-uf">${fmtUF(c.costo_participante.uf)}</div>
        <div class="summary-clp">${fmtCLP(c.costo_participante.clp)} | ${fmtUSD(c.costo_participante.usd)}</div>
      </div>
    </div>
    <div class="summary-row">
      <span class="summary-label">Margen Utilidad</span>
      <div class="summary-vals">
        <div class="summary-uf" style="color:#0f766e;">${fmtUF(c.margen_utilidad.uf)} (${c.margen_utilidad.pct_precio_venta}%)</div>
        <div class="summary-clp">${fmtCLP(c.margen_utilidad.clp)}</div>
      </div>
    </div>
  `;

  document.getElementById('comm-breakdown').innerHTML = `
    <strong>Desglose Comisiones:</strong>
    Venta por hito (${currentBudget.payment_milestones} hitos): ${fmtCLP(c.commissions_detail.venta_por_hito_clp)} |
    Operación por mes (${currentBudget.months} meses): ${fmtCLP(c.commissions_detail.ops_por_mes_clp)}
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
  renderSummary(lastCalc);
}

function exportCSV() {
  if (!lastCalc) return;
  const rows = [
    ['Concepto', 'UF', 'CLP', 'USD'],
    ['Variables', lastCalc.variables.uf, lastCalc.variables.clp, lastCalc.variables.usd],
    ['Reserva', lastCalc.reserva.uf, lastCalc.reserva.clp, lastCalc.reserva.usd],
    ['Fijos', lastCalc.fijos.uf, lastCalc.fijos.clp, lastCalc.fijos.usd],
    ['Precio Neto', lastCalc.precio_neto.uf, lastCalc.precio_neto.clp, lastCalc.precio_neto.usd],
    ['Costos Venta', lastCalc.costos_venta.uf, lastCalc.costos_venta.clp, lastCalc.costos_venta.usd],
    ['Precio Venta', lastCalc.precio_venta.uf, lastCalc.precio_venta.clp, lastCalc.precio_venta.usd],
    ['Costo/Participante', lastCalc.costo_participante.uf, lastCalc.costo_participante.clp, lastCalc.costo_participante.usd],
    ['Margen Utilidad', lastCalc.margen_utilidad.uf, lastCalc.margen_utilidad.clp, lastCalc.margen_utilidad.usd],
  ];
  const csv = rows.map((r) => r.join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${(currentBudget.name || 'presupuesto').replace(/\s+/g, '_')}.csv`;
  a.click();
}

async function init() {
  setupSteps();
  masterCatalogs = await api('/api/catalogs');
  populateCatalogSelects();
  await loadBudgetsList();

  // Live form listeners
  document.querySelectorAll('input, select').forEach((el) => {
    if (el.id === 'budget-select' || el.id.startsWith('av-f-') || el.id.endsWith('-select') || el.id === 'catalogs-json') return;
    el.addEventListener('change', recalc);
  });

  // Sale1 preset
  document.getElementById('c-sale1-type').addEventListener('change', (e) => {
    const map = { nuevo: 0.07, antiguo: 0.05, renovacion: 0.035 };
    if (map[e.target.value] !== undefined) {
      document.getElementById('c-sale1-rate').value = map[e.target.value];
      recalc();
    }
  });

  // Project type preset
  document.getElementById('c-project-type').addEventListener('change', (e) => {
    if (e.target.value === 'educativo') {
      document.getElementById('c-coord').value = 0.03;
      document.getElementById('c-fin').value = 0.03;
      document.getElementById('c-dg').value = 0.015;
    } else {
      document.getElementById('c-coord').value = 0.02;
      document.getElementById('c-fin').value = 0;
      document.getElementById('c-dg').value = 0;
    }
    recalc();
  });

  // AV filters
  ['av-f-videos', 'av-f-subt', 'av-f-salida', 'av-f-dur'].forEach((id) => {
    document.getElementById(id).addEventListener('change', filterAVSelect);
  });

  // Add buttons
  document.getElementById('btn-add-fac').addEventListener('click', () => {
    const it = masterCatalogs.facilitators[document.getElementById('fac-catalog-select').value];
    currentBudget.facilitators.push({ code: it.code, name: it.name, uf: it.uf, qty: 1, tax: 'BH_14_5' });
    renderAllTables(); recalc();
  });
  document.getElementById('btn-add-fac-free').addEventListener('click', () => {
    currentBudget.facilitators.push({ code: 'LIBRE', name: 'Ítem libre', uf: 1, qty: 1, tax: 'EXENTA' });
    renderAllTables(); recalc();
  });
  document.getElementById('btn-add-av').addEventListener('click', () => {
    const code = document.getElementById('av-catalog-select').value;
    const it = masterCatalogs.audiovisual.find((x) => x.code === code);
    if (it) {
      currentBudget.audiovisual.push({ code: it.code, name: it.name, clp: it.clp, qty: 1, tax: 'FACTURA_19' });
      renderAllTables(); recalc();
    }
  });
  document.getElementById('btn-add-av-extra').addEventListener('click', () => {
    const it = masterCatalogs.audiovisual_extras[document.getElementById('av-extra-select').value];
    currentBudget.audiovisual.push({ code: it.code, name: it.name, clp: it.clp, qty: 1, tax: 'FACTURA_19' });
    renderAllTables(); recalc();
  });
  document.getElementById('btn-add-av-free').addEventListener('click', () => {
    currentBudget.audiovisual.push({ code: 'LIBRE', name: 'AV Libre', clp: 0, qty: 1, tax: 'FACTURA_19' });
    renderAllTables(); recalc();
  });

  const addClp = (btnId, selId, catKey, targetKey, tax) => {
    document.getElementById(btnId).addEventListener('click', () => {
      const it = masterCatalogs[catKey][document.getElementById(selId).value];
      currentBudget[targetKey].push({ code: it.code, name: it.name, clp: it.clp, qty: 1, tax });
      renderAllTables(); recalc();
    });
  };
  addClp('btn-add-mat', 'mat-catalog-select', 'materials', 'materials', 'FACTURA_19');
  addClp('btn-add-rep', 'rep-catalog-select', 'reports', 'reports', 'FACTURA_19');
  addClp('btn-add-trv', 'trv-catalog-select', 'travel', 'travel', 'EXENTA');
  addClp('btn-add-cat', 'cat-catalog-select', 'catering', 'catering', 'FACTURA_19');

  const addFreeClp = (btnId, targetKey, label) => {
    document.getElementById(btnId).addEventListener('click', () => {
      currentBudget[targetKey].push({ code: 'LIBRE', name: label, clp: 0, qty: 1, tax: 'EXENTA' });
      renderAllTables(); recalc();
    });
  };
  addFreeClp('btn-add-mat-free', 'materials', 'Material libre');
  addFreeClp('btn-add-rep-free', 'reports', 'Informe libre');
  addFreeClp('btn-add-trv-free', 'travel', 'Viaje libre');
  addFreeClp('btn-add-cat-free', 'catering', 'Catering libre');

  // Topbar actions
  document.getElementById('budget-select').addEventListener('change', (e) => loadBudget(e.target.value));
  document.getElementById('btn-save').addEventListener('click', async () => {
    readFormToBudget();
    await api(`/api/budgets/${currentBudgetId}`, { method: 'PUT', body: JSON.stringify(currentBudget) });
    await loadBudgetsList(currentBudgetId);
  });
  document.getElementById('btn-save-new').addEventListener('click', async () => {
    readFormToBudget();
    const res = await api('/api/budgets', { method: 'POST', body: JSON.stringify(currentBudget) });
    await loadBudgetsList(res.id);
  });
  document.getElementById('btn-duplicate').addEventListener('click', async () => {
    const res = await api(`/api/budgets/${currentBudgetId}/duplicate`, { method: 'POST' });
    await loadBudgetsList(res.id);
  });
  document.getElementById('btn-delete').addEventListener('click', async () => {
    if (!confirm('¿Eliminar este presupuesto?')) return;
    await api(`/api/budgets/${currentBudgetId}`, { method: 'DELETE' });
    await loadBudgetsList();
  });
  document.getElementById('btn-csv').addEventListener('click', exportCSV);
  document.getElementById('btn-print').addEventListener('click', () => window.print());

  // Catalogs modal
  document.getElementById('btn-catalogs').addEventListener('click', () => {
    document.getElementById('catalogs-json').value = JSON.stringify(masterCatalogs, null, 2);
    document.getElementById('catalogs-modal').classList.add('open');
  });
  document.getElementById('btn-close-catalogs').addEventListener('click', () => {
    document.getElementById('catalogs-modal').classList.remove('open');
  });
  document.getElementById('btn-save-catalogs').addEventListener('click', async () => {
    const parsed = JSON.parse(document.getElementById('catalogs-json').value);
    masterCatalogs = await api('/api/catalogs', { method: 'PUT', body: JSON.stringify(parsed) });
    populateCatalogSelects();
    document.getElementById('catalogs-modal').classList.remove('open');
  });
}

init();
