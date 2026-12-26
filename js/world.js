// An orthographic globe with a low-resolution canvas renderer for crisp pixel art.
// Use the local Three.js build so the globe also works offline.
const canvas = document.querySelector('#world');
const terrainContext = canvas.getContext('2d');
let ctx = terrainContext;

// One transparent pixel layer between adjacent HTML signs. Only the
// landscape moves. Each tree keeps its place in the draw order.
const treeLayers = Array.from(document.querySelectorAll('.billboard'), (_,index) => {
  const layer = document.createElement('canvas');
  layer.className = 'tree-layer';
  layer.setAttribute('aria-hidden','true');
  layer.style.zIndex = 2*index+2;
  document.body.append(layer);
  return layer.getContext('2d');
});
let signDepths = [];
// Short landscape screens reserve one side for the sign and one for scenery.
const compact = matchMedia('(orientation: landscape) and (max-height: 540px)');
const fixedSigns = matchMedia('(orientation: portrait) and (prefers-reduced-motion: no-preference)');
let trailHeight = innerHeight;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const ink = '#183b46';
let cameraTurn = 0, walkingDistance = 0, center;
let pixel, width, height, radius, horizon, angle, globe, vertex;

if (window.THREE) {
  const scene = new THREE.Scene();
  globe = new THREE.Group();
  scene.add(globe);
  vertex = new THREE.Vector3();
}

// Snap both edges to the pixel grid. Fractional canvas transforms would
// blend neighbouring rows, particularly on the sloping branches of the trees.
let originX = 0, originY = 0, zoom = 1, seconds = 0;
function rect(x, y, w, h, color) {
  const left = Math.round(x*zoom);
  const top = Math.round(y*zoom);
  ctx.fillStyle = color;
  ctx.fillRect(originX+left,originY+top,Math.round((x+w)*zoom)-left,
    Math.round((y+h)*zoom)-top);
}

// Longitude controls distance from the trail. Latitude runs along the route.
// Looking along Z gives us canvas coordinates without perspective distortion.
function project(longitude, latitude) {
  const ring = radius * Math.cos(longitude);
  const x = radius * Math.sin(longitude);
  let y = -ring * Math.cos(latitude + angle);
  if (globe) {
    vertex.set(x, -ring * Math.cos(latitude), ring * Math.sin(latitude));
    vertex.applyMatrix4(globe.matrixWorld);
    y = vertex.y;
  }
  return [center + x, horizon + radius + y];
}

function cloud() {
  rect(-36, 0, 72, 4, '#c9ebff');
  rect(-30, 4, 53, 2, '#c9ebff');
  for (const [left, top, span] of [[-35,-3,69],[-28,-8,46],[-21,-12,25],
    [-15,-17,18],[-11,-20,10],[7,-10,15],[11,-13,7],[19,-6,10]]) {
    rect(left, top, span, -top + 1, '#fffef6');
  }
  rect(-42, 0, 5, 2, 'white');
  rect(38, 0, 9, 2, 'white');
}

// A little prop plane and a loose flock cross the sky at different speeds.
function plane() {
  const navy = '#244663';
  const red = '#db5038';
  rect(-14,-1,26,5,navy);
  rect(-13,-6,3,6,navy);
  rect(-12,-5,2,6,red);
  rect(-10,-3,2,4,red);
  rect(-13,0,24,3,'#fff6dd');
  rect(-12,2,22,1,red);
  rect(0,-4,7,4,navy);
  rect(1,-3,4,3,'#94e2fc');
  rect(8,0,3,3,red);
  rect(-6,-1,10,2,red);
  rect(-7,-1,10,1,'#ffac52');
  rect(12,1,2,1,navy);
  const blade = 1 + Math.round(3*Math.abs(Math.sin(seconds*13)));
  rect(13,1-blade,1,2*blade+1,navy);
  rect(-2,4,2,2,navy);
  rect(5,4,2,2,navy);
}

let flightFloor, flightCeiling;
function skyTraffic() {
  for (let i=0; i<3; i++) {
    const x = width+35 - ((seconds/24 + .82)%1)*(width+70) + i*14;
    const y = height*(width<300 ? .59 : .225) + Math.sin(seconds*.7+i)*3 - i*5;
    const beat = Math.sin(seconds*5+i*1.8);
    for (let j=-4; j<=4; j++) {
      rect(x+j,y-Math.abs(j)*beat*.7,1,1,'#345972');
    }
  }
}

