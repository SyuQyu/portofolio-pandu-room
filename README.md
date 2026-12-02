# Pandu Utomo · Portfolio (3D room)

Scroll-driven 3D room portfolio built with Three.js, GSAP ScrollTrigger and Lenis on Vite.
The look and the room scene come from `portofolio-3d-website`; the content comes from
`portofolio-pandu-2023` and the CV.

```
npm install
npm run dev      # http://localhost:5173
npm run build    # static output in dist/
```

## Where things live

- `data/i18n.js` and `data/portfolio.id.js` - English / Indonesian (EN-ID button by the theme toggle; Indonesian-language browsers start in Indonesian). UI strings and the owner's lines are in i18n.js, the Indonesian portfolio text in portfolio.id.js (same shape as portfolio.js).
- `data/cases.js` - case studies for the selected work (a dialog, with a shareable `#case-<id>` link). The text (`case` in portfolio.js / portfolio.id.js) only uses facts on record (CV, work history, live sites, public repos); missing details are left out, not guessed.
- `public/cv/` - the CV as PDF in English and Indonesian, built from the LaTeX CV kept in the job-search repo (`cv_pandu_utomo_full.tex`, `cv_pandu_utomo_full_id.tex`). The download buttons pick the page's language.
- Day/night follows the time in Jakarta (WIB, night 18:00 to 06:00) unless switched by hand (held for the visit). Weather defaults to auto: Jakarta's current weather from Open-Meteo (a request from the visitor's browser to api.open-meteo.com, no key, every 15 minutes while auto).
- `Experience/World/Weather.js` - auto, clear, rain or storm (cloud button): rain streaks in a vertex shader, veiled light, rain and thunder sounds, lightning.
- `data/portfolio.js` - all copy: profile, experience, education, skills, selected work, Roblox worlds, 3D renders, contact.
- `data/projects.json` - GitHub project catalogue (curated list from the old site).
- `data/render.js` - turns the data into the four panels (About, Experience, My Work, Contact).
- `Experience/` - the Three.js scene: room model, camera moves per section, preloader intro, light/dark theme.
- `public/models/room.glb` - room model. Slimmed for phones with glTF-Transform: normal and metal/roughness maps on the small props (desk lamp, toy truck, vase, cable) folded into material factors, flat-colour maps replaced by colours, the remaining 10 textures at 256 px WebP, unused extra UV sets dropped, Draco geometry (2.6 MB to 344 KB). `public/textures/*.mp4` - videos on the PC screens and paintings (re-encoded to 640px, ~5 MB total).
- `public/models/cat.glb` - the cat that wanders the room (`Experience/World/Cat.js`). Source: "Starlit Mooncat", generated with Meshy AI by the site owner (FBX, 2.7 M triangles). Reduced in Blender to 5 k triangles, base colour 1024 px and normal 512 px WebP, metallic/roughness maps dropped. Rigged in Blender by script (spine, neck, head, 4 tail bones, 3 bones per leg; distance-based skin weights kept to each leg's own side) with a 1 s `walk`, a 3 s `idle` and two resting poses, `sit` and `lie`, set by bone directions; then resampled and Draco-compressed (493 KB).
- `public/models/guy.glb` - the room's owner (`Experience/World/Guy.js`): a blocky low-poly figure built and rigged by script in Blender (806 faces, rigid parts, no textures; 114 KB with Draco), with idle, walk, sit, lean, perch, lie, wave and sitwave clips. Looks after the owner's LinkedIn portrait (hair, skin, white shirt and black tie); pyjama colours at night. Not generated from or traced over the photo.
- Birds (`Experience/World/Birds.js`), the wardrobe's opening doors (`WardrobeDoors.js`) and the browser on the left monitor (`PcScreen.js`, a made-up search engine) are built in code; no asset files.
- Interactions (`Experience/World/Interact.js`): click or tap the owner, the cat, the desk lamp, the window, the clock, the monitor, the mailbox and the birds; heads follow the cursor (`HeadLook.js`); a laser dot for the cat (`Laser.js`); everyone dozes off after 30 s without input; type "meow" for the kitten easter egg (`KittenRain.js`, copies of the cat model). The envelope (`Letter.js`) and the laser dot are built in code.
- Sounds (`Experience/Utils/Sound.js`) and the lofi radio's music (`Experience/Utils/Lofi.js`: four generated tracks, chords, bass, drums, melody, vinyl crackle) are synthesised with Web Audio at run time; no sound or music files, nothing licensed. Effects are on by default and sound from the visitor's first click or tap; the music only plays when asked for (the speaker button's panel, or the radio on the low table, `Experience/World/Radio.js`, built in code).
- `public/image/` - screenshots, Roblox covers, company logos, 3D renders (webp, 1600px).
