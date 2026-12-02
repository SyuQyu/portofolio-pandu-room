import { content } from "./portfolio.js";
import { i18n } from "./i18n.js";

// Case studies for the selected work: "Read the case study" on a card opens a dialog
// with the project's context, my role, the stack and what I did (data in
// portfolio.js / portfolio.id.js, `case`). It is a real <dialog>: focus moves into it,
// Esc or a click outside closes it, and focus goes back to the button. The page's
// smooth scroll pauses while it is open. Each case has its own link (#case-oils...),
// so a case study can be shared directly; it opens once the room has built.

const esc = (s = "") =>
    String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ext = (href, label) =>
    `<a class="text-link" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;

export function setupCases({ lenis }) {
    const dialog = document.createElement("dialog");
    dialog.className = "case-dialog";
    dialog.setAttribute("aria-labelledby", "case-title");
    document.body.appendChild(dialog);
    let current = null;
    let opener = null;

    const render = () => {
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
            <div class="case-inner" data-lenis-prevent>
                <button class="case-close" type="button" aria-label="${esc(T("case.close"))}">
                    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
                </button>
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

    const open = (id, from) => {
        if (!content(i18n.lang).selectedWork.some((x) => x.id === id)) return;
        current = id;
        opener = from || document.activeElement;
        render();
        if (!dialog.open) dialog.showModal();
        dialog.querySelector(".case-inner").scrollTop = 0;
        dialog.querySelector(".case-close").focus();
        const l = lenis();
        if (l) l.stop();
        history.replaceState(null, "", `#case-${id}`);
    };

    const close = () => {
        if (dialog.open) dialog.close();
    };

    dialog.addEventListener("close", () => {
        current = null;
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
        const btn = e.target.closest && e.target.closest("[data-case]");
        if (!btn) return;
        e.preventDefault();
        open(btn.dataset.case, btn);
    });

    i18n.on("change", () => { if (current) render(); });

    return {
        // A shared link (#case-...): open it.
        openFromHash() {
            const m = location.hash.match(/^#case-([\w-]+)$/);
            if (m) open(m[1]);
        },
    };
}
