// All portfolio content lives here. Ported from portofolio-pandu-2023
// (src/contants/* and src/components/sections/*) and the Dec 2026 CV.
import projects from "./projects.json";

export const profile = {
    name: "Pandu Utomo",
    role: "Full-stack Developer | 3D Artist",
    intro: "Welcome to my portfolio!",
    tagline: "Ideas made tangible. Worlds brought to life.",
    lead: "I'm a full-stack developer who also models, lights and renders in Blender, so the products I ship and the worlds behind them speak the same language.",
    body: "I build web applications with React, Next.js and Node.js, and create environments in Blender and Roblox. From the database to the final render, I care about how things work and how they feel.",
    facts: [
        ["Now", "Full-stack Developer, CrescentRating · eesel AI"],
        ["Study", "B.Sc. Computer Science, UPN Veteran Jakarta"],
        ["Result", "GPA 3.9 / 4.0 · 2021 to 2025"],
        ["Base", "Indonesia · works with teams everywhere"],
    ],
};

export const contact = [
    { label: "Email", value: "pandu.utomo.2002@gmail.com", href: "mailto:pandu.utomo.2002@gmail.com" },
    { label: "WhatsApp", value: "+62 821-3713-8687", href: "https://wa.me/6282137138687" },
    { label: "LinkedIn", value: "in/pandu-utomo", href: "https://www.linkedin.com/in/pandu-utomo/" },
    { label: "GitHub", value: "github.com/SyuQyu", href: "https://github.com/SyuQyu" },
    { label: "ArtStation", value: "artstation.com/panxzzlyn", href: "https://www.artstation.com/panxzzlyn" },
    { label: "Instagram", value: "@panduut_", href: "https://www.instagram.com/panduut_/" },
    { label: "TikTok", value: "@syuqyu", href: "https://www.tiktok.com/@syuqyu" },
    { label: "Based in", value: "Indonesia · remote-friendly" },
];

export const work = [
    {
        company: "eesel AI",
        meta: "Australia · Remote",
        positions: [
            {
                role: "Forward Deployed Engineer",
                period: "Sep 2025 to Present",
                points: [
                    "Investigate and fix bugs, ship small feature enhancements and troubleshoot customer configurations and integrations.",
                    "Refine and maintain AI prompts to improve response quality, and support internal progress updates and presentations.",
                ],
            },
        ],
    },
    {
        company: "CrescentRating",
        logo: "/image/company/cr.jpg",
        positions: [
            {
                role: "Fullstack Web Developer",
                period: "Sep 2024 to Present",
                points: [
                    "Slice the UI/UX team's designs into a new company website, and move the old site over to the new build with its backend connections.",
                    "Resolved front-end and back-end bugs to keep the new site stable, and presented progress to the team.",
                ],
            },
        ],
    },
    {
        company: "PT Implementasi Teknologi Indonesia",
        logo: "/image/company/itid.jpg",
        meta: "Freelance · Bekasi, West Java · Remote",
        positions: [
            { role: "Fullstack Developer", period: "Feb 2026 to Apr 2026", points: [] },
            {
                role: "Frontend Developer",
                period: "Nov 2025 to Feb 2026",
                points: [
                    "Designed and built the OILS (One Integrated Logistic System) admin dashboard in Next.js and Tailwind CSS for Patra Logistik, a logistics subsidiary of PT Pertamina (Persero).",
                    "Shipped 15+ REST endpoints validated with Postman and a responsive UI for operational staff across desktop, tablet and mobile.",
                    "Worked in a three-person team on a GitLab merge-request workflow.",
                ],
            },
        ],
    },
    {
        company: "Barrakusuma Spatial Teknologi Indonesia",
        logo: "/image/company/barras.jpg",
        positions: [
            {
                role: "Fullstack Web Developer",
                period: "Jul 2025 to Nov 2025",
                points: [
                    "Built an interactive government dashboard to monitor and analyse forest data, with responsive Nuxt.js interfaces.",
                    "Integrated geospatial processing with PostGIS and PostgreSQL, and implemented 3D map visualization of forest areas.",
                ],
            },
        ],
    },
    {
        company: "Peluang.co",
        logo: "/image/company/peluang.jpg",
        positions: [
            {
                role: "Fullstack Web Developer · Part-time",
                period: "Oct 2023 to Mar 2024",
                points: [
                    "Built the franchise-advertising product UI in Next.js, Tailwind and shadcn/ui, plus its backend services, APIs and database.",
                ],
            },
        ],
    },
    {
        company: "Etech",
        positions: [
            {
                role: "Fullstack Web Developer",
                period: "Jun 2022 to Sep 2022",
                points: [
                    "Implemented the UI in React.js, built Express.js APIs from a designed database, and refactored both ends for performance and maintainability.",
                ],
            },
        ],
    },
    {
        company: "PT. Brilyan Trimatra Utama",
        logo: "/image/company/brilyan.jpg",
        positions: [
            {
                role: "Fullstack Web Developer · Intern",
                period: "Oct 2019 to Mar 2020",
                points: [
                    "Built an accommodation website for PON XX 2020 with a React.js interface and Express.js APIs.",
                ],
            },
        ],
    },
];

