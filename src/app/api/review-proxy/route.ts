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
    ".sc-parent-flash { outline: 3px solid #a3b840 !important; outline-offset: 4px !important; animation: sc-parent-flash-kf 0.9s ease-in-out 2 !important; }"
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
      if (!n || n.id === "sc-pin-layer" || (n.closest && n.closest("#sc-pin-layer"))) continue;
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
    if (mode !== "comment") {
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

  window.addEventListener("message", function (event) {
    var data = event.data;
    if (!data || typeof data !== "object") return;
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

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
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
