'use strict';

(() => {
  const root = document.documentElement;
  const $ = id => document.getElementById(id);
  const all = selector => [...document.querySelectorAll(selector)];
  const read = key => { try { return localStorage.getItem('tai-' + key); } catch { return null; } };
  const save = (key, value) => { try { localStorage.setItem('tai-' + key, value); } catch {} };
  const tr = (vi, en) => root.lang === 'vi' ? vi : en;
  const number = (n, digits = 2) => n.toLocaleString(tr('vi-VN', 'en-US'), { maximumFractionDigits: digits });

  const metaDesc = document.querySelector('meta[name="description"]');
  const titleVI = document.title;
  const titleEN = 'Nguyễn Văn Hữu Tài · Renewable Energy Student, Solar PV · TAI.WORLD';
  const descVI = metaDesc ? metaDesc.content : '';
  const descEN = 'Portfolio of Nguyễn Văn Hữu Tài, Renewable Energy student at HCMUTE: Tài Solar Engineering Pro 3D rooftop design app and Telegram automation bots. Open to renewable energy internships.';

  const translations = all('[data-en]').map(el => [el, el.textContent, el.dataset.en]);
  const labels = all('[data-label]').map(el => [el, el.ariaLabel || el.getAttribute('aria-label'), el.dataset.label]);
  const alts = all('[data-alt-en]').map(el => [el, el.getAttribute('alt') || '', el.dataset.altEn]);
  const placeholders = all('[data-ph-en]').map(el => [el, el.getAttribute('placeholder') || '', el.dataset.phEn]);

  const menu = $('menu');
  const nav = $('nav');
  const mobile = matchMedia('(max-width: 860px)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const pages = all('nav a[href^="#"]').map(link => ({ link, section: $(link.hash.slice(1)) }));
  const fx = $('fx-toggle');
  const expenses = [];
  let toastTimer;

  // Live 24h Solar PV Mini-Simulator inside #about
  const pvHour = $('pv-hour');
  const pvPlay = $('pv-play');
  const pvPlayLabel = pvPlay?.querySelector('span');
  const pvPresetBtns = all('.pv-presets button[data-kwp]');
  let pvKwp = 4.96;
  let pvTimer = 0;

  function pvCurveY(hour) {
    const t = Math.max(0, Math.min(1, (hour - 6) / 12));
    return Math.pow(Math.sin(Math.PI * t), 1.25);
  }

  function renderPvWidget() {
    if (!pvHour) return;
    const h = pvHour.valueAsNumber;
    const pr = 0.8;
    const psh = 4.333;
    const factor = pvCurveY(h);
    const nowKw = pvKwp * pr * factor;
    const dailyKwh = pvKwp * psh * pr;
    const monthlySavings = (dailyKwh * 30 * 0.7 * 3100) / 1e6;
    const co2Tons = (dailyKwh * 365 * 0.6766) / 1000;

    const hh = Math.floor(h);
    const mm = Math.round((h - hh) * 60);
    if ($('pv-now')) $('pv-now').value = number(nowKw, 2);
    if ($('pv-clock')) $('pv-clock').textContent = String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
    if ($('pv-day')) $('pv-day').textContent = number(dailyKwh, 1) + ' kWh';
    if ($('pv-save')) $('pv-save').textContent = '~' + number(monthlySavings, 2) + tr(' tr ₫', 'M ₫');
    if ($('pv-co2')) $('pv-co2').textContent = number(co2Tons, 2) + tr(' tấn', ' t');

    // Update SVG power curve & active sun marker
    const pts = [];
    for (let i = 0; i <= 48; i++) {
      const hr = 6 + (12 * i) / 48;
      const x = (320 * i) / 48;
      const y = 94 - pvCurveY(hr) * 76;
      pts.push(x.toFixed(1) + ',' + y.toFixed(1));
    }
    const lineD = 'M' + pts.join(' L');
    if ($('pv-line')) $('pv-line').setAttribute('d', lineD);
    if ($('pv-area')) $('pv-area').setAttribute('d', lineD + ' L320,96 L0,96 Z');

    const cx = (((h - 6) / 12) * 320).toFixed(1);
    const cy = (94 - factor * 76).toFixed(1);
    if ($('pv-guide')) {
      $('pv-guide').setAttribute('x1', cx);
      $('pv-guide').setAttribute('x2', cx);
    }
    if ($('pv-dot')) {
      $('pv-dot').setAttribute('cx', cx);
      $('pv-dot').setAttribute('cy', cy);
    }
    if ($('pv-glow')) {
      $('pv-glow').setAttribute('cx', cx);
      $('pv-glow').setAttribute('cy', cy);
    }
    if ($('pv-open')) {
      $('pv-open').href = 'solar/?kwp=' + encodeURIComponent(String(pvKwp)) + '&psh=4.33&pr=80';
    }
  }

  function stopPvPlay() {
    if (!pvTimer) return;
    clearInterval(pvTimer);
    pvTimer = 0;
    if (pvPlay) {
      pvPlay.setAttribute('aria-pressed', 'false');
      if (pvPlayLabel) pvPlayLabel.textContent = tr('Chạy', 'Play');
    }
  }

  function syncTools() {
    const light = root.dataset.theme === 'light';
    const motion = root.dataset.fx !== 'off' && !reduced.matches;
    const themeLabel = light
      ? tr('Bật giao diện tối', 'Switch to dark mode')
      : tr('Bật giao diện sáng', 'Switch to light mode');
    const fxLabel = motion ? tr('Tắt hiệu ứng', 'Pause effects') : tr('Bật hiệu ứng', 'Enable effects');
    $('theme').setAttribute('aria-label', themeLabel);
    $('theme').title = themeLabel;
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.content = light ? '#f1f5fa' : '#05080f';
    if (fx) {
      fx.setAttribute('aria-pressed', String(motion));
      fx.setAttribute('aria-label', fxLabel);
      fx.title = fxLabel;
      const fxSpan = fx.querySelector('span');
      if (fxSpan) fxSpan.textContent = motion ? 'FX: ON' : 'FX: OFF';
    }
    $('lang').querySelector('span').textContent = root.lang.toUpperCase();
    $('lang').setAttribute('aria-label', tr('Switch to English', 'Đổi sang tiếng Việt'));
    $('lang').title = $('lang').getAttribute('aria-label');
  }

  function syncInquiryModeCopy() {
    const note = $('form-mode-note');
    const copyDraftBtn = $('copy-draft');
    const submitSpan = inquirySubmit?.querySelector('span');
    if (apiBase === null) {
      if (note) note.hidden = false;
      if (copyDraftBtn) copyDraftBtn.hidden = false;
      if (submitSpan) submitSpan.textContent = tr('Soạn trong Email', 'Draft in email app');
    } else {
      if (note) note.hidden = true;
      if (copyDraftBtn) copyDraftBtn.hidden = true;
      if (submitSpan) submitSpan.textContent = tr('Gửi tin nhắn', 'Send message');
    }
  }

  function language(value) {
    root.lang = value;
    document.title = tr(titleVI, titleEN);
    if (metaDesc) metaDesc.content = tr(descVI, descEN);
    for (const [el, vi, en] of translations) el.textContent = tr(vi, en);
    for (const [el, vi, en] of labels) el.setAttribute('aria-label', tr(vi, en));
    for (const [el, vi, en] of alts) el.setAttribute('alt', tr(vi, en));
    for (const [el, vi, en] of placeholders) el.setAttribute('placeholder', tr(vi, en));
    $('toast').hidden = true;
    syncTools();
    syncInquiryModeCopy();
    if (pvPlayLabel) pvPlayLabel.textContent = pvTimer ? tr('Dừng', 'Pause') : tr('Chạy', 'Play');
    renderPvWidget();
    calculate();
    balance();
    schedule();
  }

  $('lang').onclick = () => {
    language(tr('en', 'vi'));
    save('lang', root.lang);
  };
  $('theme').onclick = () => {
    if (root.dataset.theme === 'light') {
      delete root.dataset.theme;
      save('theme-v4', 'dark');
    } else {
      root.dataset.theme = 'light';
      save('theme-v4', 'light');
    }
    syncTools();
  };
  if (fx) {
    fx.onclick = () => {
      root.dataset.fx = root.dataset.fx === 'off' ? 'on' : 'off';
      save('fx', root.dataset.fx);
      syncTools();
    };
  }

  function toggleMenu(open) {
    nav.classList.toggle('open', open);
    menu.setAttribute('aria-expanded', String(open));
  }
  menu.onclick = () => {
    const opening = !nav.classList.contains('open');
    toggleMenu(opening);
    if (opening) nav.querySelector('a').focus({ preventScroll: true });
  };
  document.addEventListener('click', e => {
    if (!menu.contains(e.target) && nav.classList.contains('open')) toggleMenu(false);
  });
  document.addEventListener('focusin', e => {
    if (!nav.contains(e.target) && e.target !== menu) toggleMenu(false);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && nav.classList.contains('open')) {
      toggleMenu(false);
      menu.focus();
    }
  });
  mobile.addEventListener('change', () => toggleMenu(false));
  reduced.addEventListener('change', syncTools);

  let scheduled = false;
  let current;
  function updateScroll() {
    scheduled = false;
    const max = Math.max(1, root.scrollHeight - innerHeight);
    const progress = Math.min(1, Math.max(0, scrollY / max));
    const threshold = document.querySelector('header').offsetHeight + 65;
    let active = pages[0];
    for (const page of pages) {
      if (page.section && page.section.getBoundingClientRect().top <= threshold) active = page;
    }
    if (max - scrollY < 3 && pages.length >= 5) {
      active = location.hash === '#quests' ? pages[3] : pages[4];
    }
    if (active && current !== active) {
      current?.link.removeAttribute('aria-current');
      active.link.setAttribute('aria-current', 'location');
      current = active;
    }
    document.querySelector('.progress').style.setProperty('--progress', progress);
  }
  function schedule() {
    if (!scheduled) requestAnimationFrame(updateScroll);
    scheduled = true;
  }
  for (const event of ['scroll', 'resize', 'hashchange', 'pageshow']) {
    addEventListener(event, schedule, { passive: true });
  }

  // Hero ambient sparks
  const stars = [[21,10],[34,15],[50,22],[46,42],[56,12],[62,7],[84,11],[90,23]];
  const flies = [[49,92],[53,77],[65,79],[69,70],[80,79],[85,88],[91,75],[96,64]];
  [...stars, ...flies].forEach(([x, y], i) => {
    const point = document.createElement('i');
    point.className = 'spark ' + (i < stars.length ? 'star' : 'fly');
    Object.assign(point.style, { left: x + '%', top: y + '%', animationDelay: (-i * 1.37) + 's' });
    $('lights').append(point);
  });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      $('home').classList.toggle('paused', !entry.isIntersecting);
    }).observe($('home'));
  }

  // Live 24h Solar PV Mini-Simulator controls
  if (pvHour) {
    pvHour.addEventListener('input', () => {
      stopPvPlay();
      renderPvWidget();
    });
  }
  for (const btn of pvPresetBtns) {
    btn.onclick = () => {
      pvKwp = Number(btn.dataset.kwp) || 4.96;
      for (const b of pvPresetBtns) b.setAttribute('aria-pressed', String(b === btn));
      renderPvWidget();
    };
  }
  if (pvPlay && pvHour) {
    pvPlay.onclick = () => {
      if (pvTimer) {
        stopPvPlay();
        return;
      }
      pvPlay.setAttribute('aria-pressed', 'true');
      if (pvPlayLabel) pvPlayLabel.textContent = tr('Dừng', 'Pause');
      pvTimer = setInterval(() => {
        const next = pvHour.valueAsNumber >= 18 ? 6 : pvHour.valueAsNumber + 0.25;
        pvHour.value = String(next);
        renderPvWidget();
      }, 140);
    };
    document.addEventListener('visibilitychange', () => { if (document.hidden) stopPvPlay(); });
  }

  // Solar Estimator with Vietnam city presets, EVN savings, CO2 & deep-link
  const cityButtons = all('.city-bar button[data-psh]');
  function syncCityChips(sunVal) {
    for (const btn of cityButtons) {
      btn.setAttribute('aria-pressed', String(Math.abs(Number(btn.dataset.psh) - sunVal) < 0.05));
    }
  }
  function calculate() {
    const capacity = $('size').valueAsNumber;
    const sun = $('sun').valueAsNumber;
    const loss = $('loss').valueAsNumber;
    const pr = Math.max(0, 100 - loss);
    const daily = capacity * sun * (pr / 100);
    const monthly = daily * 30;
    const annual = daily * 365;
    const monthlySavingsVnd = monthly * 0.7 * 3100;
    const co2KgYr = annual * 0.6766;

    $('kw').value = number(capacity) + ' kWp';
    $('psh').value = number(sun, 2) + ' h';
    $('pct').value = loss + '%';
    $('result').value = number(monthly, 0) + ' kWh';
    $('daily').textContent = number(daily, 1) + tr(' kWh/ngày · ', ' kWh/day · ') + number(annual, 0) + tr(' kWh/năm', ' kWh/yr');
    $('savings').textContent = '~' + number(monthlySavingsVnd / 1e6, 2) + tr(' tr ₫/tháng', 'M ₫/mo');
    $('co2').textContent = '~' + number(co2KgYr, 0) + ' kg CO₂';
    syncCityChips(sun);

    const deepLink = $('solar-deep-link');
    if (deepLink) {
      const params = new URLSearchParams({ kwp: String(capacity), psh: String(sun), pr: String(pr) });
      deepLink.href = 'solar/?' + params.toString();
    }
  }
  $('solar').addEventListener('input', calculate);
  for (const btn of cityButtons) {
    btn.onclick = () => {
      $('sun').value = btn.dataset.psh;
      calculate();
    };
  }

  // Tài Radar preview tabs
  for (const btn of all('[data-preview]')) {
    btn.onclick = () => {
      for (const tab of all('[data-preview]')) {
        tab.setAttribute('aria-pressed', String(btn === tab));
        $(tab.dataset.preview).hidden = tab !== btn;
      }
    };
  }

  // Tài Finance sample budget
  function balance() {
    const spent = expenses.reduce((sum, cost) => sum + cost, 0);
    const remaining = 100000 - spent;
    $('balance').value = number(remaining, 0) + ' ₫';
    $('balance').classList.toggle('negative', remaining < 0);
    $('spent').textContent = tr('Đã chi ', 'Spent ') + number(spent, 0) + ' ₫ · ' + expenses.length
      + tr(' khoản', expenses.length === 1 ? ' entry' : ' entries');
    $('undo').disabled = !expenses.length;
  }
  for (const btn of all('[data-cost]')) {
    btn.onclick = () => {
      expenses.push(Number(btn.dataset.cost));
      balance();
    };
  }
  $('undo').onclick = () => {
    expenses.pop();
    balance();
  };
  $('finance').addEventListener('close', () => {
    expenses.length = 0;
    balance();
  });

  // Native modal dialogs + switching
  function openDialog(id) {
    const dialog = $(id);
    if (!dialog) return;
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  for (const btn of all('[data-dialog]')) {
    btn.onclick = () => openDialog(btn.dataset.dialog);
  }
  for (const btn of all('[data-switch-dialog]')) {
    btn.onclick = () => {
      const parent = btn.closest('dialog');
      if (parent) parent.close();
      openDialog(btn.dataset.switchDialog);
    };
  }
  for (const dialog of all('dialog')) {
    dialog.addEventListener('click', e => {
      if (e.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (e.clientX < rect.left || e.clientX > rect.right ||
          e.clientY < rect.top || e.clientY > rect.bottom) dialog.close();
    });
  }

  // Copy Email, Copy Zalo & Share
  async function copyText(text, confirmation) {
    try {
      await navigator.clipboard.writeText(text);
      clearTimeout(toastTimer);
      $('toast').textContent = confirmation;
      $('toast').hidden = false;
      toastTimer = setTimeout(() => $('toast').hidden = true, 2800);
    } catch {
      window.prompt(tr('Sao chép nội dung bên dưới', 'Copy the text below'), text);
    }
  }
  $('copy-email').onclick = () => {
    const email = $('email').href.replace(/^mailto:/i, '');
    copyText(email, tr('Đã sao chép email HCMUTE', 'Email address copied'));
  };
  $('copy').onclick = () => {
    const phone = new URL($('zalo').href).pathname.slice(1);
    copyText(phone, tr('Đã sao chép số Zalo', 'Zalo number copied'));
  };
  async function share() {
    const url = document.querySelector('[rel=canonical]').href;
    if (navigator.share) {
      try {
        await navigator.share({ title: document.title, url });
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    await copyText(url, tr('Đã sao chép liên kết', 'Link copied'));
  }
  for (const btn of all('button.share')) btn.onclick = share;

  // Snappy scroll reveal (never hides elements above or inside direct hash viewport)
  const revealTargets = all('.card, .about-top > *, .pillars li, .skills-card, .steps li, .contact');
  if ('IntersectionObserver' in window && !reduced.matches && root.dataset.fx !== 'off') {
    const io = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('in');
        io.unobserve(entry.target);
      }
    }, { rootMargin: '0px 0px -2% 0px', threshold: 0.01 });
    revealTargets.forEach(el => {
      const rect = el.getBoundingClientRect();
      if (rect.top < innerHeight * 1.1) return;
      el.classList.add('reveal');
      io.observe(el);
    });
    addEventListener('hashchange', () => {
      requestAnimationFrame(() => {
        revealTargets.forEach(el => {
          if (el.getBoundingClientRect().top < innerHeight * 1.1) el.classList.add('in');
        });
      });
    }, { passive: true });
  }

  // Contact Inquiry Form -> Backend API (/api/contact) with transparent mailto & copy fallback
  const inquiryForm = $('inquiry-form');
  const formStatus = $('form-status');
  const inquirySubmit = $('inquiry-submit');
  const copyDraftBtn = $('copy-draft');
  const apiMeta = document.querySelector('meta[name="tai-api-base"]');
  const configuredApi = (apiMeta?.content || '').trim().replace(/\/+$/, '');
  const isLocalServer = location.hostname === '127.0.0.1' || location.hostname === 'localhost';
  const apiBase = configuredApi || (isLocalServer ? '' : null);

  function clearInvalid() {
    for (const field of ['f-name', 'f-email', 'f-message']) {
      const el = $(field);
      if (el) {
        el.removeAttribute('aria-invalid');
        el.removeAttribute('aria-describedby');
      }
    }
  }

  function flagInvalid(id, msg) {
    clearInvalid();
    formStatus.classList.add('err');
    formStatus.textContent = msg;
    const el = $(id);
    if (el) {
      el.setAttribute('aria-invalid', 'true');
      el.setAttribute('aria-describedby', 'form-status');
      el.focus();
    }
  }

  function readInquiryPayload() {
    const fd = new FormData(inquiryForm);
    return {
      name: String(fd.get('name') || '').trim(),
      email: String(fd.get('email') || '').trim(),
      message: String(fd.get('message') || '').trim(),
      website: String(fd.get('website') || '')
    };
  }

  if (inquiryForm && formStatus) {
    inquiryForm.addEventListener('input', e => {
      if (e.target.hasAttribute('aria-invalid')) {
        e.target.removeAttribute('aria-invalid');
        e.target.removeAttribute('aria-describedby');
      }
    });

    if (copyDraftBtn) {
      copyDraftBtn.onclick = () => {
        const p = readInquiryPayload();
        const draft = `To: 25154104@student.hcmute.edu.vn\nSubject: [TAI.WORLD] Liên hệ từ ${p.name || 'Khách'}\n\nNgười gửi: ${p.name || '—'} (${p.email || '—'})\n\n${p.message || ''}`;
        copyText(draft, tr('Đã sao chép nội dung email', 'Email draft copied'));
      };
    }

    inquiryForm.addEventListener('submit', async e => {
      e.preventDefault();
      clearInvalid();
      const payload = readInquiryPayload();
      formStatus.classList.remove('err');

      if (payload.name.length < 2) {
        flagInvalid('f-name', tr('Vui lòng nhập tên (ít nhất 2 ký tự).', 'Please enter your name (min 2 chars).'));
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(payload.email)) {
        flagInvalid('f-email', tr('Email chưa đúng định dạng.', 'Please enter a valid email.'));
        return;
      }
      if (payload.message.length < 10) {
        flagInvalid('f-message', tr('Lời nhắn cần tối thiểu 10 ký tự.', 'Message needs at least 10 characters.'));
        return;
      }

      if (apiBase === null) {
        const subject = encodeURIComponent(`[TAI.WORLD] Liên hệ từ ${payload.name}`);
        const body = encodeURIComponent(`Người gửi: ${payload.name} (${payload.email})\n\n${payload.message}`);
        location.href = `mailto:25154104@student.hcmute.edu.vn?subject=${subject}&body=${body}`;
        formStatus.textContent = tr(
          'Đang mở ứng dụng Email. Nếu máy không tự mở, hãy bấm "Sao chép nội dung".',
          'Opening your email app. If nothing opens, click "Copy message".'
        );
        return;
      }

      inquirySubmit.disabled = true;
      formStatus.textContent = tr('Đang gửi...', 'Sending...');
      try {
        const res = await fetch(`${apiBase}/api/contact`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          throw new Error(data?.error?.message || tr('Không gửi được lúc này.', 'Unable to send right now.'));
        }
        inquiryForm.reset();
        formStatus.textContent = tr('Đã gửi thành công! Mình sẽ phản hồi sớm.', 'Sent! I will get back to you soon.');
      } catch (err) {
        formStatus.classList.add('err');
        formStatus.textContent = err.message || tr('Lỗi kết nối, vui lòng gửi qua Email/Zalo hoặc bấm Sao chép nội dung.', 'Network error — please use Email, Zalo, or Copy message.');
        if (copyDraftBtn) copyDraftBtn.hidden = false;
      } finally {
        inquirySubmit.disabled = false;
      }
    });
  }

  // Register lightweight offline Service Worker
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  $('year').textContent = Math.max(2026, new Date().getFullYear());
  root.classList.add('js');
  language(read('lang') === 'en' ? 'en' : 'vi');
})();