export const education = [
    {
        institution: "UPN Veteran Jakarta",
        degree: "B.Sc. Computer Science · GPA 3.9 / 4.00",
        period: "Aug 2021 to Jul 2025",
        note: "Project & Research staff at Kelompok Studi Mahasiswa Android (2022 to 2023): learning materials, hackathon design, back-end mentor for the study club.",
    },
    {
        institution: "SMK Negeri 1 Kota Bekasi",
        degree: "Software Engineering (Rekayasa Perangkat Lunak)",
        period: "Jul 2018 to Jul 2021",
    },
];

export const skills = {
    code: ["TypeScript", "JavaScript", "React", "Next.js", "Nuxt.js", "Vue", "React Native", "Node.js", "Express", "Python", "Tailwind", "shadcn/ui", "Material UI", "HTML", "CSS", "MySQL", "PostgreSQL", "PostGIS", "MongoDB", "Prisma", "Sequelize", "Git"],
    design: ["Blender 3D", "Roblox Studio", "Figma", "Photoshop", "Lightroom", "Premiere Pro", "Illustrator", "Canva"],
    soft: ["Public Speaking", "Leadership", "Teamwork"],
};

// Each shipped project opens a case study (data/cases.js). Everything in `case` comes
// from the work history and CV above, the live sites or their public repos; where a
// detail is not on record (a role, a stack, results) it is left out rather than guessed.
// `built` lists what I did; `features` what the product has, where my part in it is not
// on record yet.
export const selectedWork = [
    {
        id: "oils",
        name: "OILS — Fleet Management",
        client: "Pertamina Patra Logistik",
        summary: "One Integrated Logistic System: fleet monitoring, daily reports, dispatch and document status for a tanker fleet.",
        image: "/image/work/oils-patra-logistik.webp",
        alt: "OILS fleet dashboard: tanker counts, trip and volume totals, loading-order performance and document status.",
        note: "Client system, not linked publicly.",
        case: {
            context: "Patra Logistik, a logistics subsidiary of PT Pertamina (Persero), runs a fleet of fuel tankers. OILS (One Integrated Logistic System) is the admin dashboard for its internal operational data: fleet monitoring, daily reports, dispatch and document status.",
            role: "Frontend Developer, freelance through PT Implementasi Teknologi Indonesia",
            when: "Nov 2025 to Feb 2026",
            stack: ["Next.js", "React", "Tailwind CSS", "REST APIs", "Postman", "GitLab"],
            built: [
                "Designed and built the admin dashboard in Next.js and Tailwind CSS.",
                "Shipped 15+ REST endpoints, each checked in Postman, and connected the dashboard's modules to them.",
                "Made the interface responsive for operational staff on desktop, tablet and mobile.",
                "Worked in a team of three on a GitLab merge-request workflow.",
            ],
        },
    },
    {
        id: "mitra-kawan-bersama",
        name: "PT Mitra Kawan Bersama",
        client: "Company site",
        summary: "Heavy equipment rental and construction support: bilingual company site with a dark mode.",
        image: "/image/work/mitra-kawan-bersama.webp",
        alt: "PT Mitra Kawan Bersama home page with an excavator and truck hero.",
        live: "https://www.mitrakawanbersama.com/",
        embed: true, // its headers allow showing it in a frame (the monitor's live preview)
        case: {
            context: "PT Mitra Kawan Bersama rents out heavy equipment and supports construction work. Its company site presents the services and invites visitors to ask for a consultation.",
            stack: ["Next.js"],
            features: [
                "Indonesian and English versions, switched from the header.",
                "A dark mode.",
                "A consultation call to action on the home page.",
            ],
        },
    },
    {
        id: "crescentrating",
        name: "CrescentRating",
        client: "Corporate site",
        summary: "The global halal travel authority: ratings, market intelligence and destination accreditation.",
        image: "/image/work/crescentrating.webp",
        alt: "CrescentRating home page with a navy hero and market-size figures.",
        live: "https://crescentrating.com/",
        case: {
            context: "CrescentRating is the global authority on halal travel: ratings, market intelligence and destination accreditation. The company moved its corporate website to a new build.",
            role: "Fullstack Web Developer",
            when: "Sep 2024 to present",
            stack: ["React", "TypeScript", "Tailwind CSS", "shadcn/ui"],
            built: [
                "Turned the UI/UX team's designs into the new site's pages.",
                "Moved the old site's pages over to the new build and connected them to the backend.",
                "Fixed front-end and back-end bugs to keep the new site stable.",
                "Presented progress and deliverables to the team.",
            ],
        },
    },
    {
        id: "hr-scheduler",
        name: "HR Scheduler",
        client: "Internal tool",
        summary: "Meeting scheduling for staff, managers and HR: employee ID sign-in, then book and view meetings.",
        image: "/image/work/hr-scheduler.webp",
        alt: "HR Scheduler sign-in card with a Staff & Managers / HR Access toggle.",
        note: "Internal tool, not linked publicly.",
        case: {
            context: "An internal tool for booking meetings between staff, managers and HR.",
            features: [
                "Sign-in with an employee ID.",
                "Separate access for staff and managers, and for HR.",
                "Booking meetings and seeing the ones already booked.",
            ],
        },
    },
    {
        id: "mega-nusa-indonesia",
        name: "PT Mega Nusa Indonesia",
        client: "Company site",
        summary: "Company profile for a mechanical, electrical, plumbing and VAC contractor.",
        image: "/image/work/company-profile-mni.webp",
        alt: "PT Mega Nusa Indonesia home page above a site photograph.",
        live: "https://company-profile-mni.vercel.app/",
        embed: true, // its headers allow showing it in a frame (the monitor's live preview)
        source: "https://github.com/SyuQyu/company-profile-mni",
        case: {
            context: "PT Mega Nusa Indonesia is a mechanical, electrical, plumbing and VAC contractor. This is its company profile site, in Indonesian.",
            stack: ["Next.js 13", "React 18", "TypeScript", "Tailwind CSS"],
            features: [
                "Pages for its services, completed projects, company profile and contact.",
                "Service write-ups such as mechanical installation and installation inspection.",
                "Source code public on GitHub.",
            ],
        },
    },
];

