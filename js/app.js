/* app.js — 起動、テーマ、ナビゲーション、キーボードショートカット */
(function (HD) {
  'use strict';

  var el = HD.ui.el;

  var NAV = [
    { path: 'reframe',  glyph: '⚡', label: '即時リフレーム' },
    { path: 'lens',     glyph: '◐', label: 'レンズ' },
    { path: 'expand',   glyph: '✦', label: '拡張' },
    { path: 'deep',     glyph: '↧', label: '深掘り' },
    { path: 'beliefs',  glyph: '❑', label: '信念' },
    { path: 'log',      glyph: '▤', label: 'ログ' },
    { path: 'settings', glyph: '⚙', label: '設定' }
  ];

  HD.applyTheme = function () {
    var t = HD.Store.setting('theme') || 'dark';
    document.documentElement.setAttribute('data-theme', t);
    var meta = HD.ui.qs('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'light' ? '#f4f6f8' : '#0e1116');
    var btn = HD.ui.qs('#theme-toggle');
    if (btn) {
      btn.textContent = t === 'light' ? '☾' : '☀';
      btn.setAttribute('aria-label', t === 'light' ? 'ダークテーマに切り替える' : 'ライトテーマに切り替える');
      btn.title = btn.getAttribute('aria-label');
    }
  };

  function buildNav() {
    var nav = HD.ui.qs('#nav-inner');
    NAV.forEach(function (item) {
      nav.appendChild(el('a.nav-link', {
        href: '#/' + item.path,
        dataset: { route: item.path }
      }, [
        el('span.nav-glyph', { text: item.glyph }),
        el('span', { text: item.label })
      ]));
    });
  }

  function bindShortcuts() {
    document.addEventListener('keydown', function (e) {
      if (e.metaKey || e.ctrlKey) return;
      var tag = (e.target && e.target.tagName) || '';
      var typing = tag === 'INPUT' || tag === 'TEXTAREA' || (e.target && e.target.isContentEditable);
      if (typing) return;
      var idx = ['1', '2', '3', '4', '5', '6', '7'].indexOf(e.key);
      if (idx >= 0 && NAV[idx]) {
        e.preventDefault();
        HD.ui.go(NAV[idx].path);
      }
    });
  }

  function boot() {
    HD.applyTheme();
    buildNav();

    HD.ui.route('reframe',  HD.views.reframe);
    HD.ui.route('lens',     HD.views.lens);
    HD.ui.route('expand',   HD.views.expand);
    HD.ui.route('deep',     HD.views.deep);
    HD.ui.route('beliefs',  HD.views.beliefs);
    HD.ui.route('log',      HD.views.log);
    HD.ui.route('settings', HD.views.settings);

    HD.ui.qs('#theme-toggle').addEventListener('click', function () {
      var next = (HD.Store.setting('theme') === 'light') ? 'dark' : 'light';
      HD.Store.setting('theme', next);
      HD.applyTheme();
      if (HD.ui.currentRoute() === 'log' || HD.ui.currentRoute() === 'settings') HD.ui.renderRoute();
    });

    bindShortcuts();
    HD.ui.startRouter();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

})(window.HD = window.HD || {});
