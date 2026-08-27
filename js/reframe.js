/* reframe.js — 即時リフレーム（30秒〜3分のワーク） */
(function (HD) {
  'use strict';

  var el = HD.ui.el, clear = HD.ui.clear;

  /* 画面を離れても下書きを保つ（保存かリセットで消える） */
  var draft = null;

  function newDraft() {
    return {
      startedAt: Date.now(),
      step: 0,
      fact: '',
      emotionId: null,
      before: 60,
      thought: '',
      distortions: [],
      evidenceFor: '',
      evidenceAgainst: '',
      reframe: '',
      nextAction: '',
      span: null,
      after: 60,
      afterTouched: false,
      detectTouched: false
    };
  }

  var STEPS = [
    { key: 'fact',    title: '何が起きたか',        note: '解釈を混ぜず、録画に映る事実だけを書く。' },
    { key: 'feel',    title: 'いまの感情',          note: '名前をつけて、強さを数値にする。' },
    { key: 'thought', title: '頭に浮かんだ言葉',    note: '整えずに、浮かんだままの言い方で。' },
    { key: 'detect',  title: '思考のクセ',          note: '当てはまるものを選ぶ。反証の問いが出る。' },
    { key: 'evidence',title: '根拠と反証',          note: 'その思考を支える事実と、反する事実を並べる。' },
    { key: 'reframe', title: '書き換え',            note: '事実に忠実で、かつ自分を動かせる版に。' },
    { key: 'action',  title: '次の一手',            note: '今日できる最小の行動を1つだけ。' },
    { key: 'measure', title: '再測定',              note: '同じ出来事に、いま何点の強さを感じるか。' }
  ];

  HD.views = HD.views || {};

  HD.views.reframe = function (view) {
    if (!draft) draft = newDraft();
    var timerHandle = null;

    var head = el('div.page-head', [
      el('h1.page-title', { text: '即時リフレーム' }),
      el('p.page-lead', { text: 'ネガティブ感情に飲まれた瞬間に開く。事実 → 思考 → クセ → 書き換え → 次の一手 まで一直線に降りる。' })
    ]);

    var stepper = el('div.stepper');
    var card = el('div.card');
    var timerNode = el('span.step-timer');

    view.appendChild(head);
    view.appendChild(stepper);
    view.appendChild(card);

    function paintStepper() {
      clear(stepper);
      STEPS.forEach(function (s, i) {
        stepper.appendChild(el('div.step-dot' +
          (i < draft.step ? '.is-done' : '') +
          (i === draft.step ? '.is-current' : '')));
      });
    }

    function tickTimer() {
      var ms = Date.now() - draft.startedAt;
      timerNode.textContent = HD.ui.formatDuration(ms);
      var limit = (HD.Store.setting('timerSeconds') || 180) * 1000;
      timerNode.classList.toggle('is-over', ms > limit);
    }

    function render() {
      paintStepper();
      clear(card);
      var s = STEPS[draft.step];
      card.appendChild(el('div.step-meta', [
        el('span.step-index', { text: 'STEP ' + (draft.step + 1) + ' / ' + STEPS.length }),
        timerNode
      ]));
      card.appendChild(el('h2.step-question', { text: s.title }));
      card.appendChild(el('p.step-note', { text: s.note }));
      renderers[s.key](card);
      card.appendChild(nav());
      tickTimer();
    }

    function nav() {
      var isLast = draft.step === STEPS.length - 1;
      return el('div.btn-row.btn-row-end', { style: 'margin-top:6px' }, [
        el('button.btn.btn-ghost.btn-sm', {
          type: 'button', text: '最初から',
          onclick: function () {
            draft = newDraft();
            render();
          }
        }),
        el('span.spacer'),
        draft.step > 0 ? el('button.btn', {
          type: 'button', text: '戻る',
          onclick: function () { draft.step--; render(); }
        }) : null,
        isLast ? null : el('button.btn.btn-primary', {
          type: 'button', text: '次へ',
          disabled: !canAdvance(),
          onclick: function () { draft.step++; render(); }
        })
      ]);
    }

    function canAdvance() {
      switch (STEPS[draft.step].key) {
        case 'fact': return draft.fact.trim().length > 0;
        case 'feel': return !!draft.emotionId;
        case 'thought': return draft.thought.trim().length > 0;
        default: return true;
      }
    }

    function refreshNav() {
      var old = HD.ui.qs('.btn-row', card);
      if (old) { var fresh = nav(); card.replaceChild(fresh, old); }
    }

    /* ------------------------- 各ステップ ------------------------- */
    var renderers = {

      fact: function (host) {
        var warn = el('div.notice', { style: 'display:none' });
        var f = HD.ui.field({
          label: '出来事',
          hint: '例：14時のレビューで、提出した資料の構成について3点指摘を受けた。',
          rows: 4,
          value: draft.fact,
          placeholder: '誰が、いつ、何をした / 何が起きた',
          oninput: function (v) {
            draft.fact = v;
            var hints = HD.interpretationHints(v);
            if (hints.length) {
              warn.style.display = '';
              clear(warn);
              warn.appendChild(el('span', { text:
                '「' + hints.join('」「') + '」は解釈の言葉です。ここは事実だけに絞ると、次の段が効きます。' }));
            } else {
              warn.style.display = 'none';
            }
          }
        });
        host.appendChild(f);
        host.appendChild(warn);
        f.input.addEventListener('input', refreshNav);
        setTimeout(function () { f.input.focus(); }, 30);
      },

      feel: function (host) {
        host.appendChild(el('div.field', [
          el('span.field-label', { text: '感情の名前' }),
          el('p.field-hint', { text: '近いものを1つ。名前がつくだけで強度は落ちる。' }),
          HD.ui.chips({
            items: HD.EMOTIONS.map(function (e) { return { id: e.id, label: e.label }; }),
            value: draft.emotionId ? [draft.emotionId] : [],
            multi: false,
            onchange: function (id) { draft.emotionId = id; refreshNav(); }
          })
        ]));
        host.appendChild(HD.ui.intensity({
          label: 'いまの強さ',
          value: draft.before,
          oninput: function (v) {
            draft.before = v;
            if (!draft.afterTouched) draft.after = v;
          }
        }));
      },

      thought: function (host) {
        var f = HD.ui.field({
          label: '自動思考',
          hint: 'その瞬間に頭の中で鳴っていた台詞。丁寧語にしない。',
          rows: 4,
          value: draft.thought,
          placeholder: '例：どうせ自分は何をやっても詰めが甘いと思われている',
          oninput: function (v) { draft.thought = v; }
        });
        host.appendChild(f);
        f.input.addEventListener('input', refreshNav);
        setTimeout(function () { f.input.focus(); }, 30);
      },

      detect: function (host) {
        var suggested = HD.suggest(draft.thought, 4);
        var suggestedIds = suggested.map(function (s) { return s.id; });

        if (suggested.length) {
          host.appendChild(el('div.notice', {
            text: '書かれた言葉から ' + suggested.length + ' 件の候補が見つかりました（' +
              suggested.map(function (s) { return '「' + s.hits[0] + '」'; }).join(' ') + '）。違うと感じたら外してください。'
          }));
          // 未選択なら候補を初期選択にする
          if (!draft.detectTouched && !draft.distortions.length) draft.distortions = suggestedIds.slice(0, 2);
        }

        var promptHost = el('div.prompt-list');

        var chipHost = HD.ui.chips({
          items: HD.DISTORTIONS.map(function (d) {
            return { id: d.id, label: d.label, title: d.short };
          }),
          value: draft.distortions,
          multi: true,
          onchange: function (ids) { draft.distortions = ids; draft.detectTouched = true; paintPrompts(); }
        });
        // 候補に印をつける
        HD.ui.qsa('.chip', chipHost).forEach(function (b) {
          if (suggestedIds.indexOf(b.dataset.id) >= 0) b.classList.add('chip-suggested');
        });

        host.appendChild(el('div.field', [
          el('span.field-label', { text: '当てはまる思考のクセ' }),
          el('p.field-hint', { text: '複数可。0件でも進めます。' }),
          chipHost
        ]));
        host.appendChild(promptHost);

        function paintPrompts() {
          clear(promptHost);
          draft.distortions.forEach(function (id) {
            var d = HD.distortionById(id);
            if (!d) return;
            promptHost.appendChild(el('div.prompt-item', [
              el('div.prompt-item-label', { text: d.label + ' — ' + d.short }),
              el('div.prompt-item-text', { text: d.counter })
            ]));
          });
        }
        paintPrompts();
      },

      evidence: function (host) {
        if (draft.distortions.length) {
          var pl = el('div.prompt-list', { style: 'margin-bottom:16px' });
          draft.distortions.forEach(function (id) {
            var d = HD.distortionById(id);
            if (!d) return;
            pl.appendChild(el('div.prompt-item', [
              el('div.prompt-item-label', { text: d.label }),
              el('div.prompt-item-text', { text: d.counter })
            ]));
          });
          host.appendChild(pl);
        }
        host.appendChild(HD.ui.field({
          label: 'その思考を支える事実',
          hint: '感想ではなく、他人も確認できる事実だけ。',
          rows: 3, optional: true,
          value: draft.evidenceFor,
          placeholder: '例：指摘は3点あった',
          oninput: function (v) { draft.evidenceFor = v; }
        }));
        host.appendChild(HD.ui.field({
          label: 'その思考に反する事実',
          hint: '見落としている側。1つでいい。',
          rows: 3, optional: true,
          value: draft.evidenceAgainst,
          placeholder: '例：構成以外は通った。前回より指摘が2点減っている',
          oninput: function (v) { draft.evidenceAgainst = v; }
        }));
      },

      reframe: function (host) {
        host.appendChild(el('div.situation-box', {
          text: '元の思考：' + (draft.thought || '(未記入)')
        }));
        host.appendChild(el('div', { style: 'height:14px' }));
        host.appendChild(HD.ui.field({
          label: '書き換えた思考',
          hint: 'ポジティブにするのではなく、正確にする。事実に反する慰めは効かない。',
          rows: 4,
          value: draft.reframe,
          placeholder: '例：資料の構成は today の水準に届かなかった。指摘の3点は直せる範囲にある。',
          oninput: function (v) { draft.reframe = v; }
        }));
      },

      action: function (host) {
        host.appendChild(HD.ui.field({
          label: '次の一手',
          hint: '5分で始められる粒度まで割る。「頑張る」は行動ではない。',
          rows: 3,
          value: draft.nextAction,
          placeholder: '例：指摘3点をメモに書き出して、1点目の直し方だけ決める',
          oninput: function (v) { draft.nextAction = v; }
        }));
        host.appendChild(el('div.field', [
          el('span.field-label', { text: 'いつやるか' }),
          HD.ui.chips({
            items: HD.ACTION_SPANS.map(function (s) { return { id: s, label: s }; }),
            value: draft.span ? [draft.span] : [],
            multi: false,
            onchange: function (id) { draft.span = id; }
          })
        ]));
      },

      measure: function (host) {
        var deltaBox = el('div.delta');
        var range = HD.ui.intensity({
          label: 'いまの強さ',
          value: draft.after,
          oninput: function (v) { draft.after = v; draft.afterTouched = true; paintDelta(); }
        });
        host.appendChild(range);
        host.appendChild(deltaBox);

        function paintDelta() {
          clear(deltaBox);
          var d = draft.before - draft.after;
          deltaBox.appendChild(el('div', [
            el('div.delta-num.' + HD.ui.levelClass(draft.before), { text: draft.before + '' }),
            el('div.delta-cap', { text: 'BEFORE' })
          ]));
          deltaBox.appendChild(el('div.delta-arrow', { text: '→' }));
          deltaBox.appendChild(el('div', [
            el('div.delta-num.' + HD.ui.levelClass(draft.after), { text: draft.after + '' }),
            el('div.delta-cap', { text: 'AFTER' })
          ]));
          deltaBox.appendChild(el('div.delta-badge' + (d > 0 ? '.is-good' : ''), {
            text: (d > 0 ? '−' + d : d < 0 ? '+' + (-d) : '±0')
          }));
        }
        paintDelta();

        host.appendChild(el('div.btn-row', { style: 'margin-top:8px' }, [
          el('button.btn.btn-primary.btn-block', {
            type: 'button', text: '記録して閉じる',
            onclick: save
          })
        ]));
      }
    };

    function save() {
      var emo = HD.EMOTIONS.filter(function (e) { return e.id === draft.emotionId; })[0];
      HD.Store.add('reframes', {
        fact: draft.fact.trim(),
        thought: draft.thought.trim(),
        emotionId: draft.emotionId,
        emotionLabel: emo ? emo.label : '',
        before: draft.before,
        after: draft.after,
        distortions: draft.distortions.slice(),
        evidenceFor: draft.evidenceFor.trim(),
        evidenceAgainst: draft.evidenceAgainst.trim(),
        reframe: draft.reframe.trim(),
        nextAction: draft.nextAction.trim(),
        span: draft.span,
        durationMs: Date.now() - draft.startedAt
      });
      var d = draft.before - draft.after;
      draft = null;
      HD.ui.toast(d > 0 ? '記録しました（−' + d + '）' : '記録しました');
      HD.ui.go('log');
    }

    render();
    timerHandle = setInterval(tickTimer, 1000);

    return function cleanup() { clearInterval(timerHandle); };
  };

})(window.HD = window.HD || {});
