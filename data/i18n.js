// The site in English or Indonesian (the EN / ID button by the theme toggle; the
// choice is remembered on this device, and a first visit from an Indonesian-language
// browser starts in Indonesian).
//
// UI strings live here; the portfolio content's Indonesian text is in portfolio.id.js.
// Static page text carries data-i18n="key" (its text) or data-i18n-attr="attr:key"; the
// panels are re-rendered and their text copied in place (render.js swapContent), so the
// scroll animations keep their elements. Modules that write text of their own listen
// with i18n.on("change").
const KEY = "site-lang";

const UI = {
    en: {
        "nav.sections": "Sections",
        "nav.home": "Home",
        "nav.about": "About",
        "nav.experience": "Experience",
        "nav.work": "Work",
        "nav.contact": "Contact",
        "nav.workParts": "Work, by part",
        "work.selected": "Selected work",
        "work.roblox": "Roblox worlds",
        "work.renders": "3D renders",
        "work.github": "From GitHub",
        "intro": "Welcome to my portfolio!",
        "hero.portfolio": "PORTFOLIO",
        "title.about": "About Me",
        "title.experience": "Experience",
        "title.work": "My Work",
        "title.contact": "Contact Me",
        "theme.toggle": "Toggle dark mode",
        "lang.button": "Bahasa Indonesia",
        "lang.short": "ID",
        "intro.skip": "Skip intro",

        "about.code": "Code",
        "about.design": "Design & 3D",
        "about.soft": "Soft skills",
        "exp.education": "Education",
        "work.index": "Parts of my work",
        "work.selectedText": "Shipped, real-world sites and systems.",
        "work.robloxText": "Published experiences I built and scripted ({roles}).",
        "work.rendersText": "Environments modeled, lit and rendered in Blender. Keep scrolling: they hang on the wall.",
        "work.visit": "Visit site",
        "link.Source": "Source",
        "link.Live": "Live",
        "alt.roblox": "{name} cover on Roblox",
        "alt.render": "{title}, {kind} render made in Blender",
        "contact.lead": "Build something worth remembering.",
        "contact.text": "Hiring, a freelance build, or a sharp idea that needs both code and craft. The inbox is open and replies are quick.",
        "contact.cta": "Email me",
        "cv.download": "Download CV (PDF)",
        "cv.file": "Pandu-Utomo-CV-EN.pdf",
        "case.open": "Read the case study",
        "case.close": "Close",
        "case.back": "All work",
        "case.pickLead": "Pick a project to read how it was built.",
        "case.role": "Role",
        "case.when": "When",
        "case.stack": "Stack",
        "case.context": "Context",
        "case.built": "What I did",
        "case.features": "What's in it",
        "case.overview": "Overview",
        "case.prev": "Previous project",
        "case.next": "Next project",
        "case.preview": "Try the live site here",
        "case.previewBack": "Case study",
        "case.previewLoading": "Loading the live site",
        "case.previewNote": "Live site, running inside the monitor. Scroll and click as usual.",
        "case.newTab": "Open in a new tab",
        "case.zoom": "Enlarge the screenshot",
        "case.zoomClose": "Close the screenshot",
        "case.count": "Project {n} of {total}",

        "renders.next": "Keep scrolling for the next render",
        "renders.last": "Keep scrolling for GitHub projects",
        "mini.show": "Show the room preview",
        "mini.hide": "Hide the room preview",

        "target.guy": "Say hi to Pandu",
        "target.guyWake": "Wake Pandu up",
        "target.cat": "Pet the cat",
        "target.catWake": "Wake the cat",
        "target.lampOff": "Turn the lamp off",
        "target.lampOn": "Turn the lamp on",
        "target.radioPlay": "Play lofi radio",
        "target.radioPause": "Pause the lofi radio",
        "target.morning": "Let the morning in",
        "target.night": "Wait for nightfall",
        "target.clock": "What time is it there?",
        "target.screen": "See Pandu's projects",
        "target.frames": "See Pandu's 3D renders",
        "target.mailbox": "Send Pandu a letter",
        "target.bird": "Shoo!",
        "name.clock": "Clock",
        "name.cat": "Cat",
        "clock.line": "It's {time} in Jakarta (WIB), so {doing}.",
        "clock.asleep": "he's asleep (hopefully)",
        "clock.breakfast": "he's having breakfast",
        "clock.work": "he's at work",
        "clock.side": "he's on a side project",
        "clock.blender": "he's rendering something in Blender",
        "meow": "Meow mode! 🐾",
        "screen.title": "Selected work",

        "sound.button": "Sound and lofi radio",
        "sound.group": "Sound",
        "sound.kicker": "Lofi radio",
        "sound.press": "Press play",
        "sound.play": "Play the lofi radio",
        "sound.pause": "Pause the lofi radio",
        "sound.next": "Next track",
        "sound.mute": "Mute",
        "sound.unmute": "Unmute",
        "sound.volume": "Volume",
        "sound.sfx": "Room sound effects",

        "weather.auto": "Auto",
        "weather.clear": "Clear",
        "weather.rain": "Rain",
        "weather.storm": "Storm",
        "weather.button": "Weather: {now}. Change to {next}",
        "weather.buttonAuto": "Weather: auto, as in Jakarta now ({live}). Change to {next}",
    },
    id: {
        "nav.sections": "Bagian",
        "nav.home": "Beranda",
        "nav.about": "Tentang",
        "nav.experience": "Pengalaman",
        "nav.work": "Karya",
        "nav.contact": "Kontak",
        "nav.workParts": "Bagian karya",
        "work.selected": "Karya pilihan",
        "work.roblox": "Dunia Roblox",
        "work.renders": "Render 3D",
        "work.github": "Dari GitHub",
        "intro": "Selamat datang di portofolio saya!",
        "hero.portfolio": "PORTOFOLIO",
        "title.about": "Tentang Saya",
        "title.experience": "Pengalaman",
        "title.work": "Karya Saya",
        "title.contact": "Hubungi Saya",
        "theme.toggle": "Ganti mode gelap",
        "lang.button": "English",
        "lang.short": "EN",
        "intro.skip": "Lewati intro",

        "about.code": "Kode",
        "about.design": "Desain & 3D",
        "about.soft": "Soft skill",
        "exp.education": "Pendidikan",
        "work.index": "Bagian karya saya",
        "work.selectedText": "Situs dan sistem yang sudah dipakai sungguhan.",
        "work.robloxText": "Game yang sudah rilis, saya bangun dan scripting sendiri ({roles}).",
        "work.rendersText": "Environment yang saya modelkan, beri cahaya, dan render di Blender. Scroll terus, karyanya dipajang di dinding.",
        "work.visit": "Buka situs",
        "link.Source": "Kode sumber",
        "link.Live": "Live",
        "alt.roblox": "Sampul {name} di Roblox",
        "alt.render": "{title}, render {kind} buatan Blender",
        "contact.lead": "Mari bikin sesuatu yang berkesan.",
        "contact.text": "Mau merekrut, butuh bantuan freelance, atau punya ide yang perlu kode sekaligus sentuhan desain? Inbox saya terbuka dan saya cepat membalas.",
        "contact.cta": "Kirim email",
        "cv.download": "Unduh CV (PDF)",
        "cv.file": "Pandu-Utomo-CV-ID.pdf",
        "case.open": "Baca studi kasus",
        "case.close": "Tutup",
        "case.back": "Semua karya",
        "case.pickLead": "Pilih satu project untuk membaca cara pembuatannya.",
        "case.role": "Peran",
        "case.when": "Waktu",
        "case.stack": "Stack",
        "case.context": "Konteks",
        "case.built": "Yang saya kerjakan",
        "case.features": "Isinya",
        "case.overview": "Ringkasan",
        "case.prev": "Project sebelumnya",
        "case.next": "Project berikutnya",
        "case.preview": "Coba situs aslinya di sini",
        "case.previewBack": "Studi kasus",
        "case.previewLoading": "Memuat situs aslinya",
        "case.previewNote": "Situs asli, berjalan di dalam monitor. Scroll dan klik seperti biasa.",
        "case.newTab": "Buka di tab baru",
        "case.zoom": "Perbesar tangkapan layar",
        "case.zoomClose": "Tutup tangkapan layar",
        "case.count": "Project {n} dari {total}",

        "renders.next": "Scroll terus untuk render berikutnya",
        "renders.last": "Scroll terus untuk project GitHub",
        "mini.show": "Tampilkan pratinjau ruangan",
        "mini.hide": "Sembunyikan pratinjau ruangan",

        "target.guy": "Sapa Pandu",
        "target.guyWake": "Bangunkan Pandu",
        "target.cat": "Elus kucingnya",
        "target.catWake": "Bangunkan kucingnya",
        "target.lampOff": "Matikan lampu",
        "target.lampOn": "Nyalakan lampu",
        "target.radioPlay": "Putar radio lofi",
        "target.radioPause": "Jeda radio lofi",
        "target.morning": "Biar pagi datang",
        "target.night": "Tunggu sampai malam",
        "target.clock": "Jam berapa di sana?",
        "target.screen": "Lihat project Pandu",
        "target.frames": "Lihat render 3D Pandu",
        "target.mailbox": "Kirim surat ke Pandu",
        "target.bird": "Hus!",
        "name.clock": "Jam",
        "name.cat": "Kucing",
        "clock.line": "Sekarang jam {time} di Jakarta (WIB), jadi {doing}.",
        "clock.asleep": "dia lagi tidur (semoga)",
        "clock.breakfast": "dia lagi sarapan",
        "clock.work": "dia lagi kerja",
        "clock.side": "dia lagi ngerjain side project",
        "clock.blender": "dia lagi render sesuatu di Blender",
        "meow": "Mode meong! 🐾",
        "screen.title": "Karya pilihan",

        "sound.button": "Suara dan radio lofi",
        "sound.group": "Suara",
        "sound.kicker": "Radio lofi",
        "sound.press": "Tekan play",
        "sound.play": "Putar radio lofi",
        "sound.pause": "Jeda radio lofi",
        "sound.next": "Lagu berikutnya",
        "sound.mute": "Bisukan",
        "sound.unmute": "Nyalakan suara",
        "sound.volume": "Volume",
        "sound.sfx": "Efek suara ruangan",

        "weather.auto": "Otomatis",
        "weather.clear": "Cerah",
        "weather.rain": "Hujan",
        "weather.storm": "Badai",
        "weather.button": "Cuaca: {now}. Ganti ke {next}",
        "weather.buttonAuto": "Cuaca: otomatis, sesuai Jakarta sekarang ({live}). Ganti ke {next}",
    },
};

