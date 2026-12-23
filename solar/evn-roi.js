(() => {
  'use strict';
  const STORAGE_KEY = 'tai-evn-roi-01';
  // Quyết định 2892/QĐ-BCT ngày 31/10/2026 (áp dụng từ 01/11/2026), chưa VAT.
  const DEFAULT_TIERS = [
    { label: 'Bậc 1 (0–100 kWh)', limit: 100, price: 1901 },
    { label: 'Bậc 2 (101–200 kWh)', limit: 100, price: 2289 },
    { label: 'Bậc 3 (201–400 kWh)', limit: 200, price: 2894 },
    { label: 'Bậc 4 (401–700 kWh)', limit: 300, price: 3456 },
    { label: 'Bậc 5 (>700 kWh)', limit: Infinity, price: 3844 }
  ];
  const DEFAULTS = {
    monthlyLoad: 600,
    vat: 8,
    prices: DEFAULT_TIERS.map(t => t.price),
    degrad: 0.5,
    escalation: 3,
    omPct: 1,
    basis: 'evn'
  };

  const results = document.getElementById('results');
  const useEl = document.getElementById('use');
  const annualEl = document.getElementById('annual');
  const formEl = document.getElementById('form');
  if (!results || !useEl || !annualEl || !formEl) return;

  const fmt = (n, d = 0) => n.toLocaleString('vi-VN', { maximumFractionDigits: d, minimumFractionDigits: d });
  const parseVN = text => {
    const s = String(text || '').replace(/\./g, '').replace(',', '.').replace(/[^\d.-]/g, '');
    const n = Number(s);
    return Number.isFinite(n) ? n : 0;
  };
  const el = (tag, attrs = {}, text = '') => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') node.className = v;
      else if (k === 'text') node.textContent = v;
      else node.setAttribute(k, v);
    }
    if (text) node.textContent = text;
    return node;
  };

  function loadState() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (!raw || typeof raw !== 'object') return { ...DEFAULTS, prices: [...DEFAULTS.prices] };
      const prices = Array.isArray(raw.prices) && raw.prices.length === 5 && raw.prices.every(x => Number.isFinite(x) && x >= 0 && x <= 50000)
        ? raw.prices.map(Number)
        : [...DEFAULTS.prices];
      return {
        monthlyLoad: Number.isFinite(raw.monthlyLoad) && raw.monthlyLoad >= 0 ? raw.monthlyLoad : DEFAULTS.monthlyLoad,
        vat: [0, 8, 10].includes(raw.vat) ? raw.vat : DEFAULTS.vat,
        prices,
        degrad: Number.isFinite(raw.degrad) && raw.degrad >= 0 && raw.degrad <= 5 ? raw.degrad : DEFAULTS.degrad,
        escalation: Number.isFinite(raw.escalation) && raw.escalation >= 0 && raw.escalation <= 20 ? raw.escalation : DEFAULTS.escalation,
        omPct: Number.isFinite(raw.omPct) && raw.omPct >= 0 && raw.omPct <= 10 ? raw.omPct : DEFAULTS.omPct,
        basis: raw.basis === 'flat' ? 'flat' : 'evn'
      };
    } catch {
      return { ...DEFAULTS, prices: [...DEFAULTS.prices] };
    }
  }

  let state = loadState();
  let selectedYear = 0;
  let lastRows = [];
  let lastEffectiveRate = 0;
  let msgTimer;

  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
  }

  function billVND(kwh, prices, vatPct) {
    let left = Math.max(0, kwh);
    let total = 0;
    for (let i = 0; i < DEFAULT_TIERS.length; i++) {
      if (left <= 0) break;
      const cap = DEFAULT_TIERS[i].limit;
      const used = Math.min(left, cap);
      total += used * prices[i];
      left -= used;
    }
    return total * (1 + vatPct / 100);
  }

  // Build DOM safely without innerHTML for user values
  const panel = el('article', { class: 'panel', id: 'evnRoiPanel' });

  const head = el('div', { class: 'evn-head' });
  const headText = el('div');
  headText.append(
    el('h2', {}, 'Bậc thang EVN & dòng tiền 20 năm'),
    el('p', { class: 'evn-sub' }, 'Đối chiếu tiền điện sinh hoạt theo 5 bậc lũy tiến mới (QĐ 2892/QĐ-BCT, từ 01/11/2026) và ước tính hoàn vốn có suy hao pin.')
  );
  head.append(headText, el('span', { class: 'evn-badge' }, 'EVN 5 bậc · 2026'));

  // Tier inputs grid
  const topGrid = el('div', { class: 'evn-grid' });
  const makeNumField = (id, label, value, attrs = {}) => {
    const box = el('div', { class: 'evn-field' });
    box.append(el('label', { for: id }, label));
    const input = el('input', { id, type: 'number', ...attrs });
    input.value = String(value);
    box.append(input);
    return { box, input };
  };

  const loadField = makeNumField('evnLoad', 'Điện dùng TB (kWh/tháng)', state.monthlyLoad, { min: 0, max: 50000, step: 10 });
  const vatBox = el('div', { class: 'evn-field' });
  vatBox.append(el('label', { for: 'evnVat' }, 'Thuế GTGT (VAT)'));
  const vatSel = el('select', { id: 'evnVat' });
  for (const [v, t] of [[8, '8% (mặc định)'], [10, '10%'], [0, '0% (chưa VAT)']]) {
    const opt = el('option', { value: String(v) }, t);
    if (v === state.vat) opt.selected = true;
    vatSel.append(opt);
  }
  vatBox.append(vatSel);
  topGrid.append(loadField.box, vatBox);

  const evnKpis = el('div', { class: 'evn-kpis' });
  const mkKpi = (title, isGood = false) => {
    const box = el('div', { class: isGood ? 'evn-kpi good' : 'evn-kpi' });
    const val = el('b', {}, '—');
    const sub = el('span', {}, '');
    box.append(el('small', {}, title), val, sub);
    return { box, val, sub };
  };
  const kBefore = mkKpi('Tiền điện trước Solar / tháng');
  const kSave = mkKpi('Tiết kiệm EVN / tháng', true);
  const kRate = mkKpi('Đơn giá tránh được TB');
  evnKpis.append(kBefore.box, kSave.box, kRate.box);

  const evnActions = el('div', { class: 'evn-actions' });
  const applyBtn = el('button', { type: 'button', class: 'evn-apply', id: 'evnApplyRate' }, 'Áp dụng đơn giá này vào ô Giá điện');
  const resetBtn = el('button', { type: 'button', id: 'evnReset' }, 'Đặt lại mặc định');
  const evnMsg = el('p', { class: 'evn-msg', role: 'status', 'aria-live': 'polite' });
  evnActions.append(applyBtn, resetBtn);

  const tierDetails = el('details', { class: 'evn-edit' });
  tierDetails.append(el('summary', {}, 'Tùy chỉnh đơn giá 5 bậc EVN (chưa VAT, đ/kWh)'));
  const tierGrid = el('div', { class: 'evn-tiers' });
  const tierInputs = DEFAULT_TIERS.map((t, i) => {
    const wrap = el('div', { class: 'evn-tier' });
    const inp = el('input', { type: 'number', min: 0, max: 50000, step: 1, id: 'evnTier' + i, 'aria-label': t.label });
    inp.value = String(state.prices[i]);
    wrap.append(el('span', {}, t.label), inp);
    tierGrid.append(wrap);
    return inp;
  });
  tierDetails.append(
    tierGrid,
    el('p', { class: 'evn-sub' }, 'Nguồn tham chiếu: Quyết định 2892/QĐ-BCT ngày 31/10/2026 của Bộ Công Thương (hiệu lực 01/11/2026). Có thể chỉnh lại nếu EVN thay đổi biểu giá. Chưa tính tiền bán điện dư.')
  );

  // Cash flow section
  const cfHeader = el('div', { class: 'evn-head' });
  cfHeader.append(el('h2', {}, 'Dự phóng hoàn vốn & dòng tiền 20 năm'));
  const basisWrap = el('div', { class: 'evn-toggle', role: 'group', 'aria-label': 'Cơ sở tính tiết kiệm năm 1' });
  const btnEvn = el('button', { type: 'button', 'aria-pressed': String(state.basis === 'evn') }, 'Theo bậc EVN');
  const btnFlat = el('button', { type: 'button', 'aria-pressed': String(state.basis === 'flat') }, 'Theo giá cố định');
  basisWrap.append(btnEvn, btnFlat);
  cfHeader.append(basisWrap);

  const cfGrid = el('div', { class: 'evn-grid' });
  const degField = makeNumField('cfDegrad', 'Suy hao pin (%/năm)', state.degrad, { min: 0, max: 5, step: 0.05 });
  const escField = makeNumField('cfEsc', 'Tăng giá điện (%/năm)', state.escalation, { min: 0, max: 20, step: 0.5 });
  const omField = makeNumField('cfOm', 'Bảo trì O&M (%/vốn/năm)', state.omPct, { min: 0, max: 10, step: 0.1 });
  cfGrid.append(degField.box, escField.box, omField.box);

  const cfKpis = el('div', { class: 'evn-kpis' });
  const kPay = mkKpi('Hoàn vốn thực tế', true);
  const kNet = mkKpi('Lợi ích ròng sau 20 năm', true);
  const kTotalGen = mkKpi('Tổng sản lượng 20 năm');
  cfKpis.append(kPay.box, kNet.box, kTotalGen.box);

  const plotWrap = el('div', { class: 'cf-plot-wrap' });
  const plotEl = el('div', { class: 'cf-plot', role: 'img', 'aria-label': 'Biểu đồ dòng tiền lũy kế 20 năm' });
  const zeroLine = el('div', { class: 'cf-zero' });
  plotWrap.append(plotEl);
  const cfDetail = el('div', { class: 'cf-detail' });

  const tableDetails = el('details');
  tableDetails.append(el('summary', {}, 'Xem bảng dòng tiền chi tiết 20 năm'));
  const tableWrap = el('div', { class: 'evn-table-wrap' });
  const table = el('table');
  const thead = el('thead');
  const hrow = el('tr');
  for (const [label, cls] of [['Năm', ''], ['Điện phát (kWh)', 'evn-col-hide-m'], ['Tiết kiệm (tr.đ)', ''], ['O&M (tr.đ)', 'evn-col-hide-m'], ['Lũy kế (tr.đ)', '']]) {
    hrow.append(el('th', cls ? { class: cls } : {}, label));
  }
  thead.append(hrow);
  const tbody = el('tbody');
  table.append(thead, tbody);
  tableWrap.append(table);
  tableDetails.append(tableWrap);

  const cfActions = el('div', { class: 'evn-actions' });
  const csvBtn = el('button', { type: 'button', id: 'cfCsv' }, 'Tải CSV dòng tiền 20 năm');
  cfActions.append(csvBtn);

  panel.append(
    head,
    topGrid,
    evnKpis,
    evnActions,
    evnMsg,
    tierDetails,
    el('hr'),
    cfHeader,
    cfGrid,
    cfKpis,
    plotWrap,
    cfDetail,
    el('p', { class: 'evn-sub' }, 'Cột đỏ: chưa hoàn vốn · Cột xanh: đã hoàn vốn. Dòng tiền danh nghĩa (chưa chiết khấu NPV), chưa tính chi phí thay inverter hoặc tiền bán điện dư.'),
    tableDetails,
    cfActions
  );
  const layoutEl = results.closest('.layout');
  if (layoutEl && layoutEl.parentElement) layoutEl.insertAdjacentElement('afterend', panel);
  else results.append(panel);

  function showDetail(index) {
    if (!lastRows.length) { cfDetail.textContent = 'Nhập thông số hợp lệ để xem dòng tiền.'; return; }
    selectedYear = Math.min(Math.max(0, index), lastRows.length - 1);
    const r = lastRows[selectedYear];
    cfDetail.textContent = 'Năm ' + r.year + ' · Phát ' + fmt(r.gen, 0) + ' kWh · Tiết kiệm ' + fmt(r.save, 2) + ' tr.đ · O&M ' + fmt(r.om, 2) + ' tr.đ · Lũy kế ' + (r.cum >= 0 ? '+' : '') + fmt(r.cum, 2) + ' tr.đ';
  }

  function update() {
    const selfYear = parseVN(useEl.textContent);
    const genYear = parseVN(annualEl.textContent);
    const invInput = document.getElementById('inv');
    const rateInput = document.getElementById('rate');
    const ownInput = document.getElementById('own');
    const invM = invInput ? Math.max(0, Number(invInput.value) || 0) : 0;
    const flatRate = rateInput ? Math.max(0, Number(rateInput.value) || 0) : 0;
    const ownPct = ownInput ? Math.min(100, Math.max(0, Number(ownInput.value) || 0)) : 70;

    const monthlySelf = selfYear / 12;
    const beforeBill = billVND(state.monthlyLoad, state.prices, state.vat);
    const afterLoad = Math.max(0, state.monthlyLoad - monthlySelf);
    const afterBill = billVND(afterLoad, state.prices, state.vat);
    const saveMonth = Math.max(0, beforeBill - afterBill);
    const saveYearEvn = saveMonth * 12;
    const usedFromGridDrop = Math.max(0, state.monthlyLoad - afterLoad);
    lastEffectiveRate = usedFromGridDrop > 0 ? saveMonth / usedFromGridDrop : 0;

    kBefore.val.textContent = fmt(beforeBill, 0) + ' đ';
    kBefore.sub.textContent = 'Sau Solar: ' + fmt(afterBill, 0) + ' đ (' + fmt(afterLoad, 0) + ' kWh)';
    kSave.val.textContent = fmt(saveMonth, 0) + ' đ';
    kSave.sub.textContent = '≈ ' + fmt(saveYearEvn / 1e6, 2) + ' triệu đ/năm · tự dùng ' + fmt(monthlySelf, 0) + ' kWh';
    kRate.val.textContent = usedFromGridDrop > 0 ? fmt(lastEffectiveRate, 0) + ' đ/kWh' : '—';
    kRate.sub.textContent = usedFromGridDrop > 0
      ? (monthlySelf > state.monthlyLoad ? 'Dư ' + fmt(monthlySelf - state.monthlyLoad, 0) + ' kWh/tháng chưa tính bán' : 'Đã gồm VAT ' + state.vat + '%')
      : 'Nhập lượng điện dùng > 0';

    applyBtn.disabled = !(lastEffectiveRate > 0);
    btnEvn.setAttribute('aria-pressed', String(state.basis === 'evn'));
    btnFlat.setAttribute('aria-pressed', String(state.basis === 'flat'));

    const year1SaveM = state.basis === 'evn' ? saveYearEvn / 1e6 : (selfYear * flatRate) / 1e6;
    const omM = invM * (state.omPct / 100);
    let cum = -invM;
    let totalGen = 0;
    let payback = null;
    lastRows = [];
    for (let y = 1; y <= 20; y++) {
      const degFactor = Math.pow(1 - state.degrad / 100, y - 1);
      const escFactor = Math.pow(1 + state.escalation / 100, y - 1);
      const gen = genYear * degFactor;
      const saveM = year1SaveM * degFactor * escFactor;
      const netM = saveM - omM;
      const prevCum = cum;
      cum += netM;
      totalGen += gen;
      if (payback === null && prevCum < 0 && cum >= 0 && netM > 0) {
        payback = (y - 1) + (-prevCum / netM);
      }
      lastRows.push({ year: y, gen, save: saveM, om: omM, net: netM, cum });
    }

    kPay.val.textContent = payback !== null ? fmt(payback, 2) + ' năm' : (invM > 0 ? '> 20 năm' : '—');
    kPay.sub.textContent = state.basis === 'evn'
      ? 'Cơ sở: bậc thang EVN (' + fmt(year1SaveM, 2) + ' tr/năm đầu)'
      : 'Cơ sở: giá cố định (' + fmt(year1SaveM, 2) + ' tr/năm đầu)';
    const finalCum = lastRows.length ? lastRows[lastRows.length - 1].cum : -invM;
    kNet.val.textContent = (finalCum >= 0 ? '+' : '') + fmt(finalCum, 2) + ' tr.đ';
    kNet.sub.textContent = 'Vốn ' + fmt(invM, 1) + ' tr.đ · tự dùng ' + fmt(ownPct, 0) + '%';
    kTotalGen.val.textContent = fmt(totalGen / 1000, 1) + ' MWh';
    kTotalGen.sub.textContent = 'Suy hao ' + fmt(state.degrad, 2) + '%/năm';

    // Render bar chart safely
    const maxAbs = Math.max(1, ...lastRows.map(r => Math.abs(r.cum)));
    plotEl.replaceChildren(zeroLine);
    lastRows.forEach((r, idx) => {
      const col = el('button', {
        type: 'button',
        class: 'cf-col',
        'aria-label': 'Năm ' + r.year + ': lũy kế ' + fmt(r.cum, 2) + ' triệu đồng'
      });
      const bar = el('i', { class: r.cum >= 0 ? 'pos' : 'neg' });
      bar.style.height = Math.max(3, (Math.abs(r.cum) / maxAbs) * 48) + '%';
      col.append(bar);
      if (r.year === 1 || r.year % 5 === 0) col.append(el('span', {}, String(r.year)));
      col.onclick = () => showDetail(idx);
      col.onfocus = () => showDetail(idx);
      plotEl.append(col);
    });
    showDetail(selectedYear);

    // Render table safely
    tbody.replaceChildren();
    for (const r of lastRows) {
      const tr = el('tr');
      tr.append(
        el('td', {}, 'Năm ' + r.year),
        el('td', { class: 'evn-col-hide-m' }, fmt(r.gen, 0)),
        el('td', {}, fmt(r.save, 2)),
        el('td', { class: 'evn-col-hide-m' }, fmt(r.om, 2)),
        el('td', { class: r.cum >= 0 ? 'pos-txt' : 'neg-txt' }, (r.cum >= 0 ? '+' : '') + fmt(r.cum, 2))
      );
      tbody.append(tr);
    }
  }

  function flash(msg) {
    evnMsg.textContent = msg;
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => { evnMsg.textContent = ''; }, 3200);
  }

  // Event bindings
  loadField.input.addEventListener('input', () => {
    const v = Math.max(0, Math.min(50000, Number(loadField.input.value) || 0));
    state.monthlyLoad = v;
    saveState();
    update();
  });
  vatSel.addEventListener('change', () => {
    state.vat = Number(vatSel.value);
    saveState();
    update();
  });
  tierInputs.forEach((inp, i) => {
    inp.addEventListener('input', () => {
      state.prices[i] = Math.max(0, Math.min(50000, Number(inp.value) || 0));
      saveState();
      update();
    });
  });
  degField.input.addEventListener('input', () => {
    state.degrad = Math.max(0, Math.min(5, Number(degField.input.value) || 0));
    saveState();
    update();
  });
  escField.input.addEventListener('input', () => {
    state.escalation = Math.max(0, Math.min(20, Number(escField.input.value) || 0));
    saveState();
    update();
  });
  omField.input.addEventListener('input', () => {
    state.omPct = Math.max(0, Math.min(10, Number(omField.input.value) || 0));
    saveState();
    update();
  });
  btnEvn.onclick = () => { state.basis = 'evn'; saveState(); update(); };
  btnFlat.onclick = () => { state.basis = 'flat'; saveState(); update(); };

  applyBtn.onclick = () => {
    const rateInput = document.getElementById('rate');
    if (!rateInput || !(lastEffectiveRate > 0)) return;
    const rounded = Math.round(lastEffectiveRate);
    rateInput.value = String(rounded);
    formEl.dispatchEvent(new Event('input', { bubbles: true }));
    flash('Đã cập nhật giá điện tránh mua = ' + fmt(rounded, 0) + ' đ/kWh');
  };
  resetBtn.onclick = () => {
    state = { ...DEFAULTS, prices: [...DEFAULTS.prices] };
    loadField.input.value = String(state.monthlyLoad);
    vatSel.value = String(state.vat);
    tierInputs.forEach((inp, i) => { inp.value = String(state.prices[i]); });
    degField.input.value = String(state.degrad);
    escField.input.value = String(state.escalation);
    omField.input.value = String(state.omPct);
    saveState();
    update();
    flash('Đã đặt lại biểu giá QĐ 2892/QĐ-BCT & tham số mặc định');
  };
  csvBtn.onclick = () => {
    if (!lastRows.length) return;
    const header = 'Năm;Điện phát (kWh);Tiết kiệm (triệu đ);O&M (triệu đ);Dòng tiền ròng (triệu đ);Lũy kế (triệu đ)';
    const lines = lastRows.map(r => [
      r.year,
      r.gen.toFixed(1).replace('.', ','),
      r.save.toFixed(3).replace('.', ','),
      r.om.toFixed(3).replace('.', ','),
      r.net.toFixed(3).replace('.', ','),
      r.cum.toFixed(3).replace('.', ',')
    ].join(';'));
    const blob = new Blob(['\uFEFF' + header + '\r\n' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Tai-Solar-dong-tien-20-nam.csv';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    flash('Đã tải CSV dòng tiền 20 năm');
  };

  // Sync automatically when core Solar app updates its outputs
  const mo = new MutationObserver(update);
  mo.observe(useEl, { childList: true, characterData: true, subtree: true });
  mo.observe(annualEl, { childList: true, characterData: true, subtree: true });
  formEl.addEventListener('input', () => setTimeout(update, 0));

  update();
})();