// Use a fixed seed so blades stay planted in the same spot as the world rolls.
function fraction(n) {
  const value = Math.sin(n*47.36)*37241;
  return value-Math.floor(value);
}

// Use the painted edge at the object's own depth, including the final
// curve to the cottage. All offsets here are in canvas pixels.
function trailEdge(t, side, house) {
  const latitude = Math.acos(1-t*(height-horizon)/radius)-angle;
  return pathAt(latitude,t,house) + side*(trailHalfWidth(t)+2);
}

function trailHalfWidth(t) {
  return 3 + t*width*.135;
}

// A tuft keeps its distance along the trail, side and verge spacing.
// Rotation brings it forward without rerolling or changing sides.
function grassPosition(i,house) {
  const distance = (fraction(i+93)*2 + angle)%2;
  const side = i%2 ? -1 : 1;
  const gap = 6 + fraction(i+3)*width*.51;
  const ring = Math.sqrt(radius*radius-gap*gap);
  const y = horizon + radius - ring*Math.cos(distance);
  const t = (y-horizon)/(height-horizon);
  if (t<.03 || t>1) return null;
  const x = trailEdge(t,side,house)+side*gap;
  if (x<0 || x>width || y*pixel<groundAt(x*pixel,0)) return null;
  return {x,y,distance,t};
}

// Source rectangles in the original transparent sheet, in pixels.
const foliage = new Image();
foliage.onload = () => draw();
foliage.src = 'assets/landscape.png';
const trees = [[35,390,26,34], [67,342,26,34], [35,342,26,34]];
const tufts = [[19,166,10,4], [36,164,8,7], [68,180,9,8]];

// Shear around the bottom center so only the tips move in the wind.
function drawPlant(tile,x,y,scale,sway) {
  const [sx,sy,w,h] = tile;
  const rows = Math.max(1,Math.round(h*scale));
  const half = Math.max(1,Math.round(w*scale/2));
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(x),Math.round(y));
  ctx.transform(1,0,-sway/rows,1,0,0);
  ctx.drawImage(foliage,sx,sy,w,h,-half,-rows,half*2,rows);
  ctx.restore();
}

function meadow(house) {
  const count = Math.round(width*.6);
  for (let i=0;i<count;i++) {
    const tuft = grassPosition(i,house);
    if (!tuft) continue;
    const {x,y,distance,t} = tuft;
    const size = Math.round(1+Math.min(distance*3,t*4));
    const lean = Math.round(Math.sin(seconds*2+x*.1)*.8);
    if (foliage.naturalWidth && size >= 2) {
      const tile = i%9 === 0 ? tufts[2] : tufts[Math.floor(i/2)%2];
      drawPlant(tile,x,y,.3+size*.16,lean*.7);
      continue;
    }
    const shade = i%3 ? '#4c9d60' : '#c1e98c';
    rect(x-2,y,5,1,'#68b36a');
    rect(x,y-size,1,size,shade);
    rect(x+lean,y-size-1,1,1,shade);
    rect(x-2,y-size*.6,1,Math.ceil(size*.6),shade);
    rect(x+2,y-size*.7,1,Math.ceil(size*.7),shade);
    if (size>2 && i%8===0) {
      rect(x+lean-1,y-size-2,3,2,'#fff8db');
      rect(x+lean,y-size-1,1,1,'#ffb442');
    }
  }
}

function sky() {
  const scale = Math.max(.55, width / 450);
  // Keep clouds along the edges, away from the introduction.
  const drift = Math.sin(seconds*.19) * width*.04;
  sprite(cloud,width*.075 + drift,height*.31,scale);
  sprite(cloud,width*.92 + Math.sin(seconds*.15 + 2)*width*.045,height*.24,scale*.84);
  skyTraffic();
  mountains();
  // Cross the gap below the introduction, then use the sky under the nav.
  const altitude = Math.max(flightCeiling,flightFloor-scrollY/pixel);
  flyPlanes(altitude);
}

