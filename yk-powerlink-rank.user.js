// ==UserScript==
// @name         네이버 모바일 파워링크 YK 순위 표시
// @namespace    yk-powerlink-monitor
// @version      1.9
// @description  네이버 모바일 광고 검색 결과에서 YK 광고 순위·랜딩 URL과 1~15위 광고주를 찾아 표시하고 모니터링 화면으로 보냅니다.
// @match        https://m.ad.search.naver.com/search.naver*
// @match        http://m.ad.search.naver.com/search.naver*
// @run-at       document-idle
// @grant        none
// @updateURL    https://raw.githubusercontent.com/jhw0421-cell/yk-powerlink-rank/main/yk-powerlink-rank.user.js
// @downloadURL  https://raw.githubusercontent.com/jhw0421-cell/yk-powerlink-rank/main/yk-powerlink-rank.user.js
// ==/UserScript==

(function () {
  'use strict';

  // YK 광고를 찾을 때 쓰는 단어
  // 광고 문구 전체가 아니라 '업체명·표시 주소'로만 YK를 판단한다
  // (경쟁사 광고 문구에 검색어 'OOYK법무법인'이 자동으로 들어가면 YK로 잘못 잡히는 문제 방지)
  var YK_PATTERN = /YK|와이케이/i;
  var YK_URL = /yklaw/i;
  var BANNER_ID = 'yk-rank-banner';
  var TOP_N = 15;   // 경쟁사 이름을 보낼 순위 수

  // 광고 문구에서 표시 URL(랜딩 도메인) 뽑기. 예: yklawfirm-assault.co.kr
  var URL_PATTERN = /[0-9A-Za-z가-힣-]+(?:\.[0-9A-Za-z가-힣-]+)*\.(?:co\.kr|or\.kr|kr|com|net|org|co)(?![0-9A-Za-z])/i;

  function getKeyword() {
    try {
      return new URLSearchParams(location.search).get('query') || '';
    } catch (e) {
      return '';
    }
  }

  // 광고 목록 찾기: 링크가 들어 있는 항목이 가장 많은 목록(ul/ol)을 광고 목록으로 본다
  function findAdItems() {
    var best = [];
    document.querySelectorAll('ul, ol').forEach(function (list) {
      var items = Array.prototype.filter.call(list.children, function (li) {
        return li.tagName === 'LI' && li.querySelector('a[href]') && li.innerText.trim().length > 10;
      });
      if (items.length > best.length) best = items;
    });
    return best;
  }

  function getLandingUrl(li) {
    var m = (li.innerText || '').match(URL_PATTERN);
    return m ? m[0] : '';
  }

  // 광고주(사이트) 이름 뽑기: 광고 첫 줄에서 " · " 앞부분. 예: "법무법인에이앤랩 · 1660-0337..." → 법무법인에이앤랩
  function getAdvertiser(li) {
    var lines = (li.innerText || '').split('\n')
      .map(function (t) { return t.trim(); })
      .filter(function (t) { return t && !/^(광고|AD|Ad|파워링크)$/.test(t); });
    if (!lines.length) return '';
    var name = lines[0].split(/\s*[·•|]\s*/)[0].trim();
    // 첫 줄이 주소뿐이면 주소를 이름 대신 쓴다
    if (!name) name = getLandingUrl(li);
    return name.slice(0, 40);
  }

  function showBanner(text, color) {
    var banner = document.getElementById(BANNER_ID);
    if (!banner) {
      banner = document.createElement('div');
      banner.id = BANNER_ID;
      banner.style.cssText =
        'position:fixed;top:0;left:0;right:0;z-index:999999;padding:10px;' +
        'font-size:16px;font-weight:bold;text-align:center;color:#fff;' +
        'box-shadow:0 2px 6px rgba(0,0,0,.3);';
      document.body.appendChild(banner);
      document.body.style.paddingTop = '44px';
    }
    banner.style.background = color;
    banner.textContent = text;
  }

  // 모니터링 화면(일반용: iframe의 부모 / 성인용: 탭을 연 창)으로 결과 보내기
  function sendResult(msg) {
    try { if (window.parent && window.parent !== window) window.parent.postMessage(msg, '*'); } catch (e) {}
    try { if (window.opener) window.opener.postMessage(msg, '*'); } catch (e) {}
  }

  function run(isRetry) {
    var keyword = getKeyword();
    var items = findAdItems();

    // 화면이 아직 덜 그려졌으면 한 번 더 기다린다
    if (items.length === 0 && !isRetry) {
      setTimeout(function () { run(true); }, 2000);
      return;
    }

    var ranks = [];
    var ads = [];   // YK 광고별 { rank, url }
    var top = [];   // 1~15위 광고주 { rank, name, url, yk }

    items.forEach(function (li, i) {
      var isYk = YK_PATTERN.test(getAdvertiser(li)) || YK_URL.test(getLandingUrl(li));
      if (i < TOP_N) {
        top.push({ rank: i + 1, name: getAdvertiser(li), url: getLandingUrl(li), yk: isYk });
      }
      if (isYk) {
        ranks.push(i + 1);
        ads.push({ rank: i + 1, url: getLandingUrl(li) });
        li.style.outline = '4px solid #e74c3c';
        li.style.outlineOffset = '-4px';
        li.style.background = '#fff4f2';
      }
    });

    if (ranks.length > 0) {
      var rankText = ranks.join(', ') + '위';
      showBanner('YK ' + rankText + ' (전체 광고 ' + items.length + '개)', '#e74c3c');
      document.title = '[YK ' + rankText + '] ' + keyword;
      var first = items[ranks[0] - 1];
      if (first && window.parent === window) first.scrollIntoView({ block: 'center' });
    } else if (items.length > 0) {
      showBanner('YK 광고 없음 (전체 광고 ' + items.length + '개)', '#7f8c8d');
      document.title = '[YK 없음] ' + keyword;
    } else {
      showBanner('광고 결과 없음', '#7f8c8d');
      document.title = '[광고 없음] ' + keyword;
    }

    sendResult({ type: 'yk-rank', version: '1.9', keyword: keyword, ranks: ranks, ads: ads, top: top, total: items.length });
  }

  setTimeout(function () { run(false); }, 800);
})();