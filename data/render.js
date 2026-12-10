import { content } from "./portfolio.js";
import { i18n } from "./i18n.js";

const esc = (s = "") =>
    String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const ext = (href, label, cls = "text-link") =>
    `<a class="${cls}" href="${esc(href)}"${href.startsWith("http") ? ' target="_blank" rel="noopener noreferrer"' : ""}>${esc(label)}</a>`;

// The CV in the page's language (public/cv/, built from the LaTeX CV in both languages).
const DOWNLOAD = '<svg class="cta-arrow" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 4v11m-5-5 5 5 5-5M5 20h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const cvLink = (T) => `<a class="cta cta-ghost" href="/cv/${esc(T("cv.file"))}" download="${esc(T("cv.file"))}"><span>${esc(T("cv.download"))}</span>${DOWNLOAD}</a>`;

const chips = (items) => `<ul class="chips">${items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>`;

const initials = (name) => name.replace(/^PT\.?\s+/i, "").split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

// Each panel renders from one language's content (d) and strings (T).
function about(d, T) {
    const { profile, skills } = d;
    return `
        <p class="section-lead">${esc(profile.lead)}</p>
        <p class="section-text">${esc(profile.body)}</p>
        <dl class="facts">
            ${profile.facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}
        </dl>
        <p class="cta-row">${cvLink(T)}</p>
        <h3 class="section-heading">${esc(T("about.code"))}</h3>
        ${chips(skills.code)}
        <h3 class="section-heading">${esc(T("about.design"))}</h3>
        ${chips(skills.design)}
        <h3 class="section-heading">${esc(T("about.soft"))}</h3>
        ${chips(skills.soft)}`;
}

