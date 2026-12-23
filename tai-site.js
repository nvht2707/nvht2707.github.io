'use strict';

(() => {
  const root = document.documentElement;
  const $ = id => document.getElementById(id);
  const all = selector => [...document.querySelectorAll(selector)];
  const read = key => { try { return localStorage.getItem('tai-' + key); } catch { return null; } };
  const save = (key, value) => { try { localStorage.setItem('tai-' + key, value); } catch {} };
  const tr = (vi, en) => root.lang === 'vi' ? vi : en;
  const number = n => n.toLocaleString(tr('vi-VN', 'en-US'), { maximumFractionDigits: 2 });
  const translations = all('[data-en]').map(el => [el, el.textContent, el.dataset.en]);
  const labels = all('[data-label]').map(el => [el, el.ariaLabel || el.getAttribute('aria-label'), el.dataset.label]);
  const menu = $('menu');
  const nav = $('nav');
  const mobile = matchMedia('(max-width: 840px)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const pages = all('nav a').map(link => ({ link, section: $(link.hash.slice(1)) }));
  const fx = $('fx-toggle');
  const expenses = [];
  let speechTimer;
  let toastTimer;

  function syncTools() {
    const light = root.dataset.theme === 'light';
    const motion = root.dataset.fx !== 'off' && !reduced.matches;
    const themeLabel = light ? tr('Bật giao diện tối', 'Switch to dark mode') : tr('Bật giao diện sáng', 'Switch to light mode');
    const fxLabel = motion ? tr('Tắt hiệu ứng', 'Pause effects') : tr('Bật hiệu ứng', 'Enable effects');
    $('theme').setAttribute('aria-label', themeLabel);
    $('theme').title = themeLabel;
    document.querySelector('meta[name="theme-color"]').content = light ? '#f4f7fc' : '#090e1b';
    fx.setAttribute('aria-pressed', String(motion));
    fx.setAttribute('aria-label', fxLabel);
    fx.title = fxLabel;
    $('lang').querySelector('span').textContent = root.lang.toUpperCase();
    $('lang').setAttribute('aria-label', tr('Switch to English', 'Đổi sang tiếng Việt'));
    $('lang').title = $('lang').getAttribute('aria-label');
  }

  function language(value) {
    root.lang = value;
    for (const [el, vi, en] of translations) el.textContent = tr(vi, en);
    for (const [el, vi, en] of labels) el.setAttribute('aria-label', tr(vi, en));
    $('toast').hidden = $('speech').hidden = true;
    syncTools();
    calculate();
    balance();
    schedule();
  }
  $('lang').onclick = () => {
    language(tr('en', 'vi'));
    save('lang', root.lang);
  };
  $('theme').onclick = () => {
    root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
    save('theme', root.dataset.theme);
    syncTools();
  };
  fx.onclick = () => {
    root.dataset.fx = root.dataset.fx === 'off' ? 'on' : 'off';
    save('fx', root.dataset.fx);
    syncTools();
  };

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
      if (page.section.getBoundingClientRect().top <= threshold) active = page;
    }
    if (max - scrollY < 3) {
      // The final two anchors can share a scroll position on tall screens.
      active = location.hash === '#quests' ? pages[3] : pages[4];
    }
    if (current !== active) {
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

  $('pose').onclick = () => {
    const pose = (Number($('world').dataset.pose) + 1) % 4;
    $('world').dataset.pose = pose;
    const messages = tr(
      ['Nạp đầy năng lượng!', 'Chào bạn nha!', 'Hôm nay trời đẹp!', 'Đón gió nào!'],
      ['Fully charged!', 'Hey there!', 'Sunny day!', 'Catch the wind!']
    );
    $('speech').textContent = messages[pose];
    $('speech').hidden = false;
    clearTimeout(speechTimer);
    speechTimer = setTimeout(() => $('speech').hidden = true, 1800);
  };

  // Everything in the three previews lives in memory on this page.
  function calculate() {
    const capacity = $('size').valueAsNumber;
    const sun = $('sun').valueAsNumber;
    const loss = $('loss').valueAsNumber;
    const daily = capacity * sun * (1 - loss / 100);
    $('kw').value = number(capacity) + ' kWp';
    $('psh').value = number(sun) + ' h';
    $('pct').value = loss + '%';
    $('result').value = number(daily * 30) + ' kWh';
    $('daily').textContent = number(daily) + tr(' kWh/ngày', ' kWh/day');
  }
  $('solar').addEventListener('input', calculate);

  for (const btn of all('[data-preview]')) {
    btn.onclick = () => {
      for (const tab of all('[data-preview]')) {
        tab.setAttribute('aria-pressed', String(btn === tab));
        $(tab.dataset.preview).hidden = tab !== btn;
      }
    };
  }

  function balance() {
    const spent = expenses.reduce((sum, cost) => sum + cost, 0);
    const remaining = 100000 - spent;
    $('balance').value = number(remaining) + ' ₫';
    $('balance').classList.toggle('negative', remaining < 0);
    $('spent').textContent = tr('Đã chi ', 'Spent ') + number(spent) + ' ₫ · ' + expenses.length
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

  for (const btn of all('[data-dialog]')) {
    const dialog = $(btn.dataset.dialog);
    btn.onclick = () => {
      dialog.showModal();
      dialog.scrollTop = 0;
    };
    dialog.addEventListener('click', e => {
      if (e.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (e.clientX < rect.left || e.clientX > rect.right ||
          e.clientY < rect.top || e.clientY > rect.bottom) dialog.close();
    });
  }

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

  // Scroll reveal nhẹ cho các khối nội dung bên dưới hero.
  const revealTargets = all('.section-head, .card, .profile, .steps li, .contact > *');
  if ('IntersectionObserver' in window && !reduced.matches && root.dataset.fx !== 'off') {
    const io = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('in');
        setTimeout(() => entry.target.style.transitionDelay = '', 900);
        io.unobserve(entry.target);
      }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    revealTargets.forEach((el, i) => {
      // Khối đã nằm trong màn hình lúc tải thì hiện ngay, không ẩn.
      if (el.getBoundingClientRect().top < innerHeight) return;
      el.classList.add('reveal');
      el.style.transitionDelay = (i % 3) * 70 + 'ms';
      io.observe(el);
    });
  }

  // Chỉ hiện nút CV khi file PDF thực sự tồn tại, tránh link hỏng.
  const cvLinks = all('[data-cv]');
  if (cvLinks.length && location.protocol.startsWith('http')) {
    fetch(cvLinks[0].href, { method: 'HEAD' })
      .then(res => { if (res.ok) cvLinks.forEach(a => a.hidden = false); })
      .catch(() => {});
  }

  $('year').textContent = Math.max(2026, new Date().getFullYear());
  root.classList.add('js');
  language(read('lang') === 'en' ? 'en' : 'vi');
})();

