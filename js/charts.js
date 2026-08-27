/* charts.js — 依存ライブラリなしのインラインSVGチャート
 * 系列色は明暗それぞれで検証済みのペアを使う（識別は色だけに依存させず、
 * 直接ラベル・凡例・表ビューを併置する）。 */
(function (HD) {
  'use strict';

  var el = HD.ui.el, clear = HD.ui.clear;
  var SVGNS = 'http://www.w3.org/2000/svg';

  var SERIES = {
    dark:  { before: '#9b7df2', after: '#20a58f' },
    light: { before: '#6247d4', after: '#0b9a86' }
  };

  function seriesColors() {
    var t = document.documentElement.getAttribute('data-theme');
    return SERIES[t === 'light' ? 'light' : 'dark'];
  }

  function svgEl(tag, attrs) {
    var n = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    return n;
  }

  /**
   * リフレーム前後の推移。
   * @param {Array} rows 古い順 [{ts, before, after}]
   */
  function reframeTrend(rows) {
    var C = seriesColors();
    var W = 640, H = 208;
    var padL = 26, padR = 62, padT = 14, padB = 24;
    var plotW = W - padL - padR, plotH = H - padT - padB;

    var wrap = el('div.chart-host');
    var svg = svgEl('svg', {
      viewBox: '0 0 ' + W + ' ' + H,
      class: 'chart',
      role: 'img',
      'aria-label': '直近' + rows.length + '件のリフレーム前後の感情強度の推移'
    });

    var n = rows.length;
    var x = function (i) { return n === 1 ? padL + plotW / 2 : padL + (plotW * i) / (n - 1); };
    var y = function (v) { return padT + plotH * (1 - v / 100); };

    // 目盛（控えめ）
    [0, 50, 100].forEach(function (v) {
      svg.appendChild(svgEl('line', {
        x1: padL, x2: padL + plotW, y1: y(v), y2: y(v),
        stroke: 'currentColor', 'stroke-width': 1, opacity: v === 0 ? 0.28 : 0.12
      }));
      var t = svgEl('text', { x: padL - 6, y: y(v) + 3.5, 'text-anchor': 'end', class: 'chart-tick' });
      t.textContent = v;
      svg.appendChild(t);
    });

    // before と after の差（=ワークの効き）を面で示す
    if (n >= 2) {
      var d = '';
      rows.forEach(function (r, i) { d += (i ? 'L' : 'M') + x(i) + ',' + y(r.before); });
      for (var i = n - 1; i >= 0; i--) d += 'L' + x(i) + ',' + y(rows[i].after);
      svg.appendChild(svgEl('path', { d: d + 'Z', fill: C.after, opacity: 0.1 }));
    }

    function line(key, color) {
      if (n === 1) return;
      var d = '';
      rows.forEach(function (r, i) { d += (i ? 'L' : 'M') + x(i) + ',' + y(r[key]); });
      svg.appendChild(svgEl('path', {
        d: d, fill: 'none', stroke: color, 'stroke-width': 2,
        'stroke-linejoin': 'round', 'stroke-linecap': 'round'
      }));
    }
    line('before', C.before);
    line('after', C.after);

    // 点は密度が低いときだけ描く
    if (n <= 14) {
      rows.forEach(function (r, i) {
        ['before', 'after'].forEach(function (key) {
          svg.appendChild(svgEl('circle', {
            cx: x(i), cy: y(r[key]), r: 4,
            fill: key === 'before' ? C.before : C.after,
            stroke: 'var(--bg-elev)', 'stroke-width': 2
          }));
        });
      });
    }

    // 直接ラベル（色だけに識別を任せない）
    var last = rows[n - 1];
    [['before', '前', C.before], ['after', '後', C.after]].forEach(function (p) {
      var ly = y(last[p[0]]);
      svg.appendChild(svgEl('circle', { cx: x(n - 1) + 12, cy: ly, r: 3.5, fill: p[2] }));
      var t = svgEl('text', { x: x(n - 1) + 20, y: ly + 4, class: 'chart-label' });
      t.textContent = p[1] + ' ' + last[p[0]];
      svg.appendChild(t);
    });

    // ホバー層（クロスヘア＋ツールチップ）
    var cross = svgEl('line', {
      y1: padT, y2: padT + plotH, stroke: 'currentColor',
      'stroke-width': 1, opacity: 0, 'stroke-dasharray': '3 3'
    });
    svg.appendChild(cross);
    var hi1 = svgEl('circle', { r: 5, fill: C.before, stroke: 'var(--bg-elev)', 'stroke-width': 2, opacity: 0 });
    var hi2 = svgEl('circle', { r: 5, fill: C.after, stroke: 'var(--bg-elev)', 'stroke-width': 2, opacity: 0 });
    svg.appendChild(hi1); svg.appendChild(hi2);

    var tip = el('div.chart-tip', { style: 'opacity:0' });
    wrap.appendChild(svg);
    wrap.appendChild(tip);

    function nearest(clientX) {
      var box = svg.getBoundingClientRect();
      var vx = ((clientX - box.left) / box.width) * W;
      var best = 0, bd = Infinity;
      for (var i = 0; i < n; i++) {
        var d = Math.abs(x(i) - vx);
        if (d < bd) { bd = d; best = i; }
      }
      return best;
    }

    function show(e) {
      var i = nearest(e.clientX);
      var r = rows[i];
      cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i));
      cross.setAttribute('opacity', 0.35);
      hi1.setAttribute('cx', x(i)); hi1.setAttribute('cy', y(r.before)); hi1.setAttribute('opacity', 1);
      hi2.setAttribute('cx', x(i)); hi2.setAttribute('cy', y(r.after)); hi2.setAttribute('opacity', 1);
      var delta = r.before - r.after;
      clear(tip);
      tip.appendChild(el('div.chart-tip-date', { text: HD.ui.formatDateTime(r.ts) }));
      tip.appendChild(el('div.chart-tip-row', [
        el('span.legend-dot', { style: 'background:' + C.before }),
        el('span', { text: '前 ' + r.before })
      ]));
      tip.appendChild(el('div.chart-tip-row', [
        el('span.legend-dot', { style: 'background:' + C.after }),
        el('span', { text: '後 ' + r.after })
      ]));
      tip.appendChild(el('div.chart-tip-delta', { text: delta > 0 ? '−' + delta : delta < 0 ? '+' + (-delta) : '±0' }));
      var box = svg.getBoundingClientRect();
      var px = (x(i) / W) * box.width;
      tip.style.opacity = '1';
      tip.style.left = Math.max(4, Math.min(box.width - tip.offsetWidth - 4, px - tip.offsetWidth / 2)) + 'px';
    }

    function hide() {
      cross.setAttribute('opacity', 0);
      hi1.setAttribute('opacity', 0);
      hi2.setAttribute('opacity', 0);
      tip.style.opacity = '0';
    }

    svg.addEventListener('pointermove', show);
    svg.addEventListener('pointerdown', show);
    svg.addEventListener('pointerleave', hide);

    var host = el('div', [
      el('div.chart-wrap', wrap),
      el('div.chart-legend', [
        el('span', [el('span.legend-dot', { style: 'background:' + C.before }), 'リフレーム前']),
        el('span', [el('span.legend-dot', { style: 'background:' + C.after }), 'リフレーム後']),
        el('span', { text: '縦軸=感情強度 0-100 / 横軸=古い→新しい' })
      ])
    ]);
    return host;
  }

  /** 横棒（頻度）。件数を直接ラベルするので凡例は不要。 */
  function bars(items, opts) {
    opts = opts || {};
    var max = items.reduce(function (m, it) { return Math.max(m, it.value); }, 0) || 1;
    var host = el('div.bars');
    items.forEach(function (it) {
      host.appendChild(el('div.bar-row', { title: it.label + '：' + it.value + (opts.unit || '回') }, [
        el('div.bar-name', { text: it.label, title: it.label }),
        el('div.bar-track', el('div.bar-fill' + (opts.violet ? '.violet' : ''), {
          style: 'width:' + Math.round((it.value / max) * 100) + '%'
        })),
        el('div.bar-count', { text: it.value + '' })
      ]));
    });
    return host;
  }

  /** 直近 weeks 週の実施ヒートマップ */
  function heatmap(counts, weeks) {
    weeks = weeks || 12;
    var host = el('div.heat');
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    // 週の始まり（日曜）に合わせる
    var end = new Date(today);
    end.setDate(end.getDate() + (6 - end.getDay()));
    var totalDays = weeks * 7;
    var start = new Date(end);
    start.setDate(start.getDate() - totalDays + 1);

    for (var i = 0; i < totalDays; i++) {
      var d = new Date(start);
      d.setDate(start.getDate() + i);
      var key = HD.ui.dayKey(d.getTime());
      var c = counts[key] || 0;
      var lv = c === 0 ? '' : c === 1 ? '.l1' : c === 2 ? '.l2' : c <= 4 ? '.l3' : '.l4';
      var future = d.getTime() > today.getTime();
      host.appendChild(el('div.heat-cell' + lv, {
        title: (d.getMonth() + 1) + '/' + d.getDate() + '：' + (future ? '—' : c + '件'),
        style: future ? 'opacity:.25' : ''
      }));
    }
    return el('div.heat-scroll', host);
  }

  /** 折れ線の裏づけとなる表（色以外の読み口） */
  function trendTable(rows) {
    var t = el('table.data-table');
    var thead = el('thead', el('tr', [
      el('th', { text: '日時' }), el('th', { text: '前' }), el('th', { text: '後' }), el('th', { text: '差' })
    ]));
    var tbody = el('tbody');
    rows.slice().reverse().forEach(function (r) {
      var d = r.before - r.after;
      tbody.appendChild(el('tr', [
        el('td', { text: HD.ui.formatDateTime(r.ts) }),
        el('td.num', { text: r.before + '' }),
        el('td.num', { text: r.after + '' }),
        el('td.num', { text: d > 0 ? '−' + d : d < 0 ? '+' + (-d) : '±0' })
      ]));
    });
    t.appendChild(thead); t.appendChild(tbody);
    return el('div.table-wrap', t);
  }

  /** ヒートマップの読み方（凡例） */
  function heatLegend() {
    var scale = el('span.heat-legend-scale');
    ['', '.l1', '.l2', '.l3', '.l4'].forEach(function (c) {
      scale.appendChild(el('span.heat-cell' + c));
    });
    return el('div.chart-legend', [
      el('span', { text: '記録数' }),
      el('span', [el('span', { text: '少' }), scale, el('span', { text: '多' })])
    ]);
  }

  HD.charts = {
    heatLegend: heatLegend,
    reframeTrend: reframeTrend,
    bars: bars,
    heatmap: heatmap,
    trendTable: trendTable,
    seriesColors: seriesColors
  };

})(window.HD = window.HD || {});