// Distant peaks move less than the foreground when the camera turns.
// The low central valley leaves room for the introduction and sign faces.
function mountains() {
  const pan = (center-width/2)/width;
  const peaks = [
    [-.08,.25,.14], [.09,.24,.19], [.24,.19,.115], [.39,.15,.065],
    [.62,.17,.085], [.76,.22,.145], [.905,.22,.205], [1.06,.20,.12]
  ];
  const relief = Math.min(height,width*.98);
  for (let x=0;x<width;x++) {
    const u = x/width - pan*.065;
    let highest = 0, ridgeDepth, snow, capHeight;
    for (const [summit,span,rise] of peaks) {
      const slope = (u-summit)/span;
      const altitude = rise*(1-Math.abs(slope));
      if (altitude<=highest) continue;
      highest = altitude;
      // The shaded face widens toward the foot of each peak.
      ridgeDepth = Math.max(0,(-slope*.34-rise+altitude)*relief);
      const ridge = ridgeDepth === 0;
      const snowline = rise*(.79+.055*Math.sin(u*193)+.03*Math.sin(u*334));
      capHeight = (altitude-snowline)*relief;
      snow = rise>.14 && capHeight>0 ? (ridge ? '#c3e6ed' : '#f1fcfa') : null;
    }
    const crags = Math.sin(u*116)*.006 + Math.sin(u*219)*.003;
    const y = horizon-Math.round((highest+crags)*relief);
    rect(x,y,1,height,'#75afc8');
    if (ridgeDepth>0) rect(x,y,1,ridgeDepth,'#9bcddc');
    if (snow) rect(x,y,1,Math.max(1,Math.round(capHeight)),snow);
  }

  for (let layer=0;layer<2;layer++) {
    for (let x=0;x<width;x+=2) {
      const u = x/width - pan*(.12+layer*.07);
      const hill = .043 + Math.cos(u*12+layer*2)*.022 + Math.sin(u*24+layer)*.009;
      rect(x,horizon-relief*(hill-layer*.038),2,height,layer ? '#84c4ae' : '#74b9bf');
    }
  }
}

// Rasterize soft-edged, stepped shadows on the ground layer. Constrain each
// scanline to the globe so no part of a shadow spills into the valley.
function groundShadow(x,y,span,depth) {
  if (y>height+depth || y<horizon) return;
  const rows = Math.max(1,Math.round(depth));
  for (let dy=-rows;dy<=rows;dy++) {
    const row = Math.round(y)+dy-horizon;
    if (row<1) continue;
    const rim = Math.sqrt(row*(2*radius-row));
    const half = span*Math.sqrt(1-(dy/(rows+.5))**2);
    const mid = x+span*.28+dy*.6;
    const left = Math.max(Math.ceil(center-rim),Math.round(mid-half));
    const right = Math.min(Math.floor(center+rim),Math.round(mid+half));
    if (right>left) rect(left,horizon+row,right-left,1,'rgba(24,75,60,.21)');
  }
  const rim = Math.sqrt((y-horizon)*(2*radius-y+horizon));
  const contactLeft = Math.max(center-rim,x-span*.38);
  const contactRight = Math.min(center+rim,x+span*.38);
  if (contactRight>contactLeft) {
    rect(contactLeft,y,contactRight-contactLeft,Math.max(1,rows*.5),'rgba(24,57,52,.28)');
  }
}

const postShadows = [];
function drawShadows(visible,house) {
  for (const item of visible) {
    if (item.near) groundShadow(item.x,item.y,15*item.scale,3.3*item.scale);
  }
  if (house && house.rise===1) groundShadow(house.x,house.y,38*house.scale,5*house.scale);
  for (const post of postShadows) groundShadow(post.x,post.y,post.size,post.size*.24);
}

const meadowColors = ['#a0db88','#9bd886','#96d483','#91d181',
  '#8dce80','#89cb7f','#85c87e','#80c67d'];

