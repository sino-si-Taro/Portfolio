// Native anchors keep the trail usable with the keyboard and browser history.
const sections = [...document.querySelectorAll('section')];
const links = document.querySelectorAll('nav a');

function updateLocation() {
  const current = sections.filter(section =>
    section.getBoundingClientRect().top <= innerHeight / 2
  ).pop();
  for (const link of links) {
    if (link.hash === '#' + current.id) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}

addEventListener('scroll', updateLocation, { passive: true });
updateLocation();

// Each stop has an approach, a still reading interval and a departure.
// Scrolling backwards retraces the same camera movement.
const stops = sections.slice(1);
function smooth(value) {
  const t = Math.max(0, Math.min(1,value));
  return t*t*(3-2*t);
}

// Integral of a smooth speed ramp. Computing distance from the absolute
// scroll position keeps wheel, touch, reverse scrolling and anchors in sync.
function rampDistance(x, duration) {
  if (x <= 0) return 0;
  if (x >= duration) return x-duration/2;
  const t = x/duration;
  return duration*t*t*t*(1-t/2);
}

function distanceAlongTrail(y = scrollY) {
  const scroll = Math.max(0,y)/innerHeight;
  let distance = scroll;
  for (const section of stops) {
    const relative = scroll-section.offsetTop/innerHeight;
    // Ease down to a quarter pace while the sign is in reading position.
    const slowing = rampDistance(relative+.41,.25);
    const leaving = rampDistance(relative-.10,.23);
    distance -= .75*(slowing-leaving);
  }
  return distance;
}

// Match the HTML sign's clipping edge to the curved canvas terrain.
// Use section-relative coordinates because the face itself is in perspective.
function crestMask(top, clearance) {
  const edge = [];
  for (let step=0; step<=48; step++) {
    const x = innerWidth*step/48;
    const y = groundAt(x,0)-top + clearance;
    edge.push(x+'px '+y+'px');
  }
  return 'polygon(0 -100vh, '+edge.join(', ')+', 100% -100vh)';
}

// Lay out each sign relative to the road before turning the camera.
// The same pan then moves the sign, grass, trees and road together.
function revealStops() {
  const screen = innerHeight;
  const visible = [];
  walkingDistance = distanceAlongTrail();
  cameraTurn = 0;
  updateCamera();
  const house = cottagePosition();

  for (const [index,section] of stops.entries()) {
    const board = section.querySelector('article');
    const top = section.getBoundingClientRect().top;
    const position = top/screen;
    const bottom = board.offsetTop+board.offsetHeight;
    const overflow = Math.max(0,bottom/screen-.9);
    const contact = section.id === 'contact';
    const approach = smooth((.6-position)/.48);
    const passed = contact ? 0 : smooth((-position-overflow-.08)/.31);
    // The guide shares the sign's transform. Reveal the thought only up close.
    if (section.id === 'projects') {
      const close = smooth((.30-position)/.15)*(1-smooth((-position-.08)/.10));
      board.style.setProperty('--thought',reduced.matches || compact.matches ? 1 : close);
    }
    const active = compact.matches || (position < .83 && passed < 1);
    section.style.clipPath = 'none';
    board.style.setProperty('--visibility',active ? 1 : 0);
    board.style.pointerEvents = !compact.matches && !reduced.matches && (!active || position>.48) ? 'none' : '';
    if (compact.matches || reduced.matches) {
      if (Math.abs(position)<1) visible.push({board,section,position,scale:1,staticSign:true});
      continue;
    }
    if (!active) continue;

    const side = 1;
    const stacked = contact && innerWidth <= 1100;
    const scale = .18+.82*approach+.18*passed;
    const post = board.querySelector('.post');
    const postOffset = (board.clientWidth/2-post.offsetLeft)*scale;
    const postHeight = (8+post.offsetHeight)*scale;
    const readScroll = Math.min(overflow,Math.max(0,-position-.08))*screen;
    const face = smooth((.83-position)/.26);
    const uncover = smooth((.62-position)/.18);
    const buried = horizon*pixel+(1-face)*(board.offsetHeight*.2+30);
    const base = buried+(bottom-readScroll-buried)*uncover;
    const exit = screen+board.offsetHeight*1.18+18;
    // Project the feet onto the same curved surface as the pines.
    // As the camera climbs, uncover the face before the posts.
    const postDepth = Math.max(0, Math.min(height-horizon,
      (bottom + 8 + post.offsetHeight)/pixel-horizon));
    const readingAngle = Math.acos(1-postDepth/radius);
    const latitude = readingAngle*approach-angle;
    const [,groundY] = project(0,latitude);
    const trailBase = groundY*pixel-postHeight-readScroll;
    const level = contact ? base : buried+(trailBase-buried)*uncover;

    function seatSign(foot,supportOffset) {
      let anchor = 0;
      for (let step=0;step<8;step++) {
        const t = Math.max(0,Math.min(1,(foot/pixel-horizon)/(height-horizon)));
        const lat = Math.acos(1-t*(height-horizon)/radius)-angle;
        if (!contact) {
          // Straddle the trail at the supports, including through bends.
          anchor = (pathAt(lat,t,house)-center)*pixel;
        } else if (!stacked) {
          // Keep the final doorway clear.
          anchor = (trailEdge(t,side,house)-center)*pixel + innerWidth*.13+supportOffset;
        }
        const outside = center*pixel+Math.abs(anchor)+supportOffset;
        const ground = groundAt(outside,0)+3*pixel;
        if (foot>=ground || foot>screen) break;
        foot = ground;
      }
      return {foot,anchor};
    }
    const {foot,anchor} = seatSign(level+(exit-level)*passed+postHeight,postOffset);
    const readingAnchor = passed === 0 ? anchor :
      seatSign(level+postHeight/scale,postOffset/scale).anchor;

    const room = Math.max(0,(innerWidth-board.offsetWidth)/2-22);
    const readingX = contact && !stacked ? Math.min(room,innerWidth*.21) : 0;
    const pan = (readingAnchor-readingX)*approach*(1-passed);
    cameraTurn += pan/(width*pixel*.19);
    visible.push({section,board,position,top,anchor,scale,lift:foot-postHeight-top-bottom});
  }

  updateCamera();
  for (const {section,board,position,top,anchor,scale,lift,staticSign} of visible) {
    if (staticSign) continue;
    board.style.setProperty('--lift',lift+'px');
    board.style.setProperty('--side',(center*pixel+anchor-innerWidth/2)+'px');
    board.style.setProperty('--scale',scale);
    if (position>.4 && !board.matches(':focus-within')) {
      section.style.clipPath = crestMask(top,screen*smooth((.57-position)/.17)*.35);
    }
  }
  // Use the transformed feet so the shadows stay attached at every zoom.
  postShadows.length = 0;
  for (const {board,position,scale} of visible) {
    if (position>.54) continue;
    for (const post of board.querySelectorAll('.post')) {
      const foot = post.getBoundingClientRect();
      const size = Math.min(22,Math.max(12,innerWidth*.02))*scale/pixel;
      postShadows.push({x:foot.x/pixel,y:foot.bottom/pixel,size});
    }
  }
  dirty = true;
}

addEventListener('scroll',revealStops,{passive:true});
// Resolve each stop's planting latitude once per layout. A sign does
// not swap layers when its face grows or moves out of the viewport.
function layoutTrail() {
  const previousDepths = signDepths;
  signDepths = stops.map((section,index) => {
    section.style.zIndex = 2*(stops.length-index)-1;
    const face = section.querySelector('.billboard');
    const feet = face.offsetTop+face.offsetHeight+8+face.querySelector('.post').offsetHeight;
    const row = Math.min(height-horizon,Math.max(0,feet/pixel-horizon));
    return Math.acos(1-row/radius) - distanceAlongTrail(section.offsetTop)*.55;
  });
  if (previousDepths.length === 0 || signDepths.some((lat,i)=>lat !== previousDepths[i])) {
    plantPines();
  }
  revealStops();
}

addEventListener('resize',layoutTrail);
reduced.addEventListener('change',revealStops);
const observer = new ResizeObserver(revealStops);
stops.forEach(section => observer.observe(section.querySelector('article')));
layoutTrail();
