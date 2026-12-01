import { profile, contact, work, education, skills, selectedWork, robloxWorlds, robloxRoles, renders, projects } from "./portfolio.js";

const esc = (s = "") =>
    String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const ext = (href, label, cls = "text-link") =>
    `<a class="${cls}" href="${esc(href)}"${href.startsWith("http") ? ' target="_blank" rel="noopener noreferrer"' : ""}>${esc(label)}</a>`;

const chips = (items) => `<ul class="chips">${items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>`;

const initials = (name) => name.replace(/^PT\.?\s+/i, "").split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

function about() {
    return `
        <p class="section-lead">${esc(profile.lead)}</p>
        <p class="section-text">${esc(profile.body)}</p>
        <dl class="facts">
            ${profile.facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}
        </dl>
        <h3 class="section-heading">Code</h3>
        ${chips(skills.code)}
        <h3 class="section-heading">Design &amp; 3D</h3>
        ${chips(skills.design)}
        <h3 class="section-heading">Soft skills</h3>
        ${chips(skills.soft)}`;
}

function experience() {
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

    return `${jobs}<h2 class="sub-title">Education</h2>${school}`;
}

function projectsSection() {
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
                    ${w.live ? ext(w.live, "Visit site") : ""}
                    ${w.source ? ext(w.source, "Source") : ""}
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
            <img src="${esc(r.image)}" alt="${esc(r.name)} cover on Roblox" loading="lazy" width="768" height="432">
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
            <img src="${esc(r.image)}" alt="${esc(r.title)}, ${esc(r.kind)} render made in Blender" loading="lazy" width="${r.w}" height="${r.h}">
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
            <p class="card-links">${p.links.map((l) => ext(l.href, l.label)).join("")}</p>
        </li>`
        )
        .join("");

    return `
        <nav class="work-index" aria-label="Parts of my work">
            <a href="#work-selected" data-jump="work-selected"><span>3.1</span>Selected work</a>
            <a href="#work-roblox" data-jump="work-roblox"><span>3.2</span>Roblox worlds</a>
            <a href="#work-renders" data-jump="work-renders"><span>3.3</span>3D renders</a>
            <a href="#work-github" data-jump="work-github"><span>3.4</span>From GitHub</a>
        </nav>

        <h2 class="sub-title first" id="work-selected" tabindex="-1">Selected work</h2>
        <p class="section-text">Shipped, real-world sites and systems.</p>
        <div class="cards">${shipped}</div>

        <h2 class="sub-title" id="work-roblox" tabindex="-1">Roblox worlds</h2>
        <p class="section-text">Published experiences I built and scripted (${esc(robloxRoles)}).</p>
        <div class="tiles">${worlds}</div>

        <h2 class="sub-title" id="work-renders" tabindex="-1">3D renders</h2>
        <p class="section-text">Environments modeled, lit and rendered in Blender. Keep scrolling: they hang on the wall.</p>
        <div class="renders">${gallery}</div>

        <h2 class="sub-title" id="work-github" tabindex="-1">From GitHub</h2>
        <ul class="repos">${repos}</ul>`;
}

function contactSection() {
    return `
        <p class="section-lead">Build something worth remembering.</p>
        <p class="section-text">Hiring, a freelance build, or a sharp idea that needs both code and craft. The inbox is open and replies are quick.</p>
        <a class="cta" href="mailto:pandu.utomo.2002@gmail.com"><span>Email me</span><svg class="cta-arrow" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 12h12m-5-5 5 5-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></a>
        <dl class="facts contact-list">
            ${contact
                .map((c) => `<div><dt>${esc(c.label)}</dt><dd>${c.href ? ext(c.href, c.value) : esc(c.value)}</dd></div>`)
                .join("")}
        </dl>
        <p class="footer-note">© ${new Date().getFullYear()} ${esc(profile.name)}</p>`;
}

const renderers = { about, experience, projects: projectsSection, contact: contactSection };

export default function renderContent() {
    document.querySelectorAll("[data-render]").forEach((el) => {
        const fn = renderers[el.dataset.render];
        if (fn) el.innerHTML = fn();
    });
}
