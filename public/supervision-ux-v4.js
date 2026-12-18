(function () {
  'use strict';
  let signingGrid = null;

  function setText(node, value) {
    if (!node || node.textContent === value) return;
    if (node.childNodes.length === 1 && node.firstChild.nodeType === Node.TEXT_NODE) {
      node.firstChild.nodeValue = value;
    } else {
      node.textContent = value;
    }
  }

  function syncForm() {
    const stepper = document.querySelector('nav.stepper');
    const grid = document.querySelector('.form-card .signature-grid');
    const footer = document.querySelector('.form-footer');
    if (signingGrid !== grid) signingGrid = null;
    const signing = Boolean(signingGrid);
    const reviewing = Boolean(grid && !signing);
    document.documentElement.classList.toggle('oiss-review-step', reviewing);
    document.documentElement.classList.toggle('oiss-signing-step', signing);
    if (!stepper || !footer) return;

    const reviewButton = stepper.querySelectorAll('button')[6];
    if (!reviewButton) return;
    setText(reviewButton.querySelector('small'), 'ตรวจสอบ');
    let signingButton = stepper.querySelector('[data-signing-step]');
    if (!signingButton) {
      signingButton = reviewButton.cloneNode(true);
      signingButton.setAttribute('data-signing-step', '');
      signingButton.classList.remove('active', 'done');
      setText(signingButton.querySelector('span'), '8');
      setText(signingButton.querySelector('small'), 'ลงนาม');
      stepper.append(signingButton);
    }
    reviewButton.classList.toggle('active', reviewing);
    reviewButton.classList.toggle('done', signing);
    signingButton.classList.toggle('active', signing);
    signingButton.disabled = !reviewing;
    stepper.inert = signing;

    const steps = [...stepper.querySelectorAll('button')];
    const current = steps.findIndex(button => button.classList.contains('active'));
    if (current < 0) return;
    steps.forEach((button, i) => {
      const name = button.querySelector('small').textContent;
      button.setAttribute('aria-label', 'ขั้นที่ ' + (i + 1) + ' ' + name);
      if (i === current) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
    });
    let caption = stepper.previousElementSibling;
    if (!caption?.classList.contains('oiss-step-caption')) {
      caption = document.createElement('p');
      caption.className = 'oiss-step-caption';
      caption.setAttribute('aria-live', 'polite');
      stepper.before(caption);
    }
    const currentName = steps[current].querySelector('small').textContent;
    setText(caption, 'ขั้นที่ ' + (current + 1) + ' จาก 8 · ' + currentName);
    setText(footer.querySelector('span'), 'ขั้นตอน ' + (current + 1) + ' จาก 8');
    if (!grid) return;

    const title = signing ? 'ลงนาม' : 'ตรวจสอบแบบประเมิน';
    setText(document.querySelector('.form-header h1'), title);
    setText(document.querySelector('.form-card .section-heading h2'), title);
    setText(document.querySelector('.form-card .section-number'), signing ? '08' : '07');
    setText(document.querySelector('.form-card .section-heading p'), signing
      ? 'ผู้นิเทศและผู้รับการนิเทศลงลายเซ็นก่อนบันทึก'
      : 'ตรวจสอบข้อมูลและคะแนนให้เรียบร้อยก่อนส่งเครื่องให้ผู้รับการนิเทศ');
    setText(footer.querySelector('button:last-child'), signing ? 'บันทึกแบบนิเทศ' : 'ไปขั้นลงนาม');
  }

  function syncLists() {
    const scopeCopy = document.querySelector('.stats-grid .stat:first-child small');
    if (scopeCopy?.textContent === 'รายการในระบบ') setText(scopeCopy, 'รายการที่บัญชีนี้เข้าถึงได้');
    document.querySelectorAll('.mobile-list article a').forEach(link => {
      link.classList.toggle('oiss-secondary-action', /\/history$/.test(link.pathname));
    });
    const filters = document.querySelector('.filter-bar');
    const search = filters?.querySelector('input');
    const status = filters?.querySelector('select');
    if (!search || !status) return;
    let clear = filters.querySelector('.oiss-clear-filters');
    if (!clear) {
      clear = document.createElement('button');
      clear.type = 'button';
      clear.className = 'button oiss-clear-filters';
      clear.textContent = 'ล้างตัวกรอง';
      clear.onclick = () => {
        search.value = '';
        search.dispatchEvent(new Event('input', { bubbles: true }));
        status.value = 'all';
        status.dispatchEvent(new Event('change', { bubbles: true }));
        search.focus();
      };
      filters.append(clear);
    }
    clear.hidden = !search.value && status.value === 'all';
  }

  function sync() {
    syncForm();
    syncLists();
  }

  document.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest('button');
    const grid = document.querySelector('.form-card .signature-grid');
    if (!button || !grid || signingGrid) return;
    if (button.matches('[data-signing-step], .form-footer button:last-child')) {
      event.preventDefault();
      event.stopImmediatePropagation();
      signingGrid = grid;
      syncForm();
      window.dispatchEvent(new Event('resize'));
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, true);
  document.addEventListener('input', syncLists);
  document.addEventListener('change', syncLists);
  new MutationObserver(sync).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  sync();
}());