// The owner's lines in his speech bubble (Interact.js), by mood.
const LINES = {
    en: {
        here: [
            "Hi, I'm Pandu! 👋 Thanks for stopping by my portfolio. Scroll down to see what I've been building.",
            "I build web apps by day and 3D worlds in Blender and Roblox by night.",
            "The cat runs this room. I just work here. 🐈",
            "Like what you see? My contact details are at the bottom. Let's build something!",
        ],
        night: [
            "Hi, I'm Pandu! 👋 Still up, as you can see. Thanks for visiting my portfolio!",
            "Night is when the 3D renders happen. Scroll down to see a few.",
            "Okay, okay, I'll go to bed soon. 😄",
        ],
        lying: [
            "Oh, hi! 😴 Just resting my eyes. Thanks for visiting. Have a look around!",
            "Five more minutes... the portfolio is all yours. 💤",
        ],
        busy: [
            "Hi! 👋 Thanks for dropping by my portfolio!",
            "Busy busy. Scroll on, there's more below!",
        ],
        woken: [
            "Huh?! I wasn't asleep, I was... compiling. 😅",
            "Oh! You're back. I was just debugging with my eyes closed.",
        ],
        about: ["Hey, that's me! 👋 A bit about who I am, right here."],
        projects: ["My projects! Hang on, I'll take you there. 👉"],
    },
    id: {
        here: [
            "Hai, aku Pandu! 👋 Makasih udah mampir ke portofolioku. Scroll ke bawah buat liat apa aja yang udah aku bikin.",
            "Siang bikin web app, malam bikin dunia 3D di Blender sama Roblox.",
            "Yang punya kamar ini sebenarnya kucingnya. Aku cuma numpang kerja. 🐈",
            "Suka sama yang kamu liat? Kontakku ada di paling bawah. Yuk bikin sesuatu bareng!",
        ],
        night: [
            "Hai, aku Pandu! 👋 Masih melek, seperti yang kamu liat. Makasih udah mampir!",
            "Malam itu waktunya render 3D. Scroll ke bawah buat liat beberapa.",
            "Iya iya, bentar lagi tidur kok. 😄",
        ],
        lying: [
            "Eh, hai! 😴 Lagi istirahatin mata aja. Makasih udah mampir, silakan liat-liat!",
            "Lima menit lagi... portofolionya silakan dijelajahi. 💤",
        ],
        busy: [
            "Hai! 👋 Makasih udah mampir ke portofolioku!",
            "Lagi sibuk nih. Scroll terus, masih ada lagi di bawah!",
        ],
        woken: [
            "Hah?! Aku ga tidur kok, lagi... compiling. 😅",
            "Eh! Kamu balik. Tadi aku lagi debugging sambil merem.",
        ],
        about: ["Nah, itu aku! 👋 Sedikit cerita tentang diriku ada di sini."],
        projects: ["Ini project-projectku! Bentar, aku antar ke sana. 👉"],
    },
};

