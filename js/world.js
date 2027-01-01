// The valley: light, terrain, planting and everything that moves by itself.
// js/trail.js owns the camera and the signs.
const canvas = document.querySelector('#world');
const world = {};
(() => {
  const {random,part,merge,box} = valley;
  const HAZE = '#d3ecfa';
  const renderer = new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'});
  renderer.setClearColor(0,0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(HAZE,32,125);
  const camera = new THREE.PerspectiveCamera(45,1,.1,420);

  scene.add(new THREE.HemisphereLight('#eaf6ff','#b9bd97',1.8));
  const sun = new THREE.DirectionalLight('#fff0cf',2.5);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(matchMedia('(pointer: coarse)').matches ? 1024 : 2048);
  Object.assign(sun.shadow.camera,{left:-26,right:26,top:30,bottom:-26,near:1,far:90});
  sun.shadow.bias = -.0006;
  sun.shadow.normalBias = .05;
  scene.add(sun,sun.target);

  const paint = new THREE.MeshLambertMaterial({vertexColors:true});
  const clock = {value:0};
  // Crowns lean with the wind, more toward the top.
  const leaves = new THREE.MeshLambertMaterial({vertexColors:true});
  leaves.onBeforeCompile = shader => {
    shader.uniforms.clock = clock;
    shader.vertexShader = 'uniform float clock;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
       float gust = sin(clock*1.5+instanceMatrix[3].x*.6+instanceMatrix[3].z*.4)+.4*sin(clock*2.7+instanceMatrix[3].z);
       transformed.x += gust*.014*position.y*position.y;`);
  };
  const solid = (geometry,material=paint) => {
    const mesh = new THREE.Mesh(geometry,material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  };

  // The trail runs toward -Z. Everything else is measured from its center.
  const END = -182.5;
  const pathX = z => z < END ? pathX(END) : 2.3*Math.sin(-z*.083)+.8*Math.sin(-z*.19+1);
  const ease = t => { t = Math.max(0,Math.min(1,t)); return t*t*(3-2*t); };
  function ground(x,z) {
    const off = Math.abs(x-pathX(z));
    const roll = .32*Math.sin(z*.13)+.16*Math.sin(z*.31+2);
    const hills = ease((off-7)/30)*(3.2+2.2*Math.sin(x*.07+z*.05)+1.3*Math.sin(z*.11-x*.05));
    return roll+hills-.05*ease((2-off)/1.2);
  }

  // Columns follow the trail, so its edge is always a clean curve.
  function terrain() {
    const PATH = 1.35;
    const columns = [-85,-62,-46,-35,-27,-21,-16,-12,-9,-7,-5.2,-3.8,-2.6,-1.7,-PATH,-.45,.45,PATH,1.7,2.6,3.8,5.2,7,9,12,16,21,27,35,46,62,85];
    const rows = [];
    for (let z=26;z>=-263;z-=1.25) rows.push(z);
    const position = [], color = [];
    const c = new THREE.Color();
    const edge = (o,z) => o+(Math.abs(o)===PATH ? .1*Math.sin(z*1.3+o) : 0);
    const point = (o,z) => { const x = pathX(z)+edge(o,z); return [x,ground(x,z),z]; };
    for (let r=0;r<rows.length-1;r++) for (let i=0;i<columns.length-1;i++) {
      const [l,k] = [columns[i],columns[i+1]], [near,far] = [rows[r],rows[r+1]];
      const a=point(l,near), b=point(k,near), d=point(l,far), e=point(k,far);
      const middle = (l+k)/2;
      const onPath = Math.abs(middle)<PATH && far>END-1.3;
      for (const [n,triangle] of [[a,b,e],[a,e,d]].entries()) {
        const jitter = Math.sin(r*7.1+i*13.7+n*4)*.5+.5;
        if (onPath) c.set('#f3d6a0').lerp(new THREE.Color('#e9c68a'),jitter*.6);
        else if (Math.abs(middle)<1.7 && far>END-1.3) c.set('#a9cf74');
        else c.set('#8fd077').lerp(new THREE.Color('#77bf6b'),jitter*.55+Math.min(.45,Math.abs(middle)/90));
        for (const v of triangle) { position.push(...v); color.push(c.r,c.g,c.b); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(position),3));
    g.setAttribute('color',new THREE.BufferAttribute(new Float32Array(color),3));
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g,paint);
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  // Signs alternate sides. Leave their faces and the view of them clear.
  const signSpots = [[-40,-1],[-68,1],[-96,-1],[-124,1],[-152,-1],[-178,1]];
  function blocked(x,z,tall) {
    const off = x-pathX(z);
    // Keep the opening view and the next sign in sight between the trees.
    if (tall && (z>-26 && Math.abs(off)<9 || signSpots.some(([spot,side]) => off*side>-1 && off*side<9.5 && z>spot && z<spot+27))) return true;
    if (Math.abs(off)<2.6 || (z>-7 && Math.abs(off)<6.5)) return true;
    if (z<END+12 && Math.abs(off)<9) return z>END-7;
    return signSpots.some(([spot,side]) => off*side>0 && off*side<11.5 && z>spot-3.5 && z<spot+12.5);
  }

  const place = new THREE.Object3D();
  const planting = [];
  function plant(geometry,count,{near,far,low,high,material=paint,shadow=true,free=false,z0=12,z1=-228}) {
    // Group plants by stretch of trail so the ones out of sight are skipped.
    const stretches = new Map();
    for (let tries=0,used=0; used<count && tries<count*12; tries++) {
      const z = random(z1,z0);
      // Plant more densely near the trail.
      const off = (near+(far-near)*random()**1.7)*(random()<.5?-1:1);
      const x = pathX(z)+off;
      if (!free && blocked(x,z,near>4)) continue;
      place.position.set(x,ground(x,z)-.04,z);
      place.rotation.set(0,free ? random(-.7,.7) : random(0,6.28),0);
      place.scale.setScalar(random(low,high));
      place.updateMatrix();
      const key = Math.floor(z/24);
      if (!stretches.has(key)) stretches.set(key,[]);
      stretches.get(key).push(place.matrix.clone());
      used++;
    }
    for (const [key,spots] of stretches) {
      const mesh = new THREE.InstancedMesh(geometry,material,spots.length);
      spots.forEach((m,i) => mesh.setMatrixAt(i,m));
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      planting.push({mesh,z:key*24+12,reach:near>4 ? 140 : 62});
      scene.add(mesh);
    }
  }

  terrain();
  plant(valley.pine(),195,{near:4.6,far:48,low:.8,high:1.6,material:leaves});
  plant(valley.leafy('#a5d468','#84c058'),38,{near:5,far:36,low:.8,high:1.35,material:leaves});
  plant(valley.leafy('#ffc46b','#f4a64e'),12,{near:6,far:30,low:.75,high:1.15,material:leaves});
  plant(valley.rock(),46,{near:2.8,far:26,low:.4,high:1.2});
  plant(valley.grass(),800,{near:1.75,far:20,low:.7,high:1.5,shadow:false,free:true,material:leaves});
  plant(valley.flower('#ffffff'),130,{near:1.8,far:13,low:.7,high:1.2,shadow:false,free:true,material:leaves});
  plant(valley.flower('#ff9fb2'),80,{near:1.8,far:13,low:.7,high:1.15,shadow:false,free:true,material:leaves});
  plant(valley.flower('#b9a2f2'),60,{near:1.8,far:12,low:.7,high:1.1,shadow:false,free:true,material:leaves});

  // Short runs of fence on the side away from each sign.
  const fence = valley.fence();
  for (const [start,count,side] of [[-6,5,-1],[-34,5,1],[-62,5,-1],[-90,5,1],[-118,5,-1],[-146,5,1]]) {
    for (let i=0;i<count;i++) {
      const z = start-i*2, x = pathX(z)+side*2.35;
      const panel = solid(fence);
      panel.position.set(x,ground(x,z),z);
      panel.rotation.y = Math.atan2(pathX(z+1)-pathX(z-1),2);
      scene.add(panel);
    }
  }

  // Distant peaks travel with the camera and never come closer.
  const range = new THREE.Group();
  const airy = new THREE.MeshLambertMaterial({vertexColors:true,fog:false});
  for (const [x,z,r,h,snow] of [[-150,-215,62,66,1],[-92,-235,50,48,1],[-48,-250,46,31,0],[2,-262,50,24,0],[50,-250,44,34,0],
    [96,-232,52,55,1],[150,-215,60,72,1],[-215,-190,70,56,1],[215,-190,70,58,1]]) {
    const peak = new THREE.Mesh(valley.mountain(r,h,snow),airy);
    peak.position.set(x,-9,z);
    peak.rotation.y = x;
    range.add(peak);
  }
  for (let i=0;i<9;i++) {
    const hill = new THREE.Mesh(part(new THREE.SphereGeometry(1,20,10),i%2?'#a5d6b4':'#b5dfc0'),airy);
    hill.scale.set(46,11+3*Math.sin(i*2),22);
    hill.position.set((i-4)*44,-10,-178+6*Math.cos(i*3));
    range.add(hill);
  }
  scene.add(range);

  const clouds = [];
  const puff = valley.cloud();
  const cotton = new THREE.MeshLambertMaterial({vertexColors:true,fog:false,emissive:'#c4dcec',emissiveIntensity:.5});
  for (const [x,y,z,s] of [[-62,42,-130,4.2],[58,48,-140,4.6],[-24,58,-150,3],[100,34,-150,4],[-112,30,-150,4],[24,64,-160,3.4]]) {
    const cloud = new THREE.Mesh(puff,cotton);
    cloud.position.set(x,y,z);
    cloud.scale.setScalar(s);
    clouds.push({cloud,x});
    range.add(cloud);
  }

  // Each message takes its turn on the banner.
  const messages = [['Open for commissions','#ffd76a','#173b52'],['Websites · Apps · Games','#fffaf0','#1d5a53'],null];
  const banners = messages.map(message => {
    if (!message) return null;
    const [text,fabric,ink] = message;
    const face = document.createElement('canvas');
    const pen = face.getContext('2d');
    const font = '800 76px "Segoe UI", Arial, sans-serif';
    pen.font = font;
    face.width = Math.ceil(pen.measureText(text).width)+90;
    face.height = 128;
    pen.fillStyle = fabric; pen.fillRect(0,0,face.width,128);
    pen.strokeStyle = ink; pen.lineWidth = 7; pen.strokeRect(9,9,face.width-18,110);
    pen.font = font; pen.fillStyle = ink; pen.textAlign = 'center'; pen.textBaseline = 'middle';
    pen.fillText(text,face.width/2,66);
    const map = new THREE.CanvasTexture(face);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    const length = face.width/128*1.5;
    const g = new THREE.PlaneGeometry(length,1.5,40,1);
    const mesh = new THREE.Mesh(g,new THREE.MeshBasicMaterial({map,side:THREE.DoubleSide,fog:false}));
    mesh.position.x = -3.4-length/2;
    return {mesh,length,rest:g.attributes.position.array.slice()};
  });
  const plane = new THREE.Group();
  plane.add(new THREE.Mesh(valley.plane(),airy));
  const propeller = new THREE.Mesh(merge([part(box(.05,1.5,.13),'#43586c'),part(box(.05,.13,1.5),'#43586c')]),airy);
  propeller.position.x = 1.56;
  const ropes = new THREE.Mesh(merge([part(box(2.1,.03,.03),'#43586c',{at:[-2.4,.33,0],turn:[0,0,-.33]}),
    part(box(2.1,.03,.03),'#43586c',{at:[-2.4,-.33,0],turn:[0,0,.33]})]),airy);
  plane.add(propeller,ropes);
  for (const banner of banners) if (banner) plane.add(banner.mesh);
  scene.add(plane);

  // `height` is the plane's place on screen, from 0 at the top to 1.
  function fly(time,height) {
    const depth = 34;
    const tall = depth*Math.tan(camera.fov*Math.PI/360), wide = tall*camera.aspect;
    const scale = Math.min(1,.45+wide*.03);
    const turn = time/15+.5, banner = banners[Math.floor(turn)%banners.length];
    const t = turn%1, tail = (banner ? 3.4+banner.length : 2)*scale;
    const x = -wide-3*scale+(2*wide+tail+5*scale)*(t+.1*Math.sin(2*Math.PI*t));
    plane.position.set(x,tall*(1-2*height)+.2*Math.sin(time*.9),-depth).applyMatrix4(camera.matrixWorld);
    plane.quaternion.copy(camera.quaternion);
    plane.scale.setScalar(scale);
    plane.rotateY(-.1); plane.rotateX(.14+.05*Math.sin(time*.8));
    propeller.rotation.x = time*26;
    ropes.visible = !!banner;
    for (const b of banners) {
      if (!b) continue;
      b.mesh.visible = b===banner;
      if (b!==banner) continue;
      const p = b.mesh.geometry.attributes.position;
      for (let i=0;i<p.count;i++) {
        const back = b.length/2-b.rest[i*3];
        const wave = Math.min(1,back/3);
        p.setY(i,b.rest[i*3+1]+.11*wave*Math.sin(back*.8-time*3.2));
        p.setZ(i,.3*wave*Math.sin(back*.65-time*2.8));
      }
      p.needsUpdate = true;
    }
  }

  const birds = [];
  const wing = part(new THREE.ConeGeometry(.12,1,4),'#4a6278',{at:[.5,0,0],turn:[0,0,-Math.PI/2],size:[1,1,.4]});
  for (let i=0;i<5;i++) {
    const bird = new THREE.Group(), left = new THREE.Mesh(wing,airy), right = new THREE.Mesh(wing,airy);
    bird.add(left,right);
    birds.push({bird,left,right,i});
    range.add(bird);
  }

  // The cottage waits at the end of the path. Smoke rises from its chimney.
  const cottage = new THREE.Group();
  cottage.add(solid(valley.cottage()));
  cottage.position.set(pathX(END),ground(pathX(END),END)-.02,END-2.8);
  const smoke = Array.from({length:6},() => {
    const s = new THREE.Mesh(new THREE.SphereGeometry(.3,12,8),new THREE.MeshLambertMaterial({color:'#ffffff',emissive:'#dfe9f0',emissiveIntensity:.6,transparent:true}));
    cottage.add(s);
    return s;
  });
  scene.add(cottage);

  const {body,arm} = valley.guide();
  const guide = new THREE.Group();
  const guideArm = solid(arm);
  guideArm.position.set(.33,1.14,0);
  const guideBody = solid(body);
  guide.add(guideBody,guideArm);
  scene.add(guide);

  function animate(time,flightHeight) {
    clock.value = time;
    range.position.set(camera.position.x*.9,0,camera.position.z);
    for (const [i,{cloud,x}] of clouds.entries()) cloud.position.x = x+7*Math.sin(time*.05+i*2);
    for (const {bird,left,right,i} of birds) {
      const t = (time/48+.3)%1;
      bird.position.set(85-t*170+i*4.5,37+(i%2)*3+Math.sin(time*.6+i)*1.2,-105-i*2);
      bird.scale.setScalar(1.5);
      const flap = .25+.5*Math.sin(time*5+i*1.7);
      left.rotation.z = flap; right.rotation.set(0,Math.PI,flap);
    }
    for (const [i,s] of smoke.entries()) {
      const age = (time*.16+i/smoke.length)%1;
      s.position.set(1.5+age*1.5+.15*Math.sin(age*9+i),5.9+age*2.7,-.6);
      s.scale.setScalar(.45+age*1.7);
      s.material.opacity = .85*(1-age)*Math.min(1,age*8);
    }
    guideArm.rotation.z = -.5+.22*Math.sin(time*4.2)*(.5+.5*Math.sin(time*.9));
    guideBody.scale.y = 1+.008*Math.sin(time*2.3);
    fly(time,flightHeight);
  }

  function render(focusZ) {
    // Snap the light to whole texels so shadows do not shimmer on the move.
    const step = 52/2048*8;
    const z = Math.round((focusZ)/step)*step, x = Math.round(pathX(z)/step)*step;
    sun.target.position.set(x,0,z);
    sun.position.set(x-17,31,z+25);
    for (const {mesh,z:at,reach} of planting) mesh.visible = at<camera.position.z+30 && at>camera.position.z-reach;
    renderer.render(scene,camera);
  }

  Object.assign(world,{scene,camera,renderer,cottage,guide,solid,signSpots,pathX,ground,ease,animate,render,HAZE,END});
})();
