// ==UserScript==
// @name         네이버 모바일 파워링크 YK 순위 표시
// @namespace    yk-powerlink-monitor
// @version      2.0
// @description  네이버 모바일 광고 검색 결과(더보기)와 메인 검색 화면의 파워링크에서 YK 광고 순위·랜딩 URL과 1~15위 광고주를 찾아 표시하고 모니터링 화면으로 보냅니다.
// @match        https://m.ad.search.naver.com/search.naver*
// @match        http://m.ad.search.naver.com/search.naver*
// @match        https://m.search.naver.com/search.naver*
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

  // 메인 검색 화면(m.search)은 모니터링 페이지가 ykmode=pl 로 열었을 때만 동작
  // (플레이스·파워컨텐츠 스크립트가 쓰는 ykmode=hop / pc 화면이나 평소 검색에는 손대지 않음)
  var IS_MAIN = location.hostname === 'm.search.naver.com';
  if (IS_MAIN && !/[?&]ykmode=pl(&|$)/.test(location.search) && location.hash !== '#ykpl') return;
  var AD_LINK = 'a[href*="adcr.naver.com"], a[href*="ader.naver.com"]';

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

  // 메인 검색 화면의 파워링크 광고 찾기
  // 광고 링크(adcr.naver.com)가 들어 있는 칸이 2개 이상 나란히 있고, 그 칸 대부분에 표시 주소(예: yk성범죄변호사.com)가 있는 목록 = 파워링크
  // 그런 목록이 겹쳐 있으면 가장 안쪽 목록, 여러 개면 화면에서 가장 위에 있는 목록
  function findMainAdItems() {
    var cands = [];
    document.querySelectorAll('ul, ol, div, section').forEach(function (el) {
      var kids = Array.prototype.filter.call(el.children, function (c) {
        return c.querySelector(AD_LINK) && (c.innerText || '').trim().length > 10;
      });
      if (kids.length < 2) return;
      var withUrl = kids.filter(function (c) { return URL_PATTERN.test(c.innerText || ''); }).length;
      if (withUrl >= Math.ceil(kids.length * 0.6)) cands.push({ el: el, kids: kids });
    });
    var inner = cands.filter(function (c) {
      return !cands.some(function (o) { return o !== c && c.el.contains(o.el); });
    });
    return inner.length ? inner[0].kids : [];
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

  function run(tries) {
    var keyword = getKeyword();
    var items = IS_MAIN ? findMainAdItems() : findAdItems();

    // 화면이 아직 덜 그려졌으면 기다렸다가 다시 (더보기 1번, 메인 검색 2번)
    if (items.length === 0 && tries < (IS_MAIN ? 2 : 1)) {
      setTimeout(function () { run(tries + 1); }, 2000);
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
      showBanner((IS_MAIN ? '[메인] ' : '') + 'YK ' + rankText + ' (광고 ' + items.length + '개)', '#e74c3c');
      document.title = '[YK ' + rankText + '] ' + keyword;
      var first = items[ranks[0] - 1];
      if (first && window.parent === window) first.scrollIntoView({ block: 'center' });
    } else if (items.length > 0) {
      showBanner((IS_MAIN ? '[메인] ' : '') + 'YK 광고 없음 (광고 ' + items.length + '개)', '#7f8c8d');
      document.title = '[YK 없음] ' + keyword;
    } else {
      showBanner((IS_MAIN ? '[메인] ' : '') + '광고 결과 없음', '#7f8c8d');
      document.title = '[광고 없음] ' + keyword;
    }

    sendResult({ type: 'yk-rank', version: '2.0', src: IS_MAIN ? 'main' : 'more', keyword: keyword, ranks: ranks, ads: ads, top: top, total: items.length });
  }

  setTimeout(function () { run(0); }, IS_MAIN ? 1200 : 800);
})();