// Draw the globe in horizontal strips, widening the path toward the viewer.
function terrain(house) {
  for (let row = 0; row < height - horizon; row++) {
    const half = Math.sqrt(row * (2*radius-row));
    const grass = row < 3 ? '#c2e990' : meadowColors[Math.min(7,Math.floor(row*8/(height-horizon)))];
    rect(center-half, horizon+row, half*2, 1, grass);
  }

  const depth = height - horizon;
  // As the door comes over the hill the path ends at its step.
  const firstRow = house ? Math.round((house.y-horizon)*house.rise) : 0;
  for (let row = firstRow; row < depth; row++) {
    const t = row / depth;
    // Invert the globe projection so every bend travels with the terrain.
    const lat = Math.acos(1-row/radius) - angle;
    const x = pathAt(lat,t,house);
    const size = trailHalfWidth(t);
    rect(x-size-2,horizon+row,size*2+4,1,'#dab578');
    rect(x-size,horizon+row,size*2,1,'#ffe1a6');
  }
}

// The last bend leads to the step. Grass uses this same centerline.
function pathAt(lat,t,house) {
  const x = trailCenter(lat,t);
  if (!house) return x;
  const start = (house.y-horizon)*house.rise/(height-horizon);
  const join = Math.max(0,Math.min(1,(t-start)/.48));
  return x + (house.x-x)*house.rise*(1-depthGrowth(join));
}

// Distance from the trail center grows faster than the path's half-width.
// Trees and the cottage share this projection in canvas coordinates.
function roadsideOffset(start, depth) {
  return start + width*.32*depth;
}

function depthGrowth(depth) {
  return depth*depth*(3-2*depth);
}

// Center the near end of the road as the camera follows each turn.
function trailCenter(lat,t) {
  const sway = Math.sin(lat*5-1) * Math.min(width*.065,(height-horizon)*.4);
  // Leave a short straight stretch where the trail crosses the skyline.
  const bend = Math.max(0, Math.min(1,(t-.09)/.91));
  return center + sway * Math.sin(Math.PI*bend)**2;
}

// Pixel sprites are drawn from bottom center so their feet stay on the sphere.
function tree(phase) {
  const wind = Math.sin(seconds*1.65 + phase) * 2.3;
  if (foliage.naturalWidth) {
    const variant = fraction(phase+17);
    const tile = trees[variant < .2 ? 2 : variant < .55 ? 1 : 0];
    drawPlant(tile,originX,originY,zoom*1.2,wind*zoom);
    return;
  }
  // Keep the original pines as a fallback while the sheet loads.
  rect(-4,-1,9,2,ink);
  rect(-3,-16,7,16,ink);
  rect(-2,-14,4,13,'#955234');
  rect(-2,-10,2,9,'#d99044');
  for (let i=0; i<3; i++) {
    const size = 15-i*3;
    const base = -9-i*9;
    for (let j=0; j<size+5; j++) {
      const w = size-Math.floor(j*size/(size+5));
      const left = -w + Math.round(wind * ((j-base)/40)**2);
      rect(left,base-j,2*w+1,1,ink);
      if (j<2 || w<3) continue;
      rect(left+2,base-j,2*w-3,1,'#187557');
      rect(left+2,base-j,w,1,'#42ac50');
      rect(left+2,base-j,Math.max(1,w*.45),1,'#a1dc45');
    }
  }
}