export const robloxWorlds = [
    { name: "ANMU", genre: "Horror · Survival / Escape", publisher: "Jothem Studio", description: "A fallen elevator. An unfamiliar floor. A horror experience where every move matters.", href: "https://www.roblox.com/games/86779099589017/ANMU", image: "/image/roblox/anmu.webp" },
    { name: "JAM MALAM", genre: "Entertainment · Music & Audio", publisher: "Jothem Studio", description: "A late-night social space for music, dancing and hanging out with friends.", href: "https://www.roblox.com/games/128004163428854/JAM-MALAM", image: "/image/roblox/jam-malam.webp" },
    { name: "BENTENGAN", genre: "Party & Casual · Childhood Game", publisher: "Jothem Studio", description: "The Indonesian playground game, reimagined: defend your base, rescue teammates and capture the opposing fortress.", href: "https://www.roblox.com/games/120348048719750/BENTENGAN", image: "/image/roblox/bentengan.webp" },
    { name: "Are you fine?", genre: "Social", publisher: "Cloudrest Valley", description: "A quiet Japanese nature hideaway for walks, music, shared notes and time with friends.", href: "https://www.roblox.com/games/109727107449367/Are-you-fine", image: "/image/roblox/are-you-fine.webp" },
    { name: "Solova Hangout", genre: "Social", publisher: "SOLOVA COMMUNITY", description: "Lakeside views, beaches and relaxed fishing in a social world that moves from day to night.", href: "https://www.roblox.com/games/117700301942271/Solova-Hangout", image: "/image/roblox/solova-hangout.webp" },
    { name: "INDO TALK", genre: "Social", publisher: "XavierStudio", description: "An Indonesian social world combining voice chat, casual jobs and quick minigames.", href: "https://www.roblox.com/games/96617433288798/INDO-TALK", image: "/image/roblox/indo-talk.webp" },
    { name: "HIDEOUT VOICE", genre: "Social", publisher: "XavierStudio", description: "Cozy hangout spaces, photo spots and light minigames built around meeting and talking with friends.", href: "https://www.roblox.com/games/96699313847189/HIDEOUT-VOICE", image: "/image/roblox/hideout-voice.webp" },
];
export const robloxRoles = "Builder · Developer / Scripter";