function initial() {
    try {
        const saved = localStorage.getItem(KEY);
        if (saved === "en" || saved === "id") return saved;
    } catch (e) { /* storage blocked */ }
    const nav = (navigator.languages && navigator.languages[0]) || navigator.language || "";
    return /^(id|ms)\b/i.test(nav) ? "id" : "en";
}

const listeners = new Set();

export const i18n = {
    lang: initial(),

    t(key, vars) {
        let s = (UI[this.lang] && UI[this.lang][key]) ?? UI.en[key] ?? key;
        if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
        return s;
    },

    // A strings table for a language other than the current one (render.js).
    table(lang) {
        return (key, vars) => {
            let s = UI[lang][key] ?? UI.en[key] ?? key;
            if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
            return s;
        };
    },

    lines(mood) {
        return (LINES[this.lang] || LINES.en)[mood] || LINES.en[mood];
    },

    on(event, fn) {
        if (event === "change") listeners.add(fn);
    },

    set(lang) {
        if (lang === this.lang) return;
        this.lang = lang;
        try { localStorage.setItem(KEY, lang); } catch (e) { /* storage blocked */ }
        this.applyStatic();
        listeners.forEach((fn) => fn(lang));
    },

    // Text and attributes marked in the page itself.
    applyStatic(root = document) {
        document.documentElement.lang = this.lang;
        root.querySelectorAll("[data-i18n]").forEach((el) => {
            const text = this.t(el.dataset.i18n);
            if (el.textContent.replace(/ /g, " ") === text) return;
            // Split into letters by the intro (convertDivsToSpans)? Keep it split, each
            // letter where the animation left it (the welcome line is hidden by then).
            const letter = el.querySelector(".animatedis");
            if (letter) {
                const style = letter.getAttribute("style");
                el.innerHTML = Array.from(text).map((ch) => (ch === " "
                    ? "<span>&nbsp;</span>"
                    : `<span class="animatedis"${style ? ` style="${style.replace(/"/g, "&quot;")}"` : ""}>${ch.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]))}</span>`)).join("");
                return;
            }
            el.textContent = text;
        });
        root.querySelectorAll("[data-i18n-attr]").forEach((el) => {
            el.dataset.i18nAttr.split(";").forEach((pair) => {
                const [attr, key] = pair.split(":");
                el.setAttribute(attr.trim(), this.t(key.trim()));
            });
        });
    },
};
