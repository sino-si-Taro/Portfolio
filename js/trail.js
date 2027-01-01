// Scrolling walks the camera down the trail. The signs are ordinary HTML,
// placed in the 3D world with the camera's own matrix, so their text stays
// sharp, selectable and clickable. Native scrolling and anchors still work.
(() => {
  const {camera,renderer,scene,pathX,ground,ease,signSpots,cottage,guide} = world;
  const UNIT = .01; // World units per CSS pixel at reading distance.
  const sections = [...document.querySelectorAll('section')];
  const links = document.querySelectorAll('nav a');
  const home = document.querySelector('#home > div');
  const thought = document.querySelector('.thought');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const slope = Math.tan(camera.fov*Math.PI/360);

  const coarse = matchMedia('(pointer: coarse)').matches;

  // Each sign has two faces. From a distance and on the move it is a picture
  // in the scene, which costs the browser nothing extra. Once the camera
  // stops, the picture turns transparent and the real HTML behind it shows.
  // Phones run out of memory if every sign is a live, scaled page layer.
  const faceMaterial = () => new THREE.ShaderMaterial({
    blending:THREE.NoBlending,
    uniforms:{haze:{value:new THREE.Color(world.HAZE).convertLinearToSRGB()},picture:{value:null},open:{value:0}},
    vertexShader:'varying float d; varying vec2 at; void main(){ at = uv; vec4 p = modelViewMatrix*vec4(position,1.); d = -p.z; gl_Position = projectionMatrix*p; }',
    fragmentShader:`uniform vec3 haze; uniform sampler2D picture; uniform float open; varying float d; varying vec2 at;
      void main(){ float f = smoothstep(32.,125.,d);
        gl_FragColor = open>.5 ? vec4(0.) : vec4(mix(texture2D(picture,at).rgb,haze,f),1.); }`
  });

  // Copy the laid-out HTML into a picture, word by word.
  function paintFace(sign) {
    const {board} = sign, sharp = 2;
    const art = document.createElement('canvas'), pen = art.getContext('2d');
    art.width = board.offsetWidth*sharp;
    art.height = board.offsetHeight*sharp;
    board.style.transform = 'none';
    const base = board.getBoundingClientRect();
    const spot = r => [r.left-base.left,r.top-base.top,r.width,r.height];
    const pictures = [];
    pen.scale(sharp,sharp);
    pen.fillStyle = '#fffaec';
    pen.fillRect(0,0,base.width,base.height);
    for (const el of board.querySelectorAll('*')) {
      const [x,y,w,h] = spot(el.getBoundingClientRect()), look = getComputedStyle(el);
      if (el.closest('.thought')) continue;
      if (el.matches('h2')) {
        const fill = pen.createLinearGradient(0,y,0,y+h);
        fill.addColorStop(0,'#256d66'); fill.addColorStop(1,'#1b544f');
        pen.fillStyle = fill; pen.fillRect(x,y,w,h);
      } else if (el.matches('.button')) {
        pen.fillStyle = look.backgroundColor;
        pen.beginPath(); pen.roundRect(x,y,w,h+3,14); pen.fill();
      } else if (el.matches('li')) {
        const size = innerWidth<=600 ? 38 : 46;
        pen.fillStyle = '#ffcb5c';
        pen.beginPath(); pen.arc(x+size/2,y+size/2,size/2,0,7); pen.fill();
        pen.fillStyle = '#1b544f'; pen.font = '800 22px "Segoe UI", Arial, sans-serif';
        pen.textAlign = 'center'; pen.textBaseline = 'middle';
        pen.fillText([...el.parentNode.children].indexOf(el)+1,x+size/2,y+size/2+1);
        pen.textAlign = 'left'; pen.textBaseline = 'alphabetic';
      } else if (el.matches('img')) {
        pen.fillStyle = '#a9cfe6'; pen.fillRect(x,y,w,h);
        // Files opened straight from disk may not be copied into a canvas.
        if (location.protocol!=='file:') pictures.push([el.src,x,y,w,h]);
      } else if (el.matches('svg')) {
        const copy = el.cloneNode(true);
        copy.setAttribute('xmlns','http://www.w3.org/2000/svg');
        copy.setAttribute('width',w*sharp); copy.setAttribute('height',h*sharp);
        pictures.push(['data:image/svg+xml,'+encodeURIComponent(copy.outerHTML),x,y,w,h]);
      }
      if (parseFloat(look.borderTopWidth) && !el.matches('.button')) {
        pen.fillStyle = look.borderTopColor; pen.fillRect(x,y,w,1);
      }
    }
    const words = document.createTreeWalker(board,NodeFilter.SHOW_TEXT), range = document.createRange();
    for (let node; (node = words.nextNode());) {
      const parent = node.parentElement;
      if (parent.closest('.thought,svg')) continue;
      const look = getComputedStyle(parent);
      pen.font = `${look.fontWeight} ${look.fontSize} ${look.fontFamily}`;
      pen.letterSpacing = look.letterSpacing==='normal' ? '0px' : look.letterSpacing;
      pen.fillStyle = look.color;
      for (const {0:word,index} of node.data.matchAll(/\S+/g)) {
        range.setStart(node,index); range.setEnd(node,index+word.length);
        const [x,y,w,h] = spot(range.getBoundingClientRect());
        const m = pen.measureText(word);
        const line = y+(h-m.fontBoundingBoxAscent-m.fontBoundingBoxDescent)/2+m.fontBoundingBoxAscent;
        pen.fillText(word,x,line);
        if (parent.matches('a:not(.button)')) pen.fillRect(x,line+4,w+4,1);
      }
    }
    const {uniforms} = sign.face3d;
    uniforms.picture.value?.dispose();
    const map = uniforms.picture.value = new THREE.CanvasTexture(art);
    map.anisotropy = 4;
    for (const [src,x,y,w,h] of pictures) {
      const image = new Image();
      image.onload = () => {
        pen.drawImage(image,x,y,w,h);
        map.needsUpdate = true;
        if (reduced.matches && current!==undefined) draw(0);
      };
      image.src = src;
    }
  }

  const signs = sections.slice(1).map((section,i) => {
    const group = new THREE.Group();
    scene.add(group);
    return {section,board:section.querySelector('.billboard'),group,face3d:faceMaterial(),open:0,spot:signSpots[i][0],side:signSpots[i][1]};
  });

  let W,H,view,stops = [],homePose,homeBottom,navBottom,signFoot;
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;width:100svh;height:100lvh';
  document.body.append(probe);

  // A timber frame around the page's own sign face.
  function buildSign(sign,w,h,post) {
    const {part,merge,box,tube} = valley;
    const wood = '#b9794b', light = '#d79a66', dark = '#8d5636';
    for (const child of sign.group.children) child.geometry.dispose();
    sign.group.clear();
    const t = .11, middle = post+h/2, legs = w*.34;
    const parts = [
      part(box(w+.04,h+.04,.1),dark,{at:[0,middle,-.12]}),
      part(box(w+2*t+.1,t,.26),light,{at:[0,post+h+t/2,-.02]}),
      part(box(w+2*t+.1,t,.26),wood,{at:[0,post-t/2,-.02]}),
      part(box(t,h,.26),wood,{at:[-w/2-t/2,middle,-.02]}),
      part(box(t,h,.26),wood,{at:[w/2+t/2,middle,-.02]})
    ];
    for (const x of [-legs,legs]) {
      parts.push(part(tube(.12,.14,post+h*.9+.6,12),wood,{at:[x,(post+h*.9)/2-.3,-.3]}),
        part(valley.ball(.26,12),'#a9b4bb',{at:[x-.16,0,-.2],size:[1,.6,1]}),
        part(valley.ball(.2,12),'#c0c9ce',{at:[x+.19,0,-.14],size:[1,.6,1]}));
    }
    sign.group.add(world.solid(merge(parts)),new THREE.Mesh(new THREE.PlaneGeometry(w,h),sign.face3d));
    sign.group.children[1].position.set(0,middle,.02);
  }

  function layout() {
    W = innerWidth;
    view = probe.offsetWidth || innerHeight;   // Stable when a phone's toolbar hides.
    H = Math.max(probe.offsetHeight || innerHeight,innerHeight);
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,quality));
    renderer.setSize(W,H);
    camera.aspect = W/H;
    camera.updateProjectionMatrix();

    navBottom = document.querySelector('header').offsetHeight;
    homeBottom = document.querySelector('.actions').getBoundingClientRect().bottom+scrollY;
    const horizon = Math.min(.78,Math.max(.62,(homeBottom+88)/H));
    homePose = {x:pathX(10),y:ground(pathX(10),10)+2.9,z:12.5,pitch:Math.atan((2*horizon-1)*slope)};

    const wide = W>=900;
    const distance = H/2*UNIT/slope;
    stops = signs.map((sign,i) => {
      const {board,group,spot,side} = sign;
      const last = i===signs.length-1, gateway = last && !wide && W<H;
      const fullW = board.offsetWidth, fullH = board.offsetHeight;
      const room = view-navBottom-26;
      const fit = Math.min(1,room/fullH,(W-40)/fullW);
      const w = fullW*fit*UNIT, h = fullH*fit*UNIT;
      const spare = room-fullH*fit;
      const top = navBottom+12+(gateway ? spare*.06 : spare*(wide ? .34 : .26));
      const below = view-top-fullH*fit;
      const post = Math.max(50,gateway ? below*.68 : Math.min(wide ? 165 : 150,below*.62))*UNIT;
      const roomy = last && !gateway;
      const offset = gateway ? 0 : side*(w/2+1.35+(wide ? .75 : .45)+(roomy ? .7 : 0));
      const x = pathX(gateway ? world.END : spot)+offset, y = ground(x,spot)-.02;
      buildSign(sign,w,h,post);
      paintFace(sign);
      group.position.set(x,y,spot);
      group.updateMatrixWorld();
      // Corner of the HTML face, with CSS pixels running right and down.
      const s = fit*UNIT;
      sign.face = new THREE.Matrix4().copy(group.matrixWorld).multiply(
        new THREE.Matrix4().set(s,0,0,-w/2, 0,-s,0,post+h, 0,0,s,.02, 0,0,0,1));
      const aside = gateway ? 0 : side*(wide ? Math.min(W*(roomy ? .22 : .17),(W-fullW*fit)/2-30) : Math.max(0,(W-fullW*fit)/2-(W>600 ? 38 : 99)))*UNIT;
      const pose = {x:x-aside,y:y+post+h-(H/2-top)*UNIT,z:spot+distance,pitch:0,sign:spot};
      if (i===0) {
        signFoot = top+fullH*fit;
        // The guide stands beside the post nearest the trail.
        const size = (post+.1)/2.45;
        const gx = wide ? x+w*.34-.55 : x-w/2+.42;
        const gz = spot+(wide ? .75 : .5);
        guide.position.set(gx,ground(gx,gz),gz);
        guide.scale.setScalar(size);
        guide.rotation.y = wide ? .25 : .2;
        guide.updateMatrixWorld();
      }
      if (last) {
        cottage.scale.setScalar(gateway ? .62 : wide ? .9 : .62);
      }
      return pose;
    });
  }

  // Hold still around each stop and walk between them.
  function progress() {
    const y = Math.max(0,scrollY);
    for (let i=sections.length-1;i>=0;i--) {
      const start = sections[i].offsetTop;
      if (y<start) continue;
      const next = sections[i+1];
      if (!next) return i;
      const t = (y-start)/(next.offsetTop-start);
      return i+(reduced.matches ? Math.round(t) : ease((t-(i?.1:0))/(i?.8:.9)));
    }
    return 0;
  }

  function pose(s) {
    const all = [homePose,...stops];
    const i = Math.min(all.length-2,Math.floor(s)), t = s-i;
    const a = all[i], b = all[i+1];
    const z = a.z+(b.z-a.z)*t;
    // Return to the trail before passing a sign, then line up with the next.
    const passing = i ? (a.z-a.sign-.8)/(a.z-b.z)*.85 : .6;
    const leave = 1-ease(t/passing), arrive = ease((t-.5)/.5);
    const x = pathX(z)+(a.x-pathX(a.z))*leave+(b.x-pathX(b.z))*arrive;
    const eye = ground(pathX(z),z)+2.3;
    const y = eye+(a.y-ground(pathX(a.z),a.z)-2.3)*leave+(b.y-ground(pathX(b.z),b.z)-2.3)*arrive;
    return {x,y,z,pitch:a.pitch*(1-ease(t/.7))+b.pitch*ease(t/.7)};
  }

  const matrix = new THREE.Matrix4(), viewport = new THREE.Matrix4(), point = new THREE.Vector3();
  function placeSigns(s,moving) {
    viewport.set(W/2,0,0,W/2, 0,-H/2,0,H/2, 0,0,1,0, 0,0,0,1);
    for (const [i,sign] of signs.entries()) {
      const {board} = sign;
      const shown = !moving && Math.abs(s-i-1)<.1;
      // Give the browser a few frames to paint before opening the picture.
      sign.open = shown ? sign.open+1 : 0;
      sign.face3d.uniforms.open.value = sign.open>4 || (shown && reduced.matches) ? 1 : 0;
      if (shown!==sign.shown) {
        sign.shown = shown;
        // Hidden signs keep their place in the tab order but are not layers.
        board.style.opacity = shown ? 1 : 0;
        board.style.pointerEvents = shown ? 'auto' : 'none';
        if (!shown) board.style.transform = 'none';
      }
      if (!shown) continue;
      matrix.copy(viewport).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse).multiply(sign.face);
      const e = matrix.elements, w = e[15];
      board.style.transform = 'matrix3d('+Array.from(e,v => (v/w).toFixed(9)).join()+')';
    }
    // The thought floats beside the guide's head once the sign is readable.
    // Skip it when there is no room below the text.
    const fits = W>=900 || view-signFoot>thought.offsetHeight+4;
    const near = fits ? 1-Math.min(1,Math.max(0,(Math.abs(s-1)-.05)/.12)) : 0;
    thought.style.opacity = near;
    thought.style.visibility = near>0 ? 'visible' : 'hidden';
    if (near>0) {
      point.set(.62,1.9,0).applyMatrix4(guide.matrixWorld).project(camera);
      const x = (point.x+1)/2*W, y = (1-point.y)/2*H;
      const width = thought.offsetWidth, tall = thought.offsetHeight;
      const left = Math.min(W-width-10,x+(W>=900 ? 62 : 24));
      const top = Math.min(view-tall-10,y-tall*(W>=900 ? .35 : .1));
      thought.style.transform = `translate(${left}px,${top}px) scale(${.85+.15*near})`;
    }
  }

  let current, last = 0, elapsed = 0, frame, quality = coarse ? 1.5 : 2;
  const mouse = {x:0,y:0,sx:0,sy:0};
  function draw(step) {
    const target = progress();
    // Ease out the steps of a mouse wheel. Long jumps land at once.
    if (current===undefined || reduced.matches || Math.abs(target-current)>1.6) current = target;
    else current += (target-current)*(1-Math.exp(-step*11));
    if (Math.abs(target-current)<.0004) current = target;
    const p = pose(current);
    const drift = (fine.matches && !reduced.matches ? 1 : 0)*(current<1 ? .45-.38*ease(current) : .07);
    mouse.sx += (mouse.x-mouse.sx)*(1-Math.exp(-step*4));
    mouse.sy += (mouse.y-mouse.sy)*(1-Math.exp(-step*4));
    camera.position.set(p.x+mouse.sx*drift,p.y-mouse.sy*drift*.5,p.z);
    camera.rotation.set(p.pitch,0,0);
    camera.updateMatrixWorld();
    home.style.opacity = 1-ease((scrollY/view-.12)/.3);
    home.style.visibility = scrollY>view*.45 ? 'hidden' : 'visible';
    placeSigns(current,Math.abs(target-current)>.03);
    // Fly below the introduction, then in the open sky under the nav.
    const low = Math.min(.9,(homeBottom+44)/H), high = (navBottom+30)/H;
    world.animate(elapsed,low+(high-low)*ease(current*1.6));
    world.render(camera.position.z-13);
  }

  // Lower the resolution if this device cannot keep up.
  let slow = 0, counted = 0;
  function watchSpeed(step) {
    if (counted++<40 || quality<=1) return;
    slow = step>.03 ? slow+1 : Math.max(0,slow-1);
    if (slow>45) { quality = Math.max(1,quality-.5); slow = 0; renderer.setPixelRatio(Math.min(devicePixelRatio||1,quality)); }
  }
  function tick(time) {
    const gap = (time-last)/1000, step = Math.min(.1,gap);
    last = time;
    elapsed += step;
    if (gap<.25) watchSpeed(gap);
    draw(step);
    frame = requestAnimationFrame(tick);
  }
  function start() {
    cancelAnimationFrame(frame);
    if (document.hidden) return;
    last = performance.now();
    if (reduced.matches) draw(0);
    else frame = requestAnimationFrame(tick);
  }

  function updateLocation() {
    const here = sections.filter(s => s.offsetTop<=scrollY+innerHeight/2).pop();
    for (const link of links) {
      if (link.hash==='#'+(here.dataset.nav||here.id)) link.setAttribute('aria-current','location');
      else link.removeAttribute('aria-current');
    }
  }
  addEventListener('scroll',() => {
    updateLocation();
    if (reduced.matches) draw(0);
  },{passive:true});
  addEventListener('pointermove',e => {
    if (e.pointerType!=='mouse') return;
    mouse.x = e.clientX/innerWidth*2-1;
    mouse.y = e.clientY/innerHeight*2-1;
  },{passive:true});
  // Tabbing to a link on another sign walks there first.
  document.addEventListener('focusin',e => {
    const section = e.target.closest('section');
    if (section && e.target.matches(':focus-visible') && Math.abs(section.offsetTop-scrollY)>innerHeight*.15) {
      scrollTo({top:section.offsetTop,behavior:'instant'});
    }
  });
  let size = '';
  function resize() {
    const now = [innerWidth,probe.offsetWidth,probe.offsetHeight,devicePixelRatio].join();
    if (now===size) return;
    size = now;
    layout();
    if (reduced.matches) draw(0);
  }
  addEventListener('resize',resize);
  document.addEventListener('visibilitychange',start);
  reduced.addEventListener('change',start);
  document.documentElement.classList.add('ready');
  document.body.append(thought);
  layout();
  resize();
  updateLocation();
  start();
  document.fonts?.ready.then(() => { layout(); if (reduced.matches) draw(0); });

})();