export const renders = [
    { title: "Architectural Corridor", kind: "Environment Design", image: "/image/3D/corridor.webp", w: 1600, h: 900 },
    { title: "Crystal Cave", kind: "Fantasy Scene", image: "/image/3D/crystal1.webp", w: 1600, h: 900 },
    { title: "Garden Landscape", kind: "Outdoor Environment", image: "/image/3D/garden.webp", w: 900, h: 1600 },
    { title: "Modern Kitchen", kind: "Interior Architecture", image: "/image/3D/kitchenset1.webp", w: 900, h: 1600 },
    { title: "Kitchen Variant", kind: "Interior Architecture", image: "/image/3D/kitchenset2.webp", w: 1600, h: 900 },
    { title: "Character Environment", kind: "Game Asset", image: "/image/3D/kunoichi.webp", w: 900, h: 1600 },
    { title: "Modern Living Room", kind: "Interior Design", image: "/image/3D/livingroom.webp", w: 1600, h: 900 },
    { title: "Royal Chamber", kind: "Fantasy Architecture", image: "/image/3D/royalty.webp", w: 900, h: 1600 },
    { title: "Sci-Fi Environment", kind: "Game Design", image: "/image/3D/s15.webp", w: 1600, h: 900 },
    { title: "Architectural Gateway", kind: "Environmental Design", image: "/image/3D/door.webp", w: 900, h: 1600 },
    { title: "Medieval Throne Room", kind: "Fantasy Interior", image: "/image/3D/thorneroom.webp", w: 1600, h: 844 },
    { title: "Transportation Design", kind: "Vehicle Modeling", image: "/image/3D/train.webp", w: 1600, h: 900 },
];

export { projects };

// ---- languages ----
import indonesian from "./portfolio.id.js";

// Lay `over` on `base`: objects key by key, arrays item by item (a shorter array leaves
// the rest of the base as it is).
function merge(base, over) {
    if (over === undefined) return base;
    if (Array.isArray(base)) return base.map((b, i) => (i < over.length ? merge(b, over[i]) : b));
    if (base && typeof base === "object") {
        const out = { ...base };
        Object.keys(over).forEach((k) => { out[k] = merge(base[k], over[k]); });
        return out;
    }
    return over;
}

const MONTHS_ID = { May: "Mei", Aug: "Agu", Oct: "Okt", Dec: "Des" };
const periodId = (p) => p
    .replace(/\b(May|Aug|Oct|Dec)\b/g, (m) => MONTHS_ID[m])
    .replace(" to Present", " sampai sekarang")
    .replace(" to ", " sampai ");

const english = { profile, contact, work, education, skills, selectedWork, robloxWorlds, robloxRoles, renders, projects };

// Everything the panels show, in one language.
export function content(lang) {
    if (lang !== "id") return english;
    const d = merge(english, indonesian);
    d.work = d.work.map((job) => ({ ...job, positions: job.positions.map((p) => ({ ...p, period: periodId(p.period) })) }));
    d.education = d.education.map((e) => ({ ...e, period: periodId(e.period) }));
    return d;
}
