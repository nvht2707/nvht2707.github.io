// Tài Solar Engineering Pro · Theme Manager & Cloud Project Sync
// Integrates cleanly with backend /api/solar/projects (with offline deep-link fallback).
(() => {
  'use strict';

  const THEME_KEY = 'tai-theme-v4';
  const LEGACY_THEME_KEY = 'tai-solar-theme';
  const TOKEN_KEY = 'tai-solar-cloud-tokens';
  const $ = id => document.getElementById(id);

  // 1. Theme Toggle (Light Blueprint / Dark Telemetry, synced with TAI.WORLD)
  const themeBtn = $('themeToggle');
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  function applyTheme(mode) {
    const dark = mode === 'dark';
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    if (themeMeta) themeMeta.content = dark ? '#070d18' : '#f1f5fa';
    if (themeBtn) {
      themeBtn.setAttribute('aria-pressed', String(dark));
      themeBtn.title = dark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối';
      themeBtn.setAttribute('aria-label', themeBtn.title);
    }
  }

  let savedTheme = null;
  try { savedTheme = localStorage.getItem(THEME_KEY) || localStorage.getItem(LEGACY_THEME_KEY); } catch {}
  if (savedTheme === 'dark' || savedTheme === 'light') applyTheme(savedTheme);
  else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) applyTheme('dark');
  else applyTheme('light');

  themeBtn?.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    try { localStorage.setItem(THEME_KEY, next); } catch {}
  });

  // 2. Backend API Resolution
  const apiMeta = document.querySelector('meta[name="tai-api-base"]');
  const configuredBase = (apiMeta?.content || '').trim().replace(/\/+$/, '');
  const isLocal = location.hostname === '127.0.0.1' || location.hostname === 'localhost';
  const apiBase = configuredBase || (isLocal ? '' : null);

  function loadTokens() {
    try { return JSON.parse(localStorage.getItem(TOKEN_KEY) || '{}') || {}; } catch { return {}; }
  }
  function saveToken(id, token) {
    try {
      const map = loadTokens();
      map[id] = token;
      localStorage.setItem(TOKEN_KEY, JSON.stringify(map));
    } catch {}
  }

  function collectSnapshot() {
    const count = Math.max(1, Number($('countPV')?.value || $('n')?.value || 8));
    const wp = Math.max(100, Number($('powerPV')?.value || $('w')?.value || 620));
    const kwp = Number(((count * wp) / 1000).toFixed(3));
    const psh = Math.min(10, Math.max(1, Number($('sun')?.value || 4.33)));
    const pr = Math.min(100, Math.max(30, Number($('pr')?.value || 80)));
    const ac = Math.max(0.5, Number($('acPV')?.value || $('ac')?.value || 6));
    const title = ($('m10_title')?.value || $('pTitle')?.textContent || `Hệ PV ${kwp} kWp`).trim().slice(0, 120);
    const city = ($('m10_place')?.value || $('sPlace')?.value || 'TP.HCM').trim().slice(0, 80);

    return {
      title, kwp, psh, pr, city,
      payload: {
        count, wp, ac,
        own: Number($('own')?.value || 70),
        rate: Number($('rate')?.value || 3000),
        inv: Number($('inv')?.value || 85)
      }
    };
  }

  function applySnapshot(project) {
    const p = project.payload || {};
    const panels = Number.isFinite(p.count) ? p.count : Math.max(1, Math.round((project.kwp * 1000) / 550));
    const wp = Number.isFinite(p.wp) ? p.wp : Math.max(100, Math.round((project.kwp * 1000) / panels));
    if ($('n')) $('n').value = panels;
    if ($('w')) $('w').value = wp;
    if ($('countPV')) $('countPV').value = panels;
    if ($('powerPV')) $('powerPV').value = wp;
    if ($('ac') && Number.isFinite(p.ac)) $('ac').value = p.ac;
    if ($('acPV') && Number.isFinite(p.ac)) $('acPV').value = p.ac;
    if ($('sun') && Number.isFinite(project.psh)) {
      $('sun').value = project.psh;
      $('handSolar')?.click();
    }
    if ($('pr') && Number.isFinite(project.pr)) $('pr').value = project.pr;
    if ($('own') && Number.isFinite(p.own)) $('own').value = p.own;
    if ($('rate') && Number.isFinite(p.rate)) $('rate').value = p.rate;
    if ($('inv') && Number.isFinite(p.inv)) $('inv').value = p.inv;

    // Exit 3D showcase into Energy & Cost tab
    document.body.classList.remove('sunOpen');
    const home = $('sunHome');
    if (home) home.hidden = true;
    $('energyTab')?.click();
    $('form')?.dispatchEvent(new Event('input', { bubbles: true }));
    $('pvform')?.dispatchEvent(new Event('input', { bubbles: true }));

    const notice = $('notice');
    if (notice) notice.textContent = `Đã nạp bản lưu Cloud: ${project.title} (${project.kwp} kWp · ${project.city || 'VN'})`;
  }

  // 3. Auto-load shared project (?project=pv-xxxxxxxx)
  const shareId = new URLSearchParams(location.search).get('project');
  if (shareId && /^[a-z0-9-]{4,32}$/.test(shareId)) {
    const showCloudWarn = msg => {
      const notice = $('notice');
      if (notice) notice.textContent = msg;
    };
    if (apiBase === null) {
      showCloudWarn('Liên kết bản lưu Cloud cần máy chủ API để tải — đang dùng cấu hình mặc định.');
    } else {
      fetch(`${apiBase}/api/solar/projects/${encodeURIComponent(shareId)}`)
        .then(r => {
          if (!r.ok) throw new Error('not_found');
          return r.json();
        })
        .then(res => {
          if (res?.ok && res.project) applySnapshot(res.project);
          else showCloudWarn('Không tìm thấy bản lưu Cloud (liên kết có thể đã hết hạn hoặc bị thu hồi).');
        })
        .catch(() => {
          showCloudWarn('Không tải được bản lưu Cloud (liên kết có thể đã hết hạn hoặc mất kết nối).');
        });
    }
  }

  // 4. Cloud Share Dialog UI
  const shareBtn = $('cloudShare');
  if (!shareBtn) return;

  function openShareDialog({ url, status, isWarn = false, projectId = null, deleteToken = null }) {
    let dlg = $('cloudDialog');
    if (dlg) dlg.remove();
    dlg = document.createElement('dialog');
    dlg.id = 'cloudDialog';
    dlg.setAttribute('aria-labelledby', 'cdTitle');

    const head = document.createElement('div');
    head.className = 'cd-head';
    const title = document.createElement('span');
    title.id = 'cdTitle';
    title.textContent = 'Chia sẻ cấu hình Solar';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'cd-close';
    closeBtn.setAttribute('aria-label', 'Đóng');
    closeBtn.textContent = '×';
    closeBtn.onclick = () => dlg.close();
    head.append(title, closeBtn);

    const body = document.createElement('div');
    body.className = 'cd-body';

    const st = document.createElement('div');
    st.className = 'cd-status' + (isWarn ? ' warn' : '');
    st.textContent = status;

    const urlInput = document.createElement('input');
    urlInput.type = 'text';
    urlInput.readOnly = true;
    urlInput.className = 'cd-url';
    urlInput.value = url;
    urlInput.onclick = () => urlInput.select();

    const actions = document.createElement('div');
    actions.className = 'cd-actions';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'primary';
    copyBtn.textContent = 'Sao chép liên kết';
    copyBtn.onclick = async () => {
      try {
        await navigator.clipboard.writeText(url);
        st.className = 'cd-status';
        st.textContent = 'Đã sao chép liên kết vào bộ nhớ tạm.';
      } catch {
        urlInput.select();
        st.textContent = 'Hãy nhấn Ctrl+C để sao chép liên kết trên.';
      }
    };
    actions.append(copyBtn);

    if (projectId && deleteToken && apiBase !== null) {
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.textContent = 'Thu hồi liên kết';
      delBtn.onclick = async () => {
        delBtn.disabled = true;
        try {
          const r = await fetch(`${apiBase}/api/solar/projects/${encodeURIComponent(projectId)}`, {
            method: 'DELETE',
            headers: { 'X-Delete-Token': deleteToken }
          });
          if (r.ok) {
            st.className = 'cd-status warn';
            st.textContent = `Đã thu hồi bản lưu ${projectId}. Liên kết này không còn truy cập được.`;
            copyBtn.disabled = true;
          } else {
            st.className = 'cd-status warn';
            st.textContent = 'Không thể thu hồi bản lưu.';
            delBtn.disabled = false;
          }
        } catch {
          st.className = 'cd-status warn';
          st.textContent = 'Mất kết nối máy chủ khi thu hồi.';
          delBtn.disabled = false;
        }
      };
      actions.append(delBtn);
    }

    const meta = document.createElement('p');
    meta.className = 'cd-meta';
    meta.textContent = projectId
      ? `Mã bản lưu: ${projectId} · Tự động hết hạn sau 180 ngày. Bạn có thể thu hồi bất kỳ lúc nào.`
      : 'Chế độ tĩnh (không kết nối Backend): liên kết mang trực tiếp thông số kWp, PSH và PR.';

    body.append(st, urlInput, actions, meta);
    dlg.append(head, body);
    dlg.onclose = () => dlg.remove();
    document.body.append(dlg);
    if (typeof dlg.showModal === 'function') dlg.showModal();
  }

  shareBtn.addEventListener('click', async () => {
    const snap = collectSnapshot();
    const basePage = location.origin + location.pathname;
    const fallbackUrl = `${basePage}?kwp=${encodeURIComponent(snap.kwp)}&psh=${encodeURIComponent(snap.psh)}&pr=${encodeURIComponent(snap.pr)}`;

    if (apiBase === null) {
      openShareDialog({
        url: fallbackUrl,
        status: 'Đã tạo liên kết nhanh chứa thông số cấu hình hiện tại.',
        isWarn: false
      });
      return;
    }

    shareBtn.disabled = true;
    try {
      const idemKey = `solar-${snap.kwp}-${snap.psh}-${snap.pr}-${snap.title.slice(0, 24)}`.replace(/[^a-zA-Z0-9-_]/g, '');
      const res = await fetch(`${apiBase}/api/solar/projects`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idemKey.slice(0, 64)
        },
        body: JSON.stringify(snap)
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) throw new Error(data?.error?.message || 'save_failed');

      const id = data.project.id;
      const token = data.deleteToken || loadTokens()[id] || null;
      if (data.deleteToken) saveToken(id, data.deleteToken);
      const cloudUrl = `${basePage}?project=${encodeURIComponent(id)}`;

      openShareDialog({
        url: cloudUrl,
        status: data.deduplicated ? 'Cấu hình này đã có sẵn trên Cloud.' : 'Đã lưu bản thiết kế lên Cloud thành công.',
        projectId: id,
        deleteToken: token
      });
    } catch {
      openShareDialog({
        url: fallbackUrl,
        status: 'Backend tạm chưa phản hồi — đã chuyển sang liên kết tham số trực tiếp.',
        isWarn: true
      });
    } finally {
      shareBtn.disabled = false;
    }
  });
})();
