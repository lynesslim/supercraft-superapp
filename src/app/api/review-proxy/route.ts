import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/utils/supabase/server";

export const runtime = "nodejs";

function normalizeCandidateUrl(raw: string | null | undefined): string | null {
  const trimmed = (raw || "").trim();
  if (!trimmed || trimmed.includes("staging.example.com")) return null;
  try {
    const url = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

function normalizePath(rawPath: string | null): string {
  const value = (rawPath || "/").trim();
  if (!value.startsWith("/") || value.startsWith("//")) return "/";
  return value;
}

function buildBridgeScript(targetOrigin: string, currentPath: string): string {
  const safeOrigin = JSON.stringify(targetOrigin);
  const safePath = JSON.stringify(currentPath);

  return `
<script data-supercraft-review-bridge="true">
(function () {
  if (window.__scReviewBridgeInit) return;
  window.__scReviewBridgeInit = true;

  var TARGET_ORIGIN = ${safeOrigin};
  var CURRENT_PATH = ${safePath};
  var mode = "comment";
  var showPins = true;
  var pins = [];
  var activePinId = null;
  var hoveredEl = null;

  var styleEl = document.createElement("style");
  styleEl.textContent = [
    ".sc-hover-outline { outline: 2px dashed #a3b840 !important; outline-offset: 2px !important; cursor: crosshair !important; }",
    "#sc-pin-layer { position: absolute; top: 0; left: 0; width: 0; height: 0; overflow: visible; pointer-events: none; z-index: 2147483640; }",
    ".sc-pin-marker { pointer-events: auto; position: absolute; transform: translate(-50%, -50%); width: 30px; height: 30px; border-radius: 9999px; border: 2px solid #111310; background: #a3b840; color: #111310; font-family: system-ui, -apple-system, sans-serif; font-size: 12px; font-weight: 800; display: flex; align-items: center; justify-content: center; box-shadow: 0 6px 18px rgba(0,0,0,0.35); cursor: pointer; transition: transform 150ms ease, box-shadow 150ms ease; }",
    ".sc-pin-marker:hover { transform: translate(-50%, -50%) scale(1.14); }",
    ".sc-pin-marker.sc-resolved { background: #262922; color: #c9ccc2; border-color: #6b7280; }",
    ".sc-pin-marker.sc-active { transform: translate(-50%, -50%) scale(1.18); box-shadow: 0 0 0 6px rgba(163, 184, 64, 0.45), 0 8px 20px rgba(0,0,0,0.45); }",
    ".sc-pin-draft { pointer-events: none; position: absolute; transform: translate(-50%, -50%); width: 30px; height: 30px; border-radius: 9999px; border: 2px solid #ffffff; background: #ef4444; color: #ffffff; font-family: system-ui, -apple-system, sans-serif; font-size: 13px; font-weight: 800; display: flex; align-items: center; justify-content: center; box-shadow: 0 6px 18px rgba(0,0,0,0.45); }",
    "@keyframes sc-parent-flash-kf { 0% { outline: 3px solid #a3b840; outline-offset: 4px; box-shadow: 0 0 0 0 rgba(163, 184, 64, 0.55); } 50% { outline: 3px solid #a3b840; outline-offset: 4px; box-shadow: 0 0 0 8px rgba(163, 184, 64, 0.35); } 100% { outline: 3px solid #a3b840; outline-offset: 4px; box-shadow: 0 0 0 0 rgba(163, 184, 64, 0); } }",
    ".sc-parent-flash { outline: 3px solid #a3b840 !important; outline-offset: 4px !important; animation: sc-parent-flash-kf 0.9s ease-in-out 2 !important; }",
    "#sc-wt-backdrop { position: fixed; inset: 0; pointer-events: none; z-index: 2147483642; display: none; }",
    "#sc-wt-spotlight { position: fixed; pointer-events: none; border-radius: 14px; border: 2px solid #a3b840; box-shadow: 0 0 0 9999px rgba(10, 12, 9, 0.32), 0 0 28px rgba(163, 184, 64, 0.45); transition: top 260ms ease-out, left 260ms ease-out, width 260ms ease-out, height 260ms ease-out, opacity 240ms ease; z-index: 2147483643; }",
    "#sc-wt-cue-box { position: fixed; pointer-events: none; border-radius: 10px; border: 2.5px solid #c8db5a; background: rgba(163, 184, 64, 0.10); box-shadow: 0 0 0 4px rgba(163, 184, 64, 0.22), 0 0 24px rgba(163, 184, 64, 0.45); transition: top 380ms cubic-bezier(0.22, 1, 0.36, 1), left 380ms cubic-bezier(0.22, 1, 0.36, 1), width 380ms cubic-bezier(0.22, 1, 0.36, 1), height 380ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease; z-index: 2147483644; opacity: 0; }",
    "#sc-wt-cursor { position: fixed; pointer-events: none; z-index: 2147483645; display: flex; align-items: flex-start; gap: 6px; transition: top 560ms cubic-bezier(0.22, 1, 0.36, 1), left 560ms cubic-bezier(0.22, 1, 0.36, 1), opacity 240ms ease; }",
    "@keyframes sc-wt-pulse { 0%, 100% { transform: scale(1); opacity: 0.9; } 50% { transform: scale(1.25); opacity: 0.4; } }",
    ".sc-wt-cursor-ring { position: absolute; left: -5px; top: -5px; width: 22px; height: 22px; border-radius: 9999px; background: rgba(163, 184, 64, 0.35); animation: sc-wt-pulse 1.5s ease-in-out infinite; }",
    ".sc-wt-cursor-label { margin-top: 14px; padding: 5px 10px; border-radius: 9999px; background: #171914; border: 1px solid rgba(163, 184, 64, 0.65); color: #eef0e6; font-family: system-ui, -apple-system, sans-serif; font-size: 11px; font-weight: 700; white-space: nowrap; box-shadow: 0 10px 24px rgba(0,0,0,0.45); }",
    "#sc-wt-shield { position: fixed; inset: 0; pointer-events: auto; background: transparent; z-index: 2147483641; display: none; }",
    ".sc-wt-sub-highlight { outline: 2.5px solid #a3b840 !important; outline-offset: 4px !important; border-radius: 8px; box-shadow: 0 0 18px rgba(163, 184, 64, 0.35) !important; transition: outline 200ms ease, box-shadow 200ms ease; }",
    ".sc-wt-force-open { display: block !important; opacity: 1 !important; visibility: visible !important; max-height: 800px !important; pointer-events: none !important; z-index: 2147483644 !important; }",
    "html.sc-wt-locked, html.sc-wt-locked body { scrollbar-width: none !important; -ms-overflow-style: none !important; }",
    "html.sc-wt-locked::-webkit-scrollbar, html.sc-wt-locked body::-webkit-scrollbar { display: none !important; width: 0 !important; height: 0 !important; }"
  ].join("\\n");
  (document.head || document.documentElement).appendChild(styleEl);

  var pinLayer = document.createElement("div");
  pinLayer.id = "sc-pin-layer";
  function ensurePinLayer() {
    if (document.body && !document.body.contains(pinLayer)) {
      document.body.appendChild(pinLayer);
    }
  }

  function clearHover() {
    if (hoveredEl) {
      hoveredEl.classList.remove("sc-hover-outline");
      hoveredEl = null;
    }
  }

  function buildSelector(el) {
    if (!el || el.nodeType !== 1) return "";
    if (el.id) {
      var idSel = "#" + CSS.escape(el.id);
      try {
        if (document.querySelectorAll(idSel).length === 1) return idSel;
      } catch (err) {}
    }
    var parts = [];
    var curr = el;
    for (var i = 0; i < 8 && curr && curr.nodeType === 1 && curr !== document.body && curr !== document.documentElement; i++) {
      var tag = curr.tagName.toLowerCase();
      var segment = tag;
      var dataId = curr.getAttribute("data-id");
      if (dataId) {
        segment = tag + '[data-id="' + dataId + '"]';
      } else if (curr.id) {
        segment = "#" + CSS.escape(curr.id);
      } else if (curr.parentElement) {
        var siblings = curr.parentElement.children;
        var sameTagCount = 0;
        var nthIndex = 0;
        for (var s = 0; s < siblings.length; s++) {
          if (siblings[s].tagName === curr.tagName) {
            sameTagCount++;
            if (siblings[s] === curr) nthIndex = sameTagCount;
          }
        }
        if (sameTagCount > 1 && nthIndex > 0) {
          segment = tag + ":nth-of-type(" + nthIndex + ")";
        }
      }
      parts.unshift(segment);
      var candidate = parts.join(" > ");
      try {
        if (document.querySelectorAll(candidate).length === 1) {
          return candidate;
        }
      } catch (err) {}
      curr = curr.parentElement;
    }
    return parts.join(" > ");
  }

  function detectWpPostId() {
    if (document.body && document.body.className) {
      var m = document.body.className.match(/(?:page-id-|postid-)(\\d+)/);
      if (m) return Number(m[1]);
    }
    var elDoc = document.querySelector("[data-elementor-id]");
    if (elDoc) {
      var idAttr = Number(elDoc.getAttribute("data-elementor-id"));
      if (!isNaN(idAttr) && idAttr > 0) return idAttr;
    }
    return null;
  }

  function collectElementStack(clientX, clientY) {
    var nodes = document.elementsFromPoint ? document.elementsFromPoint(clientX, clientY) : [];
    var seen = {};
    var stack = [];
    for (var i = 0; i < nodes.length && stack.length < 6; i++) {
      var node = nodes[i];
      if (!node || node.id === "sc-pin-layer" || (node.closest && node.closest("#sc-pin-layer"))) continue;
      var elContainer = node.closest ? node.closest("[data-id]") : null;
      var dataId = (elContainer && elContainer.getAttribute("data-id")) || node.getAttribute("data-id") || "";
      var widgetType = (elContainer && elContainer.getAttribute("data-widget_type")) || node.getAttribute("data-widget_type") || "";
      var key = dataId ? ("el:" + dataId) : ("tag:" + node.tagName + ":" + i);
      if (seen[key]) continue;
      seen[key] = true;
      var rawText = (node.innerText || node.textContent || "").replace(/\\s+/g, " ").trim();
      stack.push({
        elementorId: dataId || null,
        widgetType: widgetType || null,
        tagName: node.tagName ? node.tagName.toLowerCase() : "",
        textSnippet: rawText ? rawText.slice(0, 120) : "",
      });
    }
    return stack;
  }

  var pinElements = [];
  var rafId = 0;
  var activeFlashEl = null;
  var activeFlashTimer = 0;

  function isElVisible(el) {
    if (!el) return false;
    var rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    var style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || parseFloat(style.opacity || "1") <= 0) {
      return false;
    }
    var curr = el.parentElement;
    while (curr && curr !== document.documentElement) {
      var cStyle = window.getComputedStyle(curr);
      if (cStyle.display === "none" || cStyle.visibility === "hidden" || parseFloat(cStyle.opacity || "1") <= 0) {
        return false;
      }
      if (
        cStyle.overflow === "hidden" ||
        cStyle.overflow === "clip" ||
        cStyle.overflowY === "hidden" ||
        cStyle.overflowY === "clip"
      ) {
        var cRect = curr.getBoundingClientRect();
        if (cRect.width <= 0 || cRect.height <= 0) {
          return false;
        }
      }
      curr = curr.parentElement;
    }
    return true;
  }

  function isPointOccluded(el, viewX, viewY) {
    if (!document.elementsFromPoint) return false;
    if (viewX < 0 || viewX > window.innerWidth || viewY < 0 || viewY > window.innerHeight) {
      return false;
    }
    var nodes = document.elementsFromPoint(viewX, viewY);
    var topEl = null;
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (
        !n ||
        n.id === "sc-pin-layer" ||
        n.id === "sc-wt-backdrop" ||
        n.id === "sc-wt-shield" ||
        (n.closest && (n.closest("#sc-pin-layer") || n.closest("#sc-wt-backdrop") || n.closest("#sc-wt-shield")))
      ) continue;
      topEl = n;
      break;
    }
    if (!topEl || topEl === el || el.contains(topEl) || topEl.contains(el)) {
      return false;
    }
    return true;
  }

  function hasStickyAncestor(el) {
    var curr = el;
    while (curr && curr !== document.body && curr !== document.documentElement) {
      if (window.getComputedStyle(curr).position === "sticky") {
        return true;
      }
      curr = curr.parentElement;
    }
    return false;
  }

  function tryExpandAncestors(el) {
    var curr = el;
    while (curr && curr !== document.body && curr !== document.documentElement) {
      if (curr.tagName && curr.tagName.toLowerCase() === "details" && !curr.open) {
        curr.open = true;
        return true;
      }
      if (curr.id) {
        var safeId = typeof CSS !== "undefined" && CSS.escape ? CSS.escape(curr.id) : curr.id;
        try {
          var ctrlTrigger = document.querySelector(
            '[aria-controls="' + safeId + '"][aria-expanded="false"], [href="#' + safeId + '"]'
          );
          if (ctrlTrigger && ctrlTrigger.getAttribute("aria-expanded") !== "true") {
            ctrlTrigger.click();
            return true;
          }
        } catch (err) {}
      }
      if (
        curr.matches &&
        curr.matches(".elementor-accordion-item, .e-n-accordion-item, .elementor-toggle-item, [data-accordion-item], .accordion-item, .faq-item")
      ) {
        var itemTrigger = curr.querySelector(
          '[aria-expanded="false"], .elementor-tab-title:not(.elementor-active), .e-n-accordion-item-title, summary, button[aria-controls]'
        );
        if (itemTrigger && itemTrigger.getAttribute("aria-expanded") !== "true") {
          itemTrigger.click();
          return true;
        }
      }
      curr = curr.parentElement;
    }
    return false;
  }

  function flashNearestVisibleParent(el) {
    var p = el ? el.parentElement : null;
    while (p && p !== document.documentElement) {
      if (isElVisible(p)) {
        p.scrollIntoView({ behavior: "smooth", block: "center" });
        if (activeFlashEl) {
          activeFlashEl.classList.remove("sc-parent-flash");
        }
        if (activeFlashTimer) {
          window.clearTimeout(activeFlashTimer);
        }
        void p.offsetWidth;
        p.classList.add("sc-parent-flash");
        activeFlashEl = p;
        activeFlashTimer = window.setTimeout(function () {
          if (activeFlashEl) activeFlashEl.classList.remove("sc-parent-flash");
          activeFlashEl = null;
          activeFlashTimer = 0;
        }, 2000);
        return true;
      }
      if (p === document.body) break;
      p = p.parentElement;
    }
    return false;
  }

  function positionPins() {
    rafId = 0;
    if (!showPins) return;
    var scrollX = window.scrollX || window.pageXOffset || 0;
    var scrollY = window.scrollY || window.pageYOffset || 0;
    for (var i = 0; i < pinElements.length; i++) {
      var entry = pinElements[i];
      var pin = entry.pin;
      var btn = entry.btn;
      var anchored = false;
      if (pin.selector) {
        try {
          var el = document.querySelector(pin.selector);
          if (el) {
            if (!isElVisible(el)) {
              btn.style.display = "none";
              anchored = true;
            } else {
              var rect = el.getBoundingClientRect();
              var ox = typeof pin.offsetX === "number" ? pin.offsetX : 0.5;
              var oy = typeof pin.offsetY === "number" ? pin.offsetY : 0.5;
              var viewX = rect.left + rect.width * ox;
              var viewY = rect.top + rect.height * oy;
              if (isPointOccluded(el, viewX, viewY)) {
                btn.style.display = "none";
                anchored = true;
              } else {
                btn.style.display = "flex";
                btn.style.left = Math.round(viewX + scrollX) + "px";
                btn.style.top = Math.round(viewY + scrollY) + "px";
                anchored = true;
              }
            }
          }
        } catch (err) {}
      }
      if (!anchored) {
        btn.style.display = "flex";
        btn.style.left = (pin.x || 0) + "px";
        btn.style.top = (pin.y || 0) + "px";
      }
    }
  }

  function schedulePositionPins() {
    if (!rafId) {
      rafId = window.requestAnimationFrame(positionPins);
    }
  }

  function renderPins() {
    ensurePinLayer();
    pinLayer.innerHTML = "";
    pinElements = [];
    if (!showPins) return;
    for (var i = 0; i < pins.length; i++) {
      (function (pin) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.setAttribute("data-sc-pin-id", pin.id);
        btn.className = "sc-pin-marker" + (pin.status === "resolved" ? " sc-resolved" : "") + (pin.id === activePinId ? " sc-active" : "");
        btn.textContent = String(pin.number);
        btn.title = pin.preview || ("Pin #" + pin.number);
        btn.addEventListener("click", function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          window.parent.postMessage({ type: "SC_SELECT_PIN", id: pin.id }, "*");
        });
        pinLayer.appendChild(btn);
        pinElements.push({ pin: pin, btn: btn });
      })(pins[i]);
    }
    positionPins();
  }

  document.addEventListener("mousemove", function (e) {
    if (walkthroughActive || mode !== "comment") {
      clearHover();
      return;
    }
    var t = e.target;
    if (!t || t === document.body || t === document.documentElement || (t.closest && t.closest("#sc-pin-layer"))) {
      clearHover();
      return;
    }
    if (hoveredEl !== t) {
      clearHover();
      hoveredEl = t;
      hoveredEl.classList.add("sc-hover-outline");
    }
  }, true);

  document.addEventListener("click", function (e) {
    if (walkthroughActive) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    var target = e.target;
    if (target && target.closest && target.closest("#sc-pin-layer")) {
      return;
    }

    if (mode === "comment") {
      e.preventDefault();
      e.stopPropagation();
      clearHover();
      var x = Math.round(e.clientX + (window.scrollX || window.pageXOffset || 0));
      var y = Math.round(e.clientY + (window.scrollY || window.pageYOffset || 0));
      var scrollY = Math.round(window.scrollY || window.pageYOffset || 0);
      var wpPostId = detectWpPostId();
      var elementStack = collectElementStack(e.clientX, e.clientY);
      var selector = buildSelector(target);
      var rect = target && target.getBoundingClientRect ? target.getBoundingClientRect() : null;
      var offsetX = rect && rect.width > 0 ? Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) : 0.5;
      var offsetY = rect && rect.height > 0 ? Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)) : 0.5;

      window.parent.postMessage({
        type: "SC_PIN_CLICK",
        x: x,
        y: y,
        offsetX: offsetX,
        offsetY: offsetY,
        clientX: Math.round(e.clientX),
        clientY: Math.round(e.clientY),
        scrollY: scrollY,
        urlPath: CURRENT_PATH,
        wpPostId: wpPostId,
        elementStack: elementStack,
        selector: selector
      }, "*");
      return;
    }

    // Browse mode: intercept internal links so navigation stays inside review proxy
    var anchor = target && target.closest ? target.closest("a[href]") : null;
    if (!anchor) return;
    var href = anchor.getAttribute("href");
    if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:") || href.startsWith("javascript:")) return;
    try {
      var resolved = new URL(href, TARGET_ORIGIN + CURRENT_PATH);
      if (resolved.origin === TARGET_ORIGIN) {
        e.preventDefault();
        e.stopPropagation();
        window.parent.postMessage({
          type: "SC_NAVIGATE",
          path: (resolved.pathname || "/") + (resolved.search || "")
        }, "*");
      }
    } catch (err) {}
  }, true);

  var walkthroughActive = false;
  var walkthroughTargetEl = null;
  var walkthroughCueEl = null;
  var walkthroughLabel = "";
  var wtShield = null;
  var wtBackdrop = null;
  var wtSpotlight = null;
  var wtCueBox = null;
  var wtCursor = null;
  var wtCursorLabel = null;
  var wtRafId = null;
  var wtVisualTourRaf = null;
  var wtVisualTourDelay = null;
  var wtPrevHtmlScrollBehavior = "";
  var wtPrevBodyScrollBehavior = "";
  var wtTourScrollOverridden = false;
  var wtSubHighlightedEl = null;
  var wtForcedOpenEls = [];
  var detectedIntroVideoOnLoad = false;

  function detectIntroVideoInDom() {
    try {
      var vw = window.innerWidth || 1200;
      var vh = window.innerHeight || 720;
      var vids = document.querySelectorAll("video");
      for (var i = 0; i < vids.length; i++) {
        var v = vids[i];
        var vr = v.getBoundingClientRect();
        var cur = v;
        for (var up = 0; up < 5 && cur && cur !== document.body && cur !== document.documentElement; up++) {
          var meta = (cur.id || "") + " " + String(cur.className || "");
          if (/intro|preloader|splash|loader|opening|curtain/i.test(meta)) return true;
          try {
            var st = window.getComputedStyle(cur);
            var z = parseInt(st.zIndex || "0", 10) || 0;
            if (st.position === "fixed" || z >= 50) return true;
          } catch (err) {}
          cur = cur.parentElement;
        }
        if (vr.width >= vw * 0.6 && vr.height >= vh * 0.5 && vr.top <= 40) {
          return true;
        }
      }
      var preloaders = document.querySelectorAll("[id*='preloader'], [class*='preloader'], [id*='intro-video'], [class*='intro-video'], [class*='splash-video']");
      for (var p = 0; p < preloaders.length; p++) {
        if (preloaders[p].querySelector("video, source")) return true;
      }
    } catch (err) {}
    return false;
  }

  function stopVisualTour() {
    if (wtVisualTourDelay) {
      window.clearTimeout(wtVisualTourDelay);
      wtVisualTourDelay = null;
    }
    if (wtVisualTourRaf) {
      window.cancelAnimationFrame(wtVisualTourRaf);
      wtVisualTourRaf = null;
    }
    if (wtTourScrollOverridden) {
      try {
        if (document.documentElement) document.documentElement.style.scrollBehavior = wtPrevHtmlScrollBehavior;
        if (document.body) document.body.style.scrollBehavior = wtPrevBodyScrollBehavior;
      } catch (err) {}
      wtTourScrollOverridden = false;
    }
  }

  function smoothScrollToY(targetY, baseDurationMs, onComplete) {
    if (wtVisualTourRaf) {
      window.cancelAnimationFrame(wtVisualTourRaf);
      wtVisualTourRaf = null;
    }
    var startY = window.scrollY || document.documentElement.scrollTop || 0;
    var clampedTarget = Math.max(0, Math.round(targetY));
    var dist = Math.abs(clampedTarget - startY);
    if (dist < 4) {
      updateWalkthroughSpotlight();
      if (typeof onComplete === "function") onComplete();
      return;
    }
    if (!wtTourScrollOverridden) {
      try {
        wtPrevHtmlScrollBehavior = document.documentElement ? document.documentElement.style.scrollBehavior : "";
        wtPrevBodyScrollBehavior = document.body ? document.body.style.scrollBehavior : "";
        if (document.documentElement) document.documentElement.style.scrollBehavior = "auto";
        if (document.body) document.body.style.scrollBehavior = "auto";
        wtTourScrollOverridden = true;
      } catch (err) {}
    }
    var dur = Math.min(1350, Math.max(700, Math.round((baseDurationMs || 850) + Math.min(dist, 2400) * 0.2)));
    var t0 = null;
    function tick(ts) {
      if (!walkthroughActive) return;
      if (t0 === null) t0 = ts;
      var p = Math.min(1, (ts - t0) / dur);
      var eased = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      var yNow = Math.round(startY + (clampedTarget - startY) * eased);
      try {
        window.scrollTo({ top: yNow, behavior: "instant" });
      } catch (err) {
        window.scrollTo(0, yNow);
      }
      updateWalkthroughSpotlight();
      if (p < 1) {
        wtVisualTourRaf = window.requestAnimationFrame(tick);
      } else {
        wtVisualTourRaf = null;
        updateWalkthroughSpotlight();
        if (typeof onComplete === "function") onComplete();
      }
    }
    wtVisualTourRaf = window.requestAnimationFrame(tick);
  }

  function clearWalkthroughSubEffects() {
    if (wtSubHighlightedEl) {
      wtSubHighlightedEl.classList.remove("sc-wt-sub-highlight");
      wtSubHighlightedEl = null;
    }
    for (var i = 0; i < wtForcedOpenEls.length; i++) {
      try {
        wtForcedOpenEls[i].classList.remove("sc-wt-force-open");
      } catch (err) {}
    }
    wtForcedOpenEls = [];
  }

  function ensureWalkthroughOverlay() {
    if (!document.body) return;
    if (!wtShield) {
      wtShield = document.createElement("div");
      wtShield.id = "sc-wt-shield";
      wtShield.addEventListener("wheel", blockWheelOrTouch, { passive: false });
      wtShield.addEventListener("touchmove", blockWheelOrTouch, { passive: false });
      wtShield.addEventListener("click", blockWalkthroughClick, true);
    }
    if (!document.body.contains(wtShield)) {
      document.body.appendChild(wtShield);
    }
    if (!wtBackdrop) {
      wtBackdrop = document.createElement("div");
      wtBackdrop.id = "sc-wt-backdrop";
      wtSpotlight = document.createElement("div");
      wtSpotlight.id = "sc-wt-spotlight";
      wtCueBox = document.createElement("div");
      wtCueBox.id = "sc-wt-cue-box";
      wtCursor = document.createElement("div");
      wtCursor.id = "sc-wt-cursor";
      wtCursor.innerHTML =
        '<div style="position:relative;width:24px;height:24px;">' +
        '<div class="sc-wt-cursor-ring"></div>' +
        '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" style="position:relative;filter:drop-shadow(0 3px 6px rgba(0,0,0,0.45));">' +
        '<path d="M4 3L19.5 11.5L12.5 13.5L9.5 20.5L4 3Z" fill="#a3b840" stroke="#111310" stroke-width="1.8" stroke-linejoin="round"/>' +
        "</svg></div>";
      wtCursorLabel = document.createElement("div");
      wtCursorLabel.className = "sc-wt-cursor-label";
      wtCursor.appendChild(wtCursorLabel);
      wtBackdrop.appendChild(wtSpotlight);
      wtBackdrop.appendChild(wtCueBox);
      wtBackdrop.appendChild(wtCursor);
    }
    if (!document.body.contains(wtBackdrop)) {
      document.body.appendChild(wtBackdrop);
    }
  }

  function updateWalkthroughSpotlight() {
    if (!walkthroughActive || !wtBackdrop || !wtSpotlight || !wtCursor) return;
    if (!walkthroughTargetEl || !document.body.contains(walkthroughTargetEl)) {
      wtSpotlight.style.opacity = "0";
      if (wtCueBox) wtCueBox.style.opacity = "0";
      wtCursor.style.opacity = "0";
      return;
    }
    var rect = walkthroughTargetEl.getBoundingClientRect();
    var pad = 10;
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var isTargetFooter =
      walkthroughTargetEl.tagName.toLowerCase() === "footer" ||
      walkthroughTargetEl.getAttribute("data-elementor-type") === "footer" ||
      /footer/i.test(String(walkthroughTargetEl.className || "")) ||
      /footer/i.test(walkthroughLabel || "");
    var top = Math.max(8, rect.top - pad);
    var left = Math.max(8, rect.left - pad);
    var right = Math.min(vw - 8, rect.right + pad);
    var bottom = Math.min(isTargetFooter ? vh - 14 : vh - 80, rect.bottom + pad);
    var width = Math.max(44, right - left);
    var height = Math.max(36, bottom - top);

    wtSpotlight.style.opacity = "1";
    wtSpotlight.style.top = top + "px";
    wtSpotlight.style.left = left + "px";
    wtSpotlight.style.width = width + "px";
    wtSpotlight.style.height = height + "px";

    var hasChildCue = false;
    var pointerEl = walkthroughTargetEl;
    if (walkthroughCueEl && walkthroughCueEl !== walkthroughTargetEl && document.body.contains(walkthroughCueEl) && isElVisible(walkthroughCueEl)) {
      var cueCheckRect = walkthroughCueEl.getBoundingClientRect();
      var cueCenterX = cueCheckRect.left + Math.min(cueCheckRect.width * 0.5, 120);
      var cueCenterY = cueCheckRect.top + Math.min(cueCheckRect.height * 0.5, 32);
      if (
        cueCheckRect.height > 0 &&
        cueCheckRect.width > 0 &&
        cueCheckRect.bottom > 18 &&
        cueCheckRect.top < vh - 80 &&
        !isPointOccluded(walkthroughCueEl, cueCenterX, cueCenterY)
      ) {
        pointerEl = walkthroughCueEl;
        hasChildCue = true;
      }
    }
    if (hasChildCue) {
      var pRect = pointerEl.getBoundingClientRect();
      if (wtCueBox) {
        var cPad = 6;
        var cTop = Math.max(8, pRect.top - cPad);
        var cLeft = Math.max(8, pRect.left - cPad);
        var cRight = Math.min(vw - 8, pRect.right + cPad);
        var cBottom = Math.min(isTargetFooter ? vh - 12 : vh - 82, pRect.bottom + cPad);
        wtCueBox.style.opacity = "1";
        wtCueBox.style.top = cTop + "px";
        wtCueBox.style.left = cLeft + "px";
        wtCueBox.style.width = Math.max(28, cRight - cLeft) + "px";
        wtCueBox.style.height = Math.max(24, cBottom - cTop) + "px";
      }
      var cursorX = Math.min(vw - 200, Math.max(16, pRect.left + Math.min(pRect.width * 0.5, 180)));
      var cursorY = Math.min(vh - 115, Math.max(16, pRect.top + Math.min(pRect.height * 0.68, Math.max(18, pRect.height - 6))));
      wtCursor.style.opacity = "1";
      wtCursor.style.left = cursorX + "px";
      wtCursor.style.top = cursorY + "px";
      if (wtCursorLabel) {
        wtCursorLabel.textContent = walkthroughLabel || "UX Highlight";
      }
    } else {
      if (wtCueBox) wtCueBox.style.opacity = "0";
      wtCursor.style.opacity = "0";
    }
  }

  function scheduleWalkthroughUpdate() {
    if (!walkthroughActive) return;
    if (wtRafId) return;
    wtRafId = window.requestAnimationFrame(function () {
      wtRafId = null;
      updateWalkthroughSpotlight();
    });
  }

  function blockWheelOrTouch(e) {
    if (!walkthroughActive) return;
    e.preventDefault();
  }

  function blockScrollKeys(e) {
    if (!walkthroughActive) return;
    var blocked = ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Space", " ", "Home", "End"];
    if (blocked.indexOf(e.key) !== -1 || blocked.indexOf(e.code) !== -1) {
      e.preventDefault();
    }
  }

  function blockWalkthroughClick(e) {
    if (!walkthroughActive) return;
    e.preventDefault();
    e.stopPropagation();
  }

  function enterWalkthroughLock() {
    walkthroughActive = true;
    clearHover();
    ensureWalkthroughOverlay();
    document.documentElement.classList.add("sc-wt-locked");
    if (pinLayer) pinLayer.style.display = "none";
    if (wtShield) wtShield.style.display = "block";
    if (wtBackdrop) wtBackdrop.style.display = "block";
    document.documentElement.style.cursor = "default";
    window.addEventListener("wheel", blockWheelOrTouch, { passive: false, capture: true });
    window.addEventListener("touchmove", blockWheelOrTouch, { passive: false, capture: true });
    window.addEventListener("keydown", blockScrollKeys, { capture: true });
    document.addEventListener("click", blockWalkthroughClick, { capture: true });
    window.addEventListener("scroll", scheduleWalkthroughUpdate, { passive: true });
    window.addEventListener("resize", scheduleWalkthroughUpdate);
  }

  function exitWalkthroughLock() {
    stopVisualTour();
    walkthroughActive = false;
    walkthroughTargetEl = null;
    walkthroughCueEl = null;
    walkthroughLabel = "";
    clearWalkthroughSubEffects();
    document.documentElement.classList.remove("sc-wt-locked");
    if (wtShield) wtShield.style.display = "none";
    if (wtBackdrop) wtBackdrop.style.display = "none";
    if (pinLayer) pinLayer.style.display = "";
    document.documentElement.style.cursor = mode === "comment" ? "crosshair" : "";
    window.removeEventListener("wheel", blockWheelOrTouch, { capture: true });
    window.removeEventListener("touchmove", blockWheelOrTouch, { capture: true });
    window.removeEventListener("keydown", blockScrollKeys, { capture: true });
    document.removeEventListener("click", blockWalkthroughClick, { capture: true });
    window.removeEventListener("scroll", scheduleWalkthroughUpdate);
    window.removeEventListener("resize", scheduleWalkthroughUpdate);
  }

  function isStickyPositioned(el) {
    if (!el || el.nodeType !== 1) return false;
    try {
      var pos = window.getComputedStyle(el).position;
      return pos === "sticky" || pos === "fixed";
    } catch (err) {
      return false;
    }
  }

  function extractChildElements(containerEl, role) {
    var children = [];
    var seenChildSel = {};
    var stickyCards = [];
    if (role !== "header" && role !== "nav") {
      var stickyProbe = containerEl.querySelectorAll("div, section, article, li");
      for (var sp = 0; sp < stickyProbe.length && sp < 60; sp++) {
        if (isStickyPositioned(stickyProbe[sp])) {
          var insideTracked = false;
          for (var sc = 0; sc < stickyCards.length; sc++) {
            if (stickyCards[sc].contains(stickyProbe[sp])) {
              insideTracked = true;
              break;
            }
          }
          if (!insideTracked) stickyCards.push(stickyProbe[sp]);
        }
      }
    }
    function isInsideSecondaryStickyCard(el) {
      for (var k = 1; k < stickyCards.length; k++) {
        if (stickyCards[k] === el || stickyCards[k].contains(el)) return true;
      }
      return false;
    }
    function addChild(el, kind, text, subItems) {
      if (!el || el.nodeType !== 1 || !isElVisible(el)) return;
      if (role !== "header" && role !== "nav" && isInsideSecondaryStickyCard(el)) return;
      var sel = buildSelector(el);
      if (!sel || seenChildSel[sel]) return;
      seenChildSel[sel] = true;
      var item = {
        kind: kind,
        selector: sel,
        text: (text || "").replace(/\\s+/g, " ").trim().slice(0, 140)
      };
      if (subItems && subItems.length > 0) item.subItems = subItems;
      children.push(item);
    }

    if (role === "header" || role === "nav") {
      var menuItems = containerEl.querySelectorAll("li.menu-item, nav > ul > li, .elementor-nav-menu > li, [role='menuitem']");
      for (var m = 0; m < menuItems.length && children.length < 8; m++) {
        var mi = menuItems[m];
        var primaryAnchor = mi.querySelector(":scope > a") || (mi.tagName.toLowerCase() === "a" ? mi : null);
        var label = primaryAnchor ? (primaryAnchor.innerText || primaryAnchor.textContent || "") : (mi.innerText || "");
        label = label.replace(/\\s+/g, " ").trim();
        if (!label) continue;
        var subList = [];
        var subAnchors = mi.querySelectorAll("ul.sub-menu a, .sub-menu a, .elementor-nav-menu--dropdown a, [role='menu'] a");
        for (var sa = 0; sa < subAnchors.length && subList.length < 10; sa++) {
          var st = (subAnchors[sa].textContent || "").replace(/\\s+/g, " ").trim();
          if (st && st !== label && subList.indexOf(st) === -1) subList.push(st);
        }
        addChild(mi, "menu-item", label, subList);
      }
      var headerCtas = containerEl.querySelectorAll("a.elementor-button, a[class*='btn'], a[class*='button'], button");
      for (var hcBtn = 0; hcBtn < headerCtas.length; hcBtn++) {
        if (!isElVisible(headerCtas[hcBtn])) continue;
        var hBtnText = (headerCtas[hcBtn].innerText || "").replace(/\\s+/g, " ").trim();
        if (hBtnText) {
          addChild(headerCtas[hcBtn], "cta", hBtnText);
          break;
        }
      }
      return children;
    }

    var headlineNodes = containerEl.querySelectorAll("h1, h2, h3, .elementor-heading-title");
    for (var hi = 0; hi < headlineNodes.length; hi++) {
      var hNode = headlineNodes[hi];
      if (!isElVisible(hNode) || isInsideSecondaryStickyCard(hNode)) continue;
      var hTxt = (hNode.innerText || "").replace(/\\s+/g, " ").trim();
      if (hTxt) {
        addChild(hNode, "headline", hTxt);
        break;
      }
    }

    var imgs = containerEl.querySelectorAll("img, video, .elementor-image, figure");
    for (var im = 0; im < imgs.length; im++) {
      if (!isElVisible(imgs[im]) || isInsideSecondaryStickyCard(imgs[im])) continue;
      var imRect = imgs[im].getBoundingClientRect();
      if (imRect.width >= 180 && imRect.height >= 120) {
        addChild(imgs[im], "visual", imgs[im].getAttribute("alt") || "Section visual / image");
        break;
      }
    }

    var ctas = containerEl.querySelectorAll("a.elementor-button, button, [role='button'], a[class*='btn'], a[class*='button']");
    for (var b = 0; b < ctas.length; b++) {
      if (!isElVisible(ctas[b]) || isInsideSecondaryStickyCard(ctas[b])) continue;
      var bt = (ctas[b].innerText || "").replace(/\\s+/g, " ").trim();
      if (bt && bt.length <= 50) {
        addChild(ctas[b], "cta", bt);
        if (children.length >= 5) break;
      }
    }

    return children;
  }

  function extractPageMap() {
    var items = [];
    var seenSel = {};
    var acceptedSectionEls = [];
    var scrollYNow = window.scrollY || document.documentElement.scrollTop || 0;

    function pushEl(el, role) {
      if (!el || el.nodeType !== 1) return;
      if (el.id === "sc-pin-layer" || el.id === "sc-wt-backdrop" || el.id === "sc-wt-shield") return;
      if (el.closest && (el.closest("#sc-pin-layer") || el.closest("#sc-wt-backdrop") || el.closest("#sc-wt-shield"))) return;
      if (!isElVisible(el)) return;
      if (role === "section") {
        for (var aIdx = 0; aIdx < acceptedSectionEls.length; aIdx++) {
          if (acceptedSectionEls[aIdx].contains(el)) return;
        }
        if (isStickyPositioned(el)) return;
      }
      var rect = el.getBoundingClientRect();
      if (rect.width < 40 || rect.height < 20) return;
      var sel = buildSelector(el);
      if (!sel || seenSel[sel]) return;
      seenSel[sel] = true;
      if (role === "section") acceptedSectionEls.push(el);
      var rawText = (el.innerText || "").replace(/\\s+/g, " ").trim();
      var links = [];
      if (role === "header" || role === "nav" || role === "footer") {
        var aNodes = el.querySelectorAll("a");
        for (var k = 0; k < aNodes.length && links.length < 12; k++) {
          if (!isElVisible(aNodes[k])) continue;
          var lt = (aNodes[k].innerText || "").replace(/\\s+/g, " ").trim();
          if (lt && links.indexOf(lt) === -1) links.push(lt);
        }
      }
      var headings = [];
      var hNodes = el.querySelectorAll("h1, h2, h3");
      for (var h = 0; h < hNodes.length && headings.length < 4; h++) {
        if (!isElVisible(hNodes[h])) continue;
        var ht = (hNodes[h].innerText || "").replace(/\\s+/g, " ").trim();
        if (ht) headings.push(ht.slice(0, 100));
      }
      var ctas = [];
      var bNodes = el.querySelectorAll("a.elementor-button, button, [role='button'], a[class*='btn'], a[class*='button']");
      for (var b = 0; b < bNodes.length && ctas.length < 4; b++) {
        if (!isElVisible(bNodes[b])) continue;
        var bt = (bNodes[b].innerText || "").replace(/\\s+/g, " ").trim();
        if (bt && bt.length <= 50 && ctas.indexOf(bt) === -1) ctas.push(bt);
      }
      items.push({
        selector: sel,
        role: role,
        tag: el.tagName.toLowerCase(),
        top: Math.round(rect.top + scrollYNow),
        height: Math.round(rect.height),
        headings: headings,
        ctas: ctas,
        links: links,
        textSnippet: rawText.slice(0, 260),
        children: extractChildElements(el, role)
      });
    }

    function cleanFontName(fontStr) {
      if (!fontStr) return "";
      var first = String(fontStr).split(",")[0] || "";
      return first.replace(/["']/g, "").trim();
    }

    function computeDesignProfile() {
      var bg = "";
      try {
        bg = window.getComputedStyle(document.body).backgroundColor || "";
        if (!bg || bg === "rgba(0, 0, 0, 0)" || bg === "transparent") {
          bg = window.getComputedStyle(document.documentElement).backgroundColor || "";
        }
      } catch (err) {}
      if (!bg || bg === "rgba(0, 0, 0, 0)" || bg === "transparent") {
        bg = "rgb(255, 255, 255)";
      }
      var theme = "light";
      var nums = bg.match(/([0-9.]+)/g);
      if (nums && nums.length >= 3) {
        var r = parseFloat(nums[0]) || 0;
        var g = parseFloat(nums[1]) || 0;
        var b = parseFloat(nums[2]) || 0;
        var lum = 0.299 * r + 0.587 * g + 0.114 * b;
        if (lum < 140) theme = "dark";
      }
      var accent = "";
      var btnCandidates = document.querySelectorAll("a.elementor-button, button, [role='button'], a[class*='btn'], a[class*='button']");
      for (var bi = 0; bi < btnCandidates.length && bi < 24; bi++) {
        if (!isElVisible(btnCandidates[bi])) continue;
        var btnBg = window.getComputedStyle(btnCandidates[bi]).backgroundColor || "";
        if (btnBg && btnBg !== "rgba(0, 0, 0, 0)" && btnBg !== "transparent") {
          accent = btnBg;
          break;
        }
      }
      var headingFont = "";
      var hFirst = document.querySelector("h1, h2");
      if (hFirst) {
        headingFont = cleanFontName(window.getComputedStyle(hFirst).fontFamily);
      }
      var bodyFont = "";
      var pFirst = document.querySelector("p");
      try {
        bodyFont = cleanFontName(window.getComputedStyle(pFirst || document.body).fontFamily);
      } catch (err) {}
      var hasIntroVideo = detectedIntroVideoOnLoad || detectIntroVideoInDom();
      var hasHeroVideo = false;
      var allVideos = document.querySelectorAll("video");
      for (var vi = 0; vi < allVideos.length; vi++) {
        var vid = allVideos[vi];
        var vidRect = vid.getBoundingClientRect();
        var vp = vid;
        var overlayMatch = false;
        for (var up = 0; up < 5 && vp && vp !== document.body; up++) {
          var vpMeta = (vp.id || "") + " " + String(vp.className || "");
          if (/intro|preloader|splash|loader|opening|curtain/i.test(vpMeta)) {
            overlayMatch = true;
            break;
          }
          try {
            var vpStyle = window.getComputedStyle(vp);
            var vpZ = parseInt(vpStyle.zIndex || "0", 10) || 0;
            if (vpStyle.position === "fixed" || vpZ >= 50) {
              overlayMatch = true;
              break;
            }
          } catch (err) {}
          vp = vp.parentElement;
        }
        if (overlayMatch) {
          hasIntroVideo = true;
        } else if (!hasIntroVideo && vidRect.top + scrollYNow < window.innerHeight * 1.4 && isElVisible(vid)) {
          hasHeroVideo = true;
        }
      }
      var hasScrollAnimations = Boolean(
        document.querySelector(".elementor-motion-effects-element, [data-settings*='motion_fx'], [data-settings*='_animation'], [data-aos]")
      );
      return {
        theme: theme,
        backgroundColor: bg,
        accentColor: accent || undefined,
        headingFont: headingFont || undefined,
        bodyFont: bodyFont || undefined,
        hasIntroVideo: hasIntroVideo,
        hasHeroVideo: hasHeroVideo,
        hasScrollAnimations: hasScrollAnimations
      };
    }

    var headerEl = null;
    var headerSelectors = document.querySelectorAll("header, [data-elementor-type='header'], .elementor-location-header, .site-header, [role='banner'], nav");
    for (var hs = 0; hs < headerSelectors.length; hs++) {
      var candH = headerSelectors[hs];
      if (!isElVisible(candH)) continue;
      var hRect = candH.getBoundingClientRect();
      if (hRect.width < 120 || hRect.height < 24) continue;
      var candLinks = candH.querySelectorAll("a");
      var candVisibleLinks = 0;
      for (var cl = 0; cl < candLinks.length; cl++) {
        if (!isElVisible(candLinks[cl])) continue;
        var clTxt = (candLinks[cl].innerText || "").replace(/\\s+/g, " ").trim();
        if (clTxt) candVisibleLinks++;
      }
      if (candVisibleLinks >= 2) {
        if (candH.tagName.toLowerCase() === "nav" || hRect.width < window.innerWidth * 0.65) {
          var barCand = candH.parentElement;
          for (var bup = 0; bup < 3 && barCand && barCand !== document.body && barCand !== document.documentElement; bup++) {
            var bRect = barCand.getBoundingClientRect();
            if (isElVisible(barCand) && bRect.width >= window.innerWidth * 0.7 && bRect.height >= 40 && bRect.height <= 180) {
              candH = barCand;
            } else if (bRect.height > 190) {
              break;
            }
            barCand = barCand.parentElement;
          }
        }
        headerEl = candH;
        pushEl(headerEl, "header");
        break;
      }
    }
    if (!headerEl) {
      var topBarNodes = document.querySelectorAll("body > div, body > section, .e-con, .elementor-section");
      for (var tb = 0; tb < topBarNodes.length && tb < 40; tb++) {
        var barEl = topBarNodes[tb];
        if (!isElVisible(barEl)) continue;
        var barPos = window.getComputedStyle(barEl).position;
        var barRect = barEl.getBoundingClientRect();
        if ((barPos === "fixed" || barPos === "sticky" || barRect.top <= 48) && barRect.height >= 36 && barRect.height <= 190 && barRect.width >= window.innerWidth * 0.5) {
          var barLinks = barEl.querySelectorAll("a");
          var barVis = 0;
          for (var bl = 0; bl < barLinks.length; bl++) {
            if (isElVisible(barLinks[bl]) && (barLinks[bl].innerText || "").trim()) barVis++;
          }
          if (barVis >= 3) {
            headerEl = barEl;
            pushEl(headerEl, "header");
            break;
          }
        }
      }
    }

    var footerEl = null;
    var footerSelectors = document.querySelectorAll("footer, [data-elementor-type='footer'], .elementor-location-footer, .site-footer, [role='contentinfo']");
    for (var fsIdx = 0; fsIdx < footerSelectors.length; fsIdx++) {
      var candF = footerSelectors[fsIdx];
      if (!isElVisible(candF)) continue;
      if (headerEl && headerEl.contains(candF)) continue;
      var fRect = candF.getBoundingClientRect();
      if (fRect.width >= 100 && fRect.height >= 24) {
        footerEl = candF;
        pushEl(footerEl, "footer");
        break;
      }
    }

    var sectionSelectors = [
      "main > section",
      "main > div > section",
      ".elementor-section.elementor-top-section",
      ".e-con.e-parent",
      "section",
      "article",
      "footer, [data-elementor-type='footer'], .elementor-location-footer, .site-footer"
    ];
    var candidates = document.querySelectorAll(sectionSelectors.join(", "));
    for (var i = 0; i < candidates.length && items.length < 48; i++) {
      var c = candidates[i];
      if (headerEl && (headerEl === c || headerEl.contains(c))) continue;
      if (footerEl && (footerEl === c || footerEl.contains(c))) continue;
      var tag = c.tagName.toLowerCase();
      var isFooter = tag === "footer" || (c.getAttribute("data-elementor-type") === "footer") || (c.className && (String(c.className).indexOf("site-footer") !== -1 || String(c.className).indexOf("elementor-location-footer") !== -1));
      pushEl(c, isFooter ? "footer" : "section");
    }

    if (items.length < 2) {
      var fallbackNodes = document.querySelectorAll("main > div, h1, h2, form, footer");
      for (var f = 0; f < fallbackNodes.length && items.length < 24; f++) {
        pushEl(fallbackNodes[f], fallbackNodes[f].tagName.toLowerCase() === "footer" ? "footer" : "section");
      }
    }

    items.sort(function (a, b) { return a.top - b.top; });
    window.parent.postMessage({
      type: "SC_PAGE_MAP",
      urlPath: CURRENT_PATH,
      pageTitle: document.title || "",
      elements: items.slice(0, 45),
      designProfile: computeDesignProfile()
    }, "*");
  }

  function scrollElementIntoClearView(el) {
    if (!el || !document.body.contains(el) || hasStickyAncestor(el)) return;
    var r = el.getBoundingClientRect();
    var vh = window.innerHeight || 720;
    if (r.top > vh - 130 || r.bottom > vh - 50 || r.top < 24) {
      var absElTop = r.top + (window.scrollY || document.documentElement.scrollTop || 0);
      var goal = Math.max(0, Math.round(absElTop - Math.round(vh * 0.35)));
      window.scrollTo({ top: goal, behavior: "smooth" });
      window.setTimeout(updateWalkthroughSpotlight, 260);
      window.setTimeout(updateWalkthroughSpotlight, 560);
      window.setTimeout(updateWalkthroughSpotlight, 900);
    }
  }

  function applyWalkthroughCue(selector, label, openSubmenu, skipScroll) {
    clearWalkthroughSubEffects();
    var cueEl = null;
    if (selector) {
      try {
        cueEl = document.querySelector(selector);
      } catch (err) {}
    }
    if (cueEl && walkthroughTargetEl) {
      if (!walkthroughTargetEl.contains(cueEl) || (cueEl === walkthroughTargetEl && !openSubmenu)) {
        cueEl = null;
      }
    }
    walkthroughCueEl = cueEl;
    if (label) walkthroughLabel = label;

    if (cueEl) {
      cueEl.classList.add("sc-wt-sub-highlight");
      wtSubHighlightedEl = cueEl;

      if (openSubmenu) {
        try {
          cueEl.dispatchEvent(new MouseEvent("mouseenter", { bubbles: true }));
          cueEl.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
        } catch (err) {}
        var subTargets = cueEl.querySelectorAll("ul.sub-menu, .sub-menu, .elementor-nav-menu--dropdown, [role='menu']");
        for (var i = 0; i < subTargets.length; i++) {
          subTargets[i].classList.add("sc-wt-force-open");
          wtForcedOpenEls.push(subTargets[i]);
        }
        var toggleTrigger = cueEl.querySelector("[aria-expanded='false']");
        if (toggleTrigger) {
          try {
            toggleTrigger.setAttribute("aria-expanded", "true");
          } catch (err) {}
        }
      } else if (!skipScroll && cueEl !== walkthroughTargetEl) {
        scrollElementIntoClearView(cueEl);
      }
    }
    updateWalkthroughSpotlight();
  }

  window.addEventListener("message", function (event) {
    var data = event.data;
    if (!data || typeof data !== "object") return;
    if (data.type === "SC_PING") {
      window.parent.postMessage({ type: "SC_READY", urlPath: CURRENT_PATH }, "*");
      return;
    }
    if (data.type === "SC_EXTRACT_PAGE_MAP") {
      extractPageMap();
      return;
    } else if (data.type === "SC_WALKTHROUGH_LOCK") {
      enterWalkthroughLock();
      return;
    } else if (data.type === "SC_WALKTHROUGH_EXIT") {
      exitWalkthroughLock();
      return;
    } else if (data.type === "SC_WALKTHROUGH_CUE") {
      if (!walkthroughActive) enterWalkthroughLock();
      applyWalkthroughCue(data.selector, data.label, Boolean(data.openSubmenu), false);
      return;
    } else if (data.type === "SC_WALKTHROUGH_VISUAL_PREPARE") {
      if (!walkthroughActive) enterWalkthroughLock();
      stopVisualTour();
      clearWalkthroughSubEffects();
      walkthroughTargetEl = null;
      walkthroughCueEl = null;
      if (wtSpotlight) wtSpotlight.style.opacity = "0";
      if (wtCueBox) wtCueBox.style.opacity = "0";
      if (wtCursor) wtCursor.style.opacity = "0";
      try {
        wtPrevHtmlScrollBehavior = document.documentElement ? document.documentElement.style.scrollBehavior : "";
        wtPrevBodyScrollBehavior = document.body ? document.body.style.scrollBehavior : "";
        if (document.documentElement) document.documentElement.style.scrollBehavior = "auto";
        if (document.body) document.body.style.scrollBehavior = "auto";
        wtTourScrollOverridden = true;
      } catch (err) {}
      try {
        window.scrollTo({ top: 0, behavior: "instant" });
      } catch (err) {
        window.scrollTo(0, 0);
      }
      return;
    } else if (data.type === "SC_WALKTHROUGH_VISUAL_SCROLL") {
      if (!walkthroughActive) enterWalkthroughLock();
      if (wtVisualTourDelay) {
        window.clearTimeout(wtVisualTourDelay);
        wtVisualTourDelay = null;
      }
      if (wtVisualTourRaf) {
        window.cancelAnimationFrame(wtVisualTourRaf);
        wtVisualTourRaf = null;
      }
      if (!wtTourScrollOverridden) {
        try {
          wtPrevHtmlScrollBehavior = document.documentElement ? document.documentElement.style.scrollBehavior : "";
          wtPrevBodyScrollBehavior = document.body ? document.body.style.scrollBehavior : "";
          if (document.documentElement) document.documentElement.style.scrollBehavior = "auto";
          if (document.body) document.body.style.scrollBehavior = "auto";
          wtTourScrollOverridden = true;
        } catch (err) {}
      }
      var scrollStartY = window.scrollY || document.documentElement.scrollTop || 0;
      var scrollDur = typeof data.durationMs === "number" && data.durationMs > 2000 ? data.durationMs : 7500;
      var scrollStartTs = null;
      function runContinuousScroll(ts) {
        if (!walkthroughActive) return;
        if (scrollStartTs === null) scrollStartTs = ts;
        var maxScroll = Math.max(
          0,
          Math.max(
            document.documentElement ? document.documentElement.scrollHeight : 0,
            document.body ? document.body.scrollHeight : 0
          ) - window.innerHeight
        );
        var progress = Math.min(1, (ts - scrollStartTs) / scrollDur);
        var targetY = Math.round(scrollStartY + (maxScroll - scrollStartY) * progress);
        try {
          window.scrollTo({ top: targetY, behavior: "instant" });
        } catch (err) {
          window.scrollTo(0, targetY);
        }
        if (progress < 1) {
          wtVisualTourRaf = window.requestAnimationFrame(runContinuousScroll);
        } else {
          wtVisualTourRaf = null;
        }
      }
      wtVisualTourRaf = window.requestAnimationFrame(runContinuousScroll);
      return;
    } else if (data.type === "SC_WALKTHROUGH_VISUAL_TOUR") {
      if (!walkthroughActive) enterWalkthroughLock();
      stopVisualTour();
      clearWalkthroughSubEffects();
      walkthroughTargetEl = null;
      walkthroughCueEl = null;
      if (wtSpotlight) wtSpotlight.style.opacity = "0";
      if (wtCueBox) wtCueBox.style.opacity = "0";
      if (wtCursor) wtCursor.style.opacity = "0";
      try {
        wtPrevHtmlScrollBehavior = document.documentElement ? document.documentElement.style.scrollBehavior : "";
        wtPrevBodyScrollBehavior = document.body ? document.body.style.scrollBehavior : "";
        if (document.documentElement) document.documentElement.style.scrollBehavior = "auto";
        if (document.body) document.body.style.scrollBehavior = "auto";
        wtTourScrollOverridden = true;
      } catch (err) {}
      try {
        window.scrollTo({ top: 0, behavior: "instant" });
      } catch (err) {
        window.scrollTo(0, 0);
      }
      var totalTourMs = typeof data.durationMs === "number" && data.durationMs > 2000 ? data.durationMs : 12000;
      var pauseMs = Math.min(2600, Math.max(1200, Math.round(totalTourMs * 0.18)));
      wtVisualTourDelay = window.setTimeout(function () {
        var scrollDuration = Math.max(4000, totalTourMs - pauseMs - 450);
        var startTs = null;
        function stepTour(ts) {
          if (!walkthroughActive) return;
          if (startTs === null) startTs = ts;
          var maxScroll = Math.max(
            0,
            Math.max(
              document.documentElement ? document.documentElement.scrollHeight : 0,
              document.body ? document.body.scrollHeight : 0
            ) - window.innerHeight
          );
          var progress = Math.min(1, (ts - startTs) / scrollDuration);
          var nextY = Math.round(maxScroll * progress);
          try {
            window.scrollTo({ top: nextY, behavior: "instant" });
          } catch (err) {
            window.scrollTo(0, nextY);
          }
          if (progress < 1) {
            wtVisualTourRaf = window.requestAnimationFrame(stepTour);
          } else {
            wtVisualTourRaf = null;
          }
        }
        wtVisualTourRaf = window.requestAnimationFrame(stepTour);
      }, pauseMs);
      return;
    } else if (data.type === "SC_WALKTHROUGH_FOCUS") {
      stopVisualTour();
      if (!walkthroughActive) enterWalkthroughLock();
      clearWalkthroughSubEffects();
      walkthroughCueEl = null;
      walkthroughLabel = data.title || "UX Highlight";
      var wtEl = null;
      if (data.selector) {
        try {
          wtEl = document.querySelector(data.selector);
        } catch (err) {}
      }
      walkthroughTargetEl = wtEl;
      if (wtEl) {
        var wtTag = wtEl.tagName.toLowerCase();
        var isHeader = wtTag === "header" || wtTag === "nav" || wtEl.getAttribute("data-elementor-type") === "header";
        var isFooter =
          wtTag === "footer" ||
          wtEl.getAttribute("data-elementor-type") === "footer" ||
          /footer/i.test(String(wtEl.className || "")) ||
          /footer/i.test(String(data.title || ""));
        if (isHeader) {
          smoothScrollToY(0, 850);
        } else if (isFooter) {
          var maxScrollF = Math.max(
            0,
            Math.max(
              document.documentElement ? document.documentElement.scrollHeight : 0,
              document.body ? document.body.scrollHeight : 0
            ) - window.innerHeight
          );
          smoothScrollToY(maxScrollF, 950);
        } else {
          var elRect = wtEl.getBoundingClientRect();
          var absTop = elRect.top + (window.scrollY || document.documentElement.scrollTop || 0);
          var trackedStickyRoots = [];
          var stickyCheckNodes = wtEl.querySelectorAll("div, section, article, li");
          for (var sn = 0; sn < stickyCheckNodes.length && sn < 80; sn++) {
            if (isStickyPositioned(stickyCheckNodes[sn])) {
              var alreadyRooted = false;
              for (var sr = 0; sr < trackedStickyRoots.length; sr++) {
                if (trackedStickyRoots[sr].contains(stickyCheckNodes[sn])) {
                  alreadyRooted = true;
                  break;
                }
              }
              if (!alreadyRooted) trackedStickyRoots.push(stickyCheckNodes[sn]);
            }
          }
          var stickyCount = trackedStickyRoots.length;
          if (absTop < 120) {
            smoothScrollToY(0, 850);
          } else if (stickyCount >= 3) {
            smoothScrollToY(Math.max(0, absTop - 28), 900);
          } else if (elRect.height > window.innerHeight * 1.02) {
            var panStartY = Math.max(0, absTop - 24);
            var panEndY = Math.max(panStartY, absTop + elRect.height - window.innerHeight + 24);
            var panDelayMs = stickyCount > 0 ? 600 : 950;
            var panDur = Math.min(5500, Math.max(2800, Math.round((panEndY - panStartY) * 3.5)));
            smoothScrollToY(panStartY, 900, function () {
              if (!walkthroughActive || walkthroughTargetEl !== wtEl) return;
              wtVisualTourDelay = window.setTimeout(function () {
                var panStartTs = null;
                function stepTallSectionPan(ts) {
                  if (!walkthroughActive || walkthroughTargetEl !== wtEl) return;
                  if (panStartTs === null) panStartTs = ts;
                  var p = Math.min(1, (ts - panStartTs) / panDur);
                  var yNow = Math.round(panStartY + (panEndY - panStartY) * p);
                  try {
                    window.scrollTo({ top: yNow, behavior: "instant" });
                  } catch (err) {
                    window.scrollTo(0, yNow);
                  }
                  updateWalkthroughSpotlight();
                  if (p < 1) {
                    wtVisualTourRaf = window.requestAnimationFrame(stepTallSectionPan);
                  } else {
                    wtVisualTourRaf = null;
                    updateWalkthroughSpotlight();
                    if (stickyCount === 0) {
                      wtVisualTourDelay = window.setTimeout(function () {
                        if (!walkthroughActive || walkthroughTargetEl !== wtEl) return;
                        smoothScrollToY(panStartY, 1000);
                      }, 700);
                    }
                  }
                }
                wtVisualTourRaf = window.requestAnimationFrame(stepTallSectionPan);
              }, panDelayMs);
            });
          } else {
            var usableH = Math.max(260, (window.innerHeight || 720) - 76);
            var topMargin = Math.max(20, Math.round((usableH - elRect.height) / 2));
            var targetScroll = Math.max(0, absTop - topMargin);
            smoothScrollToY(targetScroll, 900);
          }
        }
        if (data.cueSelector) {
          applyWalkthroughCue(data.cueSelector, data.cueLabel || walkthroughLabel, Boolean(data.openSubmenu), true);
        } else {
          updateWalkthroughSpotlight();
        }
        window.setTimeout(updateWalkthroughSpotlight, 250);
        window.setTimeout(updateWalkthroughSpotlight, 560);
        window.setTimeout(updateWalkthroughSpotlight, 950);
        window.setTimeout(updateWalkthroughSpotlight, 1350);
      } else {
        updateWalkthroughSpotlight();
      }
      return;
    }
    if (data.type === "SC_SET_MODE") {
      mode = data.mode === "browse" ? "browse" : "comment";
      if (mode === "browse") clearHover();
      document.documentElement.style.cursor = mode === "comment" ? "crosshair" : "";
    } else if (data.type === "SC_RENDER_PINS") {
      pins = Array.isArray(data.pins) ? data.pins : [];
      activePinId = data.activePinId || null;
      renderPins();
    } else if (data.type === "SC_SET_SHOW_PINS") {
      showPins = Boolean(data.showPins);
      renderPins();
    } else if (data.type === "SC_FOCUS_PIN") {
      activePinId = data.id || null;
      renderPins();
      var focusEl = null;
      if (data.selector) {
        try {
          focusEl = document.querySelector(data.selector);
        } catch (err) {}
      }
      if (focusEl) {
        if (!isElVisible(focusEl)) {
          var expanded = tryExpandAncestors(focusEl);
          if (expanded) {
            window.setTimeout(function () {
              if (isElVisible(focusEl)) {
                focusEl.scrollIntoView({ behavior: "smooth", block: "center" });
              } else {
                flashNearestVisibleParent(focusEl);
              }
              schedulePositionPins();
            }, 280);
          } else {
            if (!flashNearestVisibleParent(focusEl)) {
              window.scrollTo({
                top: typeof data.scrollY === "number" ? data.scrollY : Math.max(0, (data.y || 0) - 220),
                behavior: "smooth"
              });
            }
            schedulePositionPins();
          }
        } else {
          if (typeof data.scrollY === "number" && hasStickyAncestor(focusEl)) {
            window.scrollTo({ top: data.scrollY, behavior: "smooth" });
          } else {
            focusEl.scrollIntoView({ behavior: "smooth", block: "center" });
            window.setTimeout(function () {
              var fRect = focusEl.getBoundingClientRect();
              var ox = typeof data.offsetX === "number" ? data.offsetX : 0.5;
              var oy = typeof data.offsetY === "number" ? data.offsetY : 0.5;
              if (isPointOccluded(focusEl, fRect.left + fRect.width * ox, fRect.top + fRect.height * oy) && typeof data.scrollY === "number") {
                window.scrollTo({ top: data.scrollY, behavior: "smooth" });
              }
              schedulePositionPins();
            }, 350);
          }
          schedulePositionPins();
          window.setTimeout(schedulePositionPins, 400);
        }
      } else {
        window.scrollTo({
          top: typeof data.scrollY === "number" ? data.scrollY : Math.max(0, (data.y || 0) - 220),
          behavior: "smooth"
        });
        schedulePositionPins();
      }
    }
  });

  function attachLayoutObservers() {
    window.addEventListener("scroll", schedulePositionPins, { passive: true });
    window.addEventListener("resize", schedulePositionPins);
    document.addEventListener("transitionend", schedulePositionPins, true);
    if (document.body) {
      if (typeof ResizeObserver !== "undefined") {
        try {
          new ResizeObserver(schedulePositionPins).observe(document.body);
        } catch (err) {}
      }
      if (typeof MutationObserver !== "undefined") {
        try {
          new MutationObserver(schedulePositionPins).observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ["class", "style", "open", "aria-expanded", "hidden"]
          });
        } catch (err) {}
      }
    }
  }

  if (detectIntroVideoInDom()) detectedIntroVideoOnLoad = true;
  window.setTimeout(function () {
    if (detectIntroVideoInDom()) detectedIntroVideoOnLoad = true;
  }, 250);

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      if (detectIntroVideoInDom()) detectedIntroVideoOnLoad = true;
      ensurePinLayer();
      attachLayoutObservers();
      renderPins();
      window.parent.postMessage({ type: "SC_READY", urlPath: CURRENT_PATH }, "*");
    });
  } else {
    ensurePinLayer();
    attachLayoutObservers();
    renderPins();
    window.parent.postMessage({ type: "SC_READY", urlPath: CURRENT_PATH }, "*");
  }
})();
</script>
`;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const embedKey = searchParams.get("key")?.trim();
  const target = searchParams.get("target") === "live" ? "live" : "staging";
  const pathParam = normalizePath(searchParams.get("path"));

  if (!embedKey) {
    return new NextResponse("Missing review key.", { status: 400 });
  }

  const supabase = createAdminClient();
  const { data: project, error } = await supabase
    .from("projects")
    .select("id, name, staging_base_url, live_site_url")
    .eq("embed_public_key", embedKey)
    .maybeSingle();

  if (error || !project) {
    return new NextResponse("Project not found.", { status: 404 });
  }

  const stagingOrigin = normalizeCandidateUrl(project.staging_base_url);
  const liveOrigin = normalizeCandidateUrl(project.live_site_url);
  const targetOrigin =
    target === "live" ? (liveOrigin ?? stagingOrigin) : (stagingOrigin ?? liveOrigin);

  if (!targetOrigin) {
    return new NextResponse(
      `<html><body style="font-family:system-ui;background:#111310;color:#e8eae0;display:flex;align-items:center;justify-content:center;height:100vh;margin:0"><div style="text-align:center;max-width:420px;padding:24px"><h2>No website URL configured yet</h2><p style="opacity:.65;font-size:14px">Add a Staging Base URL or Live Site URL in Project Details to start visual reviewing.</p></div></body></html>`,
      { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } },
    );
  }

  const targetUrl = `${targetOrigin}${pathParam}`;

  try {
    const upstream = await fetch(targetUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
      redirect: "follow",
      cache: "no-store",
      signal: AbortSignal.timeout(18000),
    });

    const contentType = upstream.headers.get("content-type") || "text/html; charset=utf-8";
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml+xml")) {
      const buf = await upstream.arrayBuffer();
      return new NextResponse(buf, {
        status: upstream.status,
        headers: { "Content-Type": contentType },
      });
    }

    let html = await upstream.text();
    // Strip meta CSP tags that could block the review bridge
    html = html.replace(/<meta[^>]+http-equiv=["']?Content-Security-Policy["']?[^>]*>/gi, "");

    // Inject <base> so CSS/images/scripts resolve against the real website origin
    const baseTag = `<base href="${targetOrigin}/" />`;
    if (/<head[^>]*>/i.test(html)) {
      html = html.replace(/<head([^>]*)>/i, `<head$1>\n${baseTag}`);
    } else {
      html = `${baseTag}\n${html}`;
    }

    const bridge = buildBridgeScript(targetOrigin, pathParam);
    if (/<\/body>/i.test(html)) {
      html = html.replace(/<\/body>/i, `${bridge}\n</body>`);
    } else {
      html = `${html}\n${bridge}`;
    }

    return new NextResponse(html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load website.";
    return new NextResponse(
      `<html><body style="font-family:system-ui;background:#111310;color:#e8eae0;display:flex;align-items:center;justify-content:center;height:100vh;margin:0"><div style="text-align:center;max-width:480px;padding:24px"><h2>Unable to load website</h2><p style="opacity:.7;font-size:14px">${message}</p><p style="opacity:.45;font-size:12px">${targetUrl}</p></div></body></html>`,
      { status: 502, headers: { "Content-Type": "text/html; charset=utf-8" } },
    );
  }
}
