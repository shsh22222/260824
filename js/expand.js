/* expand.js — 拡張モード（積み上げ側）
 *
 * リフレームやレンズは「マイナスを0に戻す」働きしかしない。
 * 豊かさの側を作るには、うまくいったことの検出と、価値に沿った行動の蓄積が要る。
 * three good things ＋ 強みへの帰属 ＋ 価値の確認 の3段構成。
 */
(function (HD) {
  'use strict';

  var el = HD.ui.el, clear = HD.ui.clear;

  var draft = null;

  function newDraft() {
    return {
      startedAt: Date.now(),
      step: 0,
      items: [
        { good: '', why: '', strength: null },
        { good: '', why: '', strength: null },
        { good: '', why: '', strength: null }
      ],
      valueIds: [],
      valueGap: '',
      tomorrow: ''
    };
  }

  var STEPS = [
    { key: 'good',     title: '今日うまくいったこと', note: HD.EXPANSION.lead },
    { key: 'values',   title: '沿っていた価値',       note: HD.EXPANSION.valueQ },
    { key: 'tomorrow', title: '明日の一手',           note: HD.EXPANSION.tomorrowQ }
  ];

  HD.views = HD.views || {};

  HD.views.expand = function (view) {
    if (!draft) draft = newDraft();

    view.appendChild(el('div.page-head', [
      el('h1.page-title', { text: '拡張' }),
      el('p.page-lead', { text:
        'ネガティブを処理しても、戻るのは0までです。ここは0から先を作る側。1日の終わりに2〜3分。' })
    ]));

    var todays = todaysEntry();
    if (todays) {
      view.appendChild(el('div.notice', { text:
        '今日はすでに記録済みです（' + HD.ui.formatDateTime(todays.ts) + '）。上書きせず、もう一度書くこともできます。' }));
    }

    var stepper = el('div.stepper');
    var card = el('div.card');
    view.appendChild(stepper);
    view.appendChild(card);

    function paintStepper() {
      clear(stepper);
      STEPS.forEach(function (s, i) {
        stepper.appendChild(el('div.step-dot' +
          (i < draft.step ? '.is-done' : '') + (i === draft.step ? '.is-current' : '')));
      });
    }

    function render() {
      paintStepper();
      clear(card);
      var s = STEPS[draft.step];
      card.appendChild(el('div.step-meta', [
        el('span.step-index', { text: 'STEP ' + (draft.step + 1) + ' / ' + STEPS.length })
      ]));
      card.appendChild(el('h2.step-question', { text: s.title }));
      card.appendChild(el('p.step-note', { text: s.note }));
      renderers[s.key](card);
      card.appendChild(nav());
    }

    function nav() {
      var isLast = draft.step === STEPS.length - 1;
      return el('div.btn-row.btn-row-end', { style: 'margin-top:6px' }, [
        el('button.btn.btn-ghost.btn-sm', {
          type: 'button', text: '最初から', onclick: function () { draft = newDraft(); render(); }
        }),
        el('span.spacer'),
        draft.step > 0 ? el('button.btn', {
          type: 'button', text: '戻る', onclick: function () { draft.step--; render(); }
        }) : null,
        isLast
          ? el('button.btn.btn-primary', { type: 'button', text: '記録する', disabled: !filled(), onclick: save })
          : el('button.btn.btn-primary', {
              type: 'button', text: '次へ', disabled: !canAdvance(),
              onclick: function () { draft.step++; render(); }
            })
      ]);
    }

    function canAdvance() {
      if (STEPS[draft.step].key === 'good') return filled();
      return true;
    }
    function filled() {
      return draft.items.some(function (it) { return it.good.trim(); });
    }
    function refreshNav() {
      var old = HD.ui.qs('.btn-row', card);
      if (old) card.replaceChild(nav(), old);
    }

    var renderers = {

      good: function (host) {
        host.appendChild(el('p.field-hint', { text: HD.EXPANSION.goodHint }));
        draft.items.forEach(function (item, i) {
          var block = el('div.good-block');
          block.appendChild(HD.ui.field({
            label: (i + 1) + '. うまくいったこと',
            single: true, optional: i > 0,
            value: item.good,
            placeholder: i === 0 ? '例：詰まっていた仕様の判断を、その場で決めた' : '',
            oninput: function (v) { item.good = v; refreshNav(); }
          }));
          block.appendChild(HD.ui.field({
            label: 'そこに自分は何をしたか',
            hint: i === 0 ? HD.EXPANSION.whyHint : '',
            rows: 2, optional: true, value: item.why,
            oninput: function (v) { item.why = v; }
          }));
          block.appendChild(el('div.field', [
            el('span.field-label', { text: '効いた強み' }, [el('span.field-optional', { text: '任意' })]),
            HD.ui.chips({
              items: HD.STRENGTHS.map(function (s) { return { id: s, label: s }; }),
              value: item.strength ? [item.strength] : [],
              multi: false,
              onchange: function (id) { item.strength = id; }
            })
          ]));
          host.appendChild(block);
        });
      },

      values: function (host) {
        host.appendChild(el('div.field', [
          el('span.field-label', { text: '今日、沿えていた価値' }),
          el('p.field-hint', { text: '複数可。達成できたかではなく、その方角を向いていたかで選ぶ。' }),
          HD.ui.chips({
            items: HD.VALUES.map(function (v) { return { id: v.id, label: v.label, title: v.note }; }),
            value: draft.valueIds, multi: true,
            onchange: function (ids) { draft.valueIds = ids; }
          })
        ]));
        host.appendChild(HD.ui.field({
          label: '逆に、置き去りにしたもの',
          hint: '任意。責める必要はありません。方角がずれた場所を1つ見つけるだけ。',
          rows: 2, optional: true, value: draft.valueGap,
          placeholder: '例：好奇心。今日は一度も新しいことに触れていない',
          oninput: function (v) { draft.valueGap = v; }
        }));
      },

      tomorrow: function (host) {
        var chosen = draft.valueIds.map(function (id) {
          var v = HD.VALUES.filter(function (x) { return x.id === id; })[0];
          return v ? v.label : null;
        }).filter(Boolean);
        if (chosen.length) {
          host.appendChild(el('div.situation-box', { text: '今日沿えていた価値：' + chosen.join('、') }));
          host.appendChild(el('div', { style: 'height:14px' }));
        }
        host.appendChild(HD.ui.field({
          label: '明日の小さな一手',
          hint: '結果は問いません。その方角に一歩でも動く行動を1つ。',
          rows: 3, value: draft.tomorrow,
          placeholder: '例：午前に30分だけ、読みたかった技術記事を読む',
          oninput: function (v) { draft.tomorrow = v; }
        }));
      }
    };

    function save() {
      HD.Store.add('expansions', {
        items: draft.items.filter(function (it) { return it.good.trim(); }).map(function (it) {
          return { good: it.good.trim(), why: it.why.trim(), strength: it.strength };
        }),
        valueIds: draft.valueIds.slice(),
        valueGap: draft.valueGap.trim(),
        tomorrow: draft.tomorrow.trim(),
        durationMs: Date.now() - draft.startedAt
      });
      draft = null;
      HD.ui.toast('記録しました');
      HD.ui.go('log');
    }

    render();
  };

  function todaysEntry() {
    var today = HD.ui.dayKey(Date.now());
    return HD.Store.data.expansions.filter(function (e) {
      return HD.ui.dayKey(e.ts) === today;
    })[0] || null;
  }

})(window.HD = window.HD || {});
