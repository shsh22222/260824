/* ui.js — DOM ヘルパー、イベントバス、トースト、ハッシュルーター、日付ユーティリティ */
(function (HD) {
  'use strict';

  /* --------------------------- イベントバス --------------------------- */
  var handlers = {};
  HD.bus = {
    on: function (name, fn) {
      (handlers[name] = handlers[name] || []).push(fn);
      return function () { HD.bus.off(name, fn); };
    },
    off: function (name, fn) {
      handlers[name] = (handlers[name] || []).filter(function (f) { return f !== fn; });
    },
    emit: function (name, payload) {
      (handlers[name] || []).slice().forEach(function (f) { f(payload); });
    }
  };

  /* ----------------------------- DOM 生成 ----------------------------- */
  /**
   * el('div.card#id', {attrs}, [children | string])
   * 属性値の文字列は textContent 経由で入るため、常にエスケープ済み。
   */
  function el(spec, attrs, children) {
    var m = /^([a-zA-Z0-9-]+)?((?:[.#][^.#]+)*)$/.exec(spec || 'div');
    var tag = (m && m[1]) || 'div';
    var node = document.createElement(tag);
    if (m && m[2]) {
      m[2].match(/[.#][^.#]+/g).forEach(function (token) {
        if (token[0] === '.') node.classList.add(token.slice(1));
        else node.id = token.slice(1);
      });
    }
    if (attrs && (Array.isArray(attrs) || typeof attrs === 'string' || attrs instanceof Node)) {
      children = attrs; attrs = null;
    }
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === 'text') { node.textContent = v; return; }
        if (k === 'html') { node.innerHTML = v; return; }   // 内部生成の固定文字列のみ
        if (k.slice(0, 2) === 'on' && typeof v === 'function') {
          node.addEventListener(k.slice(2).toLowerCase(), v);
          return;
        }
        if (k === 'dataset') {
          Object.keys(v).forEach(function (dk) { node.dataset[dk] = v[dk]; });
          return;
        }
        if (v === true) { node.setAttribute(k, ''); return; }
        node.setAttribute(k, v);
      });
    }
    append(node, children);
    return node;
  }

  function append(node, children) {
    if (children === null || children === undefined || children === false) return node;
    if (Array.isArray(children)) {
      children.forEach(function (c) { append(node, c); });
      return node;
    }
    if (children instanceof Node) { node.appendChild(children); return node; }
    node.appendChild(document.createTextNode(String(children)));
    return node;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
    return node;
  }

  function qs(sel, root) { return (root || document).querySelector(sel); }
  function qsa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* ------------------------------ トースト ---------------------------- */
  var toastTimer = null;
  function toast(message, kind) {
    var host = qs('#toast');
    if (!host) return;
    clear(host);
    host.appendChild(el('div.toast-body' + (kind ? '.' + kind : ''), { text: message }));
    host.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { host.classList.remove('is-visible'); }, 2600);
  }

  /* ------------------------------ 確認ダイアログ ---------------------- */
  function confirmDialog(title, body, confirmLabel) {
    return new Promise(function (resolve) {
      var overlay = el('div.modal-overlay');
      function close(result) {
        document.removeEventListener('keydown', onKey);
        overlay.remove();
        resolve(result);
      }
      function onKey(e) { if (e.key === 'Escape') close(false); }
      var box = el('div.modal', { role: 'dialog', 'aria-modal': 'true' }, [
        el('h3.modal-title', { text: title }),
        el('p.modal-body', { text: body }),
        el('div.modal-actions', [
          el('button.btn.btn-ghost', { type: 'button', text: 'キャンセル', onclick: function () { close(false); } }),
          el('button.btn.btn-danger', { type: 'button', text: confirmLabel || '実行する', onclick: function () { close(true); } })
        ])
      ]);
      overlay.addEventListener('click', function (e) { if (e.target === overlay) close(false); });
      document.addEventListener('keydown', onKey);
      overlay.appendChild(box);
      document.body.appendChild(overlay);
      var btn = qs('.btn-danger', box);
      btn && btn.focus();
    });
  }

  /* ------------------------------- 日付 ------------------------------- */
  function dayKey(ts) {
    var d = new Date(ts);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  function formatDateTime(ts) {
    var d = new Date(ts);
    return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function relativeTime(ts) {
    var diff = Date.now() - ts;
    var min = Math.floor(diff / 60000);
    if (min < 1) return 'たった今';
    if (min < 60) return min + '分前';
    var hr = Math.floor(min / 60);
    if (hr < 24) return hr + '時間前';
    var day = Math.floor(hr / 24);
    if (day < 30) return day + '日前';
    return formatDateTime(ts);
  }

  function formatDuration(ms) {
    var s = Math.max(0, Math.round(ms / 1000));
    return Math.floor(s / 60) + ':' + pad(s % 60);
  }

  /* ------------------------------ ルーター ---------------------------- */
  var routes = {};
  var currentCleanup = null;
  var currentRoute = null;

  function route(path, render) { routes[path] = render; }

  function parseHash() {
    var h = (location.hash || '').replace(/^#\/?/, '');
    var parts = h.split('?');
    var path = parts[0] || 'reframe';
    var params = {};
    if (parts[1]) {
      parts[1].split('&').forEach(function (kv) {
        var p = kv.split('=');
        params[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || '');
      });
    }
    return { path: path, params: params };
  }

  function renderRoute() {
    var r = parseHash();
    var view = qs('#view');
    if (!view) return;
    if (typeof currentCleanup === 'function') { currentCleanup(); currentCleanup = null; }
    clear(view);
    var fn = routes[r.path] || routes['reframe'];
    currentRoute = r.path;
    currentCleanup = fn(view, r.params) || null;
    qsa('[data-route]').forEach(function (a) {
      a.classList.toggle('is-active', a.dataset.route === r.path);
      if (a.dataset.route === r.path) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    view.scrollTop = 0;
    window.scrollTo(0, 0);
  }

  function go(path) {
    if (('#/' + path) === location.hash) renderRoute();
    else location.hash = '#/' + path;
  }

  function startRouter() {
    window.addEventListener('hashchange', renderRoute);
    if (!location.hash) location.hash = '#/reframe';
    else renderRoute();
  }

  /* --------------------------- 入力パーツ ----------------------------- */
  /** ラベル付き textarea（single:true で1行入力、datalist で候補つき） */
  function field(opts) {
    var id = 'f-' + Math.random().toString(36).slice(2, 8);
    var input = opts.single
      ? el('input.input', { type: 'text', id: id, placeholder: opts.placeholder || '', value: opts.value || '' })
      : el('textarea.input.textarea', { id: id, rows: opts.rows || 3, placeholder: opts.placeholder || '' });
    if (!opts.single) input.value = opts.value || '';
    var datalist = null;
    if (opts.single && opts.datalist && opts.datalist.length) {
      datalist = el('datalist', { id: id + '-dl' },
        opts.datalist.map(function (v) { return el('option', { value: v }); }));
      input.setAttribute('list', id + '-dl');
    }
    if (opts.oninput) input.addEventListener('input', function () { opts.oninput(input.value); });
    var wrap = el('div.field', [
      el('label.field-label', { for: id }, [
        opts.label,
        opts.optional ? el('span.field-optional', { text: '任意' }) : null
      ]),
      opts.hint ? el('p.field-hint', { text: opts.hint }) : null,
      input,
      datalist
    ]);
    wrap.input = input;
    return wrap;
  }

  /** 0-100 の強度スライダー */
  function intensity(opts) {
    var value = typeof opts.value === 'number' ? opts.value : 50;
    var out = el('output.range-value', { text: value + '' });
    var input = el('input.range', {
      type: 'range', min: '0', max: '100', step: '5', value: value,
      'aria-label': opts.label
    });
    function sync() {
      out.textContent = input.value;
      out.className = 'range-value ' + levelClass(+input.value);
      if (opts.oninput) opts.oninput(+input.value);
    }
    input.addEventListener('input', sync);
    var wrap = el('div.field.field-range', [
      el('div.range-head', [
        el('span.field-label', { text: opts.label }),
        out
      ]),
      opts.hint ? el('p.field-hint', { text: opts.hint }) : null,
      input,
      el('div.range-scale', [
        el('span', { text: '0 / 平静' }),
        el('span', { text: '100 / 支配されている' })
      ])
    ]);
    wrap.input = input;
    wrap.get = function () { return +input.value; };
    sync();
    return wrap;
  }

  function levelClass(v) {
    if (v >= 70) return 'lv-high';
    if (v >= 40) return 'lv-mid';
    return 'lv-low';
  }

  /** 選択チップ群。multi=true で複数選択 */
  function chips(opts) {
    var selected = (opts.value || []).slice();
    var host = el('div.chips');
    (opts.items || []).forEach(function (item) {
      var on = selected.indexOf(item.id) >= 0;
      var b = el('button.chip', {
        type: 'button',
        'aria-pressed': on ? 'true' : 'false',
        title: item.title || '',
        onclick: function () {
          var i = selected.indexOf(item.id);
          if (opts.multi) {
            if (i >= 0) selected.splice(i, 1); else selected.push(item.id);
          } else {
            selected = (i >= 0) ? [] : [item.id];
          }
          paint();
          if (opts.onchange) opts.onchange(opts.multi ? selected.slice() : (selected[0] || null));
        }
      }, [
        item.glyph ? el('span.chip-glyph', { text: item.glyph }) : null,
        el('span', { text: item.label })
      ]);
      b.dataset.id = item.id;
      host.appendChild(b);
    });
    function paint() {
      qsa('.chip', host).forEach(function (b) {
        var on = selected.indexOf(b.dataset.id) >= 0;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }
    paint();
    host.get = function () { return selected.slice(); };
    host.set = function (v) { selected = (v || []).slice(); paint(); };
    return host;
  }

  HD.ui = {
    el: el, clear: clear, append: append, qs: qs, qsa: qsa,
    toast: toast, confirmDialog: confirmDialog,
    dayKey: dayKey, pad: pad, formatDateTime: formatDateTime,
    relativeTime: relativeTime, formatDuration: formatDuration,
    route: route, go: go, startRouter: startRouter, renderRoute: renderRoute,
    currentRoute: function () { return currentRoute; },
    field: field, intensity: intensity, chips: chips, levelClass: levelClass
  };

})(window.HD = window.HD || {});