function experience(d, T) {
    const { work, education } = d;
    const jobs = work
        .map(
            (job) => `
        <article class="entry">
            <header class="entry-head">
                ${job.logo
                    ? `<img class="entry-mark" src="${esc(job.logo)}" alt="" width="40" height="40" loading="lazy">`
                    : `<span class="entry-mark entry-mono" aria-hidden="true">${esc(initials(job.company))}</span>`}
                <div>
                    <h3 class="section-heading">${esc(job.company)}</h3>
                    ${job.meta ? `<p class="entry-meta">${esc(job.meta)}</p>` : ""}
                </div>
            </header>
            ${job.positions
                .map(
                    (p) => `
                <div class="position">
                    <p class="position-role"><strong>${esc(p.role)}</strong><span>${esc(p.period)}</span></p>
                    ${p.points.length ? `<ul class="points">${p.points.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
                </div>`
                )
                .join("")}
        </article>`
        )
        .join("");

    const school = education
        .map(
            (e) => `
        <article class="entry">
            <h3 class="section-heading">${esc(e.institution)}</h3>
            <p class="position-role"><strong>${esc(e.degree)}</strong><span>${esc(e.period)}</span></p>
            ${e.note ? `<p class="section-text">${esc(e.note)}</p>` : ""}
        </article>`
        )
        .join("");

    return `${jobs}<h2 class="sub-title">${esc(T("exp.education"))}</h2>${school}`;
}

function projectsSection(d, T) {
    const { selectedWork, robloxWorlds, robloxRoles, renders, projects } = d;
    const shipped = selectedWork
        .map(
            (w) => `
        <article class="card">
            <img src="${esc(w.image)}" alt="${esc(w.alt)}" loading="lazy" width="1600" height="1000">
            <div class="card-body">
                <p class="card-kicker">${esc(w.client)}</p>
                <h3 class="card-title">${esc(w.name)}</h3>
                <p class="section-text">${esc(w.summary)}</p>
                <p class="card-links">
                    ${w.case ? `<button class="text-link case-open" type="button" data-case="${esc(w.id)}">${esc(T("case.open"))}</button>` : ""}
                    ${w.live ? ext(w.live, T("work.visit")) : ""}
                    ${w.source ? ext(w.source, T("link.Source")) : ""}
                    ${w.note ? `<span class="card-note">${esc(w.note)}</span>` : ""}
                </p>
            </div>
        </article>`
        )
        .join("");

    const worlds = robloxWorlds
        .map(
            (r) => `
        <a class="tile" href="${esc(r.href)}" target="_blank" rel="noopener noreferrer">
            <img src="${esc(r.image)}" alt="${esc(T("alt.roblox", { name: r.name }))}" loading="lazy" width="768" height="432">
            <span class="tile-title">${esc(r.name)}</span>
            <span class="tile-meta">${esc(r.genre)} · ${esc(r.publisher)}</span>
        </a>`
        )
        .join("");

    // The renders are shown on the room's wall frames (Experience/World/RenderFrames.js):
    // each figure is one scroll step, its image only the source the frame is painted from.
    const gallery = renders
        .map(
            (r, i) => `
        <figure class="render ${r.h > r.w ? "tall" : "wide"}" data-index="${i + 1}" data-title="${esc(r.title)}" data-kind="${esc(r.kind)}">
            <img src="${esc(r.image)}" alt="${esc(T("alt.render", { title: r.title, kind: r.kind }))}" loading="lazy" width="${r.w}" height="${r.h}">
            <figcaption>${esc(r.title)} <span>${esc(r.kind)}</span></figcaption>
        </figure>`
        )
        .join("");

    const repos = projects
        .map(
            (p) => `
        <li>
            <div class="repo-head"><strong>${esc(p.name)}</strong><span>${esc([p.language, p.year].filter(Boolean).join(" · "))}</span></div>
            ${p.summary ? `<p>${esc(p.summary)}</p>` : ""}
            <p class="card-links">${p.links.map((l) => ext(l.href, T(`link.${l.label}`))).join("")}</p>
        </li>`
        )
        .join("");

    return `
        <nav class="work-index" aria-label="${esc(T("work.index"))}">
            <a href="#work-selected" data-jump="work-selected"><span>3.1</span>${esc(T("work.selected"))}</a>
            <a href="#work-roblox" data-jump="work-roblox"><span>3.2</span>${esc(T("work.roblox"))}</a>
            <a href="#work-renders" data-jump="work-renders"><span>3.3</span>${esc(T("work.renders"))}</a>
            <a href="#work-github" data-jump="work-github"><span>3.4</span>${esc(T("work.github"))}</a>
        </nav>

        <h2 class="sub-title first" id="work-selected" tabindex="-1">${esc(T("work.selected"))}</h2>
        <p class="section-text">${esc(T("work.selectedText"))}</p>
        <div class="cards">${shipped}</div>

        <h2 class="sub-title" id="work-roblox" tabindex="-1">${esc(T("work.roblox"))}</h2>
        <p class="section-text">${esc(T("work.robloxText", { roles: robloxRoles }))}</p>
        <div class="tiles">${worlds}</div>

        <h2 class="sub-title" id="work-renders" tabindex="-1">${esc(T("work.renders"))}</h2>
        <p class="section-text">${esc(T("work.rendersText"))}</p>
        <div class="renders">${gallery}</div>

        <h2 class="sub-title" id="work-github" tabindex="-1">${esc(T("work.github"))}</h2>
        <ul class="repos">${repos}</ul>`;
}

function contactSection(d, T) {
    const { contact, profile } = d;
    return `
        <p class="section-lead">${esc(T("contact.lead"))}</p>
        <p class="section-text">${esc(T("contact.text"))}</p>
        <p class="cta-row">
            <a class="cta" href="mailto:pandu.utomo.2002@gmail.com"><span>${esc(T("contact.cta"))}</span><svg class="cta-arrow" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 12h12m-5-5 5 5-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></a>
            ${cvLink(T)}
        </p>
        <dl class="facts contact-list">
            ${contact
                .map((c) => `<div><dt>${esc(c.label)}</dt><dd>${c.href ? ext(c.href, c.value) : esc(c.value)}</dd></div>`)
                .join("")}
        </dl>
        <p class="footer-note">© ${new Date().getFullYear()} ${esc(profile.name)}</p>`;
}

const renderers = { about, experience, projects: projectsSection, contact: contactSection };

// One panel as an HTML string, no DOM needed: the build uses it to write the English
// panels into index.html, so crawlers and link previews that do not run scripts still
// read the whole page (the browser renders them again in the visitor's language).
export function panelHtml(name, lang = "en") {
    const fn = renderers[name];
    return fn ? fn(content(lang), i18n.table(lang)) : "";
}

export default function renderContent(lang = i18n.lang) {
    const d = content(lang);
    const T = i18n.table(lang);
    document.querySelectorAll("[data-render]").forEach((el) => {
        const fn = renderers[el.dataset.render];
        if (fn) el.innerHTML = fn(d, T);
    });
}

// Switch the panels' language in place: render the other language off-page, then copy
// its text (and translated attributes) into the live elements one for one, so every
// element the scroll animations hold on to stays where it is. If the two ever differ in
// shape, the panel is simply replaced.
const ATTRS = ["alt", "aria-label", "title", "data-title", "data-kind", "href", "download"];
export function swapContent(lang) {
    const d = content(lang);
    const T = i18n.table(lang);
    document.querySelectorAll("[data-render]").forEach((el) => {
        const fn = renderers[el.dataset.render];
        if (!fn) return;
        const next = document.createElement("div");
        next.innerHTML = fn(d, T);
        const texts = (root) => {
            const out = [];
            const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
            while (walk.nextNode()) out.push(walk.currentNode);
            return out;
        };
        const fromText = texts(next);
        const toText = texts(el);
        const fromEls = next.querySelectorAll("*");
        const toEls = el.querySelectorAll("*");
        if (fromText.length !== toText.length || fromEls.length !== toEls.length) {
            el.innerHTML = next.innerHTML;
            return;
        }
        fromText.forEach((n, i) => { if (toText[i].nodeValue !== n.nodeValue) toText[i].nodeValue = n.nodeValue; });
        fromEls.forEach((n, i) => {
            ATTRS.forEach((a) => {
                const v = n.getAttribute(a);
                if (v !== null && toEls[i].getAttribute(a) !== v) toEls[i].setAttribute(a, v);
            });
        });
    });
}
