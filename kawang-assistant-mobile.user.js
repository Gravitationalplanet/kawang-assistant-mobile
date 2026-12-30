// ==UserScript==
// @name         卡网助手·手机融合版
// @namespace    https://github.com/Gravitationalplanet/kawang-assistant-mobile
// @version      1.2.5
// @description  链动小铺/wzyp/16688/ldxp 增强：隐藏缺货、价格排序、自动填联系方式与安全密码、实时库存角标、aibijia.top 全网比价；手机端小圆钮可收起，浅色毛玻璃面板；适配 wzyp 手机 H5 与 16688 手机模板
// @author       Gravitationalplanet（融合自 SuperMaxine、coderdkai、aibijia.top、GreasyFork 595073）
// @license      MIT
// @homepageURL  https://github.com/Gravitationalplanet/kawang-assistant-mobile
// @supportURL   https://github.com/Gravitationalplanet/kawang-assistant-mobile/issues
// @downloadURL  https://raw.githubusercontent.com/Gravitationalplanet/kawang-assistant-mobile/main/kawang-assistant-mobile.user.js
// @updateURL    https://raw.githubusercontent.com/Gravitationalplanet/kawang-assistant-mobile/main/kawang-assistant-mobile.user.js
// @match        https://wzyp.cn/*
// @match        https://*.wzyp.cn/*
// @match        https://16688.com.cn/*
// @match        https://*.16688.com.cn/*
// @match        https://www.16688.store/*
// @match        https://pay.ldxp.cn/shop/*
// @match        https://pay.ldxp.cn/item/*
// @match        https://www.kmdian.com/*
// @match        https://catfk.com/*
// @match        https://kami.su/*
// @match        https://chatgpt.com/*
// @match        https://claude.ai/*
// @match        https://gemini.google.com/*
// @match        https://grok.com/*
// @match        https://cursor.com/*
// @match        https://www.cursor.com/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_registerMenuCommand
// @grant        GM_addValueChangeListener
// @grant        GM_xmlhttpRequest
// @connect      aibijia.top
// @run-at       document-start
// @noframes
// ==/UserScript==

