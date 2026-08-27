/* lens.js — 世界認識レンズ
 *
 * パネルの指摘を反映した構成：
 *  - 18枚を平置きにせず、「どの向きに認識を動かすか」の4系統に畳む
 *  - 消耗しているときほど選べなくなるため、状態から2〜3枚を推薦する
 *  - 出力を求めないレンズ（観察のみ）を1枚置く
 */
(function (HD) {
  'use strict';

  var el = HD.ui.el, clear = HD.ui.clear;

  var session = null;

  function newSession() {
    return { situation: '', runIds: [], ctx: null, family: null };
  }

  /** リフレームなど他の画面から状況と状態を引き継ぐ */
  HD.lensHandoff = function (ctx) {
    if (!session) session = newSession();
    if (ctx.situation && !session.situation.trim()) session.situation = ctx.situation;
    session.ctx = {
      distortions: ctx.distortions || [],
      emotionId: ctx.emotionId || null,
      intensity: ctx.intensity
    };
  };

  HD.views = HD.views || {};

  HD.views.lens = function (view, params) {
    if (!session) session = newSession();
    var activeLens = params.l ? HD.lensById(params.l) : null;

    view.appendChild(el('div.page-head', [
      el('h1.page-title', { text: '世界認識レンズ' }),
      el('p.page-lead', { text: '事実は動かさず、載せる座標系だけを差し替える。同じ状況に複数枚あてると、最初の見え方が「現実」ではなかったことが分かる。' })
    ]));

    if (activeLens) renderWork(view, activeLens);
    else renderPick(view);
  };

  /* ------------------------------ 選択画面 ---------------------------- */

  function renderPick(view) {
    var situationCard = el('div.card');
    var f = HD.ui.field({
      label: 'いま扱う状況',
      hint: '一文でいい。レンズを当てる対象を固定する。',
      rows: 3, value: session.situation,
      placeholder: '例：来期の体制変更で、担当していた案件が別チームに移ることになった',
      oninput: function (v) { session.situation = v; paintAll(); }
    });
    situationCard.appendChild(f);
    situationCard.appendChild(el('div.btn-row', [
      el('button.btn.btn-sm.btn-ghost', {
        type: 'button', text: '状況をクリアして新しく始める',
        onclick: function () { session = newSession(); HD.ui.renderRoute(); }
      }),
      el('span.spacer'),
      el('button.btn.btn-sm', {
        type: 'button', text: '⟳ ランダムに1枚引く',
        onclick: function () {
          if (!ready()) { warn(f); return; }
          var pool = HD.LENSES.filter(function (l) { return usedLensIds().indexOf(l.id) < 0; });
          if (!pool.length) pool = HD.LENSES;
          HD.ui.go('lens?l=' + pool[Math.floor(Math.random() * pool.length)].id);
        }
      })
    ]));
    view.appendChild(situationCard);

    /* 推薦（直前のリフレームなどから状態が渡っているとき） */
    var recHost = el('div');
    view.appendChild(recHost);

    /* 系統 → レンズ */
    var famCard = el('div.card');
    famCard.appendChild(el('div.card-title', { text: 'いま必要なのは、どの向きの動きですか' }));
    var famGrid = el('div.family-grid');
    famCard.appendChild(famGrid);
    var lensHost = el('div');
    famCard.appendChild(lensHost);
    view.appendChild(famCard);

    var compareHost = el('div');
    view.appendChild(compareHost);

    function ready() { return session.situation.trim().length > 0; }
    function warn(field) { HD.ui.toast('先に状況を書いてください', 'warn'); field.input.focus(); }

    function open(lensId) {
      if (!ready()) { warn(f); return; }
      HD.ui.go('lens?l=' + lensId);
    }

    function paintRecommendations() {
      clear(recHost);
      if (!session.ctx) return;
      var recs = HD.recommendLenses(session.ctx).slice(0, 3);
      if (!recs.length) return;
      var card = el('div.card');
      card.appendChild(el('div.card-title', { text: 'いまの状態から見て、効きやすい順' }));
      recs.forEach(function (r) {
        card.appendChild(el('button.rec-item', {
          type: 'button', onclick: function () { open(r.lens.id); }
        }, [
          el('span.rec-glyph', { text: r.lens.glyph }),
          el('span.rec-body', [
            el('span.rec-name', { text: r.lens.name }),
            el('span.rec-why', { text: r.reason || r.lens.tag })
          ]),
          el('span.rec-go', { text: '→' })
        ]));
      });
      recHost.appendChild(card);
    }

    function paintFamilies() {
      clear(famGrid);
      HD.LENS_FAMILIES.forEach(function (fam) {
        var on = session.family === fam.id;
        famGrid.appendChild(el('button.family-card' + (on ? '.is-on' : ''), {
          type: 'button',
          'aria-pressed': on ? 'true' : 'false',
          onclick: function () {
            session.family = (session.family === fam.id) ? null : fam.id;
            paintFamilies(); paintLenses();
          }
        }, [
          el('div.family-top', [
            el('span.family-glyph', { text: fam.glyph }),
            el('span.family-name', { text: fam.name })
          ]),
          el('span.family-tag', { text: fam.tag }),
          el('span.family-when', { text: fam.when })
        ]));
      });
    }

    function paintLenses() {
      clear(lensHost);
      var fam = session.family ? HD.familyById(session.family) : null;
      var list = fam ? HD.lensesByFamily(fam.id) : HD.LENSES;
      if (fam) {
        lensHost.appendChild(el('p.family-note', { text: fam.note }));
      } else {
        lensHost.appendChild(el('p.family-note', { text:
          '系統を選ぶと絞り込めます。下は18枚すべてです。' }));
      }
      var used = usedLensIds();
      var grid = el('div.lens-grid');
      list.forEach(function (l) {
        var isUsed = used.indexOf(l.id) >= 0;
        grid.appendChild(el('button.lens-card' + (isUsed ? '.is-used' : ''), {
          type: 'button', onclick: function () { open(l.id); }
        }, [
          el('div.lens-card-top', [
            el('span.lens-card-glyph', { text: l.glyph }),
            el('span.lens-card-name', { text: l.name })
          ]),
          el('span.lens-card-tag', { text: l.tag }),
          l.free ? el('span.lens-card-free', { text: '書かなくてよい' }) : null,
          isUsed ? el('span.lens-card-used', { text: '✓ この状況に適用済み' }) : null
        ]));
      });
      lensHost.appendChild(grid);
    }

    function paintAll() { paintRecommendations(); paintFamilies(); paintLenses(); paintCompare(compareHost); }

    paintFamilies();
    paintLenses();
    paintRecommendations();
    paintCompare(compareHost);
  }

  function usedLensIds() {
    return session.runIds.map(function (id) {
      var r = HD.Store.find('lensRuns', id);
      return r ? r.lensId : null;
    }).filter(Boolean);
  }

  /* ------------------------------ 作業画面 ---------------------------- */

  function renderWork(view, lens) {
    var answers = ['', '', ''];
    var shift = '';
    var fam = HD.familyById(lens.family);

    var card = el('div.card');
    card.appendChild(el('div.lens-header', [
      el('div.lens-header-glyph', { text: lens.glyph }),
      el('div', [
        el('div.lens-header-name', { text: lens.name + 'レンズ' }),
        el('div.lens-header-tag', { text: lens.tag }),
        fam ? el('div.lens-header-fam', { text: fam.glyph + ' ' + fam.name }) : null
      ])
    ]));
    card.appendChild(el('p.lens-def', { text: lens.def }));
    if (session.situation.trim()) {
      card.appendChild(el('div.situation-box', { text: session.situation }));
    }
    card.appendChild(el('div.lens-output', [
      el('div', [el('b', { text: '出力の型：' }), lens.output]),
      lens.source ? el('div.lens-source', { text: '系譜：' + lens.source }) : null
    ]));
    view.appendChild(card);

    var qCard = el('div.card');
    lens.questions.forEach(function (q, i) {
      qCard.appendChild(HD.ui.field({
        label: (i + 1) + '. ' + q,
        rows: 3, optional: lens.free,
        oninput: function (v) { answers[i] = v; refresh(); }
      }));
    });
    view.appendChild(qCard);

    var shiftCard = el('div.card');
    if (lens.free) {
      shiftCard.appendChild(el('div.notice', { text:
        'このレンズは結論を出すためのものではありません。何も書かずに閉じても、やったことになります。' }));
    }
    shiftCard.appendChild(HD.ui.field({
      label: '切り替わった認識',
      optional: lens.free,
      hint: lens.free
        ? '書ける場合だけ。気づいたことを一行で。'
        : 'このレンズを通した後、この状況を一文で言い直すとどうなるか。',
      rows: 3,
      placeholder: '例：これは自分の評価の話ではなく、要員配置の最適化の話だった',
      oninput: function (v) { shift = v; refresh(); }
    }));

    var saveBtn = el('button.btn.btn-primary', {
      type: 'button', text: lens.free ? '終える' : '記録して次のレンズへ',
      disabled: !lens.free,
      onclick: function () {
        var rec = HD.Store.add('lensRuns', {
          situation: session.situation.trim(),
          lensId: lens.id,
          lensName: lens.name,
          familyId: lens.family,
          answers: answers.slice(),
          shift: shift.trim()
        });
        session.runIds.push(rec.id);
        HD.ui.toast(lens.name + 'レンズを記録しました');
        HD.ui.go('lens');
      }
    });

    shiftCard.appendChild(el('div.btn-row', [
      el('button.btn', { type: 'button', text: '← レンズ一覧', onclick: function () { HD.ui.go('lens'); } }),
      el('span.spacer'),
      saveBtn
    ]));
    view.appendChild(shiftCard);

    function refresh() {
      if (lens.free) return;                       // 観察のみは常に終えられる
      var answered = answers.filter(function (a) { return a.trim(); }).length;
      saveBtn.disabled = !(shift.trim() && answered > 0);
    }
    setTimeout(function () { HD.ui.qs('.input', qCard).focus(); }, 30);
  }

  /* ------------------------------ 比較ビュー -------------------------- */

  function paintCompare(host) {
    clear(host);
    var runs = session.runIds.map(function (id) { return HD.Store.find('lensRuns', id); }).filter(Boolean);
    if (!runs.length) return;

    var card = el('div.card');
    card.appendChild(el('div.card-title', [
      'この状況に当てたレンズ',
      el('span.count', { text: runs.length + '枚' })
    ]));
    runs.forEach(function (r) {
      var lens = HD.lensById(r.lensId);
      card.appendChild(el('div.compare-item', [
        el('div.compare-head', [
          el('span.lens-card-glyph', { text: lens ? lens.glyph : '◇' }),
          el('span.lens-card-name', { text: r.lensName || (lens && lens.name) || '' })
        ]),
        el('div.compare-shift', { text: r.shift || '(記述なし)' })
      ]));
    });
    if (runs.length >= 2) {
      var fams = {};
      runs.forEach(function (r) { if (r.familyId) fams[r.familyId] = true; });
      card.appendChild(el('p.small.faint', { style: 'margin-top:10px', text:
        '同じ事実から ' + runs.length + ' 通りの認識が出ました' +
        (Object.keys(fams).length >= 2 ? '（' + Object.keys(fams).length + '系統）' : '') +
        '。最初の1つが「現実」ではなかったことが、ここに残っています。' }));
    }
    host.appendChild(card);
  }

})(window.HD = window.HD || {});
