/* detect.js — 自動思考テキストから認知の歪みの候補を出す（端末内のルールベース判定） */
(function (HD) {
  'use strict';

  /**
   * @param {string} text 自動思考
   * @returns {Array<{id:string,label:string,hits:string[],score:number}>} スコア降順
   */
  function detect(text) {
    var t = (text || '').trim();
    if (!t) return [];
    var results = [];
    HD.DISTORTIONS.forEach(function (d) {
      var hits = [];
      d.patterns.forEach(function (p) {
        if (t.indexOf(p) >= 0 && hits.indexOf(p) < 0) hits.push(p);
      });
      if (hits.length) {
        // 長いキーワードほど確度が高いとみなす
        var score = hits.reduce(function (acc, h) { return acc + h.length; }, 0) + hits.length;
        results.push({ id: d.id, label: d.label, hits: hits, score: score });
      }
    });
    return results.sort(function (a, b) { return b.score - a.score; });
  }

  /** 上位 n 件だけ返す（UI の候補提示用） */
  function suggest(text, n) {
    return detect(text).slice(0, n || 4);
  }

  /** 事実と解釈が混ざっていないかの簡易チェック（状況欄の注意喚起用） */
  var INTERPRETIVE = ['と思う', 'と感じ', 'ような気', 'ひどい', '最悪', 'バカ', '無能',
    'わざと', '嫌がらせ', 'どうせ', 'いつも', '絶対', 'べき'];

  function interpretationHints(text) {
    var t = (text || '');
    return INTERPRETIVE.filter(function (w) { return t.indexOf(w) >= 0; });
  }

  HD.detect = detect;
  HD.suggest = suggest;
  HD.interpretationHints = interpretationHints;

})(window.HD = window.HD || {});
