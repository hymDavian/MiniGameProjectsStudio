/* 设计稿展示工具：标注层切换、状态切换、导出高清 PNG 时通过 URL 参数固定状态。 */
(function () {
  const params = new URLSearchParams(location.search);
  const sheet = document.querySelector('.sheet');

  if (params.get('annot') === '1') {
    document.body.classList.add('show-annot');
    document.querySelectorAll('[data-annot-toggle]').forEach(el => el.classList.add('active'));
  }

  document.querySelectorAll('[data-annot-toggle]').forEach(btn => {
    btn.addEventListener('click', () => {
      const on = document.body.classList.toggle('show-annot');
      btn.classList.toggle('active', on);
    });
  });

  document.querySelectorAll('[data-state-btn]').forEach(btn => {
    btn.addEventListener('click', () => {
      const state = btn.getAttribute('data-state-btn');
      document.body.setAttribute('data-state', state);
      document.querySelectorAll('[data-state-btn]').forEach(b => b.classList.toggle('active', b === btn));
      document.querySelectorAll('[data-state-view]').forEach(v => {
        v.hidden = v.getAttribute('data-state-view') !== state;
      });
      const cap = document.getElementById('frame-cap');
      const tag = document.getElementById('frame-tag');
      if (cap) cap.textContent = state === 'defeat'
        ? '主视觉稿 · 战役失败 · 城主复盘与建议'
        : '主视觉稿 · 战役胜利 · 城主复盘分页';
      if (tag) tag.textContent = state === 'defeat' ? 'DEFEAT / 520×358' : 'VICTORY / 520×358';
    });
  });

  const initialState = params.get('state');
  if (initialState) {
    const target = document.querySelector('[data-state-btn="' + initialState + '"]');
    if (target) target.click();
  }

  if (params.get('mode') === 'focus' && sheet) {
    document.body.classList.add('show-annot');
    document.querySelectorAll('[data-focus]').forEach(el => {
      el.style.opacity = el.getAttribute('data-focus');
    });
  }
})();
