// Tài Solar Engineering Pro · SolaX-Style Consumer Mode + 3D Sun-Path Compass
// Dual-mode switcher (Thợ / Người dùng), synced bidirectionally with Pro Engineering modules.
(() => {
  'use strict';

  const MODE_KEY = 'tai-solar-role-mode';
  const STATE_KEY = 'tai-solar-consumer-state';
  const $ = id => document.getElementById(id);

  // Vietnam cities (lat, lon, avg PSH h/day — unified with TAI.WORLD ERA5 baseline)
  const CITIES = [
    { name: 'TP.HCM', lat: 10.8231, lon: 106.6297, psh: 4.33, idx: 0 },
    { name: 'Hà Nội', lat: 21.0278, lon: 105.8342, psh: 3.5, idx: 1 },
    { name: 'Đà Nẵng', lat: 16.0544, lon: 108.2022, psh: 4.2, idx: 2 },
    { name: 'Nha Trang', lat: 12.2388, lon: 109.1967, psh: 4.9, idx: 3 },
    { name: 'Cần Thơ', lat: 10.0452, lon: 105.7469, psh: 4.5, idx: 4 },
    { name: 'Phan Rang', lat: 11.5643, lon: 108.9886, psh: 5.3, idx: 5 }
  ];

  // EVN 5-tier residential tariff (QĐ 2892/QĐ-BCT, before 8% VAT)
  const EVN_TIERS = [
    { cap: 100, price: 1901 },
    { cap: 100, price: 2289 },
    { cap: 200, price: 2894 },
    { cap: 300, price: 3456 },
    { cap: Infinity, price: 3844 }
  ];
  const VAT = 1.08;

  const ROOFS = [
    { id: 'ngoi', name: 'Mái ngói', tilt: 24 },
    { id: 'thai', name: 'Mái Thái', tilt: 30 },
    { id: 'nhat', name: 'Mái Nhật', tilt: 20 },
    { id: 'my', name: 'Mái Mỹ', tilt: 22 },
    { id: 'pho', name: 'Nhà phố', tilt: 14 },
    { id: 'bang', name: 'Mái bằng', tilt: 10 },
    { id: 'ton', name: 'Mái tôn', tilt: 12 }
  ];

  const DIRECTIONS = [
    { az: 180, label: 'Nam' },
    { az: 135, label: 'Đông Nam' },
    { az: 225, label: 'Tây Nam' },
    { az: 90, label: 'Đông' },
    { az: 270, label: 'Tây' },
    { az: 0, label: 'Bắc' }
  ];

  const MID_DOY = [15, 46, 74, 105, 135, 166, 196, 227, 258, 288, 319, 349];
  const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const MONTH_WEIGHT = [0.96, 1.05, 1.12, 1.10, 1.02, 0.94, 0.95, 0.96, 0.92, 0.93, 0.96, 0.98];

  const DEFAULTS = {
    roof: 'pho',
    billVnd: 2000000,
    cityIdx: 0,
    batteryKwh: 10,
    panelWp: 620,
    month: 11, // 0-indexed (11 = T12)
    minute: 525, // 08:45
    azimuth: 180, // South
    tilt: 14,
    speed: 45,
    tab: 'need'
  };

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STATE_KEY) || 'null');
      return saved && typeof saved === 'object' ? { ...DEFAULTS, ...saved } : { ...DEFAULTS };
    } catch {
      return { ...DEFAULTS };
    }
  }
  const state = loadState();
  function saveState() {
    try { localStorage.setItem(STATE_KEY, JSON.stringify(state)); } catch {}
  }

  const fmt = (n, d = 0) => n.toLocaleString('vi-VN', { maximumFractionDigits: d, minimumFractionDigits: d });
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  function billFromKwh(kwh) {
    let rem = Math.max(0, kwh), sum = 0;
    for (const t of EVN_TIERS) {
      if (rem <= 0) break;
      const u = Math.min(rem, t.cap);
      sum += u * t.price;
      rem -= u;
    }
    return sum * VAT;
  }

  function kwhFromBill(vnd) {
    let lo = 0, hi = 12000;
    for (let i = 0; i < 28; i++) {
      const mid = (lo + hi) / 2;
      if (billFromKwh(mid) < vnd) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  }

  function computeSystem() {
    const city = CITIES[state.cityIdx] || CITIES[0];
    const monthlyKwh = kwhFromBill(state.billVnd);
    const pr = 0.80;
    const rawKwp = (monthlyKwh / 30) / (city.psh * pr);
    const panels = clamp(Math.round((rawKwp * 1000) / state.panelWp), 4, 36);
    const kwp = (panels * state.panelWp) / 1000;
    const invKw = kwp <= 3.5 ? 3 : kwp <= 5.6 ? 5 : kwp <= 6.8 ? 6 : kwp <= 8.8 ? 8 : kwp <= 11 ? 10 : Math.ceil(kwp / 2) * 2;
    const annualGen = kwp * city.psh * 365 * pr;
    const monthlyGen = annualGen / 12;

    // Self-consumption coverage % (higher with battery storage)
    const selfRatio = state.batteryKwh > 0
      ? clamp(0.68 + Math.min(state.batteryKwh, 16) * 0.016, 0.72, 0.94)
      : 0.62;
    const usableSolarMonth = Math.min(monthlyKwh * 0.95, monthlyGen * selfRatio);
    const coveragePct = monthlyKwh > 0 ? clamp((usableSolarMonth / monthlyKwh) * 100, 0, 96) : 0;
    const gridMonthKwh = Math.max(0, monthlyKwh - usableSolarMonth);
    const newBillVnd = billFromKwh(gridMonthKwh);
    const saveMonthVnd = Math.max(0, state.billVnd - newBillVnd);
    const saveYearVnd = saveMonthVnd * 12;

    // Realistic Vietnam turnkey cost breakdown (VND)
    const costPanels = panels * 2450000;
    const costInv = invKw * (state.batteryKwh > 0 ? 3100000 : 1950000);
    const costBat = state.batteryKwh * 3400000;
    const costInstall = Math.round(kwp * 2650000 + 4200000);
    const totalCost = costPanels + costInv + costBat + costInstall;
    const paybackYears = saveYearVnd > 0 ? totalCost / saveYearVnd : 0;

    return {
      city, monthlyKwh, panels, kwp, invKw, annualGen, monthlyGen,
      coveragePct, gridPct: Math.max(0, 100 - coveragePct),
      newBillVnd, saveMonthVnd, saveYearVnd,
      costPanels, costInv, costBat, costInstall, totalCost, paybackYears
    };
  }

  // Real Solar Geometry (NOAA approximation)
  function solarPosition(latDeg, lonDeg, monthIdx, minuteVN) {
    const doy = MID_DOY[monthIdx] || 172;
    const rad = Math.PI / 180;
    const decl = 23.45 * Math.sin((2 * Math.PI * (284 + doy)) / 365);
    const B = (2 * Math.PI * (doy - 81)) / 365;
    const eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
    const hourVN = minuteVN / 60;
    const solarHour = hourVN + (4 * (lonDeg - 105) + eot) / 60;
    const ha = 15 * (solarHour - 12);

    const phi = latDeg * rad;
    const d = decl * rad;
    const w = ha * rad;

    const sinAlt = Math.sin(phi) * Math.sin(d) + Math.cos(phi) * Math.cos(d) * Math.cos(w);
    const altRad = Math.asin(clamp(sinAlt, -1, 1));
    const altDeg = altRad / rad;

    let cosAz = (Math.sin(d) - Math.sin(altRad) * Math.sin(phi)) / (Math.cos(altRad) * Math.cos(phi) || 1e-6);
    cosAz = clamp(cosAz, -1, 1);
    let azDeg = Math.acos(cosAz) / rad;
    if (ha > 0) azDeg = 360 - azDeg;

    // Direct incidence cos(theta_i) on panel with tilt & azimuth
    const tiltRad = state.tilt * rad;
    const panelAzRad = state.azimuth * rad;
    const azRad = azDeg * rad;
    const cosInc = altDeg > 0
      ? Math.max(0, Math.sin(altRad) * Math.cos(tiltRad) + Math.cos(altRad) * Math.sin(tiltRad) * Math.cos(azRad - panelAzRad))
      : 0;

    return { altDeg, azDeg, directPct: cosInc * 100 };
  }

  function compassName(az) {
    const dirs = ['Bắc', 'Đông Bắc', 'Đông', 'Đông Nam', 'Nam', 'Tây Nam', 'Tây', 'Tây Bắc'];
    return dirs[Math.round(((az % 360) + 360) % 360 / 45) % 8];
  }

  // Clean vector house illustrations for the 7 Vietnamese roof styles
  function roofThumbSvg(id, big = false) {
    const pv = (x, y, w, h) =>
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5" fill="#1d5fb8" stroke="#89c8ff" stroke-width="${big ? 1.5 : 1}"/>` +
      `<path d="M${x + w / 3} ${y}v${h}M${x + (2 * w) / 3} ${y}v${h}M${x} ${y + h / 2}h${w}" stroke="#7bc0ff" stroke-opacity=".7" stroke-width=".9"/>`;

    if (big) {
      let body = '';
      if (id === 'pho') {
        body = `
          <rect x="64" y="102" width="60" height="78" fill="#5e6567" rx="2"/>
          <rect x="75" y="114" width="14" height="12" fill="#464d50"/><rect x="97" y="114" width="14" height="12" fill="#464d50"/>
          <rect x="236" y="88" width="60" height="92" fill="#5e6567" rx="2"/>
          <rect x="247" y="102" width="14" height="14" fill="#464d50"/><rect x="270" y="102" width="14" height="14" fill="#464d50"/>
          <rect x="247" y="128" width="14" height="14" fill="#464d50"/><rect x="270" y="128" width="14" height="14" fill="#464d50"/>
          <rect x="134" y="96" width="92" height="84" fill="#d7d0be" rx="2"/>
          <polygon points="128,98 148,30 212,30 232,98" fill="#9fb0bd" stroke="#cbd8e2" stroke-width="1.5"/>
          ${Array.from({ length: 11 }, (_, i) => `<line x1="${150 + i * 6}" y1="30" x2="${135 + i * 9}" y2="98" stroke="#7d8f9d" stroke-width="1"/>`).join('')}
          ${pv(152, 36, 56, 26)}
          <rect x="146" y="108" width="28" height="22" fill="#82bce2" rx="2"/><rect x="186" y="108" width="28" height="22" fill="#82bce2" rx="2"/>
          <rect x="166" y="142" width="52" height="38" fill="#7c8791" rx="2"/>
          <path d="M168 150h48M168 158h48M168 166h48M168 174h48" stroke="#606b75" stroke-width="1.5"/>
          <rect x="142" y="148" width="16" height="24" rx="3" fill="#2268d6" stroke="#89c8ff" stroke-width="1.2"/>
          <path d="M151 154l-4 7h3l-1 6 4-7h-3z" fill="#ffd454"/>`;
      } else if (id === 'ngoi' || id === 'nhat') {
        const ridge = id === 'nhat' ? '100,98 145,56 215,56 260,98' : '105,98 128,50 232,50 255,98';
        body = `
          <rect x="114" y="98" width="132" height="82" fill="#dfd5c2" rx="3"/>
          <polygon points="${ridge}" fill="#be4b31" stroke="#e47b60" stroke-width="1.5"/>
          ${pv(140, 62, 80, 28)}
          <rect x="128" y="114" width="28" height="26" fill="#82bce2" rx="2"/>
          <rect x="204" y="114" width="28" height="26" fill="#82bce2" rx="2"/>
          <rect x="168" y="132" width="24" height="48" fill="#70533e" rx="2"/>
          <rect x="124" y="150" width="16" height="22" rx="3" fill="#2268d6" stroke="#89c8ff" stroke-width="1.2"/>
          <path d="M133 155l-3.5 6h2.8l-.8 5.5 3.5-6h-2.8z" fill="#ffd454"/>`;
      } else if (id === 'thai') {
        body = `
          <rect x="112" y="102" width="136" height="78" fill="#dfd7c7" rx="3"/>
          <polygon points="104,104 150,42 222,42 256,104" fill="#b8422b" stroke="#e27a61" stroke-width="1.5"/>
          <polygon points="178,104 214,54 252,104" fill="#d3543a" stroke="#f0977f" stroke-width="1.5"/>
          ${pv(132, 54, 62, 34)}
          <rect x="126" y="118" width="26" height="26" fill="#82bce2" rx="2"/>
          <rect x="204" y="118" width="26" height="26" fill="#82bce2" rx="2"/>
          <rect x="164" y="132" width="26" height="48" fill="#6f533f" rx="2"/>`;
      } else if (id === 'my') {
        body = `
          <rect x="106" y="98" width="148" height="82" fill="#cad4df" rx="3"/>
          <polygon points="98,100 138,52 224,52 262,100" fill="#505c6c" stroke="#9eb1c4" stroke-width="1.5"/>
          ${pv(144, 58, 74, 30)}
          <rect x="120" y="116" width="32" height="24" fill="#82bce2" rx="2"/>
          <rect x="176" y="132" width="62" height="48" fill="#e5ecf2" rx="2"/>
          <path d="M178 144h58M178 156h58M178 168h58" stroke="#9eb0c2" stroke-width="1.5"/>`;
      } else if (id === 'bang') {
        body = `
          <rect x="108" y="84" width="144" height="96" fill="#d7d2c3" rx="3"/>
          <rect x="102" y="76" width="156" height="12" fill="#9fb0bf" rx="2"/>
          <polygon points="124,76 144,44 236,44 222,76" fill="#235fa8" stroke="#89c8ff" stroke-width="1.5"/>
          ${pv(138, 48, 84, 24)}
          <rect x="122" y="102" width="44" height="28" fill="#82bce2" rx="2"/>
          <rect x="194" y="102" width="44" height="28" fill="#82bce2" rx="2"/>
          <rect x="164" y="138" width="34" height="42" fill="#586a7c" rx="2"/>`;
      } else {
        body = `
          <rect x="98" y="96" width="164" height="84" fill="#c6d1dc" rx="3"/>
          <polygon points="92,98 112,56 248,56 268,98" fill="#73879b" stroke="#b6c7d6" stroke-width="1.5"/>
          ${pv(118, 62, 124, 28)}
          <rect x="116" y="122" width="44" height="58" fill="#5e7082" rx="2"/>
          <rect x="178" y="116" width="66" height="26" fill="#82bce2" rx="2"/>`;
      }
      return `<svg viewBox="0 0 360 194" aria-hidden="true">
        <circle cx="294" cy="40" r="22" fill="#f7c43e"/>
        <circle cx="294" cy="40" r="30" fill="#f7c43e" fill-opacity=".18"/>
        ${body}
        <line x1="42" y1="181" x2="318" y2="181" stroke="#8eb3d4" stroke-opacity=".55" stroke-width="2.5" stroke-linecap="round"/>
      </svg>`;
    }

    // Mini thumbnail (58x44)
    if (id === 'ngoi') return `<svg viewBox="0 0 64 46" aria-hidden="true"><rect x="10" y="22" width="44" height="20" fill="#ded4c0"/><polygon points="6,23 14,8 50,8 58,23" fill="#c44d33"/>${pv(16,11,32,9)}<rect x="15" y="27" width="9" height="8" fill="#84bee4"/><rect x="40" y="27" width="9" height="8" fill="#84bee4"/></svg>`;
    if (id === 'thai') return `<svg viewBox="0 0 64 46" aria-hidden="true"><rect x="10" y="23" width="44" height="19" fill="#dfd7c7"/><polygon points="6,24 20,7 44,7 58,24" fill="#b9422b"/><polygon points="34,24 45,10 56,24" fill="#d85b3f"/>${pv(16,10,24,10)}<rect x="15" y="28" width="9" height="8" fill="#84bee4"/></svg>`;
    if (id === 'nhat') return `<svg viewBox="0 0 64 46" aria-hidden="true"><rect x="11" y="23" width="42" height="19" fill="#ded4c0"/><polygon points="5,24 20,12 44,12 59,24" fill="#bf482f"/>${pv(20,14,24,8)}<rect x="28" y="30" width="8" height="12" fill="#70533e"/></svg>`;
    if (id === 'my') return `<svg viewBox="0 0 64 46" aria-hidden="true"><rect x="9" y="22" width="46" height="20" fill="#c7d3de"/><polygon points="5,23 18,9 46,9 59,23" fill="#515e6e"/>${pv(20,12,24,8)}<rect x="33" y="29" width="18" height="13" fill="#e6edf3"/></svg>`;
    if (id === 'pho') return `<svg viewBox="0 0 64 46" aria-hidden="true"><rect x="8" y="22" width="12" height="20" fill="#5b6266"/><rect x="44" y="19" width="12" height="23" fill="#5b6266"/><rect x="21" y="21" width="22" height="21" fill="#d8d1bf"/><polygon points="19,22 25,6 39,6 45,22" fill="#9fb0bd"/>${pv(25,8,14,9)}</svg>`;
    if (id === 'bang') return `<svg viewBox="0 0 64 46" aria-hidden="true"><rect x="10" y="18" width="44" height="24" fill="#d7d1c1"/><rect x="8" y="15" width="48" height="4" fill="#9eb0bf"/>${pv(16,7,32,8)}<rect x="15" y="25" width="14" height="8" fill="#84bee4"/><rect x="35" y="25" width="14" height="8" fill="#84bee4"/></svg>`;
    return `<svg viewBox="0 0 64 46" aria-hidden="true"><rect x="8" y="21" width="48" height="21" fill="#c2ceda"/><polygon points="5,22 13,10 51,10 59,22" fill="#6f8499"/>${pv(14,12,36,8)}</svg>`;
  }

  // Mount Role Switcher + SolaX Consumer App inside main.wrap
  const mainWrap = document.querySelector('main.wrap');
  if (!mainWrap) return;

  const roleWrap = document.createElement('div');
  roleWrap.id = 'sxRoleWrap';
  roleWrap.innerHTML = `
    <div class="sx-role-switch" role="group" aria-label="Chọn chế độ giao diện">
      <button type="button" id="sxRolePro" aria-pressed="false">Thợ</button>
      <button type="button" id="sxRoleUser" aria-pressed="true">Người dùng</button>
    </div>`;

  const app = document.createElement('section');
  app.id = 'sxApp';
  app.setAttribute('aria-label', 'Tư vấn điện mặt trời mái nhà');
  app.innerHTML = `
    <!-- TAB 1: NHU CẦU (Screenshot 1) -->
    <div class="sx-pane" data-pane="need">
      <div class="sx-hero-text">
        <h2 id="sxHeroTitle">Nhà bạn nên lắp 8 tấm pin</h2>
        <p id="sxHeroSub"></p>
      </div>
      <div class="sx-house-stage" id="sxHouseStage"></div>
      <div class="sx-card">
        <div class="sx-card-head">
          <h2>Nhà bạn thế nào?</h2>
          <button type="button" class="sx-pill-btn" id="sxReset">Nhập lại</button>
        </div>
        <span class="sx-label">Mái nhà bạn giống hình nào?</span>
        <div class="sx-roof-grid" id="sxRoofGrid"></div>

        <div class="sx-field-group">
          <div>
            <div class="sx-row-between">
              <span class="sx-label" style="margin:0">Tiền điện mỗi tháng</span>
              <span class="sx-val-big" id="sxBillLabel">2,0 triệu đ</span>
            </div>
            <input type="range" class="sx-range" id="sxBillRange" min="500000" max="10000000" step="100000">
            <div class="sx-chips" id="sxBillPresets">
              <button type="button" class="sx-chip" data-bill="1000000">1 triệu</button>
              <button type="button" class="sx-chip" data-bill="2000000">2 triệu</button>
              <button type="button" class="sx-chip" data-bill="3000000">3 triệu</button>
              <button type="button" class="sx-chip" data-bill="5000000">5 triệu</button>
            </div>
          </div>

          <div class="sx-select-row">
            <div class="sx-select-box">
              <label for="sxCity">Khu vực</label>
              <select id="sxCity"></select>
            </div>
            <div class="sx-select-box">
              <label for="sxBat">Pin lưu trữ</label>
              <select id="sxBat">
                <option value="0">Không lưu trữ (Hòa lưới)</option>
                <option value="5">5 kWh (Cơ bản)</option>
                <option value="10">10 kWh (Phổ biến)</option>
                <option value="16">16 kWh (Dùng cả đêm)</option>
              </select>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- TAB 2: BIỂU ĐỒ -->
    <div class="sx-pane" data-pane="chart" hidden>
      <div class="sx-top-strip">
        <div class="sx-kpi-3">
          <div><b id="sxChKwp"></b><span id="sxChPanels"></span></div>
          <div><b id="sxChYear"></b><span>Sản lượng / năm</span></div>
          <div><b id="sxChSave"></b><span>Tiết kiệm / năm</span></div>
        </div>
        <div class="sx-bar-track"><div class="sx-bar-fill" id="sxChBar"></div></div>
        <div class="sx-bar-cap" id="sxChCap"></div>
      </div>
      <div class="sx-card">
        <div class="sx-card-head">
          <h2>Sản lượng ước tính 12 tháng</h2>
          <button type="button" class="sx-pill-btn" id="sxOpenProEnergy">Chi tiết EVN ↗</button>
        </div>
        <div class="sx-chart" id="sxMonthChart"></div>
        <p class="sx-dome-note" id="sxChartNote"></p>
      </div>
    </div>

    <!-- TAB 3: MÁI -->
    <div class="sx-pane" data-pane="roof" hidden>
      <div class="sx-card">
        <div class="sx-card-head">
          <h2>Thông số mái &amp; hướng lắp</h2>
          <button type="button" class="sx-btn-blue" id="sxOpenProRoof">Mở Mái 3D (Thợ) ↗</button>
        </div>
        <div class="sx-house-stage" id="sxRoofPreview"></div>
        <div class="sx-field-group">
          <div class="sx-select-row">
            <div class="sx-select-box">
              <label for="sxRoofAz">Hướng mái dốc xuống</label>
              <select id="sxRoofAz"></select>
            </div>
            <div class="sx-select-box">
              <label for="sxRoofTilt">Độ nghiêng mái</label>
              <select id="sxRoofTilt">
                <option value="8">8° (Rất thoai thoải)</option>
                <option value="12">12° (Mái tôn chuẩn)</option>
                <option value="14">14° (Nhà phố)</option>
                <option value="20">20° (Mái Nhật)</option>
                <option value="25">25° (Mái ngói)</option>
                <option value="30">30° (Mái Thái)</option>
              </select>
            </div>
          </div>
          <div class="sx-price-list" id="sxRoofSpecs"></div>
        </div>
      </div>
    </div>

    <!-- TAB 4: NẮNG 3D (Exact Screenshot 2!) -->
    <div class="sx-pane" data-pane="sun" hidden>
      <div class="sx-top-strip">
        <div class="sx-kpi-3">
          <div><b id="sxSunKwp"></b><span id="sxSunPanels"></span></div>
          <div><b id="sxSunInv"></b><span>Inverter</span></div>
          <div><b id="sxSunBat"></b><span>Lưu trữ</span></div>
        </div>
        <div class="sx-bar-track"><div class="sx-bar-fill" id="sxSunBar"></div></div>
        <div class="sx-bar-cap" id="sxSunCap"></div>
      </div>

      <div class="sx-card">
        <div class="sx-sun-dome-wrap">
          <canvas id="sxSunCanvas" aria-label="Mô phỏng đường đi Mặt Trời 3D trên mái nhà"></canvas>
        </div>
        <p class="sx-dome-note">Mặt có cửa là mặt tiền. Mũi tên trắng trên tấm pin là chiều mái dốc xuống, cũng là chiều nước mưa chảy.</p>

        <div class="sx-sun-metrics">
          <div><b id="sxAltVal">33,7°</b><span>Độ cao mặt trời</span></div>
          <div><b id="sxAzVal">Đông Nam<br>128°</b><span>Hướng nắng</span></div>
          <div><b id="sxIncVal">63,4%</b><span>Nắng rọi thẳng vào tấm</span></div>
        </div>

        <div class="sx-time-bar">
          <span class="sx-time-label">Giờ Việt Nam <span id="sxTimeVal">08:45</span></span>
          <div class="sx-time-actions">
            <select id="sxSpeed" aria-label="Tốc độ chạy mô phỏng nắng">
              <option value="15">Chậm</option>
              <option value="45" selected>Vừa</option>
              <option value="90">Nhanh</option>
            </select>
            <button type="button" class="sx-btn-blue" id="sxPlayBtn" aria-pressed="false">Chạy</button>
          </div>
        </div>
        <input type="range" class="sx-range" id="sxTimeRange" min="300" max="1140" step="5" value="525" aria-label="Chọn giờ Việt Nam">

        <div class="sx-months" id="sxMonths"></div>

        <div class="sx-field-group">
          <div class="sx-row-between">
            <span class="sx-label" style="margin:0">Xem mái · xoay hướng đón nắng</span>
            <div class="sx-chips" id="sxQuickDir"></div>
          </div>
        </div>
      </div>
    </div>

    <!-- TAB 5: GIÁ -->
    <div class="sx-pane" data-pane="price" hidden>
      <div class="sx-card">
        <div class="sx-card-head">
          <h2>Dự toán chi phí trọn gói</h2>
          <button type="button" class="sx-pill-btn" id="sxSyncPro">Mở hồ sơ PDF ↗</button>
        </div>
        <div class="sx-price-list" id="sxPriceList"></div>
        <div class="sx-price-total">
          <span>Tổng đầu tư tham khảo</span>
          <b id="sxPriceTotal"></b>
        </div>
        <p class="sx-dome-note" id="sxPriceNote"></p>
      </div>
    </div>

    <!-- TAB 6: MẪU -->
    <div class="sx-pane" data-pane="presets" hidden>
      <div class="sx-card">
        <div class="sx-card-head">
          <h2>Cấu hình mẫu phổ biến</h2>
          <button type="button" class="sx-pill-btn" id="sxShareFromPreset">Chia sẻ Cloud ↗</button>
        </div>
        <div class="sx-preset-grid" id="sxPresetGrid"></div>
      </div>
    </div>
  `;

  const stickyBar = document.createElement('div');
  stickyBar.id = 'sxStickyBar';
  stickyBar.innerHTML = `
    <div class="sx-sticky-inner">
      <div><b id="sxStPanels">8 tấm</b><span id="sxStKwp">5 kWp</span></div>
      <div class="sx-sticky-mid"><b id="sxStCost">99 triệu</b><span>Chi phí</span></div>
      <div class="sx-sticky-right"><b id="sxStPayback">4,4 năm</b><span>Hoàn vốn</span></div>
    </div>`;

  const dock = document.createElement('nav');
  dock.id = 'sxDock';
  dock.setAttribute('aria-label', 'Thanh điều hướng ứng dụng');
  dock.innerHTML = `
    <div class="sx-dock-inner">
      <button type="button" data-sx-tab="need" aria-pressed="true">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/></svg>Nhu cầu
      </button>
      <button type="button" data-sx-tab="chart" aria-pressed="false">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V10m6 10V4m6 10v-6m4 12H2"/></svg>Biểu đồ
      </button>
      <button type="button" data-sx-tab="roof" aria-pressed="false">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1Z"/></svg>Mái
      </button>
      <button type="button" data-sx-tab="sun" aria-pressed="false">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M4.9 4.9l2.1 2.1m10 10 2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1"/></svg>Nắng 3D
      </button>
      <button type="button" data-sx-tab="price" aria-pressed="false">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Zm3 5h6m-6 4h6m-6 4h4"/></svg>Giá
      </button>
      <button type="button" data-sx-tab="presets" aria-pressed="false">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z"/></svg>Mẫu
      </button>
    </div>`;

  // Insert Role Switcher right after #sunBack (if present) or at start of main.wrap
  const sunBack = $('sunBack');
  if (sunBack && sunBack.parentElement === mainWrap) {
    sunBack.insertAdjacentElement('afterend', roleWrap);
    roleWrap.insertAdjacentElement('afterend', app);
  } else {
    mainWrap.prepend(app);
    mainWrap.prepend(roleWrap);
  }
  document.body.append(stickyBar, dock);

  // Populate static controls
  const citySel = $('sxCity');
  CITIES.forEach((c, i) => {
    const opt = document.createElement('option');
    opt.value = String(i);
    opt.textContent = `${c.name} (${fmt(c.psh, 1)} h nắng)`;
    citySel.append(opt);
  });

  const roofAzSel = $('sxRoofAz');
  DIRECTIONS.forEach(d => {
    const opt = document.createElement('option');
    opt.value = String(d.az);
    opt.textContent = `${d.label} (${d.az}°)`;
    roofAzSel.append(opt);
  });

  const roofGrid = $('sxRoofGrid');
  ROOFS.forEach(r => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sx-roof-item';
    b.dataset.roof = r.id;
    b.innerHTML = `${roofThumbSvg(r.id, false)}<span>${r.name}</span>`;
    b.onclick = () => {
      state.roof = r.id;
      state.tilt = r.tilt;
      saveState();
      renderAll();
    };
    roofGrid.append(b);
  });

  const monthsBox = $('sxMonths');
  for (let m = 0; m < 12; m++) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.month = String(m);
    b.textContent = 'T' + (m + 1);
    b.onclick = () => {
      state.month = m;
      saveState();
      renderSunTab();
    };
    monthsBox.append(b);
  }

  const quickDir = $('sxQuickDir');
  [
    { az: 180, t: 'Nam' },
    { az: 135, t: 'ĐN' },
    { az: 225, t: 'TN' },
    { az: 90, t: 'Đông' },
    { az: 270, t: 'Tây' }
  ].forEach(d => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sx-chip';
    b.dataset.az = String(d.az);
    b.textContent = d.t;
    b.onclick = () => {
      state.azimuth = d.az;
      saveState();
      renderAll();
    };
    quickDir.append(b);
  });

  const PRESETS = [
    { name: 'Nhà phố tiết kiệm', desc: 'Hóa đơn ~1,2 tr/tháng · Hòa lưới không pin', billVnd: 1200000, batteryKwh: 0, roof: 'pho', tag: '3 kWp' },
    { name: 'Gia đình tiêu chuẩn', desc: 'Hóa đơn ~2 tr/tháng · Hybrid 10 kWh chống cúp điện', billVnd: 2000000, batteryKwh: 10, roof: 'pho', tag: '5 kWp · 10 kWh' },
    { name: 'Biệt thự mái Thái', desc: 'Hóa đơn ~3,5 tr/tháng · Hybrid 16 kWh dùng cả đêm', billVnd: 3500000, batteryKwh: 16, roof: 'thai', tag: '8 kWp · 16 kWh' },
    { name: 'Văn phòng / Kinh doanh nhỏ', desc: 'Hóa đơn ~6 tr/tháng · Tối ưu hoàn vốn ban ngày', billVnd: 6000000, batteryKwh: 5, roof: 'ton', tag: '12 kWp' }
  ];
  const presetGrid = $('sxPresetGrid');
  PRESETS.forEach(p => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sx-preset-card';
    btn.innerHTML = `<div><b>${p.name}</b><small>${p.desc}</small></div><span class="sx-preset-tag">${p.tag}</span>`;
    btn.onclick = () => {
      state.billVnd = p.billVnd;
      state.batteryKwh = p.batteryKwh;
      state.roof = p.roof;
      saveState();
      setConsumerTab('need');
      renderAll();
    };
    presetGrid.append(btn);
  });

  // Sync Consumer specs into the Pro ("Thợ") inputs seamlessly
  function syncToPro() {
    const sys = computeSystem();
    const city = CITIES[state.cityIdx] || CITIES[0];
    if ($('countPV')) $('countPV').value = String(sys.panels);
    if ($('powerPV')) $('powerPV').value = String(state.panelWp);
    if ($('acPV')) $('acPV').value = String(sys.invKw);
    if ($('n')) $('n').value = String(sys.panels);
    if ($('w')) $('w').value = String(state.panelWp);
    if ($('ac')) $('ac').value = String(sys.invKw);
    if ($('sun')) $('sun').value = String(city.psh);
    if ($('inv')) $('inv').value = String(Number((sys.totalCost / 1e6).toFixed(1)));
    if ($('pvform')) $('pvform').dispatchEvent(new Event('input', { bubbles: true }));
    if ($('form')) $('form').dispatchEvent(new Event('input', { bubbles: true }));
  }

  // 3D Sun-Path Compass Dome Renderer (Exact Screenshot 2 Visual!)
  let domeYaw = -0.35;
  let sunPlaying = false;
  let sunRaf = 0;
  let lastTick = 0;

  function drawSunDome() {
    const canvas = $('sxSunCanvas');
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(rect.width * dpr);
    const h = Math.round(rect.height * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const W = rect.width, H = rect.height;
    ctx.clearRect(0, 0, W, H);

    const city = CITIES[state.cityIdx] || CITIES[0];
    const pos = solarPosition(city.lat, city.lon, state.month, state.minute);

    const cx = W * 0.5, cy = H * 0.55;
    const R = Math.min(W * 0.41, H * 0.44);
    const tiltView = 0.58; // Isometric dome squish

    // Project 3D sky point (azimuth deg CW from N, alt deg, radius)
    const rad = Math.PI / 180;
    const proj3D = (azDeg, altDeg, r = R) => {
      const a = (azDeg * rad) + domeYaw;
      const e = altDeg * rad;
      const horiz = r * Math.cos(e);
      const x = cx + horiz * Math.sin(a);
      const y = cy - horiz * Math.cos(a) * tiltView - r * Math.sin(e) * 0.88;
      return [x, y];
    };

    // Compass disk base
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, cy, R, R * tiltView, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(24, 68, 92, 0.55)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(215, 240, 255, 0.72)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Inner compass radial lines + labels (B, ĐB, Đ, ĐN, N, TN, T, TB)
    const marks = [
      [0, 'B'], [45, 'ĐB'], [90, 'Đ'], [135, 'ĐN'],
      [180, 'N'], [225, 'TN'], [270, 'T'], [315, 'TB']
    ];
    ctx.font = '700 13px "Be Vietnam Pro", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const [deg, lbl] of marks) {
      const pEdge = proj3D(deg, 0, R);
      const pLbl = proj3D(deg, 0, R * 1.13);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(pEdge[0], pEdge[1]);
      ctx.strokeStyle = 'rgba(200, 232, 255, 0.22)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#f2f8ff';
      ctx.fillText(lbl, pLbl[0], pLbl[1]);
    }
    ctx.restore();

    // Cast shadow behind tilted house block
    if (pos.altDeg > 1) {
      const shLen = clamp(R * 0.42 / Math.tan(Math.max(12, pos.altDeg) * rad), R * 0.12, R * 0.56);
      const oppAz = (pos.azDeg + 180) * rad + domeYaw;
      const sx = Math.sin(oppAz) * shLen;
      const sy = -Math.cos(oppAz) * shLen * tiltView;
      ctx.save();
      ctx.fillStyle = 'rgba(11, 30, 48, 0.42)';
      ctx.beginPath();
      ctx.moveTo(cx - 26, cy + 12);
      ctx.lineTo(cx + 26, cy + 12);
      ctx.lineTo(cx + 26 + sx, cy + 12 + sy);
      ctx.lineTo(cx - 26 + sx, cy + 12 + sy);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 3D House Block + Tilted Solar Panel Array in Center
    const pAz = state.azimuth * rad + domeYaw;
    const fx = Math.sin(pAz), fy = -Math.cos(pAz); // Down-slope (front) vector
    const rx = Math.cos(pAz), ry = Math.sin(pAz);  // Right roof edge vector
    const bw = R * 0.23, bd = R * 0.26, bh = 18;
    const slopeRise = Math.sin(state.tilt * rad) * 34;

    const ptBox = (u, v, z) => [
      cx + (u * rx + v * fx),
      cy + (u * ry + v * fy) * tiltView - z
    ];

    // Wall base + front wall
    const b1 = ptBox(-bw, bd, 0), b2 = ptBox(bw, bd, 0), b3 = ptBox(bw, -bd, 0), b4 = ptBox(-bw, -bd, 0);
    const t1 = ptBox(-bw, bd, bh), t2 = ptBox(bw, bd, bh), t3 = ptBox(bw, -bd, bh + slopeRise), t4 = ptBox(-bw, -bd, bh + slopeRise);

    const drawPoly = (pts, fill, stroke, lw = 1.2) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
    };

    drawPoly([b1, b2, t2, t1], '#dfd6be', '#8b836f', 1.1);
    drawPoly([b2, b3, t3, t2], '#b5ab94', '#7a7361', 1.1);
    drawPoly([b4, b1, t1, t4], '#c7beaa', '#7a7361', 1.1);

    // Solar panel roof face
    const pGrad = ctx.createLinearGradient(t4[0], t4[1], t2[0], t2[1]);
    pGrad.addColorStop(0, pos.directPct > 45 ? '#2c4669' : '#1e3048');
    pGrad.addColorStop(1, '#18283d');
    drawPoly([t1, t2, t3, t4], pGrad, '#d6e8f8', 1.5);

    // Panel grid lines (4x2 modules)
    ctx.strokeStyle = 'rgba(180, 212, 240, 0.45)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const f = i / 4;
      const a = ptBox(-bw + 2 * bw * f, bd, bh);
      const b = ptBox(-bw + 2 * bw * f, -bd, bh + slopeRise);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }
    for (let j = 1; j < 3; j++) {
      const f = j / 3;
      const a = ptBox(-bw, bd - 2 * bd * f, bh + slopeRise * f);
      const b = ptBox(bw, bd - 2 * bd * f, bh + slopeRise * f);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }

    // Crisp white slope arrow on roof (showing down-slope / rain direction!)
    const aStart = ptBox(0, -bd * 0.42, bh + slopeRise * 0.72 + 2);
    const aEnd = ptBox(0, bd * 0.55, bh + slopeRise * 0.22 + 2);
    ctx.save();
    ctx.strokeStyle = '#ffffff';
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(aStart[0], aStart[1]); ctx.lineTo(aEnd[0], aEnd[1]); ctx.stroke();
    const ang = Math.atan2(aEnd[1] - aStart[1], aEnd[0] - aStart[0]);
    ctx.beginPath();
    ctx.moveTo(aEnd[0], aEnd[1]);
    ctx.lineTo(aEnd[0] - 9 * Math.cos(ang - 0.5), aEnd[1] - 9 * Math.sin(ang - 0.5));
    ctx.lineTo(aEnd[0] - 9 * Math.cos(ang + 0.5), aEnd[1] - 9 * Math.sin(ang + 0.5));
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // "Trước nhà" label in front of house
    const frontLbl = ptBox(0, bd * 2.15, 6);
    ctx.font = '600 13px "Be Vietnam Pro", system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText('Trước nhà', frontLbl[0], frontLbl[1]);

    // Daily Golden Solar Path Arc (05:30 -> 18:30)
    ctx.save();
    ctx.beginPath();
    let started = false;
    for (let m = 310; m <= 1130; m += 10) {
      const sp = solarPosition(city.lat, city.lon, state.month, m);
      if (sp.altDeg < 0) continue;
      const [x, y] = proj3D(sp.azDeg, sp.altDeg, R);
      if (!started) { ctx.moveTo(x, y); started = true; }
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = '#ffd147';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.restore();

    // Current Sun Orb + Rays onto Roof
    if (pos.altDeg > 0) {
      const [sx, sy] = proj3D(pos.azDeg, pos.altDeg, R);
      const roofMid = ptBox(0, 0, bh + slopeRise * 0.5);

      // Sunlight beam rays
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 224, 118, 0.72)';
      ctx.lineWidth = 1.4;
      for (const off of [-10, 0, 10]) {
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(roofMid[0] + off, roofMid[1] + off * 0.4);
        ctx.stroke();
      }

      // Sun glow
      const glow = ctx.createRadialGradient(sx, sy, 3, sx, sy, 30);
      glow.addColorStop(0, 'rgba(255, 245, 195, 1)');
      glow.addColorStop(0.35, 'rgba(255, 206, 68, 0.72)');
      glow.addColorStop(1, 'rgba(255, 190, 40, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sx, sy, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function renderSunTab() {
    const sys = computeSystem();
    const city = sys.city;
    const pos = solarPosition(city.lat, city.lon, state.month, state.minute);

    $('sxSunKwp').textContent = fmt(sys.kwp, 1) + ' kWp';
    $('sxSunPanels').textContent = sys.panels + ' tấm';
    $('sxSunInv').textContent = fmt(sys.invKw, 0) + ' kW';
    $('sxSunBat').textContent = state.batteryKwh > 0 ? state.batteryKwh + ' kWh' : 'Không pin';
    $('sxSunBar').style.width = sys.coveragePct.toFixed(1) + '%';
    $('sxSunCap').textContent = `Đáp ứng ${fmt(sys.coveragePct, 1)}% nhu cầu cả năm · lưới ${fmt(sys.gridPct, 1)}%`;

    $('sxAltVal').textContent = pos.altDeg > 0 ? fmt(pos.altDeg, 1) + '°' : 'Ban đêm';
    $('sxAzVal').innerHTML = `${compassName(pos.azDeg)}<br>${fmt(pos.azDeg, 0)}°`;
    $('sxIncVal').textContent = fmt(pos.directPct, 1) + '%';

    const hh = String(Math.floor(state.minute / 60)).padStart(2, '0');
    const mm = String(state.minute % 60).padStart(2, '0');
    $('sxTimeVal').textContent = `${hh}:${mm}`;
    $('sxTimeRange').value = String(state.minute);
    $('sxSpeed').value = String(state.speed);

    for (const b of monthsBox.querySelectorAll('button')) {
      b.setAttribute('aria-pressed', String(Number(b.dataset.month) === state.month));
    }
    for (const b of quickDir.querySelectorAll('button')) {
      b.setAttribute('aria-pressed', String(Number(b.dataset.az) === state.azimuth));
    }
    drawSunDome();
  }

  function renderAll() {
    const sys = computeSystem();
    const billMil = sys.saveMonthVnd >= 0 ? state.billVnd / 1e6 : 0;
    const remText = sys.newBillVnd < 1e6
      ? `${fmt(Math.round(sys.newBillVnd / 1000), 0)} nghìn`
      : `${fmt(sys.newBillVnd / 1e6, 2)} triệu`;

    // Tab 1: Nhu cầu
    $('sxHeroTitle').textContent = `Nhà bạn nên lắp ${sys.panels} tấm pin`;
    $('sxHeroSub').textContent =
      `Lo được khoảng ${fmt(sys.coveragePct, 0)}% lượng điện đang dùng. Tiền điện từ ${fmt(billMil, billMil % 1 ? 1 : 0)} triệu còn khoảng ${remText} mỗi tháng. ${sys.city.name} trung bình ${fmt(sys.city.psh, 1)} giờ nắng đỉnh mỗi ngày.`;

    $('sxHouseStage').innerHTML = roofThumbSvg(state.roof, true);
    $('sxRoofPreview').innerHTML = roofThumbSvg(state.roof, true);
    $('sxBillRange').value = String(state.billVnd);
    $('sxBillLabel').textContent = `${fmt(state.billVnd / 1e6, 1)} triệu đ (~${fmt(sys.monthlyKwh, 0)} kWh)`;
    $('sxCity').value = String(state.cityIdx);
    $('sxBat').value = String(state.batteryKwh);
    $('sxRoofAz').value = String(state.azimuth);
    $('sxRoofTilt').value = String(state.tilt);

    for (const b of roofGrid.querySelectorAll('button')) {
      b.setAttribute('aria-pressed', String(b.dataset.roof === state.roof));
    }
    for (const b of $('sxBillPresets').querySelectorAll('button')) {
      b.setAttribute('aria-pressed', String(Number(b.dataset.bill) === state.billVnd));
    }

    // Sticky Summary Bar
    $('sxStPanels').textContent = `${sys.panels} tấm`;
    $('sxStKwp').textContent = `${fmt(sys.kwp, 1)} kWp`;
    $('sxStCost').textContent = `${fmt(sys.totalCost / 1e6, 0)} triệu`;
    $('sxStPayback').textContent = `${fmt(sys.paybackYears, 1)} năm`;

    // Tab 2: Biểu đồ
    $('sxChKwp').textContent = `${fmt(sys.kwp, 1)} kWp`;
    $('sxChPanels').textContent = `${sys.panels} tấm · ${state.panelWp} Wp`;
    $('sxChYear').textContent = `${fmt(sys.annualGen, 0)} kWh`;
    $('sxChSave').textContent = `${fmt(sys.saveYearVnd / 1e6, 1)} tr`;
    $('sxChBar').style.width = sys.coveragePct.toFixed(1) + '%';
    $('sxChCap').textContent = `Đáp ứng ${fmt(sys.coveragePct, 1)}% nhu cầu cả năm · lưới ${fmt(sys.gridPct, 1)}%`;

    const monthVals = MONTH_DAYS.map((d, i) => sys.kwp * sys.city.psh * MONTH_WEIGHT[i] * d * 0.8);
    const peakM = Math.max(...monthVals, 1);
    const chartBox = $('sxMonthChart');
    chartBox.replaceChildren();
    monthVals.forEach((v, i) => {
      const col = document.createElement('div');
      col.className = 'sx-chart-col' + (v === peakM ? ' peak' : '');
      col.title = `Tháng ${i + 1}: ${fmt(v, 0)} kWh`;
      const bar = document.createElement('i');
      bar.style.height = Math.max(8, (v / peakM) * 100) + '%';
      const lbl = document.createElement('span');
      lbl.textContent = 'T' + (i + 1);
      col.append(bar, lbl);
      chartBox.append(col);
    });
    $('sxChartNote').textContent =
      `Trung bình ${fmt(sys.monthlyGen, 0)} kWh/tháng tại ${sys.city.name} (PR 80%). Tính theo biểu giá sinh hoạt EVN 5 bậc (gồm VAT 8%).`;

    // Tab 3: Mái specs
    const roofObj = ROOFS.find(r => r.id === state.roof) || ROOFS[0];
    const areaM2 = sys.panels * 2.58;
    $('sxRoofSpecs').innerHTML = `
      <div class="sx-price-row"><span>Kiểu mái đang chọn</span><b>${roofObj.name}</b></div>
      <div class="sx-price-row"><span>Số tấm &amp; diện tích tối thiểu</span><b>${sys.panels} tấm · ~${fmt(areaM2, 1)} m²</b></div>
      <div class="sx-price-row"><span>Hướng &amp; độ nghiêng</span><b>${compassName(state.azimuth)} (${state.azimuth}°) · ${state.tilt}°</b></div>`;

    // Tab 5: Giá
    const rows = [
      [`Tấm pin mặt trời (${sys.panels} × ${state.panelWp} Wp)`, sys.costPanels],
      [`Inverter ${state.batteryKwh > 0 ? 'Hybrid' : 'Hòa lưới'} ${sys.invKw} kW`, sys.costInv],
      ...(state.batteryKwh > 0 ? [[`Pin lưu trữ Lithium ${state.batteryKwh} kWh`, sys.costBat]] : []),
      ['Khung nhôm, tủ điện, cáp DC/AC & thi công', sys.costInstall]
    ];
    $('sxPriceList').innerHTML = rows
      .map(([k, v]) => `<div class="sx-price-row"><span>${k}</span><b>${fmt(v, 0)} đ</b></div>`)
      .join('');
    $('sxPriceTotal').textContent = `${fmt(sys.totalCost / 1e6, 1)} triệu đ`;
    $('sxPriceNote').textContent =
      `Tiết kiệm khoảng ${fmt(sys.saveMonthVnd / 1e6, 2)} triệu đ/tháng (${fmt(sys.saveYearVnd / 1e6, 1)} triệu đ/năm) · Hoàn vốn dự kiến ${fmt(sys.paybackYears, 1)} năm.`;

    renderSunTab();
  }

  // Sun playback animation loop
  function stopSunPlay() {
    sunPlaying = false;
    if (sunRaf) { cancelAnimationFrame(sunRaf); sunRaf = 0; }
    const btn = $('sxPlayBtn');
    if (btn) { btn.setAttribute('aria-pressed', 'false'); btn.textContent = 'Chạy'; }
  }

  function sunTick(ts) {
    if (!sunPlaying) return;
    if (!lastTick) lastTick = ts;
    const dt = Math.min(0.08, (ts - lastTick) / 1000);
    lastTick = ts;
    state.minute += dt * state.speed;
    if (state.minute > 1140) state.minute = 330;
    state.minute = Math.round(state.minute);
    renderSunTab();
    sunRaf = requestAnimationFrame(sunTick);
  }

  $('sxPlayBtn').onclick = () => {
    if (sunPlaying) { stopSunPlay(); return; }
    sunPlaying = true;
    lastTick = 0;
    $('sxPlayBtn').setAttribute('aria-pressed', 'true');
    $('sxPlayBtn').textContent = 'Dừng';
    sunRaf = requestAnimationFrame(sunTick);
  };

  // Drag compass horizontally to rotate 3D dome view
  const sunCanvas = $('sxSunCanvas');
  let dragging = false, dragX = 0;
  sunCanvas.onpointerdown = e => { dragging = true; dragX = e.clientX; sunCanvas.setPointerCapture(e.pointerId); };
  sunCanvas.onpointermove = e => {
    if (!dragging) return;
    domeYaw += (e.clientX - dragX) * 0.012;
    dragX = e.clientX;
    drawSunDome();
  };
  sunCanvas.onpointerup = sunCanvas.onpointercancel = () => { dragging = false; };

  // Consumer tab switching
  function setConsumerTab(tabName) {
    state.tab = tabName;
    saveState();
    if (tabName !== 'sun') stopSunPlay();
    for (const p of app.querySelectorAll('.sx-pane')) {
      p.hidden = p.dataset.pane !== tabName;
    }
    for (const b of dock.querySelectorAll('[data-sx-tab]')) {
      b.setAttribute('aria-pressed', String(b.dataset.sxTab === tabName));
    }
    // Show sticky bottom summary bar on "Nhu cầu" (matching Screenshot 1)
    stickyBar.hidden = tabName !== 'need';
    if (tabName === 'sun') requestAnimationFrame(renderSunTab);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  for (const b of dock.querySelectorAll('[data-sx-tab]')) {
    b.onclick = () => setConsumerTab(b.dataset.sxTab);
  }

  // Role Switching: Thợ (Pro) <-> Người dùng (SolaX Consumer)
  function setRole(role, proTabId = null) {
    const isUser = role === 'user';
    document.body.classList.toggle('sx-user-mode', isUser);
    document.body.classList.toggle('sx-pro-mode', !isUser);
    $('sxRoleUser').setAttribute('aria-pressed', String(isUser));
    $('sxRolePro').setAttribute('aria-pressed', String(!isUser));
    try { localStorage.setItem(MODE_KEY, role); } catch {}
    if (isUser) {
      setConsumerTab(state.tab || 'need');
      renderAll();
    } else {
      stopSunPlay();
      syncToPro();
      if (proTabId && $(proTabId)) $(proTabId).click();
    }
  }

  $('sxRoleUser').onclick = () => setRole('user');
  $('sxRolePro').onclick = () => setRole('pro');

  // Event bindings for Consumer controls
  $('sxBillRange').oninput = e => { state.billVnd = Number(e.target.value); saveState(); renderAll(); };
  for (const b of $('sxBillPresets').querySelectorAll('button')) {
    b.onclick = () => { state.billVnd = Number(b.dataset.bill); saveState(); renderAll(); };
  }
  $('sxCity').onchange = e => { state.cityIdx = Number(e.target.value); saveState(); renderAll(); };
  $('sxBat').onchange = e => { state.batteryKwh = Number(e.target.value); saveState(); renderAll(); };
  $('sxRoofAz').onchange = e => { state.azimuth = Number(e.target.value); saveState(); renderAll(); };
  $('sxRoofTilt').onchange = e => { state.tilt = Number(e.target.value); saveState(); renderAll(); };
  $('sxTimeRange').oninput = e => { stopSunPlay(); state.minute = Number(e.target.value); saveState(); renderSunTab(); };
  $('sxSpeed').onchange = e => { state.speed = Number(e.target.value); saveState(); };
  let prevResetState = null;
  $('sxReset').onclick = () => {
    const btn = $('sxReset');
    if (prevResetState) {
      Object.assign(state, prevResetState);
      prevResetState = null;
      btn.textContent = 'Nhập lại';
    } else {
      prevResetState = { ...state };
      Object.assign(state, DEFAULTS);
      btn.textContent = 'Hoàn tác';
      setTimeout(() => {
        if (prevResetState) {
          prevResetState = null;
          btn.textContent = 'Nhập lại';
        }
      }, 6000);
    }
    saveState();
    renderAll();
  };

  // Bridges from Consumer tabs straight into Pro Engineering tabs
  $('sxOpenProEnergy').onclick = () => setRole('pro', 'energyTab');
  $('sxOpenProRoof').onclick = () => setRole('pro', 'roofTab');
  $('sxSyncPro').onclick = () => setRole('pro', 'projectTab');
  $('sxShareFromPreset').onclick = () => { syncToPro(); $('cloudShare')?.click(); };

  // Sync Consumer selections before saving or sharing from top header
  for (const id of ['pSave', 'cloudShare']) {
    $(id)?.addEventListener('click', () => {
      if (document.body.classList.contains('sx-user-mode')) syncToPro();
    }, true);
  }
  $('pdf')?.addEventListener('click', () => {
    if (document.body.classList.contains('sx-user-mode')) {
      setRole('pro', 'projectTab');
    }
  }, true);

  // Respect 3D House quick-navigation buttons without touching home.js
  const sunHome = $('sunHome');
  if (sunHome) {
    sunHome.addEventListener('click', e => {
      const btn = e.target.closest('button');
      if (!btn) return;
      if (btn.id === 'sunGo') setRole('pro', 'projectTab');
      else if (btn.dataset.tab) setRole('pro', btn.dataset.tab);
    }, true);
  }

  window.addEventListener('resize', () => {
    if (document.body.classList.contains('sx-user-mode') && state.tab === 'sun') drawSunDome();
  });

  // Initial mode: default to "Người dùng" (SolaX App UI) unless deep-linking into Pro
  const params = new URLSearchParams(location.search);
  const deepLink = params.has('kwp') || params.has('project');
  let initialRole = 'user';
  try {
    const saved = localStorage.getItem(MODE_KEY);
    if (saved === 'pro' || saved === 'user') initialRole = saved;
  } catch {}
  if (deepLink) initialRole = 'pro';

  setRole(initialRole);
})();
