(() => {
  "use strict";

  const GLOBAL_KEY = "__codexUsageToolbarV2";
  const ROOT_SELECTOR = '[data-codex-usage-toolbar="v2"]';
  if (window[GLOBAL_KEY]) return;

  let root = null;
  let toolbar = null;
  let toolbarAnchor = null;
  let resizeObserver = null;
  let mutationObserver = null;
  let mutationTarget = null;
  let remountQueued = false;
  let generation = 0;
  let destroyed = false;
  let fullText = "";
  let compactText = "";
  let mode = null;
  let api = null;
  let panel = null;
  let panelResize;
  let updatePanel;
  let report;
  const historySessions = new Map();
  let archive = false;
  let compressed = false;
  let pendingContext;
  let limits;
  let speed = "—";
  let display;
  function threadId() {
    const composers = [...document.querySelectorAll("[data-above-composer-conversation-id]")]
      .filter(element => element.getClientRects().length);
    if (composers.length === 1) return composers[0].getAttribute("data-above-composer-conversation-id");
    const active = document.querySelector('[aria-current="page"][data-app-action-sidebar-thread-id]');
    return active?.getAttribute("data-app-action-sidebar-thread-id")?.replace(/^local:/, "");
  }

  function positionPanel() {
    if (!panel?.matches(":popover-open")) return;
    const anchor = root.getBoundingClientRect();
    const top = anchor.bottom + 5;
    panel.style.left = Math.max(0, Math.min(anchor.left, innerWidth - panel.offsetWidth - 5)) + "px";
    panel.style.top = top + "px";
    panel.style.setProperty("--available-height", (innerHeight - top - 8) + "px");
  }

  function togglePanel() {
    if (panel?.matches(":popover-open")) return panel.hidePopover();
    if (!panel) {
      panel = document.createElement("div");
      panel.popover = "auto";
      panel.style.cssText = "position:fixed;inset:auto;margin:0;border:0;padding:0;background:transparent;border-radius:21px;box-shadow:0 12px 40px #0002,0 2px 8px #0001";
      document.body.append(panel);
      panelResize = new ResizeObserver(positionPanel);
      panelResize.observe(panel);
      window.addEventListener("resize", positionPanel);
      updatePanel = monitorPanel(panel, false, (includeArchive, includeCompressed) => {
        archive ||= includeArchive;
        compressed ||= includeCompressed;
      }, id =>
        new Promise(resolve => {
          pendingContext?.resolve(null);
          pendingContext = { id, resolve };
        }));
    }
    updatePanel({ ...(report || { sessions: [] }), active: threadId() }, limits);
    panel.showPopover();
    positionPanel();
  }

  function isVisible(element) {
    const style = window.getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return style.display !== "none" && style.visibility !== "hidden" && rect.width > 0 && rect.height > 0;
  }

  function isHorizontalContainer(element) {
    if (!isVisible(element)) return false;
    const style = window.getComputedStyle(element);
    const horizontalLayout = style.display.includes("grid")
      || (style.display.includes("flex") && style.flexDirection !== "column" && style.flexDirection !== "column-reverse");
    return horizontalLayout;
  }

  function findMountPoint() {
    const candidates = [];
    for (const menuBar of document.querySelectorAll("[role='menubar']")) {
      if (!isVisible(menuBar)) continue;
      const menuRect = menuBar.getBoundingClientRect();
      const visibleItems = [...menuBar.querySelectorAll("[role='menuitem']")].filter(isVisible);
      const viewportHeight = Number.isFinite(window.innerHeight) ? window.innerHeight : Number.POSITIVE_INFINITY;
      if (menuRect.bottom < 0 || menuRect.top > viewportHeight || visibleItems.length === 0) continue;

      let container = menuBar.parentElement;
      let horizontalContainer = null;
      while (container && container !== document.body && container !== document.documentElement) {
        if (isHorizontalContainer(container)) {
          horizontalContainer = container;
          break;
        }
        container = container.parentElement;
      }
      if (horizontalContainer) {
        candidates.push({ container: horizontalContainer, anchor: menuBar, priority: 0 });
      } else {
        candidates.push({ container: menuBar, anchor: visibleItems.at(-1), priority: 1 });
      }
    }
    return candidates.sort((left, right) => {
      const leftRect = left.container.getBoundingClientRect();
      const rightRect = right.container.getBoundingClientRect();
      return left.priority - right.priority
        || leftRect.top - rightRect.top
        || rightRect.width - leftRect.width
        || leftRect.left - rightRect.left;
    })[0] ?? null;
  }

  function removeRoot() {
    if (panel) {
      panelResize.disconnect();
      window.removeEventListener("resize", positionPanel);
      panel.remove();
    }
    panel = null;
    report = null;
    historySessions.clear();
    pendingContext?.resolve(null);
    pendingContext = null;
    speed = "—";
    root?.remove();
    root = null;
    toolbar = null;
    toolbarAnchor = null;
    mode = null;
    document.querySelectorAll(ROOT_SELECTOR).forEach((element) => element.remove());
  }

  function outerWidth(element) {
    const style = window.getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return rect.width + Number.parseFloat(style.marginLeft || "0") + Number.parseFloat(style.marginRight || "0");
  }

  function availableToolbarWidth(container) {
    const style = window.getComputedStyle(container);
    const contentWidth = container.getBoundingClientRect().width
      - Number.parseFloat(style.borderLeftWidth || "0")
      - Number.parseFloat(style.borderRightWidth || "0")
      - Number.parseFloat(style.paddingLeft || "0")
      - Number.parseFloat(style.paddingRight || "0");
    const otherChildren = [...container.children].filter((child) => child !== root);
    const columnGap = Number.parseFloat(style.columnGap || "0") || 0;
    const occupied = otherChildren.reduce((width, child) => width + outerWidth(child), 0)
      + (otherChildren.length * columnGap);
    return Math.max(0, contentWidth - occupied);
  }

  function syncMenuTypography() {
    if (!root || !toolbarAnchor) return;
    const reference = toolbarAnchor.matches?.("[role='menuitem']")
      ? toolbarAnchor
      : toolbarAnchor.querySelector?.("[role='menuitem']");
    if (!reference) return;
    try {
      const style = window.getComputedStyle(reference);
      if (style.font) root.style.font = style.font;
      else if (style.fontSize) root.style.fontSize = style.fontSize;
      if (style.color) root.style.color = style.color;
    } catch {
      // 菜单样式读取失败时保留继承样式，不影响用量展示。
    }
  }

  function measureFullWidth(measure) {
    const originalStyle = root.style.cssText;
    try {
      root.style.cssText += "; position: fixed !important; visibility: hidden !important; display: block !important; flex: none !important; width: max-content !important;";
      return measure.getBoundingClientRect().width;
    } finally {
      root.style.cssText = originalStyle;
    }
  }

  function chooseMode() {
    if (!root || !toolbar || !root.isConnected) return;
    syncMenuTypography();
    const measure = root.querySelector("[data-codex-usage-measure]");
    const full = root.querySelector("[data-codex-usage-full]");
    const compact = root.querySelector("[data-codex-usage-compact]");
    if (!measure || !full || !compact) return;
    const available = availableToolbarWidth(toolbar);
    const nextMode = available >= measureFullWidth(measure) ? "full" : "compact";
    full.hidden = nextMode !== "full";
    compact.hidden = nextMode !== "compact";
    mode = nextMode;
  }

  function bindResizeObserver() {
    if (!resizeObserver || !toolbar) return;
    resizeObserver.disconnect();
    resizeObserver.observe(toolbar);
    [...toolbar.children].filter((child) => child !== root).forEach((child) => resizeObserver.observe(child));
  }

  function mount() {
    ensureMutationObserver();
    const mountPoint = findMountPoint();
    if (!mountPoint) {
      removeRoot();
      return false;
    }
    toolbar = mountPoint.container;
    toolbarAnchor = mountPoint.anchor;
    if (!root || root.parentElement !== toolbar || root.previousElementSibling !== toolbarAnchor) {
      root?.remove();
      document.querySelectorAll(ROOT_SELECTOR).forEach((element) => element.remove());
      root = document.createElement("div");
      root.setAttribute("data-codex-usage-toolbar", "v2");
      root.setAttribute("aria-live", "polite");
      root.style.cssText = "display: inline-flex; align-items: center; pointer-events: auto; cursor: pointer; user-select: none; white-space: nowrap; flex: 0 1 auto; min-width: 0; font: inherit; color: inherit; -webkit-app-region: no-drag;";
      root.setAttribute("role", "button");
      root.tabIndex = 0;
      root.title = "最近已完成的助手消息速度 · 点击查看监控";
      root.onclick = togglePanel;
      root.onkeydown = event => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          togglePanel();
        }
      };
      const full = document.createElement("span");
      full.setAttribute("data-codex-usage-full", "");
      full.style.cssText = "font: inherit; color: inherit;";
      const compact = document.createElement("span");
      compact.setAttribute("data-codex-usage-compact", "");
      compact.style.cssText = "font: inherit; color: inherit;";
      const measure = document.createElement("span");
      measure.setAttribute("data-codex-usage-measure", "");
      measure.style.cssText = "position: fixed; visibility: hidden; white-space: nowrap; width: max-content; font: inherit; color: inherit;";
      root.append(full, compact, measure);
      toolbar.insertBefore(root, toolbarAnchor.nextSibling);
    }
    const full = root.querySelector("[data-codex-usage-full]");
    const compact = root.querySelector("[data-codex-usage-compact]");
    const measure = root.querySelector("[data-codex-usage-measure]");
    full.textContent = fullText;
    compact.textContent = compactText;
    measure.textContent = fullText;
    bindResizeObserver();
    chooseMode();
    return true;
  }

  function scheduleRemount() {
    if (remountQueued || destroyed || !fullText || !compactText) return;
    const expectedFullText = fullText;
    const expectedCompactText = compactText;
    const expectedGeneration = generation;
    remountQueued = true;
    queueMicrotask(() => {
      remountQueued = false;
      if (
        destroyed
        || window[GLOBAL_KEY] !== api
        || generation !== expectedGeneration
        || fullText !== expectedFullText
        || compactText !== expectedCompactText
      ) return;
      if (!root?.isConnected || root.parentElement !== toolbar || root.previousElementSibling !== toolbarAnchor) mount();
      else {
        bindResizeObserver();
        chooseMode();
      }
    });
  }

  function ensureMutationObserver() {
    if (!mutationObserver) mutationObserver = new MutationObserver(() => scheduleRemount());
    const target = document.body ?? document.documentElement;
    if (!target || mutationTarget === target) return Boolean(mutationTarget);
    mutationObserver.disconnect();
    try {
      mutationObserver.observe(target, { childList: true, subtree: true });
      mutationTarget = target;
      return true;
    } catch {
      mutationTarget = null;
      return false;
    }
  }

  function startObservers() {
    if (!resizeObserver) resizeObserver = new ResizeObserver(() => chooseMode());
    ensureMutationObserver();
  }

  function status() {
    return { mounted: Boolean(root?.isConnected), mode: root?.isConnected ? mode : null };
  }

  api = {
    view() {
      return { id: threadId(), speed, opened: Boolean(panel?.matches(":popover-open")),
        version: report?.version || 0, archive, compressed, contextId: pendingContext?.id };
    },
    metrics(payload) {
      const next = payload.id === threadId() && payload.sample ? Math.round(payload.sample.speed) : "—";
      if (next !== speed && display) {
        speed = next;
        api.update(display);
      }
      if (payload.report && panel?.matches(":popover-open")) {
        const delta = payload.report;
        if (delta.version != null) {
          for (const id of delta.removed) historySessions.delete(id);
          for (const entry of delta.sessions) historySessions.set(entry.id, entry);
        }
        report = { ...delta, active: threadId(),
          sessions: delta.version == null ? delta.sessions : [...historySessions.values()] };
        if (pendingContext && pendingContext.id === payload.contextId) {
          pendingContext.resolve(payload.context);
          pendingContext = null;
        }
        updatePanel(report, limits);
      }
    },
    update(value) {
      display = value;
      limits = value.limits;
      if (destroyed) return { mounted: false, mode: null };
      generation += 1;
      fullText = typeof display?.fullText === "string" ? display.fullText : "";
      compactText = typeof display?.compactText === "string" ? display.compactText : "";
      if (fullText && compactText) {
        const prefix = "│　⚡ " + speed + " t/s　";
        fullText = prefix + fullText;
        compactText = prefix + compactText;
      }
      startObservers();
      if (!fullText || !compactText || !mount()) return status();
      return status();
    },
    clear() {
      display = null;
      generation += 1;
      fullText = "";
      compactText = "";
      removeRoot();
    },
    destroy() {
      generation += 1;
      destroyed = true;
      fullText = "";
      compactText = "";
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
      mutationTarget = null;
      removeRoot();
      delete window[GLOBAL_KEY];
    },
    status,
  };
  window[GLOBAL_KEY] = api;
  startObservers();
})();
