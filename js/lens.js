/* lens.js — 世界認識レンズ切替 */
(function (HD) {
  'use strict';

  var el = HD.ui.el, clear = HD.ui.clear;

  /* 同じ状況に複数レンズを当てるため、状況はセッション内で保持する */
  var session = null;

  function newSession() {
    return { situation: '', runIds: [] };
  }

  HD.views = HD.views || {};

  HD.views.lens = function (view, params) {
    if (!session) session = newSession();
    var mode = params.l ? 'work' : 'pick';
    var activeLens = params.l ? HD.lensById(params.l) : null;
    if (params.l && !activeLens) mode = 'pick';

    view.appendChild(el('div.page-head', [
      el('h1.page-title', { text: '世界認識レンズ' }),
      el('p.page-lead', { text: '事実は動かさず、載せる座標系だけを差し替える。同じ状況に複数枚あてると、認識が固定されていないことが体感できる。' })
    ]));

    if (mode === 'pick') renderPick(view);
    else renderWork(view, activeLens);
  };

  /* ------------------------------ 選択画面 ---------------------------- */

  function renderPick(view) {
    var situationCard = el('div.card');
    var f = HD.ui.field({
      label: 'いま扱う状況',
      hint: '一文でいい。レンズを当てる対象を固定する。',
      rows: 3,
      value: session.situation,
      placeholder: '例：来期の体制変更で、担当していた案件が別チームに移ることになった',
      oninput: function (v) { session.situation = v; paintGrid(); }
    });
    situationCard.appendChild(f);
    situationCard.appendChild(el('div.btn-row', [
      el('button.btn.btn-sm.btn-ghost', {
        type: 'button', text: '状況をクリアして新しく始める',
        onclick: function () {
          session = newSession();
          HD.ui.renderRoute();
        }
      }),
      el('span.spacer'),
      el('button.btn.btn-sm', {
        type: 'button', text: '⟳ ランダムに1枚引く',
        onclick: function () {
          if (!session.situation.trim()) { HD.ui.toast('先に状況を書いてください', 'warn'); f.input.focus(); return; }
          var pool = HD.LENSES.filter(function (l) { return usedLensIds().indexOf(l.id) < 0; });
          if (!pool.length) pool = HD.LENSES;
          var pick = pool[Math.floor(Math.random() * pool.length)];
          HD.ui.go('lens?l=' + pick.id);
        }
      })
    ]));
    view.appendChild(situationCard);

    var gridCard = el('div.card');
    gridCard.appendChild(el('div.card-title', { text: 'レンズを選ぶ' }));
    var grid = el('div.lens-grid');
    gridCard.appendChild(grid);
    view.appendChild(gridCard);

    function paintGrid() {
      clear(grid);
      var used = usedLensIds();
      var ready = session.situation.trim().length > 0;
      HD.LENSES.forEach(function (l) {
        var isUsed = used.indexOf(l.id) >= 0;
        grid.appendChild(el('button.lens-card' + (isUsed ? '.is-used' : ''), {
          type: 'button',
          onclick: function () {
            if (!ready) { HD.ui.toast('先に状況を書いてください', 'warn'); f.input.focus(); return; }
            HD.ui.go('lens?l=' + l.id);
          }
        }, [
          el('div.lens-card-top', [
            el('span.lens-card-glyph', { text: l.glyph }),
            el('span.lens-card-name', { text: l.name })
          ]),
          el('span.lens-card-tag', { text: l.tag }),
          isUsed ? el('span.lens-card-used', { text: '✓ この状況に適用済み' }) : null
        ]));
      });
    }
    paintGrid();

    renderCompare(view);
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

    var card = el('div.card');
    card.appendChild(el('div.lens-header', [
      el('div.lens-header-glyph', { text: lens.glyph }),
      el('div', [
        el('div.lens-header-name', { text: lens.name + 'レンズ' }),
        el('div.lens-header-tag', { text: lens.tag })
      ])
    ]));
    card.appendChild(el('p.lens-def', { text: lens.def }));
    if (session.situation.trim()) {
      card.appendChild(el('div.situation-box', { text: session.situation }));
    }
    card.appendChild(el('div.lens-output', [
      el('b', { text: '出力の型：' }), lens.output
    ]));
    view.appendChild(card);

    var qCard = el('div.card');
    lens.questions.forEach(function (q, i) {
      qCard.appendChild(HD.ui.field({
        label: (i + 1) + '. ' + q,
        rows: 3,
        placeholder: '',
        oninput: function (v) { answers[i] = v; refresh(); }
      }));
    });
    view.appendChild(qCard);

    var shiftCard = el('div.card');
    var sf = HD.ui.field({
      label: '切り替わった認識',
      hint: 'このレンズを通した後、この状況を一文で言い直すとどうなるか。',
      rows: 3,
      placeholder: '例：これは自分の評価の話ではなく、要員配置の最適化の話だった',
      oninput: function (v) { shift = v; refresh(); }
    });
    shiftCard.appendChild(sf);

    var saveBtn = el('button.btn.btn-primary', {
      type: 'button', text: '記録して次のレンズへ', disabled: true,
      onclick: function () {
        var rec = HD.Store.add('lensRuns', {
          situation: session.situation.trim(),
          lensId: lens.id,
          lensName: lens.name,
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
      var answered = answers.filter(function (a) { return a.trim(); }).length;
      saveBtn.disabled = !(shift.trim() && answered > 0);
    }
    setTimeout(function () { HD.ui.qs('.input', qCard).focus(); }, 30);
  }

  /* ------------------------------ 比較ビュー -------------------------- */

  function renderCompare(view) {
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
      card.appendChild(el('p.small.faint', { style: 'margin-top:10px', text:
        '同じ事実から ' + runs.length + ' 通りの認識が出ました。最初の1つが「現実」ではなかったことが、ここに残っています。' }));
    }
    view.appendChild(card);
  }

})(window.HD = window.HD || {});
