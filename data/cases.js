import { content } from "./portfolio.js";
import { i18n } from "./i18n.js";

// Case studies for the selected work: "Read the case study" on a card opens a dialog
// with the project's context, my role, the stack and what I did (data in
// portfolio.js / portfolio.id.js, `case`). It is a real <dialog>: focus moves into it,
// Esc or a click outside closes it, and focus goes back to the button. The page's
// smooth scroll pauses while it is open. Each case has its own link (#case-oils...),
// so a case study can be shared directly; it opens once the room has built.
//
// Inside, a case reads like a small app: tabs for the overview, the work and the stack,
// previous / next project (buttons, and the arrow keys), a reading-progress line, the
// screenshot enlarges on a click, and the parts come in one after another.
//
// On a landscape screen from tablet size up, the case opens on the room's monitor: the
// camera turns to face the left monitor (Experience/World/ScreenFocus.js), the page
// panels step aside, and the dialog is laid over the screen like the page it shows,
// with a browser bar on top. Clicking the monitor itself opens the list of work there.
// A site that allows being framed (`embed` in the data) can then be tried live, inside
// the monitor. Closing turns the camera back. Phones get the plain dialog.

const esc = (s = "") =>
    String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ext = (href, label) =>
    `<a class="text-link" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
const icon = (d, size = 16) =>
    `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ICON = {
    prev: "M15 5l-7 7 7 7",
    next: "M9 5l7 7-7 7",
    close: "m6 6 12 12M18 6 6 18",
    out: "M14 5h5v5M19 5l-8 8M18 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h4",
    play: "M8 5v14l11-7z",
};

