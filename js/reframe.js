/* reframe.js — 即時リフレーム
 *
 * パネルの指摘を反映した構成：
 *  - 強度が高い状態では認知的作業が入らないため、先に生理的リセットへ分岐する
 *  - すべての不快感を「歪み」として扱わない。正当な警告かどうかを仕分ける
 *  - 実際の業務中に8ステップは長いため、60秒のクイック経路を併置する
 *  - 次の一手を「価値」に接続する（行動の理由を成果ではなく方角に置く）
 */
(function (HD) {
  'use strict';

  var el = HD.ui.el, clear = HD.ui.clear;

  var draft = null;

  function newDraft(mode) {
    return {
      mode: mode || 'full',
      startedAt: Date.now(),
      step: 0,
      emotionId: null,
      bodySpot: null,
      before: 60,
      regulated: false,
      afterRegulation: null,
      theme: '',
      fact: '',
      thought: '',
      kind: null,              // 'distortion' | 'signal' | 'both'
      distortions: [],
      detectTouched: false,
      evidenceFor: '',
      evidenceAgainst: '',
      reframe: '',
      signalChange: '',
      signalWho: '',
      nextAction: '',
      span: null,
      valueId: null,
      after: 60,
      afterTouched: false
    };
  }

  /* ステップ定義。draft の状態によって出し入れする。 */
  var ALL_STEPS = {
    state:   { title: 'いまの状態',        note: '感情に名前をつけて、強さを測る。名前がつくだけで強度は少し下がる。' },
    fact:    { title: '何が起きたか',      note: '解釈を混ぜず、録画に映る事実だけを書く。' },
    thought: { title: '頭に浮かんだ言葉',  note: '整えずに、浮かんだままの言い方で。' },
    triage:  { title: 'この思考の扱い',    note: '歪みなのか、それとも状況からの正当な警告なのかを先に決める。' },
    detect:  { title: '思考のクセ',        note: '当てはまるものを選ぶ。反証の問いが出る。' },
    evidence:{ title: '根拠と反証',        note: 'その思考を支える事実と、反する事実を並べる。' },
    reframe: { title: '書き換え',          note: 'ポジティブにするのではなく、正確にする。' },
    signal:  { title: '警告への応答',      note: '感情が正しい情報を運んでいるなら、変えるのは考え方ではなく状況のほう。' },
    action:  { title: '次の一手',          note: '今日できる最小の行動を1つだけ。' },
    measure: { title: '再測定',            note: '同じ出来事に、いま何点の強さを感じるか。' },
    /* クイック経路 */
    quick:   { title: '事実と、浮かんだ言葉', note: '2つだけ書く。整えなくていい。' },
    quickOut:{ title: '一行で置き直す',    note: '正確な一文を1つ。次の一手が浮かべばそれも。' }
  };

  function stepKeys() {
    if (draft.mode === 'quick') return ['state', 'quick', 'quickOut', 'measure'];
    var keys = ['state', 'fact', 'thought', 'triage'];
    if (draft.kind === 'distortion' || draft.kind === 'both') keys.push('detect', 'evidence', 'reframe');
    if (draft.kind === 'signal' || draft.kind === 'both') keys.push('signal');
    keys.push('action', 'measure');
    return keys;
  }

  HD.views = HD.views || {};

  HD.views.reframe = function (view) {
    if (!draft) draft = newDraft('full');
    var timerHandle = null;

    view.appendChild(el('div.page-head', [
      el('h1.page-title', { text: '即時リフレーム' }),
      el('p.page-lead', { text: 'ネガティブ感情に飲まれた瞬間に開く。強い状態のときは、考える前に整えるほうへ回る。' })
    ]));

    /* 速度の選択 */
    var modeRow = el('div.mode-row', [
      el('span.mode-label', { text: '速度' }),
      HD.ui.chips({
        items: [
          { id: 'quick', label: 'クイック（60秒）' },
          { id: 'full', label: 'フル（3分）' }
        ],
        value: [draft.mode],
        multi: false,
        onchange: function (id) {
          if (!id || id === draft.mode) return;
          draft = newDraft(id);
          render();
        }
      })
    ]);
    view.appendChild(modeRow);

    var stepper = el('div.stepper');
    var card = el('div.card');
    var timerNode = el('span.step-timer');
    view.appendChild(stepper);
    view.appendChild(card);

    function paintStepper() {
      var keys = stepKeys();
      clear(stepper);
      keys.forEach(function (k, i) {
        stepper.appendChild(el('div.step-dot' +
          (i < draft.step ? '.is-done' : '') +
          (i === draft.step ? '.is-current' : '')));
      });
    }

    function tickTimer() {
      var ms = Date.now() - draft.startedAt;
      timerNode.textContent = HD.ui.formatDuration(ms);
      var limit = (draft.mode === 'quick' ? 90 : (HD.Store.setting('timerSeconds') || 180)) * 1000;
      timerNode.classList.toggle('is-over', ms > limit);
    }

    function render() {
      var keys = stepKeys();
      if (draft.step >= keys.length) draft.step = keys.length - 1;
      paintStepper();
      clear(card);
      var key = keys[draft.step];
      var s = ALL_STEPS[key];
      card.appendChild(el('div.step-meta', [
        el('span.step-index', {
          // 仕分けの前は総数が確定しないため、確定してから分母を出す
          text: (draft.mode === 'full' && !draft.kind)
            ? 'STEP ' + (draft.step + 1)
            : 'STEP ' + (draft.step + 1) + ' / ' + keys.length
        }),
        timerNode
      ]));
      card.appendChild(el('h2.step-question', { text: s.title }));
      card.appendChild(el('p.step-note', { text: s.note }));
      renderers[key](card);
      card.appendChild(nav());
      tickTimer();
    }

    function nav() {
      var keys = stepKeys();
      var isLast = draft.step === keys.length - 1;
      return el('div.btn-row.btn-row-end', { style: 'margin-top:6px' }, [
        el('button.btn.btn-ghost.btn-sm', {
          type: 'button', text: '最初から',
          onclick: function () { draft = newDraft(draft.mode); render(); }
        }),
        el('span.spacer'),
        draft.step > 0 ? el('button.btn', {
          type: 'button', text: '戻る', onclick: function () { draft.step--; render(); }
        }) : null,
        isLast ? null : el('button.btn.btn-primary', {
          type: 'button', text: '次へ', disabled: !canAdvance(),
          onclick: function () { draft.step++; render(); }
        })
      ]);
    }

    function canAdvance() {
      switch (stepKeys()[draft.step]) {
        case 'state': return !!draft.emotionId;
        case 'fact': return draft.fact.trim().length > 0;
        case 'thought': return draft.thought.trim().length > 0;
        case 'triage': return !!draft.kind;
        case 'quick': return draft.fact.trim().length > 0 || draft.thought.trim().length > 0;
        default: return true;
      }
    }

    function refreshNav() {
      var old = HD.ui.qs('.btn-row', card);
      if (old) card.replaceChild(nav(), old);
    }

    /* ------------------------- 各ステップ ------------------------- */
    var renderers = {

      state: function (host) {
        // 強度スライダーは生成時に oninput を一度呼ぶため、受け皿を先に用意する
        var regHost = el('div');

        host.appendChild(el('div.field', [
          el('span.field-label', { text: '感情の名前' }),
          el('p.field-hint', { text: '近いものを1つ。迷ったら、いちばん体に近いほうを選ぶ。' }),
          HD.ui.chips({
            items: HD.EMOTIONS.map(function (e) { return { id: e.id, label: e.label, title: e.near }; }),
            value: draft.emotionId ? [draft.emotionId] : [],
            multi: false,
            onchange: function (id) { draft.emotionId = id; refreshNav(); paintRegulation(); }
          })
        ]));

        var range = HD.ui.intensity({
          label: 'いまの強さ',
          value: draft.before,
          oninput: function (v) {
            draft.before = v;
            if (!draft.afterTouched) draft.after = v;
            paintRegulation();
          }
        });
        host.appendChild(range);

        host.appendChild(el('div.field', [
          el('span.field-label', { text: '身体のどこにあるか', }),
          el('p.field-hint', { text: '任意。場所が分かると、感情と自分の距離が少し開く。' }),
          HD.ui.chips({
            items: HD.BODY_SPOTS.map(function (s) { return { id: s, label: s }; }),
            value: draft.bodySpot ? [draft.bodySpot] : [],
            multi: false,
            onchange: function (id) { draft.bodySpot = id; }
          })
        ]));

        host.appendChild(regHost);

        function paintRegulation() {
          clear(regHost);
          if (draft.before < 70 || draft.regulated) return;
          regHost.appendChild(el('div.gate', [
            el('div.gate-title', { text: '強度が高い状態です' }),
            el('p.gate-body', { text: HD.REGULATION.note }),
            el('button.btn.btn-primary.btn-sm', {
              type: 'button', text: HD.REGULATION.label,
              onclick: function () { runRegulation(regHost, range); }
            })
          ]));
        }
        paintRegulation();
      },

      fact: function (host) {
        var warn = el('div.notice', { style: 'display:none' });
        var f = HD.ui.field({
          label: '出来事',
          hint: '例：14時のレビューで、提出した資料の構成について3点指摘を受けた。',
          rows: 4, value: draft.fact,
          placeholder: '誰が、いつ、何をした / 何が起きた',
          oninput: function (v) {
            draft.fact = v;
            var hints = HD.interpretationHints(v);
            clear(warn);
            if (hints.length) {
              warn.style.display = '';
              warn.appendChild(el('span', { text:
                '「' + hints.join('」「') + '」は解釈の言葉です。ここは事実だけに絞ると、次の段が効きます。' }));
            } else { warn.style.display = 'none'; }
          }
        });
        host.appendChild(f);
        host.appendChild(warn);
        host.appendChild(themeField());
        f.input.addEventListener('input', refreshNav);
        setTimeout(function () { f.input.focus(); }, 30);
      },

      thought: function (host) {
        var f = HD.ui.field({
          label: '自動思考',
          hint: 'その瞬間に頭の中で鳴っていた台詞。丁寧語にしない。',
          rows: 4, value: draft.thought,
          placeholder: '例：どうせ自分は何をやっても詰めが甘いと思われている',
          oninput: function (v) { draft.thought = v; }
        });
        host.appendChild(f);
        f.input.addEventListener('input', refreshNav);
        setTimeout(function () { f.input.focus(); }, 30);
      },

      triage: function (host) {
        host.appendChild(el('div.situation-box', { text: draft.thought }));
        host.appendChild(el('div', { style: 'height:14px' }));
        host.appendChild(el('div.field', [
          el('span.field-label', { text: 'この思考は、どちらに近いですか' }),
          el('p.field-hint', { text:
            '不快な感情がすべて誤りとは限りません。過重な負荷や不当な扱いに対する反応は、正しい情報です。' +
            'それを「歪み」として処理すると、変えるべき状況が温存されます。' }),
          HD.ui.chips({
            items: [
              { id: 'distortion', label: '事実を歪めている' },
              { id: 'signal', label: '状況からの正当な警告' },
              { id: 'both', label: 'その両方' }
            ],
            value: draft.kind ? [draft.kind] : [],
            multi: false,
            onchange: function (id) { draft.kind = id; refreshNav(); paintHelp(); }
          })
        ]));
        var help = el('div');
        host.appendChild(help);
        function paintHelp() {
          clear(help);
          if (!draft.kind) return;
          var text = draft.kind === 'distortion'
            ? '思考のクセを特定して、事実で反証します。'
            : draft.kind === 'signal'
              ? '書き換えは行いません。状況側に何を変える必要があるかへ進みます。'
              : '両方行います。反証したうえで、状況側の一手も決めます。';
          help.appendChild(el('div.notice', { text: text }));
        }
        paintHelp();
      },

      detect: function (host) {
        var suggested = HD.suggest(draft.thought, 4);
        var suggestedIds = suggested.map(function (s) { return s.id; });
        if (suggested.length) {
          host.appendChild(el('div.notice', {
            text: '書かれた言葉から ' + suggested.length + ' 件の候補が見つかりました（' +
              suggested.map(function (s) { return '「' + s.hits[0] + '」'; }).join(' ') + '）。違うと感じたら外してください。'
          }));
          if (!draft.detectTouched && !draft.distortions.length) draft.distortions = suggestedIds.slice(0, 2);
        }
        var promptHost = el('div.prompt-list');
        var chipHost = HD.ui.chips({
          items: HD.DISTORTIONS.map(function (d) { return { id: d.id, label: d.label, title: d.short }; }),
          value: draft.distortions,
          multi: true,
          onchange: function (ids) { draft.distortions = ids; draft.detectTouched = true; paintPrompts(); }
        });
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
          label: 'その思考を支える事実', hint: '感想ではなく、他人も確認できる事実だけ。',
          rows: 3, optional: true, value: draft.evidenceFor,
          placeholder: '例：指摘は3点あった',
          oninput: function (v) { draft.evidenceFor = v; }
        }));
        host.appendChild(HD.ui.field({
          label: 'その思考に反する事実', hint: '見落としている側。1つでいい。',
          rows: 3, optional: true, value: draft.evidenceAgainst,
          placeholder: '例：構成以外は通った。前回より指摘が2点減っている',
          oninput: function (v) { draft.evidenceAgainst = v; }
        }));
      },

      reframe: function (host) {
        host.appendChild(el('div.situation-box', { text: '元の思考：' + (draft.thought || '(未記入)') }));
        host.appendChild(el('div', { style: 'height:14px' }));
        host.appendChild(HD.ui.field({
          label: '書き換えた思考',
          hint: '事実に反する慰めは効きません。正確で、かつ自分を動かせる版に。',
          rows: 4, value: draft.reframe,
          placeholder: '例：資料の構成は今回の水準に届かなかった。指摘の3点は直せる範囲にある。',
          oninput: function (v) { draft.reframe = v; }
        }));
        host.appendChild(lensSuggestion());
      },

      signal: function (host) {
        host.appendChild(el('div.notice', { text:
          'ここは自分の考え方ではなく、状況を扱う場所です。書き換えて済ませないでください。' }));
        host.appendChild(HD.ui.field({
          label: 'この警告が正しいとすると、変える必要があるのは何ですか',
          hint: '負荷の量、役割の定義、関わり方、期限、体制。対象を具体的に。',
          rows: 3, value: draft.signalChange,
          placeholder: '例：レビュー前日に依頼が来る運用そのもの',
          oninput: function (v) { draft.signalChange = v; refreshNav(); }
        }));
        host.appendChild(HD.ui.field({
          label: '誰に、何を伝える必要がありますか',
          hint: '任意。相手と、最初の一言まで決めておくと実行率が上がる。',
          rows: 2, optional: true, value: draft.signalWho,
          placeholder: '例：次の1on1で、着手可能な最短リードタイムを伝える',
          oninput: function (v) { draft.signalWho = v; }
        }));
        host.appendChild(el('div.prompt-list', [
          el('div.prompt-item', [
            el('div.prompt-item-label', { text: '合わせて使うと効くレンズ' }),
            el('div.prompt-item-text', { text: '影響圏（動かせる範囲を仕分ける） / 課題の分離（誰の課題かを決める）' })
          ])
        ]));
      },

      action: function (host) {
        host.appendChild(HD.ui.field({
          label: '次の一手',
          hint: '5分で始められる粒度まで割る。「頑張る」は行動ではない。',
          rows: 3, value: draft.nextAction,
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
        host.appendChild(el('div.field', [
          el('span.field-label', { text: 'この一手は、何を大事にする行動ですか' }),
          el('p.field-hint', { text:
            '任意。結果ではなく方角に紐づけておくと、うまくいかなかった日でも行動が残ります。' }),
          HD.ui.chips({
            items: HD.VALUES.map(function (v) { return { id: v.id, label: v.label, title: v.note }; }),
            value: draft.valueId ? [draft.valueId] : [],
            multi: false,
            onchange: function (id) { draft.valueId = id; }
          })
        ]));
      },

      /* ---- クイック経路 ---- */
      quick: function (host) {
        var f1 = HD.ui.field({
          label: '何が起きたか', rows: 2, value: draft.fact,
          placeholder: '事実だけ、一行で',
          oninput: function (v) { draft.fact = v; refreshNav(); }
        });
        var f2 = HD.ui.field({
          label: '頭に浮かんだ言葉', rows: 2, value: draft.thought,
          placeholder: '浮かんだまま',
          oninput: function (v) { draft.thought = v; refreshNav(); }
        });
        host.appendChild(f1);
        host.appendChild(f2);
        setTimeout(function () { f1.input.focus(); }, 30);
      },

      quickOut: function (host) {
        var sug = HD.suggest(draft.thought, 2);
        if (sug.length) {
          var pl = el('div.prompt-list', { style: 'margin-bottom:16px' });
          sug.forEach(function (s) {
            var d = HD.distortionById(s.id);
            pl.appendChild(el('div.prompt-item', [
              el('div.prompt-item-label', { text: d.label }),
              el('div.prompt-item-text', { text: d.counter })
            ]));
          });
          host.appendChild(pl);
          draft.distortions = sug.map(function (s) { return s.id; });
          draft.kind = 'distortion';
        }
        host.appendChild(HD.ui.field({
          label: '正確に言い直すと', rows: 3, value: draft.reframe,
          placeholder: '一文でいい',
          oninput: function (v) { draft.reframe = v; }
        }));
        host.appendChild(HD.ui.field({
          label: '次の一手', rows: 2, optional: true, value: draft.nextAction,
          placeholder: '5分で始められること',
          oninput: function (v) { draft.nextAction = v; }
        }));
      },

      measure: function (host) {
        var deltaBox = el('div.delta');
        host.appendChild(HD.ui.intensity({
          label: 'いまの強さ', value: draft.after,
          oninput: function (v) { draft.after = v; draft.afterTouched = true; paintDelta(); }
        }));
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

        host.appendChild(el('p.small.faint', { style: 'margin-top:4px', text:
          '下がらなかった回も記録してください。効いた回だけを残すと、何が効くのかが分からなくなります。' }));

        host.appendChild(el('div.btn-row', { style: 'margin-top:12px' }, [
          el('button.btn.btn-primary.btn-block', { type: 'button', text: '記録して閉じる', onclick: save })
        ]));
      }
    };

    /* ------------------------- 補助パーツ ------------------------- */

    function themeField() {
      var prev = {};
      HD.Store.data.reframes.forEach(function (r) { if (r.theme) prev[r.theme] = true; });
      return HD.ui.field({
        label: 'テーマ', single: true, optional: true,
        hint: '繰り返し出るものに同じ名前をつけておくと、後から再発が見えます（例：レビュー、進捗の比較、会議での発言）。',
        value: draft.theme, datalist: Object.keys(prev),
        placeholder: '例：レビュー',
        oninput: function (v) { draft.theme = v; }
      });
    }

    /** 書き換えが進まないときに、いま効きやすいレンズを1〜2枚だけ出す */
    function lensSuggestion() {
      var recs = HD.recommendLenses({
        distortions: draft.distortions,
        emotionId: draft.emotionId,
        intensity: draft.before
      }).slice(0, 2);
      if (!recs.length) return null;
      var host = el('div.prompt-list', { style: 'margin-top:4px' });
      host.appendChild(el('p.field-hint', { text: '書き換えが浮かばないときは、こちらから当ててください。' }));
      recs.forEach(function (r) {
        host.appendChild(el('button.prompt-item.prompt-item-action', {
          type: 'button',
          onclick: function () {
            HD.lensHandoff({
              situation: draft.fact || draft.thought,
              distortions: draft.distortions,
              emotionId: draft.emotionId,
              intensity: draft.before
            });
            HD.ui.go('lens?l=' + r.lens.id);
          }
        }, [
          el('div.prompt-item-label', { text: r.lens.glyph + ' ' + r.lens.name + 'レンズ' }),
          el('div.prompt-item-text', { text: (r.reason || r.lens.tag) + ' →' })
        ]));
      });
      return host;
    }

    /** 60秒の生理的リセット */
    function runRegulation(host, rangeField) {
      clear(host);
      var steps = HD.REGULATION.steps;
      var idx = 0;
      var remaining = steps[0].sec;
      var box = el('div.gate.gate-run');
      var title = el('div.gate-title');
      var body = el('p.gate-body');
      var count = el('div.gate-count');
      var barFill = el('div.gate-bar-fill');
      box.appendChild(title); box.appendChild(body);
      box.appendChild(el('div.gate-bar', barFill));
      box.appendChild(count);
      var skip = el('button.btn.btn-sm.btn-ghost', {
        type: 'button', text: '飛ばす', onclick: function () { finish(); }
      });
      box.appendChild(skip);
      host.appendChild(box);

      function paint() {
        title.textContent = (idx + 1) + '/' + steps.length + '　' + steps[idx].title;
        body.textContent = steps[idx].body;
        count.textContent = remaining + ' 秒';
        var total = steps.reduce(function (a, s) { return a + s.sec; }, 0);
        var done = steps.slice(0, idx).reduce(function (a, s) { return a + s.sec; }, 0)
          + (steps[idx].sec - remaining);
        barFill.style.width = Math.round((done / total) * 100) + '%';
      }
      paint();

      var handle = setInterval(function () {
        remaining--;
        if (remaining <= 0) {
          idx++;
          if (idx >= steps.length) { finish(); return; }
          remaining = steps[idx].sec;
        }
        paint();
      }, 1000);

      function finish() {
        clearInterval(handle);
        draft.regulated = true;
        clear(host);
        host.appendChild(el('div.gate.gate-done', [
          el('div.gate-title', { text: '整えました' }),
          el('p.gate-body', { text: 'もう一度、強さを測り直してください。ここで下がっていれば、考える準備ができています。' })
        ]));
        if (rangeField && rangeField.input) {
          draft.afterRegulation = draft.before;
          rangeField.input.focus();
        }
      }
    }

    /* ------------------------- 保存 ------------------------- */

    function save() {
      var emo = HD.emotionById(draft.emotionId);
      var rec = HD.Store.add('reframes', {
        mode: draft.mode,
        theme: draft.theme.trim(),
        fact: draft.fact.trim(),
        thought: draft.thought.trim(),
        emotionId: draft.emotionId,
        emotionLabel: emo ? emo.label : '',
        bodySpot: draft.bodySpot,
        before: draft.before,
        after: draft.after,
        regulated: draft.regulated,
        kind: draft.kind || 'distortion',
        distortions: draft.distortions.slice(),
        evidenceFor: draft.evidenceFor.trim(),
        evidenceAgainst: draft.evidenceAgainst.trim(),
        reframe: draft.reframe.trim(),
        signalChange: draft.signalChange.trim(),
        signalWho: draft.signalWho.trim(),
        nextAction: draft.nextAction.trim(),
        span: draft.span,
        valueId: draft.valueId,
        durationMs: Date.now() - draft.startedAt
      });
      var d = draft.before - draft.after;
      var warn = HD.ruminationWarning(rec.theme);
      draft = null;
      HD.ui.toast(d > 0 ? '記録しました（−' + d + '）' : '記録しました');
      HD.ui.go('log' + (warn ? '?notice=rumination' : ''));
    }

    render();
    timerHandle = setInterval(tickTimer, 1000);
    return function cleanup() { clearInterval(timerHandle); };
  };

  /* ------------------------------------------------------------------
   * 反芻の見張り：同じテーマが繰り返し出ていて、強度が下がっていないか
   * ---------------------------------------------------------------- */
  HD.ruminationWarning = function (theme) {
    if (!theme) return null;
    var cfg = HD.RUMINATION;
    var since = Date.now() - cfg.windowDays * 24 * 3600 * 1000;
    var rows = HD.Store.data.reframes.filter(function (r) {
      return r.theme === theme && r.ts >= since;
    });
    if (rows.length < cfg.minOccurrences) return null;
    var avg = rows.reduce(function (a, r) { return a + (r.before - r.after); }, 0) / rows.length;
    if (avg > cfg.maxAvgDrop) return null;
    return { theme: theme, count: rows.length, avgDrop: Math.round(avg), message: cfg.message };
  };

})(window.HD = window.HD || {});