// The front step is the sprite origin. Keep it on the centerline of the path.
function cottage() {
  const wood = '#583636';
  const trim = '#a55b38';
  const light = '#fff0ac';

  // Smoke drifts away from the chimney in small pixel clusters.
  for (let i=0;i<4;i++) {
    const age = (seconds*.21+i/4)%1;
    const x = 19 + age*14 + Math.sin(age*9)*2;
    const y = -49 - age*21;
    const puff = 2 + age*4;
    const color = 'rgba(255,253,237,' + (.85*(1-age)) + ')';
    rect(x-puff,y,puff*2,puff,color);
    rect(x-puff/2,y-2,puff,2,color);
  }
  rect(15,-48,9,23,wood);
  rect(17,-47,5,17,'#b65139');
  rect(14,-50,11,4,wood);
  rect(15,-49,9,2,'#ed8150');

  // Timber frame, foundation and pitched tiled roof.
  rect(-29,-29,58,29,wood);
  rect(-26,-26,52,22,'#f7c888');
  rect(-27,-5,54,3,'#aa7353');
  for (let x=-24;x<=24;x+=8) rect(x,-5,1,3,wood);
  for (let i=0;i<29;i++) {
    const w = 2+Math.floor(i*1.12);
    rect(-w,i-55,2*w+1,1,wood);
    if (i>1 && i<27) rect(-w+2,i-55,2*w-3,1,i%5===0?'#ac4434':'#df6340');
    if (i>9) rect(-w+10,i-55,2*w-19,1,wood);
    if (i>12) rect(-w+13,i-55,2*w-25,1,'#f7c888');
  }
  rect(-2,-41,4,15,trim);
  rect(-27,-28,54,3,wood);
  rect(-5,-38,10,10,wood);
  rect(-3,-36,6,6,light);
  rect(0,-36,1,6,trim);
  rect(-3,-33,6,1,trim);

  // Warm panes, shutters, and window boxes.
  for (const x of [-17,17]) {
    rect(x-8,-21,16,12,'#356655');
    rect(x-6,-22,12,14,wood);
    rect(x-4,-20,8,10,'#ffa83e');
    rect(x-4,-20,8,7,light);
    rect(x,-20,1,10,trim);
    rect(x-4,-16,8,1,trim);
    rect(x-7,-10,14,3,trim);
    for (let j=-5;j<=5;j+=3) {
      rect(x+j,-12,3,3,'#498444');
      rect(x+j,-13,2,2,j%2?'#ff7657':'#fff4ca');
    }
  }
  rect(-8,-22,16,21,wood);
  rect(-6,-20,12,19,'#296159');
  rect(-4,-18,8,7,wood);
  rect(-3,-17,6,5,light);
  rect(3,-9,2,2,'#ffce52');
  rect(-10,-2,20,3,wood);
  rect(-11,1,22,2,'#ba845c');
}

const contactStop = document.querySelector('#contact');
// Start on the far side of the crest and approach the last bend on the
// left verge. Keep the front step and the end of the path at one point.
function cottagePosition() {
  const position = (contactStop.offsetTop-scrollY) / trailHeight;
  if (position >= .77) return null;
  const stacked = innerWidth <= 1100 || reduced.matches;
  const rise = reduced.matches ? 1 : depthGrowth(Math.min(1,(.77-position)/.29));
  const near = reduced.matches ? 1 : depthGrowth(Math.max(0,Math.min(1,(.48-position)/.42)));
  const t = (.08 + near*.23) * (stacked ? 1.25 : 1);
  const row = t*(height-horizon);
  const lat = Math.acos(1-row/radius)-angle;
  const verge = roadsideOffset(width*.084,t);
  const offset = compact.matches ? width*.27 : stacked ? verge*.43 : verge;
  const x = trailCenter(lat,t)-offset;
  const size = compact.matches ? height/126 : stacked ? Math.min(width/163,height/260) : Math.min(width/138,height/185);
  const scale = size*(.44+.56*depthGrowth(near));
  const crest = groundAt(x*pixel,0)/pixel;
  const y = Math.max(crest+3,horizon+row);
  return {x,y,scale,rise};
}

function drawCottage(house) {
  if (!house) return;
  const {x,y,scale,rise} = house;
  ctx.save();
  if (rise<1) {
    ctx.beginPath();
    ctx.rect(0,0,width,y);
    ctx.clip();
  }
  sprite(cottage,x,y+(1-rise)*78*scale,scale);
  ctx.restore();
}

function sprite(drawSprite,x,y,scale) {
  originX = Math.round(x);
  originY = Math.round(y);
  zoom = scale;
  drawSprite();
  originX = originY = 0;
  zoom = 1;
}

// Scrolling only rotates the globe. Moving the horizon as well would
// make nearby roots slide uphill at the start of the walk.
function updateCamera() {
  center = width * (.5 - (reduced.matches ? 0 : cameraTurn * .19));
  angle = reduced.matches ? 0 : walkingDistance * .55;
  if (globe) {
    // Canvas Y points down. Negative X rotation advances latitude toward us.
    globe.rotation.x = -angle;
    globe.updateMatrixWorld();
  }
}