export function setupCases({ lenis, screen = () => null }) {
    const dialog = document.createElement("dialog");
    dialog.className = "case-dialog";
    dialog.setAttribute("aria-labelledby", "case-title");
    document.body.appendChild(dialog);
    const LIST = "\u0000list";
    let current = null; // a case id, or LIST
    let view = "case"; // "case" or "live" (the site itself, in the monitor)
    let tab = "overview";
    let opener = null;
    let focus = null; // the monitor, while the dialog is on it
    let fromList = false; // the case was picked from the monitor's work list
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const T = (key, vars) => i18n.t(key, vars);
    const works = () => content(i18n.lang).selectedWork.filter((w) => w.case);
    const work = (id) => content(i18n.lang).selectedWork.find((x) => x.id === id);

    // Lay the dialog over the monitor's screen (CSS pixels from the camera).
    const place = () => {
        if (!focus) return;
        const r = focus.rect();
        Object.assign(dialog.style, {
            left: `${r.left}px`,
            top: `${r.top}px`,
            width: `${r.width}px`,
            height: `${r.height}px`,
        });
    };

    // ---- markup ----
    // Browser bar on top of the screen: dots, back to the list, previous / next, the
    // page's address, and a line under it showing how far the page is read.
    const bar = ({ url, back = null, nav = false }) => `
        <div class="case-bar">
            <span class="case-dots" aria-hidden="true"><i></i><i></i><i></i></span>
            ${nav ? `<span class="case-nav">
                <button class="case-step" type="button" data-case-step="-1" aria-label="${esc(T("case.prev"))}">${icon(ICON.prev)}</button>
                <button class="case-step" type="button" data-case-step="1" aria-label="${esc(T("case.next"))}">${icon(ICON.next)}</button>
            </span>` : ""}
            ${back ? `<button class="case-back" type="button" ${back.attr}>${icon(ICON.prev, 14)}${esc(back.label)}</button>` : ""}
            <span class="case-url" aria-hidden="true">${esc(url)}</span>
            <span class="case-progress" aria-hidden="true"><i></i></span>
        </div>`;
    const closeButton = () => `
        <button class="case-close" type="button" aria-label="${esc(T("case.close"))}">${icon(ICON.close, 20)}</button>`;
    // Children of the part that come in one after another (--i orders them).
    const stagger = (html) => html.map((h, i) => h.replace(/^(\s*<\w+)/, `$1 style="--i:${i}"`)).join("");

    const renderList = () => {
        dialog.innerHTML = `
            ${bar({ url: `${location.host}/#work-selected` })}
            <div class="case-inner" data-lenis-prevent>
                ${closeButton()}
                <div class="case-body case-enter">
                    <h2 class="case-title" id="case-title">${esc(T("screen.title"))}</h2>
                    <p class="section-lead">${esc(T("case.pickLead"))}</p>
                    <ul class="case-picks">
                        ${stagger(works().map((w) => `
                        <li><button class="case-pick" type="button" data-case="${esc(w.id)}">
                            <img src="${esc(w.image)}" alt="" width="320" height="200" loading="lazy">
                            <span class="case-pick-text">
                                <span class="card-kicker">${esc(w.client)}</span>
                                <span class="case-pick-name">${esc(w.name)}</span>
                                <span class="case-pick-summary">${esc(w.summary)}</span>
                            </span>
                        </button></li>`))}
                    </ul>
                </div>
            </div>`;
    };

    // The parts of a case, as tabs: only those it has.
    const tabsOf = (c) => [
        { id: "overview", label: T("case.overview"), has: !!(c.context || c.role || c.when) },
        { id: "work", label: T(c.built ? "case.built" : "case.features"), has: !!(c.built || c.features) },
        { id: "stack", label: T("case.stack"), has: !!(c.stack && c.stack.length) },
    ].filter((t) => t.has);

    const panel = (w, id) => {
        const c = w.case || {};
        if (id === "overview") {
            const facts = [
                c.role && `<div><dt>${esc(T("case.role"))}</dt><dd>${esc(c.role)}</dd></div>`,
                c.when && `<div><dt>${esc(T("case.when"))}</dt><dd>${esc(c.when)}</dd></div>`,
            ].filter(Boolean);
            return stagger([
                c.context ? `<p class="section-text">${esc(c.context)}</p>` : "",
                facts.length ? `<dl class="facts case-facts">${facts.join("")}</dl>` : "",
            ].filter(Boolean));
        }
        if (id === "work") {
            const list = c.built || c.features || [];
            return `<ol class="case-steps">${stagger(list.map((x, i) => `<li><span class="case-step-num" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span><span>${esc(x)}</span></li>`))}</ol>`;
        }
        return `<ul class="chips case-chips">${stagger(c.stack.map((s) => `<li>${esc(s)}</li>`))}</ul>`;
    };

    const renderCase = () => {
        const w = work(current);
        if (!w) return;
        const all = works();
        const index = all.findIndex((x) => x.id === w.id);
        const tabs = tabsOf(w.case || {});
        if (!tabs.some((t) => t.id === tab)) tab = tabs.length ? tabs[0].id : "overview";
        const canPreview = !!(focus && w.live && w.embed);
        dialog.innerHTML = `
            ${bar({
                url: `${location.host}/#case-${w.id}`,
                back: fromList ? { attr: "data-case-list", label: T("case.back") } : null,
                nav: all.length > 1,
            })}
            <div class="case-inner" data-lenis-prevent>
                ${closeButton()}
                <div class="case-enter">
                    <button class="case-shot" type="button" aria-label="${esc(T("case.zoom"))}">
                        <img class="case-image" src="${esc(w.image)}" alt="${esc(w.alt)}" width="1600" height="1000">
                    </button>
                    <div class="case-body">
                        <p class="card-kicker"><span class="case-count">${esc(T("case.count", { n: index + 1, total: all.length }))}</span> · ${esc(w.client)}</p>
                        <h2 class="case-title" id="case-title">${esc(w.name)}</h2>
                        <p class="section-lead">${esc(w.summary)}</p>
                        ${canPreview ? `<p class="case-try"><button class="case-preview" type="button" data-case-live>${icon(ICON.play, 14)}${esc(T("case.preview"))}</button></p>` : ""}
                        ${tabs.length > 1 ? `<div class="case-tabs" role="tablist" aria-label="${esc(w.name)}">
                            ${tabs.map((t) => `<button class="case-tab" type="button" role="tab" id="case-tab-${t.id}" aria-controls="case-panel" aria-selected="${t.id === tab}" tabindex="${t.id === tab ? 0 : -1}" data-case-tab="${t.id}">${esc(t.label)}</button>`).join("")}
                        </div>` : ""}
                        <div class="case-panel" id="case-panel" ${tabs.length > 1 ? `role="tabpanel" aria-labelledby="case-tab-${tab}"` : ""}>${panel(w, tab)}</div>
                        <p class="card-links">
                            ${w.live ? ext(w.live, T("work.visit")) : ""}
                            ${w.source ? ext(w.source, T("link.Source")) : ""}
                            ${w.note ? `<span class="card-note">${esc(w.note)}</span>` : ""}
                        </p>
                        ${all.length > 1 ? `<nav class="case-more" aria-label="${esc(T("screen.title"))}">
                            <button class="case-more-link" type="button" data-case-step="-1"><span>${icon(ICON.prev, 14)}${esc(T("case.prev"))}</span><strong>${esc(all[(index - 1 + all.length) % all.length].name)}</strong></button>
                            <button class="case-more-link is-next" type="button" data-case-step="1"><span>${esc(T("case.next"))}${icon(ICON.next, 14)}</span><strong>${esc(all[(index + 1) % all.length].name)}</strong></button>
                        </nav>` : ""}
                    </div>
                </div>
                <div class="case-zoom" hidden>
                    <img src="${esc(w.image)}" alt="${esc(w.alt)}">
                    <button class="case-close case-zoom-close" type="button" aria-label="${esc(T("case.zoomClose"))}">${icon(ICON.close, 20)}</button>
                </div>
            </div>`;
    };

    // The live site itself, in the monitor (only for sites that allow a frame).
    const renderLive = () => {
        const w = work(current);
        if (!w) return;
        dialog.innerHTML = `
            ${bar({ url: w.live.replace(/^https?:\/\//, "").replace(/\/$/, ""), back: { attr: "data-case-back", label: T("case.previewBack") } })}
            <div class="case-live">
                <h2 class="visually-hidden" id="case-title">${esc(w.name)}</h2>
                <p class="case-live-loading" role="status">${esc(T("case.previewLoading"))}…</p>
                <div class="case-live-view">
                    <iframe src="${esc(w.live)}" title="${esc(w.name)}" loading="eager" referrerpolicy="no-referrer"
                        sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"></iframe>
                </div>
                <p class="case-live-note">${esc(T("case.previewNote"))} ${ext(w.live, T("case.newTab"))}</p>
            </div>`;
        const frame = dialog.querySelector("iframe");
        frame.addEventListener("load", () => dialog.querySelector(".case-live").classList.add("is-loaded"), { once: true });
        fitLive();
    };

    // The site is laid out at a desktop width and scaled down to the screen, so the
    // monitor shows its desktop layout rather than the tablet one.
    const LIVE_WIDTH = 1280;
    const fitLive = () => {
        const frame = dialog.querySelector(".case-live iframe");
        if (!frame) return;
        const box = frame.parentElement; // .case-live-view
        const w = box.clientWidth;
        const h = box.clientHeight;
        if (!w || !h) return;
        const k = Math.min(1, w / LIVE_WIDTH);
        Object.assign(frame.style, { width: `${w / k}px`, height: `${h / k}px`, scale: `${k}` });
    };

    const render = () => {
        dialog.classList.toggle("is-live", current !== LIST && view === "live");
        if (current === LIST) renderList();
        else if (view === "live") renderLive();
        else renderCase();
        progress();
    };

    // ---- behaviour ----
    const inner = () => dialog.querySelector(".case-inner");
    const progress = () => {
        const line = dialog.querySelector(".case-progress i");
        const box = inner();
        if (!line) return;
        const max = box ? box.scrollHeight - box.clientHeight : 0;
        line.style.scale = `${max > 4 ? Math.min(1, box.scrollTop / max) : view === "live" ? 1 : 0} 1`;
    };
    // Scrolling inside the dialog (scroll does not bubble; capture it on the dialog).
    dialog.addEventListener("scroll", progress, true);

    const setTab = (id, focusTab = false) => {
        if (id === tab) return;
        tab = id;
        const w = work(current);
        const p = dialog.querySelector(".case-panel");
        if (!w || !p) return;
        dialog.querySelectorAll(".case-tab").forEach((b) => {
            const on = b.dataset.caseTab === id;
            b.setAttribute("aria-selected", on);
            b.tabIndex = on ? 0 : -1;
            if (on && focusTab) b.focus();
        });
        p.setAttribute("aria-labelledby", `case-tab-${id}`);
        p.innerHTML = panel(w, id);
        p.classList.remove("case-enter");
        void p.offsetWidth; // restart the entrance
        p.classList.add("case-enter");
        progress();
    };

    const zoom = (on) => {
        const z = dialog.querySelector(".case-zoom");
        if (!z) return;
        z.hidden = !on;
        if (on) z.querySelector(".case-zoom-close").focus({ preventScroll: true });
        else dialog.querySelector(".case-shot").focus({ preventScroll: true });
    };

    // Move to the previous / next case, keeping the dialog (and the camera) where it is.
    const step = (d) => {
        const all = works();
        if (current === LIST || all.length < 2) return;
        const i = all.findIndex((x) => x.id === current);
        const next = all[(i + d + all.length) % all.length];
        const dir = d > 0 ? "from-right" : "from-left";
        view = "case";
        open(next.id, null);
        const body = dialog.querySelector(".case-enter");
        if (body && !reduceMotion) body.classList.add(dir);
        // Keep the keyboard where it was: on the same arrow.
        const again = dialog.querySelector(`[data-case-step="${d}"]`);
        if (again) again.focus({ preventScroll: true });
    };

    // id: a case, or LIST for the work list (only on the monitor).
    const open = (id, from, onMonitorOnly = false) => {
        if (id !== LIST && !work(id)) return false;
        const wasOpen = dialog.open;
        const f = !wasOpen && screen();
        const onScreen = !!(f && f.available());
        if (onMonitorOnly && !onScreen && !wasOpen) return false;
        fromList = id === LIST || (wasOpen && (current === LIST || fromList));
        if (id !== current) tab = "overview";
        current = id;
        view = "case";
        if (!wasOpen) opener = from || document.activeElement;
        if (!wasOpen && onScreen) focus = f;
        render();
        if (!wasOpen) {
            if (focus) {
                dialog.classList.add("on-screen", "arriving");
                document.body.classList.add("case-focus");
                focus.enter(() => {
                    if (!focus) return;
                    place();
                    dialog.classList.remove("arriving");
                });
            }
            dialog.showModal();
        }
        const box = inner();
        if (box) box.scrollTop = 0;
        const first = dialog.querySelector(id === LIST ? ".case-pick" : fromList ? ".case-back" : ".case-close");
        (first || dialog.querySelector(".case-close")).focus({ preventScroll: true });
        const l = lenis();
        if (l) l.stop();
        history.replaceState(null, "", id === LIST ? location.pathname + location.search : `#case-${id}`);
        return true;
    };

    const close = () => {
        if (dialog.open) dialog.close();
    };

    dialog.addEventListener("close", () => {
        current = null;
        view = "case";
        fromList = false;
        dialog.classList.remove("is-live");
        if (focus) {
            focus.leave();
            focus = null;
            dialog.classList.remove("on-screen", "arriving");
            dialog.removeAttribute("style");
            document.body.classList.remove("case-focus");
        }
        dialog.innerHTML = ""; // stops a live preview
        const l = lenis();
        if (l) l.start();
        if (location.hash.startsWith("#case-")) history.replaceState(null, "", location.pathname + location.search);
        if (opener && opener.focus) opener.focus({ preventScroll: true });
        opener = null;
    });
    // Esc closes the enlarged screenshot or the live preview first, then the dialog.
    dialog.addEventListener("cancel", (e) => {
        const z = dialog.querySelector(".case-zoom");
        if (z && !z.hidden) {
            e.preventDefault();
            zoom(false);
        } else if (view === "live") {
            e.preventDefault();
            view = "case";
            render();
            const b = dialog.querySelector(".case-preview");
            if (b) b.focus({ preventScroll: true });
        }
    });

    dialog.addEventListener("click", (e) => {
        // A click on the backdrop (the dialog element itself, outside its content).
        if (e.target === dialog) return close();
        const t = e.target.closest ? e.target : null;
        if (!t) return;
        if (t.closest(".case-zoom-close") || t.closest(".case-zoom") === e.target) return zoom(false);
        if (t.closest(".case-close")) return close();
        if (t.closest(".case-shot")) return zoom(true);
        const tabBtn = t.closest("[data-case-tab]");
        if (tabBtn) return setTab(tabBtn.dataset.caseTab);
        const stepBtn = t.closest("[data-case-step]");
        if (stepBtn) return step(Number(stepBtn.dataset.caseStep));
        if (t.closest("[data-case-live]")) {
            view = "live";
            render();
            dialog.querySelector(".case-back").focus({ preventScroll: true });
            return;
        }
        if (t.closest("[data-case-back]")) {
            view = "case";
            render();
            return;
        }
    });

    dialog.addEventListener("keydown", (e) => {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        // Arrow keys on the tabs move between them (the usual tablist keys).
        const tabBtn = e.target.closest && e.target.closest(".case-tab");
        if (tabBtn && (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "Home" || e.key === "End")) {
            const ids = [...dialog.querySelectorAll(".case-tab")].map((b) => b.dataset.caseTab);
            const i = ids.indexOf(tab);
            const j = e.key === "Home" ? 0 : e.key === "End" ? ids.length - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + ids.length) % ids.length;
            e.preventDefault();
            setTab(ids[j], true);
            return;
        }
        // Elsewhere in a case, left / right turn to the previous / next project.
        if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && current !== LIST && view === "case") {
            const z = dialog.querySelector(".case-zoom");
            if (z && !z.hidden) return;
            e.preventDefault();
            step(e.key === "ArrowRight" ? 1 : -1);
        }
    });

    document.addEventListener("click", (e) => {
        if (!e.target.closest) return;
        if (e.target.closest("[data-case-list]")) {
            e.preventDefault();
            open(LIST);
            return;
        }
        const btn = e.target.closest("[data-case]");
        if (!btn) return;
        e.preventDefault();
        open(btn.dataset.case, btn);
    });

    // The room's monitor was clicked (Experience/World/Interact.js): show the work list on
    // it. Cancelling the event tells the room it was handled; where the monitor can't be
    // read (phones, portrait), it isn't, and the room scrolls to the work section instead.
    window.addEventListener("room:work-on-screen", (e) => {
        if (open(LIST, document.activeElement, true)) e.preventDefault();
    });

    i18n.on("change", () => { if (current) render(); });
    // The camera re-frames the screen on resize (Controls.applyPose): follow it.
    window.addEventListener("resize", () => requestAnimationFrame(() => { place(); fitLive(); }));

    return {
        // A shared link (#case-...): open it.
        openFromHash() {
            const m = location.hash.match(/^#case-([\w-]+)$/);
            if (m) open(m[1]);
        },
    };
}
