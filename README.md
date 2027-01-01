# Rhoel’s services site

A 3D advertisement for website, mobile app and game commissions. The stops are Services, My work (two signs), How it works, About and Start your project.

Open index.html directly, or run `python3 -m http.server 8000` in this folder and open http://localhost:8000. It works offline and needs no build step. To publish, serve this folder as a static site.

## Editing

- Text, project descriptions, certificates and links: index.html. The 3D signs resize to fit whatever you write.
- Portrait: replace assets/profile.jpg with another square photo.
- Projects: each .game block holds a square cover from assets/, a description and the tech used.
- Colors, type and responsive rules: css/style.css.
- Enquiry buttons: the mailto links in the #contact section open an email with a short form already filled in.
- Plane banners: the messages array in js/world.js.

After changing a css or js file, raise the ?v= number in index.html so phones fetch the new copy.

## How it works

- js/models.js builds the trees, cottage and other props from simple solids. js/figures.js holds the plane and the guide.
- js/world.js holds the light, terrain, planting and ambient motion. Sign positions are in signSpots, as [distance, side], one for each section after Home.
- js/trail.js moves the camera with the native page scroll. It places the real HTML signs in the scene with the camera's matrix. The canvas is above them. Distant and passing signs are pictures of the HTML; the sign you stop at opens a clear window to the real thing. This keeps memory use low enough for phones and in-app browsers.
- vendor/three.min.js is a bundle of the Three.js r169 classes the site uses.

Without WebGL the page is a plain column of signs. With reduced motion turned on, the camera moves straight from stop to stop and nothing else animates. Resolution drops automatically on slow devices.

## Model credits

The plane and guide are packed in js/figures.js. Recolour them in its two `colors` lists.

- Plane: ["plane 2" by Jake Blakeley](https://poly.pizza/m/amIu9ua-L0A), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), recoloured and resized. Keep the credit on the contact sign while this plane is used.
- Guide: ["Hoodie Character" by Quaternius](https://poly.pizza/m/gKLBoRsyKe), CC0 1.0, recoloured and resized.