// Find the point on the visible hemisphere below a screen-space post.
// Each post has its own longitude, so the feet follow the curve independently.
function groundAt(screenX, distance) {
  const dx = screenX/pixel - center;
  const longitude = Math.asin(Math.max(-1, Math.min(1,dx/radius)));
  const [,y] = project(longitude,distance-angle);
  return y*pixel;
}

function draw() {
  ctx.clearRect(0,0,width,height);
  updateCamera();
  sky();
  const house = cottagePosition();
  const visible = projectPines(house);

  // Paint the far trees first. The hill covers their lower branches and
  // trunks until their anchors cross the crest onto the visible hemisphere.
  paintPines(visible,false);
  terrain(house);
  drawShadows(visible,house);
  meadow(house);
  paintPines(visible,true);
  drawCottage(house);
}

// Each anchor is a permanent child of the rotating Three.js globe.
// Replant only on a viewport resize, never when approaching a sign.
const pines = [];
function plantPines() {
  pines.length = 0;
  if (globe) globe.clear();
  for (let i=-14; i<=6; i++) {
    const seedLatitude = i*.285 + .13;
    const side = i%2 ? -1 : 1;
    // Keep a clearing on the side occupied by each sign.
    // Set the trunk location when planting, never during an approach.
    const stop = signDepths.find((depth,index) =>
      side === (index%2 ? 1 : -1) &&
      seedLatitude > depth-.04 && seedLatitude < depth+.25
    );
    const latitude = stop === undefined ? seedLatitude : stop-.12;
    const verge = stop === undefined ? .115 : .235;
    const x = side * width * (verge + fraction(i+27)*.065);
    const longitude = Math.asin(x/radius);
    const ring = Math.sqrt(radius*radius - x*x);
    const anchor = globe ? new THREE.Group() : null;
    if (anchor) {
      anchor.position.set(x,-ring*Math.cos(latitude),ring*Math.sin(latitude));
      globe.add(anchor);
    }
    pines.push({anchor,latitude,longitude,phase:i*2.4,size:.85+.3*fraction(i+74)});
  }
}

function projectPines(house = null) {
  const visible = [];
  for (const pine of pines) {
    const distance = pine.latitude + angle;
    if (Math.abs(distance) > Math.PI/2) continue;
    let x,y;
    if (pine.anchor) {
      vertex.setFromMatrixPosition(pine.anchor.matrixWorld);
      x = center + vertex.x;
      y = horizon + radius + vertex.y;
    } else {
      [x,y] = project(pine.longitude,pine.latitude);
    }
    // Measure approach from this tree's own crest to the bottom of the
    // viewport. Scale around the root, keeping the contact shadow in place.
    const crest = horizon + radius * (1 - Math.cos(pine.longitude));
    const near = distance < 0 ? 0 : Math.min(1, Math.max(0, (y-crest) / Math.max(1,height-crest)));
    // Expand the verges with depth just like the widening path. Keep
    // each tree's original offset at the crest, then follow the same bend
    // as the road so a turn cannot pull the trunk toward the trail.
    if (distance >= 0) {
      const depth = height-horizon;
      const t = Math.min(1,(y-horizon)/depth);
      const lat = Math.acos(1-t*depth/radius)-angle;
      const side = Math.sign(pine.longitude);
      const verge = roadsideOffset(Math.abs(x-center),(y-crest)/depth);
      // Follow the same bend as the grass and the last stretch of path.
      const bend = pathAt(lat,t,house)-center;
      // Blend in the bend after the roots cross the horizon. A trunk that
      // moves out onto the slope must still touch the projected ground.
      x = center + side*verge + bend*depthGrowth(Math.min(1,distance/.24));
      if (Math.abs(x-center)<radius) {
        const ground = horizon+radius-Math.sqrt(radius**2-(x-center)**2);
        y = Math.max(y,Math.ceil(ground)+1);
      }
    }
    const growth = depthGrowth(near);
    const base = pine.size * Math.min(1.2,width/270) *
      (.53 + .92*Math.max(0,Math.sin(distance)));
    const scale = base * (1 + .85 * growth);
    if (y-45*scale > height || x+19*scale<0 || x-19*scale>width) continue;
    visible.push({pine,x,y,scale,near:distance>=0});
  }
  return visible.sort((a,b)=>a.pine.latitude-b.pine.latitude);
}

