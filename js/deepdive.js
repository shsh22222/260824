/* deepdive.js — 深掘りセッション（laddering）と信念ライブラリ */
(function (HD) {
  'use strict';

  var el = HD.ui.el, clear = HD.ui.clear;

  var draft = null;

  function newDraft() {
    return {
      startedAt: Date.now(),
      step: 0,                    // 0=種, 1..5=梯子, 6=中核信念, 7=効用と副作用, 8=更新版
      seed: '',
      layers: HD.LADDER.map(function () { return ''; }),
      coreBelief: '',
      benefit: '',
      cost: '',
      updated: ''
    };
  }

  var LAST = 8;

  HD.views = HD.views || {};

  /* ============================== 深掘り ============================== */

  HD.views.deep = function (view) {
    if (!draft) draft = newDraft();

    view.appendChild(el('div.page-head', [
      el('h1.page-title', { text: '深掘りセッション' }),
      el('p.page-lead', { text: '表面の困りごとから、それを生んでいる中核の信念まで5層降りる。最後に、守りたいものを残したまま信念を書き換える。' })
    ]));

    var stepper = el('div.stepper');
    var card = el('div.card');
    view.appendChild(stepper);
    view.appendChild(card);

    function paintStepper() {
      clear(stepper);
      for (var i = 0; i <= LAST; i++) {
        stepper.appendChild(el('div.step-dot' +
          (i < draft.step ? '.is-done' : '') +
          (i === draft.step ? '.is-current' : '')));
      }
    }

    function trail(host, upto) {
      if (draft.step === 0) return;
      var items = [];
      items.push({ q: '入口', a: draft.seed });
      for (var i = 0; i < upto; i++) {
        if (draft.layers[i]) items.push({ q: HD.LADDER[i].q, a: draft.layers[i] });
      }
      var box = el('div', { style: 'margin-bottom:16px' });
      items.forEach(function (it) {
        box.appendChild(el('div.prompt-item', { style: 'margin-bottom:6px' }, [
          el('div.prompt-item-label', { text: it.q }),
          el('div.prompt-item-text', { text: it.a })
        ]));
      });
      host.appendChild(box);
    }

    function render() {
      paintStepper();
      clear(card);
      card.appendChild(el('div.step-meta', [
        el('span.step-index', { text: 'LAYER ' + draft.step + ' / ' + LAST })
      ]));

      if (draft.step === 0) renderSeed();
      else if (draft.step <= 5) renderLayer(draft.step - 1);
      else if (draft.step === 6) renderCore();
      else if (draft.step === 7) renderCostBenefit();
      else renderUpdated();
    }

    function nav(canNext, lastLabel, onLast) {
      var isLast = draft.step === LAST;
      return el('div.btn-row.btn-row-end', { style: 'margin-top:6px' }, [
        el('button.btn.btn-ghost.btn-sm', {
          type: 'button', text: '最初から',
          onclick: function () { draft = newDraft(); render(); }
        }),
        el('span.spacer'),
        draft.step > 0 ? el('button.btn', {
          type: 'button', text: '戻る', onclick: function () { draft.step--; render(); }
        }) : null,
        isLast
          ? el('button.btn.btn-primary', { type: 'button', text: lastLabel || '保存', disabled: !canNext, onclick: onLast })
          : el('button.btn.btn-primary', {
              type: 'button', text: '次へ', disabled: !canNext,
              onclick: function () { draft.step++; render(); }
            })
      ]);
    }

    function rebuildNav(fn) {
      var old = HD.ui.qs('.btn-row', card);
      if (old) card.replaceChild(fn(), old);
    }

    function renderSeed() {
      card.appendChild(el('h2.step-question', { text: 'いま引っかかっていることは何ですか。' }));
      card.appendChild(el('p.step-note', { text: '解決したいこととは限らない。繰り返し頭に戻ってくるもので構わない。' }));
      var f = HD.ui.field({
        label: '入口',
        rows: 3,
        value: draft.seed,
        placeholder: '例：他の人の進捗を見ると落ち着かなくなる',
        oninput: function (v) { draft.seed = v; rebuildNav(mk); }
      });
      card.appendChild(f);
      function mk() { return nav(draft.seed.trim().length > 0); }
      card.appendChild(mk());
      setTimeout(function () { f.input.focus(); }, 30);
    }

    function renderLayer(i) {
      var L = HD.LADDER[i];
      trail(card, i);
      card.appendChild(el('h2.step-question', { text: L.q }));
      card.appendChild(el('p.step-note', { text: L.hint }));
      var f = HD.ui.field({
        label: '第' + (i + 1) + '層',
        rows: 3,
        value: draft.layers[i],
        oninput: function (v) { draft.layers[i] = v; rebuildNav(mk); }
      });
      card.appendChild(f);
      function mk() { return nav(draft.layers[i].trim().length > 0); }
      card.appendChild(mk());
      setTimeout(function () { f.input.focus(); }, 30);
    }

    function renderCore() {
      trail(card, 5);
      card.appendChild(el('h2.step-question', { text: '降りきったところにある信念を、一文にしてください。' }));
      card.appendChild(el('p.step-note', { text: '「◯◯でなければ△△されない」「◯◯すると△△になる」の形が使いやすい。' }));
      var f = HD.ui.field({
        label: '中核信念',
        rows: 3,
        value: draft.coreBelief,
        placeholder: '例：常に人より前に出ていなければ、必要とされなくなる',
        oninput: function (v) { draft.coreBelief = v; rebuildNav(mk); }
      });
      card.appendChild(f);
      function mk() { return nav(draft.coreBelief.trim().length > 0); }
      card.appendChild(mk());
      setTimeout(function () { f.input.focus(); }, 30);
    }

    function renderCostBenefit() {
      card.appendChild(el('div.situation-box', { text: draft.coreBelief }));
      card.appendChild(el('div', { style: 'height:16px' }));
      card.appendChild(el('h2.step-question', { text: 'この信念の効用と、払っているコスト。' }));
      card.appendChild(el('p.step-note', { text: '残ってきた信念には必ず役割がある。先に効用を認めないと書き換えは戻る。' }));
      card.appendChild(HD.ui.field({
        label: '効用', hint: HD.BELIEF_REVIEW.benefit, rows: 3,
        value: draft.benefit,
        oninput: function (v) { draft.benefit = v; rebuildNav(mk); }
      }));
      card.appendChild(HD.ui.field({
        label: 'コスト', hint: HD.BELIEF_REVIEW.cost, rows: 3,
        value: draft.cost,
        oninput: function (v) { draft.cost = v; rebuildNav(mk); }
      }));
      function mk() { return nav(draft.benefit.trim().length > 0 && draft.cost.trim().length > 0); }
      card.appendChild(mk());
    }

    function renderUpdated() {
      card.appendChild(el('div.situation-box', { text: draft.coreBelief }));
      card.appendChild(el('div', { style: 'height:16px' }));
      card.appendChild(el('h2.step-question', { text: '書き換えた信念' }));
      card.appendChild(el('p.step-note', { text: HD.BELIEF_REVIEW.updated }));
      var f = HD.ui.field({
        label: '更新版',
        rows: 4,
        value: draft.updated,
        placeholder: '例：必要とされるかは出力の中身で決まる。前に出る回数は手段の一つでしかない。',
        oninput: function (v) { draft.updated = v; rebuildNav(mk); }
      });
      card.appendChild(f);
      function mk() { return nav(draft.updated.trim().length > 0, '信念ライブラリに保存', save); }
      card.appendChild(mk());
      setTimeout(function () { f.input.focus(); }, 30);
    }

    function save() {
      var beliefId = HD.Store.newId();
      var layers = HD.LADDER.map(function (L, i) { return { q: L.q, a: draft.layers[i].trim() }; });
      var dive = HD.Store.add('deepDives', {
        seed: draft.seed.trim(),
        layers: layers,
        coreBelief: draft.coreBelief.trim(),
        benefit: draft.benefit.trim(),
        cost: draft.cost.trim(),
        updated: draft.updated.trim(),
        beliefId: beliefId,
        durationMs: Date.now() - draft.startedAt
      });
      HD.Store.add('beliefs', {
        id: beliefId,
        statement: draft.coreBelief.trim(),
        origin: draft.layers[3].trim(),
        benefit: draft.benefit.trim(),
        cost: draft.cost.trim(),
        updated: draft.updated.trim(),
        reviewCount: 0,
        lastReviewTs: null,
        sourceDeepDiveId: dive.id
      });
      draft = null;
      HD.ui.toast('信念ライブラリに保存しました');
      HD.ui.go('beliefs');
    }

    render();
  };

  /* ========================== 信念ライブラリ ========================== */

  HD.views.beliefs = function (view) {
    view.appendChild(el('div.page-head', [
      el('h1.page-title', { text: '信念ライブラリ' }),
      el('p.page-lead', { text: '深掘りで取り出した中核信念の置き場。書き換えた版は放っておくと元に戻るので、定期的に読み直して点検する。' })
    ]));

    var list = el('div');
    view.appendChild(list);

    function paint() {
      clear(list);
      var beliefs = HD.Store.data.beliefs;
      if (!beliefs.length) {
        list.appendChild(el('div.empty', [
          el('div', { text: 'まだ信念が登録されていません。' }),
          el('div', { style: 'margin-top:12px' }, [
            el('button.btn.btn-sm.btn-primary', {
              type: 'button', text: '深掘りセッションを始める',
              onclick: function () { HD.ui.go('deep'); }
            })
          ])
        ]));
        return;
      }

      var stale = beliefs.filter(needsReview);
      if (stale.length) {
        var rc = el('div.card.card-tight');
        rc.appendChild(el('div.card-title', [
          '点検の時期',
          el('span.count', { text: stale.length + '件' })
        ]));
        var rl = el('div.review-list');
        stale.forEach(function (b) {
          rl.appendChild(el('div.review-item', [
            el('span.t', { text: b.updated || b.statement }),
            el('button.btn.btn-sm', {
              type: 'button', text: '点検する',
              onclick: function () { review(b); }
            })
          ]));
        });
        rc.appendChild(rl);
        list.appendChild(rc);
      }

      beliefs.forEach(function (b) {
        list.appendChild(beliefCard(b));
      });
    }

    function needsReview(b) {
      var last = b.lastReviewTs || b.ts || 0;
      return (Date.now() - last) > 14 * 24 * 3600 * 1000;
    }

    function beliefCard(b) {
      var node = el('div.belief');
      node.appendChild(el('div.small.faint', { text: '元の信念' }));
      node.appendChild(el('div.belief-statement', { text: b.statement }));
      if (b.updated) {
        node.appendChild(el('div.small.faint', { style: 'margin-top:12px', text: '更新版' }));
        node.appendChild(el('div.belief-updated', { text: b.updated }));
      }
      var pair = el('div.belief-pair');
      if (b.benefit) pair.appendChild(el('div.belief-cell', [el('b', { text: '効用' }), b.benefit]));
      if (b.cost) pair.appendChild(el('div.belief-cell', [el('b', { text: 'コスト' }), b.cost]));
      if (b.origin) pair.appendChild(el('div.belief-cell', [el('b', { text: '由来' }), b.origin]));
      node.appendChild(pair);

      node.appendChild(el('div.belief-meta', [
        el('span', { text: '登録 ' + HD.ui.formatDateTime(b.ts) }),
        el('span', { text: '点検 ' + (b.reviewCount || 0) + '回' }),
        b.lastReviewTs ? el('span', { text: '最終 ' + HD.ui.relativeTime(b.lastReviewTs) }) : null
      ]));

      node.appendChild(el('div.btn-row', { style: 'margin-top:12px' }, [
        el('button.btn.btn-sm', { type: 'button', text: '点検する', onclick: function () { review(b); } }),
        el('span.spacer'),
        el('button.btn.btn-sm.btn-danger', {
          type: 'button', text: '削除',
          onclick: function () {
            HD.ui.confirmDialog('この信念を削除しますか', '元になった深掘り記録は残ります。', '削除する')
              .then(function (ok) {
                if (!ok) return;
                HD.Store.remove('beliefs', b.id);
                paint();
                HD.ui.toast('削除しました');
              });
          }
        })
      ]));
      return node;
    }

    /* 点検 = 更新版を読み直し、必要なら書き換える */
    function review(b) {
      clear(list);
      var updated = b.updated || '';
      var card = el('div.card');
      card.appendChild(el('div.card-title', { text: '信念の点検' }));
      card.appendChild(el('div.situation-box', { text: b.statement }));
      card.appendChild(el('div', { style: 'height:14px' }));
      card.appendChild(el('p.step-note', { text:
        'この2週間で、元の信念どおりに動いた場面はありましたか。あったなら、更新版はまだ体に入っていません。言い方を変えてみてください。' }));
      var f = HD.ui.field({
        label: '更新版（書き換え可）',
        rows: 4,
        value: updated,
        oninput: function (v) { updated = v; }
      });
      card.appendChild(f);
      card.appendChild(el('div.btn-row', [
        el('button.btn', { type: 'button', text: 'やめる', onclick: paint }),
        el('span.spacer'),
        el('button.btn.btn-primary', {
          type: 'button', text: '点検済みにする',
          onclick: function () {
            HD.Store.replace('beliefs', b.id, {
              updated: updated.trim(),
              reviewCount: (b.reviewCount || 0) + 1,
              lastReviewTs: Date.now()
            });
            HD.ui.toast('点検を記録しました');
            paint();
          }
        })
      ]));
      list.appendChild(card);
      window.scrollTo(0, 0);
    }

    paint();
  };

})(window.HD = window.HD || {});
