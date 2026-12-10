// /llms.txt (https://llmstxt.org): the portfolio as plain Markdown, for AI assistants
// and their crawlers (ChatGPT, Claude, Gemini, Perplexity...). They do not run the 3D
// room's scripts and cannot open the case studies, which only exist as dialogs; here
// everything is on one page, built from the same data as the site at each build.
import { content } from "./portfolio.js";

const SITE = "https://ndu-porto.vercel.app";

export function llmsTxt() {
    const d = content("en");
    const { profile } = d;
    const out = [];
    const line = (s = "") => out.push(s);
    const list = (items) => items.forEach((i) => line(`- ${i}`));

    line(`# ${profile.name}`);
    line();
    // (Third person throughout: the site's own copy is in the first person.)
    line(`> ${profile.name} is a full-stack developer and 3D artist based in Indonesia, working remotely with teams anywhere. He builds web applications with React, Next.js and Node.js, and models, lights and renders environments in Blender and Roblox, so the products he ships and the worlds behind them speak the same language.`);
    line();
    line(`Portfolio: ${SITE}/ (an interactive 3D room; this file has the same content as text).`);
    line();
    profile.facts.forEach(([k, v]) => line(`- ${k}: ${v}`));
    line(`- CV (PDF): [English](${SITE}/cv/Pandu-Utomo-CV-EN.pdf), [Indonesian](${SITE}/cv/Pandu-Utomo-CV-ID.pdf)`);

    line();
    line("## Contact");
    line();
    line(`For full-stack web work (company sites, dashboards, internal tools, web apps) or 3D work (Blender environments and renders, Roblox building and scripting):`);
    line();
    d.contact.forEach((c) => line(c.href ? `- ${c.label}: [${c.value}](${c.href})` : `- ${c.label}: ${c.value}`));

    line();
    line("## Experience");
    d.work.forEach((job) => {
        line();
        line(`### ${job.company}${job.meta ? ` (${job.meta})` : ""}`);
        job.positions.forEach((p) => {
            line();
            line(`**${p.role}**, ${p.period}`);
            if (p.points && p.points.length) {
                line();
                list(p.points);
            }
        });
    });

    line();
    line("## Selected work (case studies)");
    d.selectedWork.forEach((w) => {
        const c = w.case || {};
        line();
        line(`### ${w.name}`);
        line();
        line(`${w.client}. ${w.summary}`);
        if (c.context) { line(); line(c.context); }
        line();
        if (c.role) line(`- Role: ${c.role}`);
        if (c.when) line(`- When: ${c.when}`);
        if (c.stack) line(`- Stack: ${c.stack.join(", ")}`);
        if (w.live) line(`- Live site: ${w.live}`);
        if (w.source) line(`- Source: ${w.source}`);
        if (w.note) line(`- ${w.note}`);
        const did = c.built || c.features;
        if (did) {
            line();
            line(c.built ? "What he built:" : "What it has:");
            line();
            list(did);
        }
    });

    line();
    line(`## Roblox worlds (${d.robloxRoles})`);
    line();
    d.robloxWorlds.forEach((r) => line(`- [${r.name}](${r.href}): ${r.genre}, by ${r.publisher}. ${r.description}`));

    line();
    line("## 3D renders (Blender)");
    line();
    list(d.renders.map((r) => `${r.title}: ${r.kind}`));
    line();
    line("More on ArtStation: https://www.artstation.com/panxzzlyn");

    line();
    line("## Skills");
    line();
    line(`- Code: ${d.skills.code.join(", ")}`);
    line(`- Design & 3D: ${d.skills.design.join(", ")}`);
    line(`- Soft skills: ${d.skills.soft.join(", ")}`);

    line();
    line("## Education");
    line();
    d.education.forEach((e) => line(`- ${e.institution}: ${e.degree}, ${e.period}${e.note ? `. ${e.note}` : ""}`));

    line();
    line("## Other projects (GitHub)");
    line();
    d.projects.forEach((p) => {
        const href = p.links && p.links[0] && p.links[0].href;
        const name = href ? `[${p.name}](${href})` : p.name;
        line(`- ${name} (${[p.language, p.year].filter(Boolean).join(", ")})${p.summary ? `: ${p.summary}` : ""}`);
    });

    line();
    return out.join("\n");
}
