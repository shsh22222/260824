/* dashboard.js — 認知ログと可視化、設定 */
(function (HD) {
  'use strict';

  var el = HD.ui.el, clear = HD.ui.clear;
  var DAY = 24 * 3600 * 1000;

  HD.views = HD.views || {};

  /* ============================== ログ ================================ */

  HD.views.log = function (view) {
    var d = HD.Store.data;
    var timeline = HD.Store.timeline();

    view.appendChild(el('div.page-head', [
      el('h1.page-title', { text: '認知ログ' }),
      el('p.page-lead', { text: '記録は自分のパターンを見るためにある。どの歪みが繰り返し出るか、どのレンズを使っていないかが、次に鍛える場所になる。' })
    ]));

    if (!timeline.length) {
      view.appendChild(el('div.empty', [
        el('div', { text: 'まだ記録がありません。' }),
        el('div', { style: 'margin-top:12px' }, [
          el('button.btn.btn-sm.btn-primary', {
            type: 'button', text: '即時リフレームを1回やってみる',
            onclick: function () { HD.ui.go('reframe'); }
          })
        ])
      ]));
      return;
    }

    view.appendChild(kpis(d, timeline));

    /* --- 推移 --- */
    var trendRows = d.reframes.slice()
      .sort(function (a, b) { return a.ts - b.ts; })      // 古い→新しい
      .slice(-30)
      .map(function (r) { return { ts: r.ts, before: r.before, after: r.after }; });
    if (trendRows.length >= 1) {
      var tableShown = false;
      var tableHost = el('div');
      var toggle = el('button.btn.btn-sm.btn-ghost', {
        type: 'button', text: '表で見る',
        onclick: function () {
          tableShown = !tableShown;
          clear(tableHost);
          if (tableShown) tableHost.appendChild(HD.charts.trendTable(trendRows));
          toggle.textContent = tableShown ? '表を隠す' : '表で見る';
        }
      });
      view.appendChild(el('div.card', [
        el('div.card-title', [
          'リフレーム前後の感情強度',
          el('span.count', { text: '直近' + trendRows.length + '件' }),
          el('span.section-actions', toggle)
        ]),
        HD.charts.reframeTrend(trendRows),
        tableHost
      ]));
    }

    /* --- 歪みの頻度 --- */
    var distCounts = {};
    d.reframes.forEach(function (r) {
      (r.distortions || []).forEach(function (id) { distCounts[id] = (distCounts[id] || 0) + 1; });
    });
    var distItems = Object.keys(distCounts).map(function (id) {
      var def = HD.distortionById(id);
      return { label: def ? def.label : id, value: distCounts[id] };
    }).sort(function (a, b) { return b.value - a.value; });

    if (distItems.length) {
      var top = distItems[0];
      var topDef = HD.DISTORTIONS.filter(function (x) { return x.label === top.label; })[0];
      view.appendChild(el('div.card', [
        el('div.card-title', [
          '繰り返し出ている思考のクセ',
          el('span.count', { text: distItems.length + '種' })
        ]),
        HD.charts.bars(distItems),
        topDef ? el('p.small.faint', { style: 'margin-top:12px', text:
          '最頻は「' + topDef.label + '」（' + top.value + '回）。次に出たときは、この問いを先に置いてください — ' + topDef.counter } ) : null
      ]));
    }

    /* --- レンズの使用 --- */
    var lensCounts = {};
    d.lensRuns.forEach(function (r) { lensCounts[r.lensId] = (lensCounts[r.lensId] || 0) + 1; });
    var used = HD.LENSES.filter(function (l) { return lensCounts[l.id]; })
      .map(function (l) { return { label: l.name, value: lensCounts[l.id] }; })
      .sort(function (a, b) { return b.value - a.value; });
    var unused = HD.LENSES.filter(function (l) { return !lensCounts[l.id]; });

    if (d.lensRuns.length) {
      view.appendChild(el('div.card', [
        el('div.card-title', [
          '使ったレンズ',
          el('span.count', { text: used.length + ' / ' + HD.LENSES.length + '枚' })
        ]),
        HD.charts.bars(used, { violet: true }),
        unused.length ? el('p.small.faint', { style: 'margin-top:12px', text:
          'まだ使っていない：' + unused.map(function (l) { return l.name; }).join('、') } ) : null
      ]));
    }

    /* --- 実施ヒートマップ --- */
    var dayCounts = {};
    timeline.forEach(function (t) {
      var k = HD.ui.dayKey(t.ts);
      dayCounts[k] = (dayCounts[k] || 0) + 1;
    });
    view.appendChild(el('div.card', [
      el('div.card-title', { text: '直近12週の実施' }),
      HD.charts.heatmap(dayCounts, 12),
      HD.charts.heatLegend()
    ]));

    /* --- 記録一覧 --- */
    var listHost = el('div');
    var filter = 'all';
    var listCard = el('div.card', [
      el('div.card-title', [
        '記録',
        el('span.count', { text: timeline.length + '件' }),
        el('span.section-actions', HD.ui.chips({
          items: [
            { id: 'all', label: 'すべて' },
            { id: 'reframe', label: 'リフレーム' },
            { id: 'lens', label: 'レンズ' },
            { id: 'deep', label: '深掘り' }
          ],
          value: ['all'],
          multi: false,
          onchange: function (id) { filter = id || 'all'; paintList(); }
        }))
      ]),
      listHost
    ]);
    view.appendChild(listCard);

    function paintList() {
      clear(listHost);
      var rows = timeline.filter(function (t) { return filter === 'all' || t.kind === filter; });
      if (!rows.length) {
        listHost.appendChild(el('div.empty', { text: '該当する記録はありません。' }));
        return;
      }
      rows.slice(0, 100).forEach(function (t) { listHost.appendChild(entry(t)); });
      if (rows.length > 100) {
        listHost.appendChild(el('p.small.faint', { style: 'margin-top:10px',
          text: '最新100件を表示しています（全' + rows.length + '件）。' }));
      }
    }
    paintList();
  };

  /* ------------------------------ KPI -------------------------------- */

  function kpis(d, timeline) {
    var now = Date.now();
    var weekCount = timeline.filter(function (t) { return now - t.ts < 7 * DAY; }).length;
    var streak = currentStreak(timeline);

    var deltas = d.reframes.map(function (r) { return r.before - r.after; });
    var avg = deltas.length
      ? Math.round(deltas.reduce(function (a, b) { return a + b; }, 0) / deltas.length)
      : null;

    return el('div.kpi-grid', [
      kpi('今週の実施', weekCount, '回'),
      kpi('連続日数', streak, '日'),
      kpi('平均の低下幅', avg === null ? '—' : (avg > 0 ? '−' + avg : '' + avg), avg === null ? '' : 'pt', avg !== null && avg > 0),
      kpi('登録した信念', d.beliefs.length, '件')
    ]);
  }

  function kpi(label, value, unit, accent) {
    return el('div.kpi', [
      el('div.kpi-label', { text: label }),
      el('div.kpi-value' + (accent ? '.accent' : ''), [
        String(value),
        unit ? el('span.kpi-unit', { text: unit }) : null
      ])
    ]);
  }

  function currentStreak(timeline) {
    if (!timeline.length) return 0;
    var days = {};
    timeline.forEach(function (t) { days[HD.ui.dayKey(t.ts)] = true; });
    var cursor = new Date();
    cursor.setHours(0, 0, 0, 0);
    // 今日まだ記録がなければ、昨日から数える
    if (!days[HD.ui.dayKey(cursor.getTime())]) cursor.setDate(cursor.getDate() - 1);
    var n = 0;
    while (days[HD.ui.dayKey(cursor.getTime())]) {
      n++;
      cursor.setDate(cursor.getDate() - 1);
    }
    return n;
  }

  /* ---------------------------- 記録カード ---------------------------- */

  var KIND_LABEL = { reframe: 'リフレーム', lens: 'レンズ', deep: '深掘り' };

  function entry(t) {
    var r = t.rec;
    var title = t.kind === 'reframe' ? (r.fact || r.thought || '')
      : t.kind === 'lens' ? ((r.lensName ? r.lensName + '：' : '') + (r.shift || r.situation || ''))
      : (r.coreBelief || r.seed || '');

    var body = el('div.entry-body', { style: 'display:none' });
    var built = false;

    var head = el('button.entry-head', {
      type: 'button', 'aria-expanded': 'false',
      onclick: function () {
        var open = body.style.display !== 'none';
        if (!open && !built) { buildBody(t, body); built = true; }
        body.style.display = open ? 'none' : '';
        head.setAttribute('aria-expanded', open ? 'false' : 'true');
      }
    }, [
      el('span.entry-kind.k-' + t.kind, { text: KIND_LABEL[t.kind] }),
      el('span.entry-title', { text: title || '(記述なし)' }),
      t.kind === 'reframe'
        ? el('span.entry-time', { text: (r.before - r.after) > 0 ? '−' + (r.before - r.after) : '±0' })
        : null,
      el('span.entry-time', { text: HD.ui.relativeTime(t.ts) })
    ]);

    return el('div.entry', [head, body]);
  }

  function dl(pairs) {
    var d = el('dl.def-list');
    pairs.forEach(function (p) {
      if (!p[1]) return;
      d.appendChild(el('dt', { text: p[0] }));
      d.appendChild(el('dd', { text: p[1] }));
    });
    return d;
  }

  function buildBody(t, host) {
    var r = t.rec;
    if (t.kind === 'reframe') {
      var names = (r.distortions || []).map(function (id) {
        var def = HD.distortionById(id); return def ? def.label : id;
      }).join('、');
      host.appendChild(dl([
        ['出来事', r.fact],
        ['感情', (r.emotionLabel || '') + '　' + r.before + ' → ' + r.after],
        ['自動思考', r.thought],
        ['思考のクセ', names],
        ['支える事実', r.evidenceFor],
        ['反する事実', r.evidenceAgainst],
        ['書き換え', r.reframe],
        ['次の一手', r.nextAction ? r.nextAction + (r.span ? '（' + r.span + '）' : '') : '']
      ]));
      host.appendChild(el('p.small.faint', { style: 'margin-top:10px',
        text: '所要 ' + HD.ui.formatDuration(r.durationMs || 0) + ' / ' + HD.ui.formatDateTime(r.ts) }));
    } else if (t.kind === 'lens') {
      var lens = HD.lensById(r.lensId);
      var pairs = [['状況', r.situation]];
      if (lens) {
        lens.questions.forEach(function (q, i) {
          pairs.push([q, (r.answers && r.answers[i]) || '']);
        });
      }
      pairs.push(['切り替わった認識', r.shift]);
      host.appendChild(dl(pairs));
      host.appendChild(el('p.small.faint', { style: 'margin-top:10px', text: HD.ui.formatDateTime(r.ts) }));
    } else {
      var p2 = [['入口', r.seed]];
      (r.layers || []).forEach(function (L) { p2.push([L.q, L.a]); });
      p2.push(['中核信念', r.coreBelief]);
      p2.push(['効用', r.benefit]);
      p2.push(['コスト', r.cost]);
      p2.push(['更新版', r.updated]);
      host.appendChild(dl(p2));
      host.appendChild(el('p.small.faint', { style: 'margin-top:10px', text: HD.ui.formatDateTime(r.ts) }));
    }
  }

  /* ============================== 設定 ================================ */

  HD.views.settings = function (view) {
    view.appendChild(el('div.page-head', [
      el('h1.page-title', { text: '設定とデータ' }),
      el('p.page-lead', { text: 'このアプリは端末の中だけで動きます。書いた内容はどこにも送信されません。' })
    ]));

    /* 表示 */
    var themeCard = el('div.card');
    themeCard.appendChild(el('div.card-title', { text: '表示' }));
    themeCard.appendChild(el('div.field', [
      el('span.field-label', { text: 'テーマ' }),
      HD.ui.chips({
        items: [{ id: 'dark', label: 'ダーク' }, { id: 'light', label: 'ライト' }],
        value: [HD.Store.setting('theme') || 'dark'],
        multi: false,
        onchange: function (id) {
          if (!id) return;
          HD.Store.setting('theme', id);
          HD.applyTheme();
        }
      })
    ]));
    var secs = HD.Store.setting('timerSeconds') || 180;
    themeCard.appendChild(el('div.field', [
      el('span.field-label', { text: 'リフレームの目安時間' }),
      el('p.field-hint', { text: 'この時間を超えるとタイマーの色が変わります。掘りすぎを止めるための目印です。' }),
      HD.ui.chips({
        items: [
          { id: '60', label: '1分' }, { id: '180', label: '3分' },
          { id: '300', label: '5分' }, { id: '600', label: '10分' }
        ],
        value: [String(secs)],
        multi: false,
        onchange: function (id) { if (id) HD.Store.setting('timerSeconds', parseInt(id, 10)); }
      })
    ]));
    view.appendChild(themeCard);

    /* データ */
    var dataCard = el('div.card');
    dataCard.appendChild(el('div.card-title', { text: 'データ' }));
    dataCard.appendChild(el('p.small.muted', {
      text: '記録は ' + HD.Store.countRecords() + ' 件。保存先はこのブラウザの localStorage です。' +
        'ブラウザのデータを消すと記録も消えるので、定期的に書き出してください。'
    }));

    if (!HD.Store.persistent()) {
      dataCard.appendChild(el('div.notice', { style: 'margin-top:12px', text:
        'このブラウザでは保存領域が使えません（プライベートモードなどの可能性）。タブを閉じると記録は失われます。' }));
    }

    var fileInput = el('input', { type: 'file', accept: '.json,application/json', style: 'display:none' });
    fileInput.addEventListener('change', function () {
      var f = fileInput.files && fileInput.files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var res = HD.Store.importJSON(String(reader.result), 'merge');
          HD.ui.toast(res.added + ' 件を読み込みました');
          HD.ui.renderRoute();
        } catch (e) {
          HD.ui.toast('読み込めませんでした（JSON形式を確認してください）', 'error');
        }
      };
      reader.readAsText(f);
      fileInput.value = '';
    });

    dataCard.appendChild(el('div.btn-row', { style: 'margin-top:14px' }, [
      el('button.btn', { type: 'button', text: '⭳ JSONで書き出す', onclick: exportFile }),
      el('button.btn', { type: 'button', text: '⭱ 読み込む（追記）', onclick: function () { fileInput.click(); } }),
      fileInput
    ]));
    dataCard.appendChild(el('hr.divider'));
    dataCard.appendChild(el('div.btn-row', [
      el('button.btn.btn-sm.btn-danger', {
        type: 'button', text: 'すべての記録を削除',
        onclick: function () {
          HD.ui.confirmDialog('すべての記録を削除しますか',
            'リフレーム・レンズ・深掘り・信念のすべてが消えます。元に戻せません。先に書き出しておくことをおすすめします。',
            '削除する').then(function (ok) {
              if (!ok) return;
              HD.Store.clearAll();
              HD.applyTheme();
              HD.ui.toast('削除しました');
              HD.ui.renderRoute();
            });
        }
      })
    ]));
    view.appendChild(dataCard);

    /* 使い方 */
    var helpCard = el('div.card');
    helpCard.appendChild(el('div.card-title', { text: '使い分け' }));
    helpCard.appendChild(dl([
      ['即時リフレーム', '感情が動いた直後。3分以内。掘らずに、事実へ戻して次の行動を決めるためだけに使う。'],
      ['世界認識レンズ', '感情が落ち着いた後や、判断に迷っているとき。同じ状況に2枚以上あてると効く。'],
      ['深掘りセッション', '同じパターンが3回以上繰り返したとき。落ち着いた時間に、15分ほどかけて降りる。'],
      ['認知ログ', '週に1回。どの歪みが多いか、どのレンズを使っていないかを見る。']
    ]));
    helpCard.appendChild(el('p.small.faint', { style: 'margin-top:14px', text:
      'このアプリは自己点検のための道具で、医療的な診断や治療にあたるものではありません。強い不調が続くときは専門家に相談してください。' }));
    view.appendChild(helpCard);
  };

  function exportFile() {
    var text = HD.Store.exportJSON();
    var blob = new Blob([text], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var d = new Date();
    var name = 'human-deepdive-' + d.getFullYear() + HD.ui.pad(d.getMonth() + 1) + HD.ui.pad(d.getDate()) + '.json';
    var a = el('a', { href: url, download: name });
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    HD.ui.toast('書き出しました');
  }

})(window.HD = window.HD || {});
