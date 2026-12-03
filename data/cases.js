import { content } from "./portfolio.js";
import { i18n } from "./i18n.js";

// Case studies for the selected work: "Read the case study" on a card opens a dialog
// with the project's context, my role, the stack and what I did (data in
// portfolio.js / portfolio.id.js, `case`). It is a real <dialog>: focus moves into it,
// Esc or a click outside closes it, and focus goes back to the button. The page's
// smooth scroll pauses while it is open. Each case has its own link (#case-oils...),
// so a case study can be shared directly; it opens once the room has built.
//
// On a landscape screen from tablet size up, the case opens on the room's monitor: the
// camera turns to face the left monitor (Experience/World/ScreenFocus.js), the page
// panels step aside, and the dialog is laid over the screen like the page it shows,
// with a browser bar on top. Closing turns the camera back. Phones get the plain dialog.

const esc = (s = "") =>
    String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ext = (href, label) =>
    `<a class="text-link" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;

export function setupCases({ lenis, screen = () => null }) {
    const dialog = document.createElement("dialog");
    dialog.className = "case-dialog";
    dialog.setAttribute("aria-labelledby", "case-title");
    document.body.appendChild(dialog);
    let current = null;
    let opener = null;
    let focus = null; // the monitor, while the case is on it
    let fromList = false; // the case was picked from the monitor's work list
    const LIST = "\u0000list";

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

    // Browser bar on top of the screen: dots, the page's address, and (in a case opened
    // from the monitor's list) a way back to the list.
    const bar = (url, back) => {
        const T = i18n.table(i18n.lang);
        return `
            <div class="case-bar">
                <span class="case-dots" aria-hidden="true"><i></i><i></i><i></i></span>
                ${back ? `<button class="case-back" type="button" data-case-list>
                    <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
                    ${esc(T("case.back"))}</button>` : ""}
                <span class="case-url" aria-hidden="true">${esc(location.host)}/${esc(url)}</span>
            </div>`;
    };
    const closeButton = (T) => `
                <button class="case-close" type="button" aria-label="${esc(T("case.close"))}">
                    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
                </button>`;

    // The work list, as the monitor's page: every selected project with a case study.
    const renderList = () => {
        const T = i18n.table(i18n.lang);
        const works = content(i18n.lang).selectedWork.filter((w) => w.case);
        dialog.innerHTML = `
            ${bar("#work-selected", false)}
            <div class="case-inner" data-lenis-prevent>
                ${closeButton(T)}
                <div class="case-body">
                    <h2 class="case-title" id="case-title">${esc(T("screen.title"))}</h2>
                    <p class="section-lead">${esc(T("case.pickLead"))}</p>
                    <ul class="case-picks">
                        ${works.map((w) => `
                        <li><button class="case-pick" type="button" data-case="${esc(w.id)}">
                            <img src="${esc(w.image)}" alt="" width="320" height="200" loading="lazy">
                            <span class="case-pick-text">
                                <span class="card-kicker">${esc(w.client)}</span>
                                <span class="case-pick-name">${esc(w.name)}</span>
                                <span class="case-pick-summary">${esc(w.summary)}</span>
                            </span>
                        </button></li>`).join("")}
                    </ul>
                </div>
            </div>`;
        dialog.querySelector(".case-close").addEventListener("click", () => close());
    };

    const render = () => {
        if (current === LIST) return renderList();
        const T = i18n.table(i18n.lang);
        const w = content(i18n.lang).selectedWork.find((x) => x.id === current);
        if (!w) return;
        const c = w.case || {};
        const facts = [
            c.role && `<div><dt>${esc(T("case.role"))}</dt><dd>${esc(c.role)}</dd></div>`,
            c.when && `<div><dt>${esc(T("case.when"))}</dt><dd>${esc(c.when)}</dd></div>`,
            c.stack && c.stack.length && `<div><dt>${esc(T("case.stack"))}</dt><dd><ul class="chips">${c.stack.map((s) => `<li>${esc(s)}</li>`).join("")}</ul></dd></div>`,
        ].filter(Boolean).join("");
        const list = c.built || c.features;
        dialog.innerHTML = `
            ${bar(`#case-${w.id}`, fromList)}
            <div class="case-inner" data-lenis-prevent>
                ${closeButton(T)}
                <img class="case-image" src="${esc(w.image)}" alt="${esc(w.alt)}" width="1600" height="1000">
                <div class="case-body">
                    <p class="card-kicker">${esc(w.client)}</p>
                    <h2 class="case-title" id="case-title">${esc(w.name)}</h2>
                    <p class="section-lead">${esc(w.summary)}</p>
                    ${facts ? `<dl class="facts case-facts">${facts}</dl>` : ""}
                    ${c.context ? `<h3 class="section-heading">${esc(T("case.context"))}</h3><p class="section-text">${esc(c.context)}</p>` : ""}
                    ${list ? `<h3 class="section-heading">${esc(T(c.built ? "case.built" : "case.features"))}</h3><ul class="points">${list.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
                    <p class="card-links">
                        ${w.live ? ext(w.live, T("work.visit")) : ""}
                        ${w.source ? ext(w.source, T("link.Source")) : ""}
                        ${w.note ? `<span class="card-note">${esc(w.note)}</span>` : ""}
                    </p>
                </div>
            </div>`;
        dialog.querySelector(".case-close").addEventListener("click", () => close());
    };

    // id: a case, or LIST for the work list (only on the monitor).
    const open = (id, from, onMonitorOnly = false) => {
        if (id !== LIST && !content(i18n.lang).selectedWork.some((x) => x.id === id)) return false;
        const wasOpen = dialog.open;
        const f = !wasOpen && screen();
        const onScreen = !!(f && f.available());
        if (onMonitorOnly && !onScreen && !wasOpen) return false;
        fromList = id === LIST || (wasOpen && (current === LIST || fromList));
        current = id;
        if (!wasOpen) opener = from || document.activeElement;
        render();
        if (!wasOpen) {
            if (onScreen) {
                focus = f;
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
        dialog.querySelector(".case-inner").scrollTop = 0;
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
        fromList = false;
        if (focus) {
            focus.leave();
            focus = null;
            dialog.classList.remove("on-screen", "arriving");
            dialog.removeAttribute("style");
            document.body.classList.remove("case-focus");
        }
        const l = lenis();
        if (l) l.start();
        if (location.hash.startsWith("#case-")) history.replaceState(null, "", location.pathname + location.search);
        if (opener && opener.focus) opener.focus({ preventScroll: true });
        opener = null;
    });
    // A click on the backdrop (the dialog element itself, outside its content).
    dialog.addEventListener("click", (e) => {
        if (e.target === dialog) close();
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
    window.addEventListener("resize", () => requestAnimationFrame(place));

    return {
        // A shared link (#case-...): open it.
        openFromHash() {
            const m = location.hash.match(/^#case-([\w-]+)$/);
            if (m) open(m[1]);
        },
    };
}
