// Indonesian text for portfolio.js. Same shape as the English data, only the fields that
// change; content("id") lays it over the English (arrays item by item). Job titles,
// product names and tools stay in English, as they are in Indonesian CVs. Dates are
// translated in portfolio.js.
export default {
    profile: {
        intro: "Selamat datang di portofolio saya!",
        tagline: "Ide jadi nyata. Dunia jadi hidup.",
        lead: "Saya full-stack developer yang juga modeling, lighting, dan render di Blender, jadi produk yang saya bangun dan dunia di baliknya bicara dengan bahasa yang sama.",
        body: "Saya membangun aplikasi web dengan React, Next.js, dan Node.js, lalu membuat environment di Blender dan Roblox. Dari database sampai render akhir, saya peduli cara sesuatu bekerja dan rasanya saat dipakai.",
        facts: [
            ["Sekarang"],
            ["Studi", "S1 Informatika, UPN Veteran Jakarta"],
            ["Hasil", "IPK 3,9 / 4,0 · 2021 sampai 2025"],
            ["Domisili", "Indonesia · kerja bareng tim dari mana saja"],
        ],
    },
    contact: [{}, {}, {}, {}, {}, {}, {}, { label: "Domisili", value: "Indonesia · siap kerja remote" }],
    work: [
        {
            positions: [{
                points: [
                    "Melacak dan memperbaiki bug, merilis peningkatan fitur kecil, dan membereskan masalah konfigurasi dan integrasi di sisi pelanggan.",
                    "Merapikan dan merawat prompt AI supaya kualitas jawabannya lebih baik, dan ikut menyiapkan update progres dan presentasi internal.",
                ],
            }],
        },
        {
            positions: [{
                points: [
                    "Mengubah desain dari tim UI/UX jadi website perusahaan yang baru, lalu memindahkan situs lama ke versi baru lengkap dengan koneksi backend-nya.",
                    "Membereskan bug front-end dan back-end supaya situs baru tetap stabil, dan mempresentasikan progres ke tim.",
                ],
            }],
        },
        {
            meta: "Freelance · Bekasi, Jawa Barat · Remote",
            positions: [{}, {
                points: [
                    "Merancang dan membangun dashboard admin OILS (One Integrated Logistic System) dengan Next.js dan Tailwind CSS untuk Patra Logistik, anak perusahaan logistik PT Pertamina (Persero).",
                    "Merilis 15+ endpoint REST yang diuji lewat Postman, dan UI responsif untuk staf operasional di desktop, tablet, dan HP.",
                    "Bekerja dalam tim tiga orang dengan alur merge request di GitLab.",
                ],
            }],
        },
        {
            positions: [{
                points: [
                    "Membangun dashboard interaktif untuk pemerintah guna memantau dan menganalisis data hutan, dengan antarmuka Nuxt.js yang responsif.",
                    "Mengintegrasikan pengolahan data geospasial dengan PostGIS dan PostgreSQL, dan membuat visualisasi peta 3D kawasan hutan.",
                ],
            }],
        },
        {
            positions: [{
                points: ["Membangun UI produk iklan franchise dengan Next.js, Tailwind, dan shadcn/ui, sekaligus layanan backend, API, dan database-nya."],
            }],
        },
        {
            positions: [{
                points: ["Membuat UI dengan React.js, membangun API Express.js dari rancangan database, lalu me-refactor sisi depan dan belakang supaya lebih cepat dan gampang dirawat."],
            }],
        },
        {
            positions: [{
                points: ["Membangun website akomodasi untuk PON XX 2020 dengan antarmuka React.js dan API Express.js."],
            }],
        },
    ],
    education: [
        {
            degree: "S1 Informatika · IPK 3,9 / 4,00",
            note: "Staf Project & Research di Kelompok Studi Mahasiswa Android (2022 sampai 2023): menyusun materi belajar, merancang hackathon, dan jadi mentor back-end di klub studi.",
        },
        { degree: "Rekayasa Perangkat Lunak" },
    ],
    skills: {
        soft: ["Public speaking", "Kepemimpinan", "Kerja tim"],
    },
    selectedWork: [
        {
            summary: "One Integrated Logistic System: pemantauan armada, laporan harian, dispatch, dan status dokumen untuk armada truk tangki.",
            alt: "Dashboard armada OILS: jumlah truk tangki, total trip dan volume, performa loading order, dan status dokumen.",
            note: "Sistem klien, tidak ditautkan ke publik.",
        },
        {
            client: "Situs perusahaan",
            summary: "Sewa alat berat dan pendukung konstruksi: situs perusahaan dua bahasa dengan mode gelap.",
            alt: "Beranda PT Mitra Kawan Bersama dengan hero ekskavator dan truk.",
        },
        {
            client: "Situs korporat",
            summary: "Otoritas global wisata halal: rating, riset pasar, dan akreditasi destinasi.",
            alt: "Beranda CrescentRating dengan hero biru tua dan angka ukuran pasar.",
        },
        {
            client: "Tool internal",
            summary: "Penjadwalan meeting untuk staf, manajer, dan HR: masuk pakai ID karyawan, lalu pesan dan lihat jadwal meeting.",
            alt: "Kartu masuk HR Scheduler dengan pilihan Staff & Managers / HR Access.",
            note: "Tool internal, tidak ditautkan ke publik.",
        },
        {
            client: "Situs perusahaan",
            summary: "Profil perusahaan untuk kontraktor mekanikal, elektrikal, plumbing, dan VAC.",
            alt: "Beranda PT Mega Nusa Indonesia di atas foto proyek.",
        },
    ],
    renders: [
        { title: "Koridor Arsitektural", kind: "Desain Environment" },
        { title: "Gua Kristal", kind: "Adegan Fantasi" },
        { title: "Lanskap Taman", kind: "Environment Luar Ruang" },
        { title: "Dapur Modern", kind: "Arsitektur Interior" },
        { title: "Varian Dapur", kind: "Arsitektur Interior" },
        { title: "Environment Karakter", kind: "Aset Game" },
        { title: "Ruang Tamu Modern", kind: "Desain Interior" },
        { title: "Ruang Kerajaan", kind: "Arsitektur Fantasi" },
        { title: "Environment Sci-Fi", kind: "Desain Game" },
        { title: "Gerbang Arsitektural", kind: "Desain Environment" },
        { title: "Ruang Takhta Abad Pertengahan", kind: "Interior Fantasi" },
        { title: "Desain Transportasi", kind: "Modeling Kendaraan" },
    ],
};
