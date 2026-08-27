/* dashboard.js — 認知ログと可視化、設定
 *
 * パネルの指摘を反映した点：
 *  - 単発の前後差は平均回帰を含む。指標としてそのまま信用させない注記を置く
 *  - 連続日数は目的ではないと明示する（続けること自体が義務になると逆効果）
 *  - 「状況側の課題」を独立させ、リフレームで消化しない
 *  - 反芻（同じテーマが下がらない）を検出して知らせる
 */
(function (HD) {
  'use strict';

  var el = HD.ui.el, clear = HD.ui.clear;
  var DAY = 24 * 3600 * 1000;

  HD.views = HD.views || {};

  HD.views.log = function (view, params) {
    var d = HD.Store.data;
    var timeline = HD.Store.timeline();

    view.appendChild(el('div.page-head', [
      el('h1.page-title', { text: '認知ログ' }),
      el('p.page-lead', { text: '記録は自分のパターンを見るためにある。何が繰り返し出るか、何を使っていないかが、次に鍛える場所になる。' })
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

    /* --- 反芻の注意 --- */
    var stuck = stuckThemes(d.reframes);
    if (stuck.length || params.notice === 'rumination') {
      var head = stuck.length ? stuck[0] : null;
      view.appendChild(el('div.alert', [
        el('div.alert-title', { text: head
          ? '「' + head.theme + '」が ' + head.count + ' 回、強度が下がりにくい状態です'
          : '同じテーマが繰り返しています' }),
        el('p.alert-body', { text: HD.RUMINATION.message })
      ]));
    }

    view.appendChild(kpis(d, timeline));

    /* --- 推移 --- */
    var trendRows = d.reframes.slice()
      .sort(function (a, b) { return a.ts - b.ts; })
      .slice(-30)
      .map(function (r) { return { ts: r.ts, before: r.before, after: r.after }; });

    if (trendRows.length) {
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
        tableHost,
        el('p.small.faint', { style: 'margin-top:12px', text:
          '1回の下げ幅は、時間経過だけでも起きます（強い状態は放っておいても下がる）。' +
          '見るべきは単発の差ではなく、同じテーマの「開始時の強度」が週をまたいで下がっているかです。' })
      ]));
    }

    /* --- テーマの再発 --- */
    var themes = themeStats(d.reframes);
    if (themes.length) {
      view.appendChild(el('div.card', [
        el('div.card-title', ['繰り返し出ているテーマ', el('span.count', { text: themes.length + '件' })]),
        HD.charts.bars(themes.map(function (t) { return { label: t.theme, value: t.count }; })),
        el('div.theme-detail', themes.slice(0, 5).map(function (t) {
          return el('div.theme-row', [
            el('span.theme-name', { text: t.theme }),
            el('span.theme-stat', { text: '開始時の強度 ' + t.firstAvg + ' → ' + t.lastAvg }),
            el('span.theme-trend' + (t.lastAvg < t.firstAvg ? '.is-good' : ''), {
              text: t.lastAvg < t.firstAvg ? '軽くなっている' : '変わっていない'
            })
          ]);
        })),
        el('p.small.faint', { style: 'margin-top:10px', text:
          '前半と後半で、そのテーマに入るときの強度を比べています。ここが下がっていれば効いています。' })
      ]));
    }

    /* --- 思考のクセ --- */
    var distItems = distortionStats(d.reframes);
    if (distItems.length) {
      var top = HD.distortionById(distItems[0].id);
      view.appendChild(el('div.card', [
        el('div.card-title', ['繰り返し出ている思考のクセ', el('span.count', { text: distItems.length + '種' })]),
        HD.charts.bars(distItems.map(function (x) { return { label: x.label, value: x.value }; })),
        top ? el('div.prompt-list', { style: 'margin-top:12px' }, [
          el('div.prompt-item', [
            el('div.prompt-item-label', { text: '最頻：' + top.label + '（' + distItems[0].value + '回）' }),
            el('div.prompt-item-text', { text: top.counter })
          ])
        ]) : null,
        top && top.lenses && top.lenses.length ? el('p.small.faint', { style: 'margin-top:10px', text:
          '効きやすいレンズ：' + top.lenses.map(function (id) {
            var l = HD.lensById(id); return l ? l.name : id;
          }).join('、') }) : null
      ]));
    }

    /* --- 状況側の課題 --- */
    var signals = d.reframes.filter(function (r) {
      return (r.kind === 'signal' || r.kind === 'both') && r.signalChange;
    });
    if (signals.length) {
      view.appendChild(el('div.card', [
        el('div.card-title', ['状況側の課題', el('span.count', { text: signals.length + '件' })]),
        el('p.small.muted', { style: 'margin-bottom:12px', text:
          '「考え方の問題ではない」と自分で判定したものです。ここは書き換えでは消えません。' }),
        el('div.review-list', signals.slice(0, 8).map(function (r) {
          return el('div.review-item.signal-item', [
            el('span.t', [
              el('span.signal-change', { text: r.signalChange }),
              r.signalWho ? el('span.signal-who', { text: '→ ' + r.signalWho }) : null
            ]),
            el('span.entry-time', { text: HD.ui.relativeTime(r.ts) })
          ]);
        }))
      ]));
    }

    /* --- レンズ（系統別） --- */
    if (d.lensRuns.length) {
      var lensCounts = {};
      d.lensRuns.forEach(function (r) { lensCounts[r.lensId] = (lensCounts[r.lensId] || 0) + 1; });
      var famRows = HD.LENS_FAMILIES.map(function (fam) {
        var list = HD.lensesByFamily(fam.id);
        var used = list.filter(function (l) { return lensCounts[l.id]; });
        var n = list.reduce(function (a, l) { return a + (lensCounts[l.id] || 0); }, 0);
        return { fam: fam, used: used.length, total: list.length, count: n };
      });
      var neverUsed = HD.LENSES.filter(function (l) { return !lensCounts[l.id]; });
      var weakest = famRows.slice().sort(function (a, b) { return a.count - b.count; })[0];

      view.appendChild(el('div.card', [
        el('div.card-title', ['レンズの使い方', el('span.count', {
          text: HD.LENSES.filter(function (l) { return lensCounts[l.id]; }).length + ' / ' + HD.LENSES.length + '枚'
        })]),
        HD.charts.bars(famRows.map(function (f) {
          return { label: f.fam.name, value: f.count };
        }), { violet: true }),
        el('div.fam-cover', famRows.map(function (f) {
          return el('span.fam-cover-item', { text: f.fam.name + ' ' + f.used + '/' + f.total });
        })),
        weakest && weakest.count === 0 ? el('p.small.faint', { style: 'margin-top:10px', text:
          '「' + weakest.fam.name + '」の系統をまだ使っていません。' + weakest.fam.when + '——という状態のときに開いてください。' } ) : null,
        neverUsed.length ? el('p.small.faint', { style: 'margin-top:6px', text:
          '未使用：' + neverUsed.map(function (l) { return l.name; }).join('、') } ) : null
      ]));
    }

    /* --- 価値と強み（拡張から） --- */
    if (d.expansions.length) {
      var valCounts = {};
      var strCounts = {};
      d.expansions.forEach(function (e) {
        (e.valueIds || []).forEach(function (id) { valCounts[id] = (valCounts[id] || 0) + 1; });
        (e.items || []).forEach(function (it) {
          if (it.strength) strCounts[it.strength] = (strCounts[it.strength] || 0) + 1;
        });
      });
      var valItems = HD.VALUES.filter(function (v) { return valCounts[v.id]; })
        .map(function (v) { return { label: v.label, value: valCounts[v.id] }; })
        .sort(function (a, b) { return b.value - a.value; });
      var strItems = Object.keys(strCounts)
        .map(function (k) { return { label: k, value: strCounts[k] }; })
        .sort(function (a, b) { return b.value - a.value; }).slice(0, 6);
      var quiet = HD.VALUES.filter(function (v) { return !valCounts[v.id]; });

      view.appendChild(el('div.card', [
        el('div.card-title', ['沿えていた価値', el('span.count', { text: d.expansions.length + '日分' })]),
        valItems.length ? HD.charts.bars(valItems, { unit: '日' }) : el('p.small.faint', { text: '記録がありません。' }),
        strItems.length ? el('div', { style: 'margin-top:16px' }, [
          el('div.card-title', { text: '効いた強み' }),
          HD.charts.bars(strItems, { violet: true, unit: '回' })
        ]) : null,
        quiet.length ? el('p.small.faint', { style: 'margin-top:12px', text:
          'まだ一度も選ばれていない価値：' + quiet.map(function (v) { return v.label; }).join('、') +
          '。関心がないのか、日々の中で置き去りになっているのかは、分けて考える価値があります。' } ) : null
      ]));
    }

    /* --- リズム（時間帯とヒートマップ） --- */
    var hourItems = hourBuckets(d.reframes);
    var dayCounts = {};
    timeline.forEach(function (t) {
      var k = HD.ui.dayKey(t.ts);
      dayCounts[k] = (dayCounts[k] || 0) + 1;
    });
    var peak = hourItems.slice().sort(function (a, b) { return b.value - a.value; })[0];

    view.appendChild(el('div.card', [
      el('div.card-title', { text: 'リズム' }),
      hourItems.some(function (h) { return h.value; }) ? el('div', [
        el('p.small.muted', { style: 'margin-bottom:10px', text: '感情が動いた時間帯' }),
        HD.charts.bars(hourItems),
        peak && peak.value >= 3 ? el('p.small.faint', { style: 'margin-top:8px', text:
          peak.label + ' に集中しています。この帯に会議や重い判断が寄っていないか、' +
          '食事と睡眠が絡んでいないかを一度確かめる価値があります。' } ) : null,
        el('hr.divider')
      ]) : null,
      el('p.small.muted', { style: 'margin-bottom:10px', text: '直近12週の実施' }),
      HD.charts.heatmap(dayCounts, 12),
      HD.charts.heatLegend()
    ]));

    /* --- 記録一覧 --- */
    var listHost = el('div');
    var filter = 'all';
    view.appendChild(el('div.card', [
      el('div.card-title', [
        '記録', el('span.count', { text: timeline.length + '件' }),
        el('span.section-actions', HD.ui.chips({
          items: [
            { id: 'all', label: 'すべて' },
            { id: 'reframe', label: 'リフレーム' },
            { id: 'lens', label: 'レンズ' },
            { id: 'deep', label: '深掘り' },
            { id: 'expand', label: '拡張' }
          ],
          value: ['all'], multi: false,
          onchange: function (id) { filter = id || 'all'; paintList(); }
        }))
      ]),
      listHost
    ]));

    function paintList() {
      clear(listHost);
      var rows = timeline.filter(function (t) { return filter === 'all' || t.kind === filter; });
      if (!rows.length) { listHost.appendChild(el('div.empty', { text: '該当する記録はありません。' })); return; }
      rows.slice(0, 100).forEach(function (t) { listHost.appendChild(entry(t)); });
      if (rows.length > 100) {
        listHost.appendChild(el('p.small.faint', { style: 'margin-top:10px',
          text: '最新100件を表示しています（全' + rows.length + '件）。' }));
      }
    }
    paintList();
  };

  /* ------------------------------ 集計 -------------------------------- */

  function kpis(d, timeline) {
    var now = Date.now();
    var weekCount = timeline.filter(function (t) { return now - t.ts < 7 * DAY; }).length;
    var streak = currentStreak(timeline);
    var deltas = d.reframes.map(function (r) { return r.before - r.after; });
    var avg = deltas.length ? Math.round(deltas.reduce(function (a, b) { return a + b; }, 0) / deltas.length) : null;

    return el('div', [
      el('div.kpi-grid', [
        kpi('今週の実施', weekCount, '回'),
        kpi('記録した日（連続）', streak, '日'),
        kpi('平均の低下幅', avg === null ? '—' : (avg > 0 ? '−' + avg : '' + avg), avg === null ? '' : 'pt', avg !== null && avg > 0),
        kpi('拡張の記録', d.expansions.length, '日')
      ]),
      el('p.small.faint', { style: 'margin:-4px 0 14px', text:
        '連続日数は目的ではありません。途切れた日を取り返そうとするより、必要な日に開けるほうが大事です。' })
    ]);
  }

  function kpi(label, value, unit, accent) {
    return el('div.kpi', [
      el('div.kpi-label', { text: label }),
      el('div.kpi-value' + (accent ? '.accent' : ''), [
        String(value), unit ? el('span.kpi-unit', { text: unit }) : null
      ])
    ]);
  }

  function currentStreak(timeline) {
    if (!timeline.length) return 0;
    var days = {};
    timeline.forEach(function (t) { days[HD.ui.dayKey(t.ts)] = true; });
    var cursor = new Date();
    cursor.setHours(0, 0, 0, 0);
    if (!days[HD.ui.dayKey(cursor.getTime())]) cursor.setDate(cursor.getDate() - 1);
    var n = 0;
    while (days[HD.ui.dayKey(cursor.getTime())]) {
      n++;
      cursor.setDate(cursor.getDate() - 1);
    }
    return n;
  }

  function distortionStats(reframes) {
    var counts = {};
    reframes.forEach(function (r) {
      (r.distortions || []).forEach(function (id) { counts[id] = (counts[id] || 0) + 1; });
    });
    return Object.keys(counts).map(function (id) {
      var def = HD.distortionById(id);
      return { id: id, label: def ? def.label : id, value: counts[id] };
    }).sort(function (a, b) { return b.value - a.value; });
  }

  /** テーマごとの回数と、前半／後半の「開始時の強度」平均 */
  function themeStats(reframes) {
    var byTheme = {};
    reframes.forEach(function (r) {
      if (!r.theme) return;
      (byTheme[r.theme] = byTheme[r.theme] || []).push(r);
    });
    return Object.keys(byTheme).map(function (theme) {
      var rows = byTheme[theme].slice().sort(function (a, b) { return a.ts - b.ts; });
      var half = Math.max(1, Math.floor(rows.length / 2));
      return {
        theme: theme,
        count: rows.length,
        firstAvg: avgBefore(rows.slice(0, half)),
        lastAvg: avgBefore(rows.slice(-half))
      };
    }).filter(function (t) { return t.count >= 2; })
      .sort(function (a, b) { return b.count - a.count; });
  }

  function avgBefore(rows) {
    if (!rows.length) return 0;
    return Math.round(rows.reduce(function (a, r) { return a + r.before; }, 0) / rows.length);
  }

  /** 同じテーマが繰り返し出ていて、強度が下がっていないもの */
  function stuckThemes(reframes) {
    var cfg = HD.RUMINATION;
    var since = Date.now() - cfg.windowDays * DAY;
    var byTheme = {};
    reframes.forEach(function (r) {
      if (!r.theme || r.ts < since) return;
      (byTheme[r.theme] = byTheme[r.theme] || []).push(r);
    });
    return Object.keys(byTheme).map(function (theme) {
      var rows = byTheme[theme];
      var avg = rows.reduce(function (a, r) { return a + (r.before - r.after); }, 0) / rows.length;
      return { theme: theme, count: rows.length, avgDrop: Math.round(avg) };
    }).filter(function (t) {
      return t.count >= cfg.minOccurrences && t.avgDrop <= cfg.maxAvgDrop;
    }).sort(function (a, b) { return b.count - a.count; });
  }

  var HOUR_BUCKETS = [
    { label: '深夜 0-6', from: 0, to: 6 },
    { label: '朝 6-9', from: 6, to: 9 },
    { label: '午前 9-12', from: 9, to: 12 },
    { label: '昼 12-15', from: 12, to: 15 },
    { label: '午後 15-18', from: 15, to: 18 },
    { label: '夕 18-21', from: 18, to: 21 },
    { label: '夜 21-24', from: 21, to: 24 }
  ];

  function hourBuckets(reframes) {
    return HOUR_BUCKETS.map(function (b) {
      var rows = reframes.filter(function (r) {
        var h = new Date(r.ts).getHours();
        return h >= b.from && h < b.to;
      });
      return { label: b.label, value: rows.length };
    });
  }

  /* ---------------------------- 記録カード ---------------------------- */

  var KIND_LABEL = { reframe: 'リフレーム', lens: 'レンズ', deep: '深掘り', expand: '拡張' };

  function entry(t) {
    var r = t.rec;
    var title =
      t.kind === 'reframe' ? (r.theme ? '[' + r.theme + '] ' : '') + (r.fact || r.thought || '')
      : t.kind === 'lens' ? ((r.lensName ? r.lensName + '：' : '') + (r.shift || r.situation || ''))
      : t.kind === 'deep' ? (r.coreBelief || r.seed || '')
      : ((r.items && r.items[0] && r.items[0].good) || '');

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
      t.kind === 'reframe' && (r.kind === 'signal' || r.kind === 'both')
        ? el('span.entry-kind.k-signal', { text: '状況' }) : null,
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

  var KIND_TEXT = { distortion: '思考のクセ', signal: '状況からの警告', both: '両方' };

  function buildBody(t, host) {
    var r = t.rec;
    if (t.kind === 'reframe') {
      var names = (r.distortions || []).map(function (id) {
        var def = HD.distortionById(id); return def ? def.label : id;
      }).join('、');
      var value = r.valueId ? (HD.VALUES.filter(function (v) { return v.id === r.valueId; })[0] || {}).label : '';
      host.appendChild(dl([
        ['テーマ', r.theme],
        ['出来事', r.fact],
        ['感情', (r.emotionLabel || '') + '　' + r.before + ' → ' + r.after +
          (r.bodySpot ? '　（' + r.bodySpot + '）' : '') + (r.regulated ? '　※先に整えた' : '')],
        ['自動思考', r.thought],
        ['扱い', KIND_TEXT[r.kind] || ''],
        ['思考のクセ', names],
        ['支える事実', r.evidenceFor],
        ['反する事実', r.evidenceAgainst],
        ['書き換え', r.reframe],
        ['状況側で変えること', r.signalChange],
        ['誰に何を', r.signalWho],
        ['次の一手', r.nextAction ? r.nextAction + (r.span ? '（' + r.span + '）' : '') : ''],
        ['大事にした価値', value]
      ]));
      host.appendChild(el('p.small.faint', { style: 'margin-top:10px',
        text: (r.mode === 'quick' ? 'クイック / ' : '') + '所要 ' +
          HD.ui.formatDuration(r.durationMs || 0) + ' / ' + HD.ui.formatDateTime(r.ts) }));
    } else if (t.kind === 'lens') {
      var lens = HD.lensById(r.lensId);
      var pairs = [['状況', r.situation]];
      if (lens) lens.questions.forEach(function (q, i) { pairs.push([q, (r.answers && r.answers[i]) || '']); });
      pairs.push(['切り替わった認識', r.shift]);
      host.appendChild(dl(pairs));
      host.appendChild(el('p.small.faint', { style: 'margin-top:10px', text: HD.ui.formatDateTime(r.ts) }));
    } else if (t.kind === 'deep') {
      var p2 = [['入口', r.seed]];
      (r.layers || []).forEach(function (L) { p2.push([L.q, L.a]); });
      p2.push(['中核信念', r.coreBelief], ['効用', r.benefit], ['コスト', r.cost], ['更新版', r.updated]);
      host.appendChild(dl(p2));
      host.appendChild(el('p.small.faint', { style: 'margin-top:10px', text: HD.ui.formatDateTime(r.ts) }));
    } else {
      var p3 = [];
      (r.items || []).forEach(function (it, i) {
        p3.push([(i + 1) + '. うまくいったこと', it.good]);
        if (it.why) p3.push(['　自分がしたこと', it.why]);
        if (it.strength) p3.push(['　効いた強み', it.strength]);
      });
      var vals = (r.valueIds || []).map(function (id) {
        var v = HD.VALUES.filter(function (x) { return x.id === id; })[0]; return v ? v.label : id;
      }).join('、');
      p3.push(['沿えていた価値', vals], ['置き去りにしたもの', r.valueGap], ['明日の一手', r.tomorrow]);
      host.appendChild(dl(p3));
      host.appendChild(el('p.small.faint', { style: 'margin-top:10px', text: HD.ui.formatDateTime(r.ts) }));
    }
  }

  /* ============================== 設定 ================================ */

  HD.views.settings = function (view) {
    view.appendChild(el('div.page-head', [
      el('h1.page-title', { text: '設定とデータ' }),
      el('p.page-lead', { text: 'このアプリは端末の中だけで動きます。書いた内容はどこにも送信されません。' })
    ]));

    var themeCard = el('div.card');
    themeCard.appendChild(el('div.card-title', { text: '表示' }));
    themeCard.appendChild(el('div.field', [
      el('span.field-label', { text: 'テーマ' }),
      HD.ui.chips({
        items: [{ id: 'dark', label: 'ダーク' }, { id: 'light', label: 'ライト' }],
        value: [HD.Store.setting('theme') || 'dark'], multi: false,
        onchange: function (id) { if (id) { HD.Store.setting('theme', id); HD.applyTheme(); } }
      })
    ]));
    var secs = HD.Store.setting('timerSeconds') || 180;
    themeCard.appendChild(el('div.field', [
      el('span.field-label', { text: 'リフレームの目安時間' }),
      el('p.field-hint', { text: 'この時間を超えるとタイマーの色が変わります。掘りすぎを止めるための目印です。' }),
      HD.ui.chips({
        items: [{ id: '60', label: '1分' }, { id: '180', label: '3分' },
                { id: '300', label: '5分' }, { id: '600', label: '10分' }],
        value: [String(secs)], multi: false,
        onchange: function (id) { if (id) HD.Store.setting('timerSeconds', parseInt(id, 10)); }
      })
    ]));
    view.appendChild(themeCard);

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
    dataCard.appendChild(el('p.small.faint', { style: 'margin-top:10px', text:
      '書き出したファイルには、書いた内容がそのまま入ります。共有ドライブに置く前に中身を確認してください。' }));
    dataCard.appendChild(el('hr.divider'));
    dataCard.appendChild(el('div.btn-row', [
      el('button.btn.btn-sm.btn-danger', {
        type: 'button', text: 'すべての記録を削除',
        onclick: function () {
          HD.ui.confirmDialog('すべての記録を削除しますか',
            'リフレーム・レンズ・深掘り・信念・拡張のすべてが消えます。元に戻せません。先に書き出しておくことをおすすめします。',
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

    var helpCard = el('div.card');
    helpCard.appendChild(el('div.card-title', { text: '使い分け' }));
    helpCard.appendChild(dl([
      ['即時リフレーム', '感情が動いた直後。強度が70を超えていたら、考える前に60秒整えるほうへ回ります。急ぐときはクイック（60秒）で。'],
      ['世界認識レンズ', '判断に迷っているとき。4系統から必要な向きを選び、同じ状況に2枚以上あてると効きます。'],
      ['深掘りセッション', '同じテーマが3回以上繰り返したとき。落ち着いた時間に15分ほど。'],
      ['拡張', '1日の終わりに2〜3分。うまくいったことと、沿えていた価値を残す側の記録です。'],
      ['認知ログ', '週に1回。テーマの再発、使っていないレンズ、状況側の課題を見ます。']
    ]));
    helpCard.appendChild(el('p.small.faint', { style: 'margin-top:14px', text:
      'このアプリは自己点検のための道具で、医療的な診断や治療にあたるものではありません。' +
      '同じテーマが下がらない状態が続くとき、眠れない・食べられない状態が2週間以上続くときは、専門家に相談してください。' }));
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
