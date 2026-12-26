# Rhoel’s portfolio

Open index.html directly, or run `python3 -m http.server 8000` in this folder and open http://localhost:8000.

- Edit the text, project descriptions, certificate details and links in index.html.
- Replace assets/profile.jpg with another square portrait to update the photo.
- Change typography, spacing and responsive rules in css/style.css and css/mobile.css.
- js/flights.js controls the three background flights. Edit the flights array to change the banners. Use letters, spaces and exclamation marks. Keep messages under 21 characters for narrow phones.
- assets/landscape.png contains the original sprite sheet. The tufts array in js/world.js lists each grass and flower crop as [x, y, width, height]. drawPlant anchors each sprite at its bottom center.
- js/world.js projects a scroll-driven Three.js globe with a first-person trail onto a pixel canvas. The bundled Three.js r170 classes in vendor/scene.min.js provide the scene, group and vector transforms offline. If unavailable, the renderer uses equivalent trigonometry offline.
- js/navigation.js tracks the current section and animates the roadside billboards.
- The Projects sign lists Doors of Ibanag and Dookie Divers. Each inquiry link opens email with the game title as the subject.

To publish, serve this entire directory as a static site. Check the certificate descriptions and add individual titles, dates and links before sharing credentials.

## Trail animation

Projects and Education stand to the left of the trail, and Achievements stands to the right. The camera turn follows scroll position and stops immediately when scrolling stops. The native anchor links still jump directly to each stop. Reduced motion disables camera movement and ambient animation. The plane, birds, clouds, trees and meadow are drawn in js/world.js. The camera turn and reading distance live in js/navigation.js.

The cottage shares the final view with the contact billboard. Edit cottage() and drawCottage() in js/world.js to customize it.

The hill hides distant tree trunks until they cross the crest. The billboard uses crestMask() in js/navigation.js to follow the same projected terrain.

Trees and the cottage use roadsideOffset() in js/world.js. The sign moves as a single piece with fixed supports. The camera turns for reading, and the last bend leads to the cottage.

The inside post and grass tufts use trailEdge() to maintain their spacing from the path. The narrow contact layout places the sign above the cottage.

The background eases to 25% speed near each billboard. Adjust the slowdown in distanceAlongTrail() in js/navigation.js. Browser scrolling and anchor navigation stay native.

Draw order is based on planting latitude. layoutTrail() assigns billboard layers and paintPines() draws each tree between the appropriate signs, even before it crests the hill.

The mountain backdrop and ground shadows are drawn by mountains() and drawShadows() in js/world.js. Each contact shadow is clipped to the visible surface.

The Projects guide uses assets/guide.svg. Edit the thought in index.html and its scroll range in js/navigation.js.

## Mobile layout

Phone and tablet styles are in css/mobile.css. Short landscape displays keep the signs in normal document flow for touch scrolling. Portrait displays use the animated approach. Browser zoom remains enabled.

In portrait mode the sign stage shares the canvas animation frame. The stable viewport height determines scroll distances, and the sign posts account for the full bend when calculating ground clearance.
