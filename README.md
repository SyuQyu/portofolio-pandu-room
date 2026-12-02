# Pandu Utomo · Portfolio (3D room)

Scroll-driven 3D room portfolio built with Three.js, GSAP ScrollTrigger and ASScroll on Vite.
The look and the room scene come from `portofolio-3d-website`; the content comes from
`portofolio-pandu-2023` and the CV.

```
npm install
npm run dev      # http://localhost:5173
npm run build    # static output in dist/
```

## Where things live

- `data/portfolio.js` - all copy: profile, experience, education, skills, selected work, Roblox worlds, 3D renders, contact.
- `data/projects.json` - GitHub project catalogue (curated list from the old site).
- `data/render.js` - turns the data into the four panels (About, Experience, My Work, Contact).
- `Experience/` - the Three.js scene: room model, camera moves per section, preloader intro, light/dark theme.
- `public/models/room.glb` - room model. `public/textures/*.mp4` - videos on the PC screens and paintings (re-encoded to 640px, ~5 MB total).
- `public/models/cat.glb` - the cat that wanders the room (`Experience/World/Cat.js`). Source: "Starlit Mooncat", generated with Meshy AI by the site owner (FBX, 2.7 M triangles). Reduced in Blender to 5 k triangles, base colour 1024 px and normal 512 px WebP, metallic/roughness maps dropped. Rigged in Blender by script (spine, neck, head, 4 tail bones, 3 bones per leg; distance-based skin weights kept to each leg's own side) with a 1 s `walk`, a 3 s `idle` and two resting poses, `sit` and `lie`, set by bone directions; then resampled and Draco-compressed (493 KB).
- `public/models/guy.glb` - the room's owner (`Experience/World/Guy.js`): a blocky low-poly figure built and rigged by script in Blender (806 faces, rigid parts, no textures; 114 KB with Draco), with idle, walk, sit, lean, perch, lie, wave and sitwave clips. Looks after the owner's LinkedIn portrait (hair, skin, white shirt and black tie); pyjama colours at night. Not generated from or traced over the photo.
- Birds (`Experience/World/Birds.js`), the wardrobe's opening doors (`WardrobeDoors.js`) and the browser on the left monitor (`PcScreen.js`, a made-up search engine) are built in code; no asset files.
- `public/image/` - screenshots, Roblox covers, company logos, 3D renders (webp, 1600px).