function paintPines(visible,near) {
  if (!near) {
    // Clip distant crowns to the same hill in every layer. A tree can
    // cross the crest without changing its order relative to a sign.
    for (const layer of treeLayers) {
      layer.clearRect(0,0,width,height);
      layer.save();
      layer.beginPath();
      layer.rect(0,0,width,height);
      layer.arc(center,horizon+radius,radius,0,Math.PI*2);
      layer.clip('evenodd');
    }
  }
  for (const item of visible) {
    if (item.near !== near) continue;
    // A higher latitude is closer. Compare permanent trail locations,
    // never animated post bottoms or the tips of swaying branches.
    const rank = !compact.matches && !reduced.matches
      ? signDepths.filter(lat => lat < item.pine.latitude).length : 0;
    ctx = treeLayers[rank-1] || terrainContext;
    sprite(() => tree(item.pine.phase),item.x,item.y,item.scale);
  }
  if (!near) treeLayers.forEach(layer => layer.restore());
  ctx = terrainContext;
}

// Measure the stable viewport independently of the collapsible browser bar.
// Paint to the large viewport so newly exposed pixels still show terrain.
const viewportProbe = document.createElement('div');
viewportProbe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;width:100svh;height:100lvh';
document.body.append(viewportProbe);
function resize() {
  trailHeight = fixedSigns.matches ? viewportProbe.offsetWidth || innerHeight : innerHeight;
  const sceneHeight = fixedSigns.matches ? viewportProbe.offsetHeight || innerHeight : innerHeight;
  if (width && canvas.dataset.viewport === [innerWidth,sceneHeight,trailHeight,devicePixelRatio].join()) return;
  canvas.dataset.viewport = [innerWidth,sceneHeight,trailHeight,devicePixelRatio].join();
  // Each canvas pixel covers an integer number of physical display pixels.
  const ratio = devicePixelRatio || 1;
  pixel = Math.round(Math.max(2,innerWidth/500)*ratio)/ratio;
  width = canvas.width = Math.ceil(innerWidth/pixel);
  height = canvas.height = Math.ceil(sceneHeight/pixel);
  canvas.style.width = width*pixel + "px";
  canvas.style.height = height*pixel + "px";
  for (const layer of treeLayers) {
    layer.canvas.width = width;
    layer.canvas.height = height;
    layer.canvas.style.width = canvas.style.width;
    layer.canvas.style.height = canvas.style.height;
  }



  // Allow space for the portrait and buttons even on short displays.
  const actions = document.querySelector(".actions");
  const introBottom = actions.getBoundingClientRect().bottom + scrollY;
  flightCeiling = document.querySelector('header').getBoundingClientRect().bottom/pixel + 10;
  flightFloor = introBottom/pixel + 14;
  const clearance = 24;
  horizon = Math.round(Math.min(height*.72, Math.max(height*.65, introBottom/pixel + clearance)));
  // Leave ground below the outside foot even on a wide, short viewport.
  radius = Math.max(width*1.08,height*.62,width*width*.39/(height-horizon));
  plantPines();
  draw();
}

// The small movements read best at a low frame rate. Scrolling still
// renders on the next display frame, independently of the ambient motion.
let previous = 0, dirty = true, frame;
function animate(time) {
  if (reduced.matches || document.hidden) {
    seconds = 0;
    draw();
    return;
  }
  if (dirty || time - previous >= 65) {
    // Sample scroll once per frame for both HTML and canvas layers.
    if (dirty && typeof revealStops === 'function') revealStops();
    seconds = time / 1000;
    previous = time;
    dirty = false;
    draw();
  }
  frame = requestAnimationFrame(animate);
}

function updateMotion() {
  cancelAnimationFrame(frame);
  seconds = 0;
  dirty = true;
  if (reduced.matches) draw();
  else if (!document.hidden) frame = requestAnimationFrame(animate);
}

addEventListener('scroll', () => {
  dirty = true;
  if (reduced.matches) draw();
}, {passive:true});
addEventListener('resize',resize);
fixedSigns.addEventListener('change',resize);
document.addEventListener('visibilitychange',updateMotion);
reduced.addEventListener('change',updateMotion);
resize();
updateMotion();