(function () {
  'use strict';
  if (window.top !== window.self) return;

  /* ===================== 环境 ===================== */
  const HOST = location.hostname || '';
  const isWzyp = HOST === 'wzyp.cn' || HOST.endsWith('.wzyp.cn');
  const is16688 = HOST === '16688.com.cn' || HOST.endsWith('.16688.com.cn');
  const isLdxp = HOST === 'pay.ldxp.cn';

  const MASONRY_CARD_SELECTOR = '.goods_item';
  const LIST_CARD_SELECTOR = '.goods-item';
  const GROUP_CARD_SELECTOR = '.goods-group-item';
  const CONTAINER_SELECTOR = '[item-selector]';
  const LIST_CONTAINER_SELECTOR = '.goods-list';
  const GROUP_CONTAINER_SELECTOR = '.goods-group-content';
  const HIDDEN_ATTRIBUTE = 'kwm-oos-hidden';
  const KW_HIDDEN_ATTRIBUTE = 'kwm-kw-hidden';
  const ROOT_STATE_ATTRIBUTE = 'kwm-hide-oos';
  const STYLE_ID = 'kwm-style';
  const FAB_ID = 'kwm-fab';
  const PANEL_ID = 'kwm-panel';

  const KEY = {
    hideOutOfStock: 'hideOutOfStock',
    sortOrder: 'sortOrder',
    keywordFilter: 'keywordFilter',
    keywordMode: 'keywordMode',
    contact: 'contact',
    safePassword: 'safe_password',
    legacyContact: 'checkoutContact',
    legacySafePassword: 'checkoutSafetyPassword',
  };

  /* ===================== GM 存储（无油猴环境退回 localStorage，便于本地测试） ===================== */
  function gmGet(key, fallback) {
    try {
      if (typeof GM_getValue === 'function') {
        const v = GM_getValue(key, undefined);
        if (v !== undefined && v !== null) return v;
        return fallback;
      }
    } catch (e) {}
    try {
      const raw = localStorage.getItem('kwm:' + key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (e) {}
    return fallback;
  }
  function gmSet(key, value) {
    try { if (typeof GM_setValue === 'function') { GM_setValue(key, value); return; } } catch (e) {}
    try { localStorage.setItem('kwm:' + key, JSON.stringify(value)); } catch (e) {}
  }
  function gmDel(key) {
    try { if (typeof GM_deleteValue === 'function') { GM_deleteValue(key); } } catch (e) {}
    try { localStorage.removeItem('kwm:' + key); } catch (e) {}
  }

  /* ===================== 状态 ===================== */
  const savedSort = gmGet(KEY.sortOrder, 'default');
  const savedKwMode = gmGet(KEY.keywordMode, 'hide');
  const state = {
    hideOutOfStock: gmGet(KEY.hideOutOfStock, true) !== false,
    sortOrder: ['default', 'asc', 'desc'].indexOf(savedSort) >= 0 ? savedSort : 'default',
    keywordFilter: String(gmGet(KEY.keywordFilter, '') || ''),
    keywordMode: savedKwMode === 'only' ? 'only' : 'hide',
    panelOpen: false,
    productStats: { total: 0, outOfStock: 0, kwHidden: 0 },
  };

  /* ---- 关键词过滤 ---- */
  function keywordList() {
    return String(state.keywordFilter || '')
      .split(/[\s,，、;；|]+/)
      .map(function (x) { return x.trim().toLowerCase(); })
      .filter(Boolean);
  }

  function cardMatchesKeyword(card, kws) {
    var text = (card.textContent || '').toLowerCase();
    for (var i = 0; i < kws.length; i++) {
      if (text.indexOf(kws[i]) >= 0) return true;
    }
    return false;
  }

  /* ===================== 路由 ===================== */
  function currentRoute() {
    const p = location.pathname || '/';
    if (isLdxp || isWzyp) {
      return {
        shop: p.indexOf('/shop/') === 0,
        item: p.indexOf('/item/') === 0,
        itemKey: (p.match(/^\/item\/([^/?#]+)/) || [])[1] || null,
      };
    }
    if (is16688) {
      return {
        shop: p.indexOf('/shop/') === 0,
        item: p.indexOf('/goods/') === 0,
        itemKey: (p.match(/^\/goods\/([^/?#]+)/) || [])[1] || null,
      };
    }
    return { shop: false, item: false, itemKey: null };
  }

  /* ===================== 小工具 ===================== */
  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function setText(el, text) {
    if (!el) return;
    if (el.textContent !== text) el.textContent = text;
  }
  function setHidden(el, hidden) {
    if (!el) return;
    if (el.hidden !== hidden) el.hidden = hidden;
  }
  function pickElement(selectors) {
    for (let i = 0; i < selectors.length; i++) {
      const el = document.querySelector(selectors[i]);
      if (el) return el;
    }
    return null;
  }
  function createRafScheduler(task) {
    let scheduled = false;
    const schedule = typeof requestAnimationFrame === 'function'
      ? function (cb) { requestAnimationFrame(cb); }
      : function (cb) { setTimeout(cb, 16); };
    return function () {
      if (scheduled) return;
      scheduled = true;
      schedule(function () { scheduled = false; task(); });
    };
  }
  function isOurs(node) {
    let el = node && node.nodeType === 1 ? node : (node && node.parentElement);
    return !!(el && el.closest && el.closest('#' + PANEL_ID + ', #' + FAB_ID));
  }

  /* ===================== 样式（浅色毛玻璃） ===================== */
  function installStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
html[${ROOT_STATE_ATTRIBUTE}="true"] .goods_item:has(.stock.rank0),
html[${ROOT_STATE_ATTRIBUTE}="true"] .goods-item:has(.stock.rank0),
html[${ROOT_STATE_ATTRIBUTE}="true"] .goods-group-item:has(.stock.rank0),
html[${ROOT_STATE_ATTRIBUTE}="true"] .goods-card.is-soldout,
html[${ROOT_STATE_ATTRIBUTE}="true"] .product-card:has(.product-badge.is-out),
html[${ROOT_STATE_ATTRIBUTE}="true"] .card:has(.stock-badge),
html[${ROOT_STATE_ATTRIBUTE}="true"] .goods-card:has(.goods-stock-tag) {
  visibility: hidden !important;
}
[${HIDDEN_ATTRIBUTE}="true"] {
  display: none !important;
}
#${FAB_ID} {
  position: fixed;
  right: 12px;
  bottom: calc(96px + env(safe-area-inset-bottom, 0px));
  width: 46px;
  height: 46px;
  padding: 0;
  margin: 0;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.8);
  background: rgba(255, 255, 255, 0.72);
  -webkit-backdrop-filter: blur(18px) saturate(180%);
  backdrop-filter: blur(18px) saturate(180%);
  color: #2563eb;
  font: 700 11px/1.1 -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
  z-index: 2147483646;
  box-shadow: 0 6px 20px rgba(15, 23, 42, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.7);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
  user-select: none;
  -webkit-user-select: none;
}
#${FAB_ID}[hidden] { display: none !important; }
#${PANEL_ID} {
  position: fixed;
  left: 8px;
  right: 8px;
  bottom: calc(10px + env(safe-area-inset-bottom, 0px));
  z-index: 2147483647;
  max-height: 72vh;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  box-sizing: border-box;
  padding: 12px 14px 14px;
  border-radius: 18px;
  border: 1px solid rgba(255, 255, 255, 0.75);
  background: rgba(255, 255, 255, 0.74);
  -webkit-backdrop-filter: blur(22px) saturate(180%);
  backdrop-filter: blur(22px) saturate(180%);
  color: #111827;
  font: 13px/1.5 -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
  box-shadow: 0 14px 44px rgba(15, 23, 42, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.65);
}
#${PANEL_ID}[hidden] { display: none !important; }
#${PANEL_ID} * { box-sizing: border-box; }
#${PANEL_ID} .kwm-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
#${PANEL_ID} .kwm-title { margin: 0; font-size: 15px; font-weight: 700; color: #0f172a; letter-spacing: 0.01em; }
#${PANEL_ID} .kwm-collapse {
  flex: none; min-height: 34px; padding: 6px 14px; border-radius: 999px;
  border: 1px solid rgba(37, 99, 235, 0.22);
  background: rgba(37, 99, 235, 0.1);
  color: #2563eb; font-size: 13px; font-weight: 700;
  cursor: pointer; -webkit-tap-highlight-color: transparent; touch-action: manipulation;
}
#${PANEL_ID} .kwm-sec { margin-top: 10px; padding-top: 9px; border-top: 1px solid rgba(148, 163, 184, 0.25); }
#${PANEL_ID} .kwm-sec[hidden] { display: none !important; }
#${PANEL_ID} .kwm-sec-title { margin: 0 0 4px; color: #64748b; font-size: 11px; font-weight: 700; letter-spacing: 0.06em; }
#${PANEL_ID} .kwm-row { display: flex; align-items: center; gap: 8px; min-height: 42px; }
#${PANEL_ID} .kwm-row + .kwm-row { border-top: 1px solid rgba(148, 163, 184, 0.18); }
#${PANEL_ID} .kwm-label { flex: none; width: 62px; color: #64748b; font-size: 12px; }
#${PANEL_ID} .kwm-grow { flex: 1; min-width: 0; }
#${PANEL_ID} .kwm-check { display: flex; align-items: center; gap: 8px; min-height: 42px; color: #111827; }
#${PANEL_ID} input[type="checkbox"] { width: 20px; height: 20px; margin: 0; accent-color: #2563eb; }
#${PANEL_ID} select,
#${PANEL_ID} input[type="text"],
#${PANEL_ID} input[type="password"] {
  width: 100%; min-width: 0; min-height: 38px; padding: 6px 10px;
  color: #111827; background: rgba(255, 255, 255, 0.7);
  border: 1px solid rgba(148, 163, 184, 0.4); border-radius: 10px; outline: none;
  font-size: 16px;
}
#${PANEL_ID} select:focus,
#${PANEL_ID} input:focus { border-color: #2563eb; box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.14); }
#${PANEL_ID} input::placeholder { color: #94a3b8; font-size: 13px; }
#${PANEL_ID} .kwm-btns { display: flex; gap: 8px; margin-top: 8px; }
#${PANEL_ID} .kwm-btn {
  flex: 1; min-height: 38px; padding: 6px 8px; font-size: 13px; font-weight: 700;
  color: #fff; background: #2563eb; border: 1px solid #2563eb; border-radius: 10px;
  cursor: pointer; -webkit-tap-highlight-color: transparent; touch-action: manipulation;
}
#${PANEL_ID} .kwm-btn.kwm-secondary { color: #475569; background: rgba(255, 255, 255, 0.5); border-color: rgba(148, 163, 184, 0.45); }
#${PANEL_ID} .kwm-note { margin: 8px 0 0; color: #64748b; font-size: 11px; }
#${PANEL_ID} .kwm-status {
  margin-top: 9px; padding-top: 7px; border-top: 1px solid rgba(148, 163, 184, 0.25);
  color: #2563eb; font-size: 12px; white-space: pre-line;
}
#${PANEL_ID} .kwm-status[hidden] { display: none !important; }
#${PANEL_ID} .kwm-stock-text { color: #111827; font-size: 13px; padding: 2px 0; }
#${PANEL_ID} .kwm-price-cards { display: flex; gap: 8px; margin: 6px 0 8px; }
#${PANEL_ID} .kwm-price-card { flex: 1; min-width: 0; padding: 6px 9px; border-radius: 10px; background: rgba(59, 130, 246, 0.1); border: 1px solid rgba(59, 130, 246, 0.22); }
#${PANEL_ID} .kwm-price-card.kwm-warranty { background: rgba(16, 185, 129, 0.1); border-color: rgba(16, 185, 129, 0.25); }
#${PANEL_ID} .kwm-price-k { font-size: 10px; color: #3b82f6; }
#${PANEL_ID} .kwm-price-card.kwm-warranty .kwm-price-k { color: #059669; }
#${PANEL_ID} .kwm-price-v { font-size: 17px; font-weight: 700; color: #1d4ed8; }
#${PANEL_ID} .kwm-price-card.kwm-warranty .kwm-price-v { color: #047857; }
#${PANEL_ID} .kwm-price-meta { margin: 0 0 8px; font-size: 11px; color: #64748b; }
#${PANEL_ID} .kwm-link { display: block; text-align: center; padding: 8px 10px; border-radius: 10px; background: #2563eb; color: #fff; font-weight: 600; text-decoration: none; font-size: 13px; }
@media (min-width: 640px) {
  #${PANEL_ID} { left: auto; right: 14px; width: 360px; }
  #${FAB_ID} { right: 14px; }
}
`;
    (document.head || document.documentElement).appendChild(style);
  }

  /* ===================== ① 隐藏缺货 + 价格排序 + 瀑布流重排 ===================== */
  const originalOrders = new WeakMap();

  function isOutOfStockCard(card) {
    if (card.classList.contains('is-soldout')) return true;
    if (card.querySelector('.stock.rank0')) return true;
    const stock = card.querySelector('.stock');
    if (stock && /缺货/.test(stock.textContent)) return true;
    if (card.querySelector('.product-badge.is-out')) return true;
    if (card.querySelector('.stock-badge')) return true;
    if (card.querySelector('.goods-stock-tag')) return true;
    return false;
  }

  function toPixels(value) {
    const n = Number.parseFloat(value);
    return Number.isFinite(n) ? n : 0;
  }

  function getOuterWidth(card) {
    const computed = getComputedStyle(card);
    const measured = card.getBoundingClientRect().width || toPixels(computed.width) || toPixels(computed.minWidth);
    return measured + toPixels(computed.marginLeft) + toPixels(computed.marginRight);
  }

  function getPrice(card) {
    const priceElement =
      card.querySelector('.nowPrice') ||
      card.querySelector('.goods-item-price-main') ||
      card.querySelector('.goods-price') ||
      card.querySelector('.card-price') ||
      card.querySelector('.product-price');
    const priceText = (priceElement && priceElement.textContent.trim()) || '';
    if (/免费|free/i.test(priceText)) return 0;
    const match = priceText.replace(/,/g, '').match(/\d+(?:\.\d+)?/);
    return match ? Number.parseFloat(match[0]) : null;
  }

  function getOriginalOrderState(container) {
    let orderState = originalOrders.get(container);
    if (!orderState) {
      orderState = { positions: new WeakMap(), nextPosition: 0 };
      originalOrders.set(container, orderState);
    }
    return orderState;
  }

  function rememberOriginalOrder(container, cards) {
    const orderState = getOriginalOrderState(container);
    for (const card of cards) {
      if (orderState.positions.has(card)) continue;
      orderState.positions.set(card, orderState.nextPosition);
      orderState.nextPosition += 1;
    }
  }

  function getOrderedCards(container, cards) {
    rememberOriginalOrder(container, cards);
    const orderState = getOriginalOrderState(container);
    return cards.slice().sort(function (first, second) {
      if (state.sortOrder === 'default') {
        return orderState.positions.get(first) - orderState.positions.get(second);
      }
      const firstPrice = getPrice(first);
      const secondPrice = getPrice(second);
      if (firstPrice === null && secondPrice === null) {
        return orderState.positions.get(first) - orderState.positions.get(second);
      }
      if (firstPrice === null) return 1;
      if (secondPrice === null) return -1;
      const diff = firstPrice - secondPrice;
      if (diff === 0) {
        return orderState.positions.get(first) - orderState.positions.get(second);
      }
      return state.sortOrder === 'asc' ? diff : -diff;
    });
  }

  function setCardVisibility(card) {
    const kws = keywordList();
    const hideOos = state.hideOutOfStock && isOutOfStockCard(card);
    let hideKw = false;
    if (kws.length > 0) {
      const hit = cardMatchesKeyword(card, kws);
      hideKw = state.keywordMode === 'only' ? !hit : hit;
    }
    const shouldHide = hideOos || hideKw;
    if (shouldHide) {
      card.setAttribute(HIDDEN_ATTRIBUTE, 'true');
      if (hideKw) card.setAttribute(KW_HIDDEN_ATTRIBUTE, 'true');
      else card.removeAttribute(KW_HIDDEN_ATTRIBUTE);
      card.style.setProperty('display', 'none', 'important');
      return true;
    }
    if (card.hasAttribute(HIDDEN_ATTRIBUTE)) {
      card.removeAttribute(HIDDEN_ATTRIBUTE);
      card.style.removeProperty('display');
    }
    card.removeAttribute(KW_HIDDEN_ATTRIBUTE);
    return false;
  }

  function processFlowContainer(container, cardSelector) {
    const cards = Array.prototype.slice.call(container.children).filter(function (el) {
      return el.matches(cardSelector);
    });
    if (cards.length === 0) return { total: 0, outOfStock: 0 };
    const orderedCards = getOrderedCards(container, cards);
    const currentCards = Array.prototype.slice.call(container.children).filter(function (el) {
      return el.matches(cardSelector);
    });
    const orderChanged = orderedCards.some(function (card, index) {
      return card !== currentCards[index];
    });
    if (orderChanged) {
      for (const card of orderedCards) container.appendChild(card);
    }
    for (const card of orderedCards) setCardVisibility(card);
    return {
      total: cards.length,
      outOfStock: cards.filter(isOutOfStockCard).length,
      kwHidden: cards.filter(function (c) { return c.getAttribute(KW_HIDDEN_ATTRIBUTE) === 'true'; }).length,
    };
  }

  function processFlowCards(containerSelector, cardSelector) {
    const stats = { total: 0, outOfStock: 0, kwHidden: 0 };
    const containers = document.querySelectorAll(containerSelector);
    for (const container of containers) {
      const cs = processFlowContainer(container, cardSelector);
      stats.total += cs.total;
      stats.outOfStock += cs.outOfStock;
      stats.kwHidden += cs.kwHidden || 0;
    }
    return stats;
  }

  function layoutMasonryContainer(container) {
    const cardSel = container.getAttribute('item-selector') || MASONRY_CARD_SELECTOR;
    let cards;
    try {
      cards = Array.prototype.slice.call(container.children).filter(function (el) {
        return el.matches(cardSel);
      });
    } catch (e) {
      cards = [];
    }
    if (cards.length === 0) return { total: 0, outOfStock: 0, kwHidden: 0 };

    const orderedCards = getOrderedCards(container, cards);
    const availableCards = [];
    const standardWidths = [];
    const fallbackWidths = [];

    for (const card of orderedCards) {
      const outerWidth = getOuterWidth(card);
      if (outerWidth > 48) fallbackWidths.push(outerWidth);
      if (card.classList.contains('has_image') && outerWidth > 48) standardWidths.push(outerWidth);
      if (setCardVisibility(card)) continue;
      card.style.setProperty('transform', 'none', 'important');
      card.style.setProperty('transition', 'none', 'important');
      availableCards.push(card);
    }

    if (availableCards.length === 0) {
      container.style.height = '0px';
      return { total: cards.length, outOfStock: cards.filter(isOutOfStockCard).length, kwHidden: cards.filter(function (c) { return c.getAttribute(KW_HIDDEN_ATTRIBUTE) === 'true'; }).length };
    }

    const columnWidth = standardWidths.length > 0
      ? Math.max.apply(null, standardWidths)
      : fallbackWidths.length > 0
        ? Math.min.apply(null, fallbackWidths)
        : (container.clientWidth || 1);

    const columnCount = Math.max(1, Math.floor((container.clientWidth + 0.5) / columnWidth));
    const columnHeights = new Array(columnCount).fill(0);

    for (const card of availableCards) {
      const columnSpan = Math.min(columnCount, Math.max(1, Math.ceil((getOuterWidth(card) - 1) / columnWidth)));
      let column = 0;
      let top = Number.POSITIVE_INFINITY;
      for (let candidate = 0; candidate <= columnCount - columnSpan; candidate += 1) {
        const candidateTop = Math.max.apply(null, columnHeights.slice(candidate, candidate + columnSpan));
        if (candidateTop < top) { column = candidate; top = candidateTop; }
      }
      const computed = getComputedStyle(card);
      const outerHeight = card.getBoundingClientRect().height + toPixels(computed.marginTop) + toPixels(computed.marginBottom);
      card.style.left = (column * columnWidth) + 'px';
      card.style.top = top + 'px';
      for (let index = column; index < column + columnSpan; index += 1) {
        columnHeights[index] = top + outerHeight;
      }
    }

    container.style.height = Math.max.apply(null, columnHeights) + 'px';
    return { total: cards.length, outOfStock: cards.filter(isOutOfStockCard).length, kwHidden: cards.filter(function (c) { return c.getAttribute(KW_HIDDEN_ATTRIBUTE) === 'true'; }).length };
  }

  function layoutAvailableCards() {
    const stats = { total: 0, outOfStock: 0, kwHidden: 0 };
    const containers = document.querySelectorAll(CONTAINER_SELECTOR);
    for (const container of containers) {
      const cs = layoutMasonryContainer(container);
      stats.total += cs.total;
      stats.outOfStock += cs.outOfStock;
      stats.kwHidden += cs.kwHidden || 0;
    }
    return stats;
  }

  function processProducts() {
    const listStats = processFlowCards(LIST_CONTAINER_SELECTOR, LIST_CARD_SELECTOR);
    const groupStats = processFlowCards(GROUP_CONTAINER_SELECTOR, GROUP_CARD_SELECTOR);
    const g16688StatsA = processFlowCards('.goods-list', '.goods-card');
    const g16688StatsB = processFlowCards('.product-grid', '.product-card');
    const g16688StatsC = processFlowCards('.grid', '.card');
    const masonryStats = layoutAvailableCards();
    state.productStats = {
      total: listStats.total + groupStats.total + g16688StatsA.total + g16688StatsB.total + g16688StatsC.total + masonryStats.total,
      outOfStock: listStats.outOfStock + groupStats.outOfStock + g16688StatsA.outOfStock + g16688StatsB.outOfStock + g16688StatsC.outOfStock + masonryStats.outOfStock,
      kwHidden: (listStats.kwHidden || 0) + (groupStats.kwHidden || 0) + (g16688StatsA.kwHidden || 0) + (g16688StatsB.kwHidden || 0) + (g16688StatsC.kwHidden || 0) + (masonryStats.kwHidden || 0),
    };
  }

  /* ===================== 自动填写（① + ④） ===================== */
  const filledInputs = new WeakSet();
  let autofillMessage = '';

  function readContact() {
    let v = gmGet(KEY.contact, null);
    if (v === null || v === undefined) {
      const legacy = gmGet(KEY.legacyContact, '');
      if (legacy) { v = legacy; gmSet(KEY.contact, String(legacy).trim()); }
    }
    return String(v == null ? '' : v).trim();
  }
  function readSafePassword() {
    let v = gmGet(KEY.safePassword, null);
    if (v === null || v === undefined) {
      const legacy = gmGet(KEY.legacySafePassword, '');
      if (legacy) { v = legacy; gmSet(KEY.safePassword, String(legacy).trim()); }
    }
    return String(v == null ? '' : v).trim();
  }

  function setNativeValue(input, value) {
    if (!input || input.value === value) return;
    const win = input.ownerDocument && input.ownerDocument.defaultView;
    const proto = win && win.HTMLInputElement ? win.HTMLInputElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value') && Object.getOwnPropertyDescriptor(proto, 'value').set;
    if (setter) setter.call(input, value); else input.value = value;
    const Ev = (win && win.Event) || Event;
    input.dispatchEvent(new Ev('input', { bubbles: true }));
    input.dispatchEvent(new Ev('change', { bubbles: true }));
  }

  function findContactInput() {
    return pickElement([
      'input[placeholder*="联系方式"]',
      '.contact_box input',
      'input[placeholder="请输入手机号（11位）"]',
      'input[placeholder="请输入QQ号（5-12位数字）"]',
      'input[placeholder="请输入微信号（6-20位）"]',
      'input[placeholder="请输入邮箱地址"]',
      'input[placeholder*="联系邮箱"]',
      'input[placeholder*="下单邮箱"]',
    ]);
  }
  function findPasswordInput() {
    return pickElement([
      'input[placeholder*="安全密码"]',
      'input[placeholder="为保障您的卡密安全，请设置安全密码"]',
    ]);
  }

  function fillInput(input, value, force) {
    if (!input || !value) return false;
    if (filledInputs.has(input) && !force) return false;
    if (!force && input.value.trim() !== '') { filledInputs.add(input); return false; }
    setNativeValue(input, value);
    filledInputs.add(input);
    return true;
  }

  function fillCheckoutFields(force) {
    const contact = readContact();
    const password = readSafePassword();
    const contactInput = findContactInput();
    const passwordInput = findPasswordInput();
    let filled = 0;
    if (fillInput(contactInput, contact, force)) filled += 1;
    if (fillInput(passwordInput, password, force)) filled += 1;
    const found = (contactInput ? 1 : 0) + (passwordInput ? 1 : 0);
    const saved = (contact ? 1 : 0) + (password ? 1 : 0);
    if (saved === 0) autofillMessage = '';
    else if (found === 0) autofillMessage = '购买信息：等待表单加载';
    else if (filled > 0) autofillMessage = '购买信息：已自动填写 ' + filled + ' 项';
    else autofillMessage = '购买信息：已保存 ' + saved + ' / 2 项';
    updatePanelDynamic();
  }

  /* ===================== ④ 实时库存角标（wzyp / 16688 详情页） ===================== */
  const STOCK_CACHE_TTL_MS = 2 * 60 * 1000;
  const MAX_CONCURRENCY = 3;
  const HOST_INTERVAL_MS = 300;
  const stockCache = new Map();
  const inflightQueries = new Map();

  const stockScheduler = (function () {
    const queue = [];
    const hostLastStart = new Map();
    let inFlight = 0;
    let retryTimer = null;
    function pump() {
      if (inFlight >= MAX_CONCURRENCY || queue.length === 0) return;
      const now = Date.now();
      let readyIdx = -1;
      let minWait = Infinity;
      for (let i = 0; i < queue.length; i++) {
        const wait = (hostLastStart.get(queue[i].host) || 0) + HOST_INTERVAL_MS - now;
        if (wait <= 0) { readyIdx = i; break; }
        if (wait < minWait) minWait = wait;
      }
      if (readyIdx === -1) {
        if (retryTimer === null) {
          retryTimer = setTimeout(function () { retryTimer = null; pump(); }, Math.max(20, minWait));
        }
        return;
      }
      if (retryTimer !== null) { clearTimeout(retryTimer); retryTimer = null; }
      const task = queue.splice(readyIdx, 1)[0];
      inFlight += 1;
      hostLastStart.set(task.host, Date.now());
      task.run().finally(function () { inFlight -= 1; pump(); });
      pump();
    }
    return {
      run: function (host, fn) {
        return new Promise(function (resolve) {
          queue.push({ host: host, run: function () { return Promise.resolve().then(fn).then(resolve, function () { resolve(null); }); } });
          pump();
        });
      },
    };
  })();

  function postJson(url, payload, timeoutMs) {
    const t = timeoutMs || 10000;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(function () { controller.abort(); }, t) : null;
    return fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller ? controller.signal : undefined,
    }).then(function (res) {
      if (!res.ok) return null;
      return res.json();
    }).catch(function () { return null; }).finally(function () {
      if (timer !== null) clearTimeout(timer);
    });
  }

  function getCachedStock(cacheKey) {
    const entry = stockCache.get(cacheKey);
    if (!entry) return undefined;
    if (Date.now() - entry.ts > STOCK_CACHE_TTL_MS) { stockCache.delete(cacheKey); return undefined; }
    return entry.value;
  }
  function setCachedStock(cacheKey, value) {
    // 16688 某类商品返回 stock_available_quantity = -1（不限量/未设上限）
    if (typeof value === 'number' && Number.isFinite(value) && value >= -1) {
      stockCache.set(cacheKey, { value: value, ts: Date.now() });
    }
  }

  function query16688Stock(goodsNo, opts) {
    const force = !!(opts && opts.force);
    const cacheKey = '16688:' + goodsNo;
    if (!force) { const c = getCachedStock(cacheKey); if (c !== undefined) return Promise.resolve(c); }
    const existing = inflightQueries.get(cacheKey);
    if (existing) return existing;
    const pending = stockScheduler.run('www.16688.com.cn', function () {
      return postJson('/shopApi/goods/detail', { goods_no: goodsNo }).then(function (res) {
        const d = res && res.data;
        if (!d) return null;
        const qty = d.stock_available_quantity;
        const status = d.stock_available_status;
        // status==='out' 时 qty 可能为 0；'out' 优先
        if (status === 'out') { setCachedStock(cacheKey, 0); return 0; }
        if (typeof qty === 'number') { setCachedStock(cacheKey, qty); return qty; }
        return null;
      });
    }).finally(function () { inflightQueries.delete(cacheKey); });
    inflightQueries.set(cacheKey, pending);
    return pending;
  }

  function queryWzypStock(goodsKey, opts) {
    const force = !!(opts && opts.force);
    const cacheKey = 'wzyp:' + goodsKey;
    if (!force) { const c = getCachedStock(cacheKey); if (c !== undefined) return Promise.resolve(c); }
    const existing = inflightQueries.get(cacheKey);
    if (existing) return existing;
    const pending = stockScheduler.run('wzyp.cn', function () {
      return postJson('/shopApi/Shop/goodsInfo', { goods_key: goodsKey }).then(function (res) {
        const info = res && res.data;
        if (!info) return null;
        if (info.extend && typeof info.extend.stock_count === 'number') {
          setCachedStock(cacheKey, info.extend.stock_count);
          return info.extend.stock_count;
        }
        const token = info.user && info.user.token;
        if (!token) return null;
        const basePayload = {
          token: token, keywords: '', goods_type: info.goods_type || 'card', current: 1, pageSize: 999,
        };
        const payloads = info.category && info.category.id
          ? [Object.assign({}, basePayload, { category_id: info.category.id }), basePayload]
          : [basePayload];
        let chain = Promise.resolve(null);
        payloads.forEach(function (payload) {
          chain = chain.then(function (hit) {
            if (hit !== null && hit !== undefined) return hit;
            return postJson('/shopApi/Shop/goodsList', payload).then(function (listRes) {
              const list = listRes && listRes.data && listRes.data.list;
              if (!Array.isArray(list)) return null;
              for (const item of list) {
                if (item && item.goods_key && item.extend && typeof item.extend.stock_count === 'number') {
                  setCachedStock('wzyp:' + item.goods_key, item.extend.stock_count);
                }
              }
              const hitNow = getCachedStock(cacheKey);
              return hitNow === undefined ? null : hitNow;
            });
          });
        });
        return chain;
      });
    }).finally(function () { inflightQueries.delete(cacheKey); });
    inflightQueries.set(cacheKey, pending);
    return pending;
  }

  function makePill(id, text, isOos, dataKey) {
    const badge = document.createElement('span');
    if (id) badge.id = id;
    if (dataKey) badge.dataset.itemKey = dataKey;
    badge.textContent = text;
    badge.style.cssText = [
      'display:inline-flex', 'align-items:center', 'border-radius:9999px',
      'font-size:11px', 'line-height:1.5', 'vertical-align:middle', 'white-space:nowrap',
      'text-decoration:none',
      isOos ? 'background:#fee2e2;color:#b91c1c;font-weight:600;padding:1px 7px;'
            : 'background:#f1f5f9;color:#475569;font-weight:600;padding:1px 7px;',
    ].join(';');
    return badge;
  }

  // wzyp 桌面版与手机 H5 两套 DOM 用不同选择器，统一列出来
  const WZYP_PRICE_SELECTORS = [
    '.info-price .real',            // PC 顶部大价
    '.goods-price-cotroller .goods-price', // H5 顶部价
    '.bottom_btns .goods-price',    // H5 底部价
    '.app-footer .goods-price',     // PC 底部
  ];
  const TOP_BADGE_ID = 'kwm-top-stock-badge';
  const FOOTER_BADGE_ID = 'kwm-footer-stock-badge';
  const BADGE_16688_ID = 'kwm-16688-stock-badge';
  let currentStockKey = null;

  function clearBadgeByIds(ids, activeKey) {
    for (var i = 0; i < ids.length; i++) {
      var el = document.getElementById(ids[i]);
      if (!el) continue;
      if (activeKey && el.dataset.itemKey === activeKey) continue;
      el.remove();
    }
  }

  function findPriceEl(selector) {
    var el = document.querySelector(selector);
    if (!el) return null;
    // H5 的价格容器里还有 .nowPrice 子元素，把 badge 放到具体数字后避免错位
    var inner = el.querySelector('.nowPrice');
    return inner || el;
  }

  function resetPriceStyle(selector) {
    var el = document.querySelector(selector);
    if (el) { el.style.textDecoration = ''; el.style.opacity = ''; }
  }

  // 底栏（.bottom_btns_wrap）是 flex space-between，角标若以普通流插入会挤宽左栏，
  // 把「立即购买」挤出屏幕。所以底栏里改为绝对定位（不占布局宽度）。
  function applyWzypBadge(selector, badgeId, goodsKey, stockCount) {
    var priceEl = findPriceEl(selector);
    if (!priceEl) return;
    var isOos = stockCount === 0;
    var existing = document.getElementById(badgeId);
    priceEl.style.textDecoration = isOos ? 'line-through' : '';
    priceEl.style.opacity = isOos ? '0.55' : '';
    var desiredText = isOos ? '缺货' : '余 ' + stockCount;
    if (existing && existing.dataset.itemKey === goodsKey && existing.textContent === desiredText) return;
    if (existing) existing.remove();
    var badge = makePill(badgeId, desiredText, isOos, goodsKey);
    var isBottomBar = !!(priceEl.closest && priceEl.closest('.bottom_btns, .bottom_btns_wrap, .page-bottom'));
    if (isBottomBar) {
      // 锚到外层 .goods-price（包含 ¥ 和数字），绝对定位不占布局流量。
      // 该块是 flex-wrap：（含手续费）会换到第 2 行，角标放右上（top:0）不重叠；
      // 没有 fee 时垂直居中。
      var anchor = (priceEl.parentElement && priceEl.parentElement.classList.contains('goods-price'))
        ? priceEl.parentElement : priceEl;
      anchor.style.position = 'relative';
      badge.style.position = 'absolute';
      badge.style.right = 'auto';
      badge.style.left = '100%';
      badge.style.top = '50%';
      badge.style.transform = 'translateY(-50%)';
      badge.style.marginLeft = '3px';
      badge.style.fontSize = '8px';
      badge.style.lineHeight = '1.2';
      badge.style.padding = '0 3px';
      badge.style.zIndex = '2';
      anchor.appendChild(badge);
      // 挤压兜底：若角标已经碰到右侧按钮区（窄屏/大字体），改放到价格块下方一行
      requestAnimationFrame(function () {
        if (!badge.isConnected) return;
        var wrap = anchor.closest && anchor.closest('.bottom_btns_wrap');
        var rightBox = wrap && wrap.querySelector('.right');
        if (!rightBox) return;
        var br = badge.getBoundingClientRect();
        var rr = rightBox.getBoundingClientRect();
        if (br.right + 2 > rr.left) {
          badge.style.position = 'static';
          badge.style.transform = '';
          badge.style.left = '';
          badge.style.top = '';
          badge.style.marginLeft = '0';
          badge.style.display = 'inline-flex';
          if (anchor.parentElement && anchor.parentElement.style) {
            anchor.parentElement.style.flexWrap = 'wrap';
          }
          badge.style.flexBasis = '100%';
          badge.style.marginTop = '2px';
        }
      });
    } else {
      badge.style.marginLeft = '8px';
      priceEl.insertAdjacentElement('afterend', badge);
    }
  }

  function renderWzypStock() {
    var route = currentRoute();
    var goodsKey = route.itemKey;
    if (!goodsKey) {
      clearBadgeByIds([TOP_BADGE_ID, FOOTER_BADGE_ID], null);
      return;
    }
    clearBadgeByIds([TOP_BADGE_ID, FOOTER_BADGE_ID], goodsKey);
    var stockCount = getCachedStock('wzyp:' + goodsKey);
    if (typeof stockCount !== 'number') return;
    for (var i = 0; i < WZYP_PRICE_SELECTORS.length; i++) {
      var sel = WZYP_PRICE_SELECTORS[i];
      var bid = (i === 0 || i === 1) ? TOP_BADGE_ID : FOOTER_BADGE_ID;
      applyWzypBadge(sel, bid, goodsKey, stockCount);
    }
    updatePanelDynamic();
  }

  function render16688Stock() {
    var route = currentRoute();
    var goodsNo = route.itemKey;
    if (!goodsNo) { clearBadgeByIds([BADGE_16688_ID], null); return; }
    clearBadgeByIds([BADGE_16688_ID], goodsNo);
    var qty = getCachedStock('16688:' + goodsNo);
    if (typeof qty !== 'number') return;
    var metaItems = Array.prototype.slice.call(document.querySelectorAll('.meta-row .meta-item'));
    var stockMeta = metaItems.filter(function (el) {
      return /^(库存|缺货|有货|售罄)/.test((el.textContent || '').trim());
    })[0];
    var isOos = qty === 0;
    var unlimited = qty < 0;
    var desiredText = isOos ? '缺货' : (unlimited ? '不限量' : '余 ' + qty);
    // 优先挂在库存 meta 后；无库存 meta（如 status='' 且 qty=-1 不限量商品）挂到 .meta-row 末尾
    var anchor = stockMeta;
    if (!anchor) {
      anchor = metaItems[0] || null;
      if (!anchor) {
        var row = document.querySelector('.meta-row');
        anchor = row || null;
      }
    }
    if (!anchor) return;
    var existing = document.getElementById(BADGE_16688_ID);
    if (existing && existing.dataset.itemKey === goodsNo && existing.textContent === desiredText) return;
    if (existing) existing.remove();
    var badge = makePill(BADGE_16688_ID, desiredText, isOos, goodsNo);
    badge.style.marginLeft = '6px';
    if (stockMeta) stockMeta.insertAdjacentElement('afterend', badge);
    else anchor.appendChild(badge);
    updatePanelDynamic();
  }

  function checkStockRoute() {
    const route = currentRoute();
    const key = route.itemKey ? (is16688 ? '16688:' : 'wzyp:') + route.itemKey : null;
    if (!key) { currentStockKey = null; return; }
    if (key !== currentStockKey) {
      currentStockKey = key;
      if (is16688) {
        query16688Stock(route.itemKey, { force: true }).then(function () { if (currentStockKey === key) render16688Stock(); });
      } else if (isWzyp) {
        queryWzypStock(route.itemKey, { force: true }).then(function () { if (currentStockKey === key) renderWzypStock(); });
      }
    } else {
      if (is16688) render16688Stock(); else renderWzypStock();
    }
  }

  /* ===================== ② aibijia.top 全网比价 ===================== */
  const HOST_RULES = [
    { host: /(^|\.)chatgpt\.com$/i, slug: 'chatgpt-plus', label: 'ChatGPT Plus', histKey: 'ChatGPT|Plus|订阅 / 账号' },
    { host: /(^|\.)claude\.ai$/i, slug: 'claude-pro', label: 'Claude Pro', histKey: 'Claude|Pro|订阅 / 账号' },
    { host: /(^|\.)gemini\.google\.com$/i, slug: 'gemini-pro', label: 'Gemini Pro', histKey: 'Gemini|Pro|订阅 / 账号' },
    { host: /(^|\.)grok\.com$/i, slug: 'grok', label: 'SuperGrok', histKey: 'Grok|Plus|订阅 / 账号' },
    { host: /(^|\.)cursor\.com$/i, slug: 'cursor', label: 'Cursor Pro', histKey: 'Cursor|Pro|订阅 / 账号' },
  ];
  const TEXT_RULES = [
    { slug: 'chatgpt-pro', label: 'ChatGPT Pro', histKey: 'ChatGPT|Pro 200 档|订阅 / 账号', re: /(?:chatgpt|gpt|openai)[^\n]{0,20}\bpro\b|\bpro\s*(?:100|200|500)\b/i },
    { slug: 'codex', label: 'Codex', histKey: '', re: /\bcodex\b/i },
    { slug: 'chatgpt-plus', label: 'ChatGPT Plus', histKey: 'ChatGPT|Plus|订阅 / 账号', re: /chatgpt|gpt[\s-]*plus|gpt[\s-]*4|gpt[\s-]*5|openai/i },
    { slug: 'claude-max', label: 'Claude Max', histKey: 'Claude|Max 5x|订阅 / 账号', re: /claude[^\n]{0,20}\bmax\b|max\s*(?:5x|20x)/i },
    { slug: 'claude-pro', label: 'Claude Pro', histKey: 'Claude|Pro|订阅 / 账号', re: /claude|克劳德/i },
    { slug: 'gemini-ultra', label: 'Gemini Ultra', histKey: 'Gemini|Ultra 5x|订阅 / 账号', re: /gemini[^\n]{0,20}\bultra\b|google\s*ai\s*ultra/i },
    { slug: 'gemini-pro', label: 'Gemini Pro', histKey: 'Gemini|Pro|订阅 / 账号', re: /gemini|google\s*ai\s*pro|google\s*one/i },
    { slug: 'grok', label: 'SuperGrok', histKey: 'Grok|Plus|订阅 / 账号', re: /grok|supergrok/i },
    { slug: 'cursor', label: 'Cursor Pro', histKey: 'Cursor|Pro|订阅 / 账号', re: /\bcursor\b/i },
    { slug: 'ai-api', label: 'AI API 中转', histKey: '', re: /\bapi\b|中转|token|额度/i },
    { slug: 'gmail', label: 'Gmail / 谷歌邮箱', histKey: '', re: /gmail|谷歌邮箱/i },
  ];
  const benchCache = new Map();
  let monthlyLatest = null;
  let monthlyRequested = false;
  let benchSlug = '';
  let benchData = null;
  let benchFailed = false;
  let benchAskedAt = 0;

  function maybeScanBench(force) {
    const rule = detectBenchRule();
    if (!rule) return;
    if (!force && rule.slug === benchSlug && (benchData || benchFailed) && Date.now() - benchAskedAt < 30000) return;
    benchSlug = rule.slug;
    benchAskedAt = Date.now();
    fetchBenchmark(rule, function (data) {
      if (!data) {
        if (benchSlug === rule.slug) { benchFailed = true; benchData = null; }
      } else {
        benchFailed = false;
        benchData = data;
      }
      updatePanelDynamic();
    });
  }

  function httpGet(url, cb) {
    if (typeof GM_xmlhttpRequest === 'function') {
      GM_xmlhttpRequest({
        method: 'GET', url: url, timeout: 8000,
        onload: function (res) { cb(res && res.status === 200 ? res.responseText : null); },
        onerror: function () { cb(null); },
        ontimeout: function () { cb(null); },
      });
      return;
    }
    fetch(url).then(function (r) { return r.ok ? r.text() : null; }).then(cb).catch(function () { cb(null); });
  }

  function fetchMonthlyHistory(cb) {
    if (monthlyLatest !== null) { cb(monthlyLatest); return; }
    if (monthlyRequested) { cb({}); return; }
    monthlyRequested = true;
    httpGet('https://aibijia.top/monthly-history.json', function (text) {
      try {
        const j = text ? JSON.parse(text) : null;
        const keys = Object.keys(j || {}).sort();
        monthlyLatest = keys.length ? (j[keys[keys.length - 1]] || {}) : {};
      } catch (e) { monthlyLatest = {}; }
      cb(monthlyLatest);
    });
  }

  function detectBenchRule() {
    const hn = location.hostname || '';
    for (const hr of HOST_RULES) { if (hr.host.test(hn)) return hr; }
    const h = document.querySelector('h1, h2, .goods-name, .goods-title, [class*="title"], [class*="name"]');
    const sample = ((h && h.textContent) || '') + ' ' + (document.title || '');
    for (const rule of TEXT_RULES) { if (rule.re.test(sample)) return rule; }
    return null;
  }

  function fetchBenchmark(rule, cb) {
    if (benchCache.has(rule.slug)) { cb(benchCache.get(rule.slug)); return; }
    const pageUrl = 'https://aibijia.top/p/' + rule.slug + '/';
    fetchMonthlyHistory(function (latest) {
      httpGet(pageUrl, function (text) {
        if (!text) { cb(null); return; }
        const m = text.match(/<meta name="description" content="([^"]+)"/i);
        if (!m) { cb(null); return; }
        const desc = m[1];
        const cnt = (desc.match(/当前收录\s*([\d,]+)\s*条/) || [])[1] || '';
        const floor = (desc.match(/最低\s*(¥[\d.]+)\s*起/) || [])[1] || '';
        const warranty = (desc.match(/质保起价\s*(¥[\d.]+)/) || [])[1] || '';
        let monthlyWarranty = '';
        if (rule.histKey && latest && Array.isArray(latest[rule.histKey])) {
          const pair = latest[rule.histKey];
          if (typeof pair[1] === 'number' && pair[1] > 0) monthlyWarranty = '¥' + pair[1];
          else if (typeof pair[0] === 'number' && pair[0] > 0) monthlyWarranty = '¥' + pair[0];
        }
        if (!floor && !monthlyWarranty) { cb(null); return; }
        const data = { cnt: cnt, floor: floor || monthlyWarranty, warranty: monthlyWarranty || warranty, url: pageUrl, label: rule.label, slug: rule.slug };
        benchCache.set(rule.slug, data);
        cb(data);
      });
    });
  }

  /* ===================== UI：小圆钮 + 可收起浅色毛玻璃面板 ===================== */
  let ui = null;
  let panelRefs = {};

  function ensureUi() {
    if (ui && document.getElementById(FAB_ID) && document.getElementById(PANEL_ID)) return ui;
    if (!document.body) return null;

    const fab = document.createElement('button');
    fab.id = FAB_ID;
    fab.type = 'button';
    fab.setAttribute('aria-label', '打开卡网助手');
    fab.textContent = '助手';
    fab.addEventListener('click', function () { openPanel(); });

    const panel = document.createElement('section');
    panel.id = PANEL_ID;
    panel.hidden = true;
    panel.setAttribute('aria-label', '卡网助手设置');
    panel.innerHTML = `
      <div class="kwm-head">
        <h2 class="kwm-title">卡网助手</h2>
        <button class="kwm-collapse" type="button" aria-label="收起面板">收起</button>
      </div>
      <div class="kwm-sec" data-sec="shop">
        <div class="kwm-sec-title">商品显示</div>
        <label class="kwm-check"><input class="kwm-hide-checkbox" type="checkbox"><span>隐藏缺货商品</span></label>
        <div class="kwm-row">
          <span class="kwm-label">价格排序</span>
          <select class="kwm-sort-select kwm-grow">
            <option value="default">默认顺序</option>
            <option value="asc">价格从低到高</option>
            <option value="desc">价格从高到低</option>
          </select>
        </div>
        <div class="kwm-row">
          <span class="kwm-label">关键词</span>
          <input class="kwm-kw-input kwm-grow" type="text" autocomplete="off" spellcheck="false" placeholder="空格分隔，如 CDK 老号">
        </div>
        <div class="kwm-row">
          <span class="kwm-label">过滤方式</span>
          <select class="kwm-kw-mode kwm-grow">
            <option value="hide">隐藏含关键词的</option>
            <option value="only">只看含关键词的</option>
          </select>
        </div>
      </div>
      <div class="kwm-sec" data-sec="stock">
        <div class="kwm-sec-title">实时库存</div>
        <div class="kwm-stock-text">查询中…</div>
      </div>
      <div class="kwm-sec" data-sec="buy">
        <div class="kwm-sec-title">购买信息（只存本地）</div>
        <div class="kwm-row">
          <span class="kwm-label">联系方式</span>
          <input class="kwm-contact-input kwm-grow" type="text" autocomplete="off" spellcheck="false" placeholder="请输入联系方式">
        </div>
        <div class="kwm-row">
          <span class="kwm-label">安全密码</span>
          <input class="kwm-password-input kwm-grow" type="password" autocomplete="off" spellcheck="false" placeholder="请输入安全密码">
        </div>
        <div class="kwm-btns">
          <button class="kwm-btn kwm-save-btn" type="button">保存并填写</button>
          <button class="kwm-btn kwm-secondary kwm-clear-btn" type="button">清除保存</button>
        </div>
      </div>
      <div class="kwm-sec" data-sec="bench">
        <div class="kwm-sec-title">全网比价 · <span class="kwm-bench-label"></span></div>
        <div class="kwm-price-cards">
          <div class="kwm-price-card">
            <div class="kwm-price-k">全网地板价</div>
            <div class="kwm-price-v kwm-bench-floor">—</div>
          </div>
          <div class="kwm-price-card kwm-warranty">
            <div class="kwm-price-k">30天质保参考</div>
            <div class="kwm-price-v kwm-bench-warranty">—</div>
          </div>
        </div>
        <p class="kwm-price-meta">已收录 <b class="kwm-bench-cnt">—</b> 条在售报价（每日更新）</p>
        <a class="kwm-link kwm-bench-link" target="_blank" rel="noopener noreferrer">去 aibijia.top 看全部报价 ↗</a>
      </div>
      <p class="kwm-note">设置只保存在油猴本地；不会自动提交订单。</p>
      <div class="kwm-status" aria-live="polite"></div>
    `;
    document.body.appendChild(fab);
    document.body.appendChild(panel);

    panelRefs = {
      fab: fab,
      panel: panel,
      collapse: panel.querySelector('.kwm-collapse'),
      shopSec: panel.querySelector('[data-sec="shop"]'),
      stockSec: panel.querySelector('[data-sec="stock"]'),
      stockText: panel.querySelector('.kwm-stock-text'),
      buySec: panel.querySelector('[data-sec="buy"]'),
      benchSec: panel.querySelector('[data-sec="bench"]'),
      benchLabel: panel.querySelector('.kwm-bench-label'),
      benchFloor: panel.querySelector('.kwm-bench-floor'),
      benchWarranty: panel.querySelector('.kwm-bench-warranty'),
      benchCnt: panel.querySelector('.kwm-bench-cnt'),
      benchLink: panel.querySelector('.kwm-bench-link'),
      checkbox: panel.querySelector('.kwm-hide-checkbox'),
      sortSelect: panel.querySelector('.kwm-sort-select'),
      kwInput: panel.querySelector('.kwm-kw-input'),
      kwMode: panel.querySelector('.kwm-kw-mode'),
      contactInput: panel.querySelector('.kwm-contact-input'),
      passwordInput: panel.querySelector('.kwm-password-input'),
      saveBtn: panel.querySelector('.kwm-save-btn'),
      clearBtn: panel.querySelector('.kwm-clear-btn'),
      status: panel.querySelector('.kwm-status'),
    };

    panelRefs.collapse.addEventListener('click', function () { closePanel(); });

    panelRefs.checkbox.addEventListener('change', function () {
      state.hideOutOfStock = panelRefs.checkbox.checked;
      gmSet(KEY.hideOutOfStock, state.hideOutOfStock);
      document.documentElement.setAttribute(ROOT_STATE_ATTRIBUTE, String(state.hideOutOfStock));
      processProducts();
      updatePanelDynamic();
    });

    panelRefs.sortSelect.addEventListener('change', function () {
      state.sortOrder = panelRefs.sortSelect.value;
      gmSet(KEY.sortOrder, state.sortOrder);
      processProducts();
      updatePanelDynamic();
    });

    var kwTimer = null;
    panelRefs.kwInput.addEventListener('input', function () {
      state.keywordFilter = panelRefs.kwInput.value;
      clearTimeout(kwTimer);
      kwTimer = setTimeout(function () {
        gmSet(KEY.keywordFilter, state.keywordFilter);
        processProducts();
        updatePanelDynamic();
      }, 180);
    });
    panelRefs.kwInput.addEventListener('change', function () {
      state.keywordFilter = panelRefs.kwInput.value;
      gmSet(KEY.keywordFilter, state.keywordFilter);
      processProducts();
      updatePanelDynamic();
    });
    panelRefs.kwMode.addEventListener('change', function () {
      state.keywordMode = panelRefs.kwMode.value === 'only' ? 'only' : 'hide';
      gmSet(KEY.keywordMode, state.keywordMode);
      processProducts();
      updatePanelDynamic();
    });

    panelRefs.saveBtn.addEventListener('click', saveContactSettings);
    panelRefs.clearBtn.addEventListener('click', clearContactSettings);
    [panelRefs.contactInput, panelRefs.passwordInput].forEach(function (input) {
      input.addEventListener('keydown', function (ev) {
        if (ev.key !== 'Enter') return;
        ev.preventDefault();
        saveContactSettings();
      });
    });

    panelRefs.contactInput.value = readContact();
    panelRefs.passwordInput.value = readSafePassword();
    panelRefs.checkbox.checked = state.hideOutOfStock;
    panelRefs.sortSelect.value = state.sortOrder;
    panelRefs.kwInput.value = state.keywordFilter;
    panelRefs.kwMode.value = state.keywordMode;

    ui = { fab: fab, panel: panel };
    updatePanelDynamic();
    return ui;
  }

  function openPanel() {
    const u = ensureUi();
    if (!u) return;
    state.panelOpen = true;
    u.panel.hidden = false;
    u.fab.hidden = true;
    updatePanelDynamic();
  }
  function closePanel() {
    const u = ensureUi();
    if (!u) return;
    state.panelOpen = false;
    u.panel.hidden = true;
    u.fab.hidden = false;
  }

  function saveContactSettings() {
    const contact = panelRefs.contactInput.value.trim();
    const password = panelRefs.passwordInput.value.trim();
    if (!contact || !password) {
      autofillMessage = '购买信息：请完整填写联系方式和安全密码';
      updatePanelDynamic();
      return;
    }
    gmSet(KEY.contact, contact);
    gmSet(KEY.safePassword, password);
    panelRefs.contactInput.value = contact;
    fillCheckoutFields(true);
    autofillMessage = '购买信息：已保存 2 / 2 项';
    updatePanelDynamic();
  }

  function clearContactSettings() {
    gmDel(KEY.contact);
    gmDel(KEY.safePassword);
    gmDel(KEY.legacyContact);
    gmDel(KEY.legacySafePassword);
    panelRefs.contactInput.value = '';
    panelRefs.passwordInput.value = '';
    autofillMessage = '购买信息：已清除保存';
    updatePanelDynamic();
  }

  function benchStatusText() {
    const rule = detectBenchRule();
    if (!rule) return '';
    if (benchData && benchData.slug === rule.slug) {
      return '比价：' + benchData.label + ' 地板价 ' + benchData.floor + (benchData.warranty ? ' · 质保 ' + benchData.warranty : '');
    }
    if (benchFailed && benchSlug === rule.slug) return '比价：暂时取不到（aibijia.top 无响应）';
    return '比价：正在获取 ' + rule.label + ' …';
  }

  function updatePanelDynamic() {
    const u = ensureUi();
    if (!u || !panelRefs.panel) return;
    const route = currentRoute();
    const showShop = (isWzyp || isLdxp || is16688) && route.shop;
    setHidden(panelRefs.shopSec, !showShop);
    if (showShop) {
      panelRefs.checkbox.checked = state.hideOutOfStock;
      panelRefs.sortSelect.value = state.sortOrder;
      if (document.activeElement !== panelRefs.kwInput) panelRefs.kwInput.value = state.keywordFilter;
      panelRefs.kwMode.value = state.keywordMode;
    }
    const showStock = route.item && (isWzyp || is16688);
    setHidden(panelRefs.stockSec, !showStock);
    if (showStock) {
      const key = (is16688 ? '16688:' : 'wzyp:') + route.itemKey;
      const qty = getCachedStock(key);
      setText(panelRefs.stockText, typeof qty === 'number' ? (qty === 0 ? '当前缺货（余 0）' : (qty < 0 ? '当前有货：不限量' : '当前有货：余 ' + qty)) : '查询中…');
    }
    setHidden(panelRefs.buySec, !(isWzyp || isLdxp || is16688));
    const rule = detectBenchRule();
    setHidden(panelRefs.benchSec, !rule);
    if (rule) {
      if (benchData && benchData.slug === rule.slug) {
        setText(panelRefs.benchLabel, benchData.label);
        setText(panelRefs.benchFloor, benchData.floor || '—');
        setText(panelRefs.benchWarranty, benchData.warranty || '—');
        setText(panelRefs.benchCnt, benchData.cnt || '80,000+');
        panelRefs.benchLink.href = benchData.url;
      } else if (benchFailed && benchSlug === rule.slug) {
        setText(panelRefs.benchLabel, rule.label);
        setText(panelRefs.benchFloor, '—');
        setText(panelRefs.benchWarranty, '—');
        setText(panelRefs.benchCnt, '—');
      } else {
        setText(panelRefs.benchLabel, rule.label);
        setText(panelRefs.benchFloor, '…');
        setText(panelRefs.benchWarranty, '…');
        setText(panelRefs.benchCnt, '…');
      }
    }

    const lines = [];
    if (showShop) {
      var kwN = state.productStats.kwHidden || 0;
      var kwOn = keywordList().length > 0;
      var base = state.hideOutOfStock
        ? '已隐藏 ' + state.productStats.outOfStock + ' / ' + state.productStats.total
        : '显示全部 ' + state.productStats.total;
      if (kwOn) base += '，关键词过滤 ' + kwN + ' 件';
      lines.push(base);
    }
    if (autofillMessage) lines.push(autofillMessage);
    else if (isWzyp || isLdxp || is16688) {
      const saved = (readContact() ? 1 : 0) + (readSafePassword() ? 1 : 0);
      lines.push('购买信息：已保存 ' + saved + ' / 2 项');
    }
    if (rule) lines.push(benchStatusText());
    setText(panelRefs.status, lines.join('\n'));
    setHidden(panelRefs.status, lines.length === 0);
  }

  /* ===================== 调度与启动 ===================== */
  let layoutTimer = null;
  let settleTimer = null;
  let fillTimer = null;

  function processPage() {
    ensureUi();
    const route = currentRoute();
    if ((isWzyp || isLdxp || is16688) && route.shop) processProducts();
    fillCheckoutFields(false);
    if (route.item && isWzyp) renderWzypStock();
    else if (route.item && is16688) render16688Stock();
    updatePanelDynamic();
  }

  function scheduleLayout() {
    clearTimeout(layoutTimer);
    clearTimeout(settleTimer);
    layoutTimer = setTimeout(function () {
      requestAnimationFrame(function () { requestAnimationFrame(processPage); });
    }, 50);
    settleTimer = setTimeout(processPage, 450);
  }
  function scheduleFill() {
    clearTimeout(fillTimer);
    fillTimer = setTimeout(processPage, 60);
  }

  function hookRoute() {
    const notify = function () { scheduleFill(); checkStockRoute(); };
    ['pushState', 'replaceState'].forEach(function (name) {
      const orig = history[name];
      if (typeof orig !== 'function' || orig.__kwmHooked) return;
      const wrapped = function () {
        const ret = orig.apply(this, arguments);
        notify();
        return ret;
      };
      wrapped.__kwmHooked = true;
      try { history[name] = wrapped; } catch (e) {}
    });
    window.addEventListener('popstate', notify);
    window.addEventListener('hashchange', notify);
  }

  function initMenu() {
    if (typeof GM_registerMenuCommand !== 'function') return;
    try {
      GM_registerMenuCommand('✏️ 设置联系方式', function () {
        const next = prompt('请输入默认联系方式（留空则不自动填充）：', readContact());
        if (next === null) return;
        gmSet(KEY.contact, next.trim());
        if (panelRefs.contactInput) panelRefs.contactInput.value = next.trim();
        fillCheckoutFields(true);
      });
      GM_registerMenuCommand('🔑 设置安全密码', function () {
        const next = prompt('请输入安全密码（留空则不自动填充）：', readSafePassword());
        if (next === null) return;
        gmSet(KEY.safePassword, next.trim());
        if (panelRefs.passwordInput) panelRefs.passwordInput.value = next.trim();
        fillCheckoutFields(true);
      });
      GM_registerMenuCommand('🔍 设置商品关键词过滤', function () {
        const next = prompt('关键词（空格分多个；留空关闭）：', state.keywordFilter || '');
        if (next === null) return;
        state.keywordFilter = next;
        gmSet(KEY.keywordFilter, next);
        if (panelRefs.kwInput) panelRefs.kwInput.value = next;
        processProducts();
        updatePanelDynamic();
      });
    } catch (e) {}
  }

  function start() {
    document.documentElement.setAttribute(ROOT_STATE_ATTRIBUTE, String(state.hideOutOfStock));
    installStyle();
    hookRoute();

    const observer = new MutationObserver(function (mutations) {
      let relevant = false;
      for (const m of mutations) {
        if (isOurs(m.target)) continue;
        relevant = true;
        break;
      }
      if (!relevant) return;
      scheduleLayout();
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });

    window.addEventListener('resize', scheduleLayout, { passive: true });
    window.addEventListener('load', scheduleLayout, true);

    initMenu();
    ensureUi();
    processPage();
    checkStockRoute();
    scheduleLayout();

    // 比价：延迟扫描，避免拖慢页面首屏；SPA 换商品后重新检测
    setTimeout(function () { maybeScanBench(false); }, 800);
    setInterval(function () { maybeScanBench(false); }, 2500);
  }

  // 早鸟：document-start 时先把缺货样式挂上，避免闪一下
  try {
    if (document.documentElement) {
      document.documentElement.setAttribute(ROOT_STATE_ATTRIBUTE, String(state.hideOutOfStock));
      installStyle();
    }
  } catch (e) {}

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
