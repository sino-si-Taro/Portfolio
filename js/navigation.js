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
const signStages = stops.map(section => {
  const stage = document.createElement('div');
  stage.className = 'sign-stage';
  stage.append(section.querySelector('.billboard'));
  section.append(stage);
  return stage;
});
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
  const scroll = Math.max(0,y)/trailHeight;
  let distance = scroll;
  for (const section of stops) {
    const relative = scroll-section.offsetTop/trailHeight;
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
  const screen = trailHeight;
  const visible = [];
  walkingDistance = distanceAlongTrail();
  cameraTurn = 0;
  updateCamera();
  const house = cottagePosition();

  for (const [index,section] of stops.entries()) {
    const board = section.querySelector('article');
    const stage = signStages[index];
    const top = section.offsetTop-scrollY;
    const origin = fixedSigns.matches ? 0 : top;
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
    if (fixedSigns.matches) section.style.clipPath = '';
    else stage.style.clipPath = '';
    const mask = fixedSigns.matches ? stage : section;
    if (!active || position<=.4 || compact.matches || reduced.matches) mask.style.clipPath = 'none';
    board.style.setProperty('--visibility',active ? 1 : 0);
    board.style.pointerEvents = !compact.matches && !reduced.matches && (!active || position>.48) ? 'none' : '';
    if (compact.matches || reduced.matches) {
      if (Math.abs(position)<1) visible.push({board,section,position,scale:1,staticSign:true});
      continue;
    }
    if (!active) continue;

    const side = index%2 ? 1 : -1;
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

    const gap = Math.max(18,innerWidth*(contact ? .13 : .042));
    function seatSign(foot,supportOffset) {
      let anchor = 0;
      for (let step=0;step<8;step++) {
        const t = Math.max(0,Math.min(1,(foot/pixel-horizon)/(height-horizon)));
        // Measure from the near post to the verge at the feet's depth.
        // The full face grows outward, leaving the walking lane clear.
        if (!stacked) {
          const edge = trailEdge(t,side,house)-center;
          anchor = edge*pixel + side*(gap+supportOffset);
        }
        // Reserve room for the whole bend so small changes in the road
        // direction cannot lift the board during the reading interval.
        let clearance = Math.abs(anchor);
        if (fixedSigns.matches && !contact) {
          const bend = Math.max(0,(t-.09)/.91);
          const sway = Math.min(width*.065,(height-horizon)*.4)*Math.sin(Math.PI*bend)**2;
          clearance = (trailHalfWidth(t)+2+sway)*pixel + gap + supportOffset;
        }
        const outside = center*pixel + clearance + supportOffset;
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
    const readingX = stacked ? 0 : side*Math.min(room,innerWidth*(contact ? .21 : .17));
    const pan = (readingAnchor-readingX)*approach*(1-passed);
    cameraTurn += pan/(width*pixel*.19);
    visible.push({mask,board,position,origin,anchor,scale,lift:foot-postHeight-origin-bottom,foot,postOffset});
  }

  updateCamera();
  for (const {mask,board,position,origin,anchor,scale,lift,staticSign} of visible) {
    if (staticSign) continue;
    board.style.setProperty('--lift',lift+'px');
    board.style.setProperty('--side',(center*pixel+anchor-innerWidth/2)+'px');
    board.style.setProperty('--scale',scale);
    if (position>.4 && !board.matches(':focus-within')) {
      mask.style.clipPath = crestMask(origin,screen*smooth((.57-position)/.17)*.35);
    }
  }
  // Use the transformed feet so the shadows stay attached at every zoom.
  postShadows.length = 0;
  for (const {board,position,scale,staticSign,anchor,foot,postOffset} of visible) {
    if (position>.54) continue;
    const size = Math.min(22,Math.max(12,innerWidth*.02))*scale/pixel;
    if (staticSign) {
      for (const post of board.querySelectorAll('.post')) {
        const rect = post.getBoundingClientRect();
        postShadows.push({x:rect.x/pixel,y:rect.bottom/pixel,size});
      }
    } else {
      // Reuse projected feet instead of forcing layout after writing transforms.
      for (const side of [-1,1]) {
        postShadows.push({x:center+(anchor+side*postOffset)/pixel,y:foot/pixel,size});
      }
    }
  }
}

// The fixed portrait stage stays in the tab order. Bring its anchor into
// view when a keyboard user focuses a link on a different sign.
document.addEventListener('focusin', event => {
  const section = event.target.closest('section');
  if (fixedSigns.matches && section && event.target.matches(':focus-visible') &&
      Math.abs(section.offsetTop-scrollY)>trailHeight*.45) {
    section.scrollIntoView({behavior:'instant'});
  }
});
addEventListener('scroll', () => {
  if (reduced.matches) revealStops();
}, {passive:true});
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
  dirty = true;
}

addEventListener('resize',layoutTrail);
fixedSigns.addEventListener('change',layoutTrail);
reduced.addEventListener('change',revealStops);
const observer = new ResizeObserver(() => { dirty = true; if (reduced.matches) revealStops(); });
stops.forEach(section => observer.observe(section.querySelector('article')));
layoutTrail();
