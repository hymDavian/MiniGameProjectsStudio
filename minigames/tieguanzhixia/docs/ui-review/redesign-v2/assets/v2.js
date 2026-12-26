/* V2 设计稿展示工具：标注开关、状态切换、页内 Tab 演示。 */
(function () {
  const params = new URLSearchParams(location.search);

  // 标注层
  if (params.get('annot') === '1') document.body.classList.add('show-annot');
  document.querySelectorAll('[data-annot-toggle]').forEach(btn => {
    btn.addEventListener('click', () => {
      const on = document.body.classList.toggle('show-annot');
      btn.classList.toggle('active', on);
    });
  });

  // 状态切换（胜负 / 专注态等）
  function setState(name) {
    document.body.setAttribute('data-state', name);
    document.querySelectorAll('[data-state-btn]').forEach(b =>
      b.classList.toggle('is-active', b.getAttribute('data-state-btn') === name));
  }
  document.querySelectorAll('[data-state-btn]').forEach(btn => {
    btn.addEventListener('click', () => setState(btn.getAttribute('data-state-btn')));
  });
  if (params.get('state')) setState(params.get('state'));

  // 页内 Tab（抽屉/大厅分页演示）
  document.querySelectorAll('[data-tab-group]').forEach(group => {
    const tabs = group.querySelectorAll('[data-tab]');
    tabs.forEach(tab => {
      tab.addEventListener('click', () => {
        tabs.forEach(t => t.classList.remove('is-active'));
        tab.classList.add('is-active');
        const key = tab.getAttribute('data-tab');
        const scope = group.getAttribute('data-tab-group');
        document.querySelectorAll('[data-tab-pane][data-pane-of="' + scope + '"]').forEach(pane => {
          pane.hidden = pane.getAttribute('data-tab-pane') !== key;
        });
      });
    });
  });
})();
