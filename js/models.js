// Every prop is built from simple solids, painted per vertex and merged, so
// the whole valley shares one material and needs no model downloads.
const valley = {};
(() => {
  const {Color,Matrix4,Object3D,BufferGeometry,BufferAttribute} = THREE;
  const dummy = new Object3D();

  // A fixed seed keeps the scenery identical on every visit.
  let seed = 7;
  const random = (min=0,max=1) => {
    seed = (seed*16807)%2147483647;
    return min+(max-min)*(seed-1)/2147483646;
  };

  // Paint a solid and place it. Faceted parts get one normal per face.
  function part(geometry,color,place={},faceted=false) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const {at=[0,0,0],turn=[0,0,0],size=1} = place;
    dummy.position.set(...at);
    dummy.rotation.set(...turn);
    if (Array.isArray(size)) dummy.scale.set(...size); else dummy.scale.setScalar(size);
    dummy.updateMatrix();
    g.applyMatrix4(dummy.matrix);
    if (faceted) g.computeVertexNormals();
    const count = g.attributes.position.count;
    const colors = new Float32Array(count*3);
    const c = new Color(color);
    for (let i=0;i<count;i++) colors.set([c.r,c.g,c.b],i*3);
    g.setAttribute('color',new BufferAttribute(colors,3));
    return g;
  }

  function merge(parts) {
    const out = new BufferGeometry();
    for (const name of ['position','normal','color']) {
      const total = parts.reduce((n,p)=>n+p.attributes[name].array.length,0);
      const data = new Float32Array(total);
      let offset = 0;
      for (const p of parts) {
        data.set(p.attributes[name].array,offset);
        offset += p.attributes[name].array.length;
      }
      out.setAttribute(name,new BufferAttribute(data,3));
    }
    return out;
  }

  const box = (w,h,d) => new THREE.BoxGeometry(w,h,d);
  const ball = (r,detail=18) => new THREE.SphereGeometry(r,detail,Math.round(detail*.7));
  const gem = (r,detail=1) => new THREE.IcosahedronGeometry(r,detail);
  const cone = (r,h,sides) => new THREE.ConeGeometry(r,h,sides);
  const tube = (top,bottom,h,sides=10) => new THREE.CylinderGeometry(top,bottom,h,sides);
  const pill = (r,length) => new THREE.CapsuleGeometry(r,length,6,14);

  // Push shared corners together so facets stay closed.
  function roughen(g,amount) {
    const p = g.attributes.position;
    for (let i=0;i<p.count;i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const n = Math.sin(x*12.9+y*7.3+z*9.1)*amount;
      p.setXYZ(i,x*(1+n),y*(1+n*.6),z*(1+n));
    }
    return g;
  }

  function pine() {
    const greens = ['#2c7d5b','#37936a','#48a877','#5cbb84'];
    const parts = [part(tube(.15,.23,1.1,7),'#87553a',{at:[0,.5,0]},true)];
    for (let i=0;i<4;i++) {
      parts.push(part(roughen(cone(1.32-i*.27,1.45-i*.13,9),.05),greens[i],
        {at:[0,1.45+i*.78,0],turn:[0,i*.5,0]},true));
    }
    return merge(parts);
  }

  function leafy(light,dark) {
    return merge([
      part(tube(.14,.24,1.7,7),'#8b5a3c',{at:[0,.8,0]},true),
      part(tube(.06,.1,.9,6),'#8b5a3c',{at:[.3,1.5,0],turn:[0,0,-.7]},true),
      part(roughen(gem(1.15),.07),dark,{at:[0,2.45,0]},true),
      part(roughen(gem(.78),.07),light,{at:[.72,2.25,.3]},true),
      part(roughen(gem(.72),.07),dark,{at:[-.75,2.2,.15]},true),
      part(roughen(gem(.82),.07),light,{at:[-.1,3.15,.1]},true)
    ]);
  }

  function rock() {
    return merge([
      part(roughen(gem(.5),.13),'#a9b4bb',{at:[0,.2,0],size:[1.2,.8,1]},true),
      part(roughen(gem(.28),.13),'#c0c9ce',{at:[.55,.1,.2]},true)
    ]);
  }

  function grass() {
    const parts = [];
    for (let i=0;i<5;i++) {
      parts.push(part(cone(.045,.38+.1*(i%3),4),i%2?'#74bd62':'#5aa854',
        {at:[(i-2)*.09,.16,(i%2)*.1],turn:[(i%2-.5)*.4,0,(2-i)*.2]},true));
    }
    return merge(parts);
  }

  function flower(petal) {
    const parts = [part(tube(.018,.022,.36,5),'#4f9c50',{at:[0,.18,0]})];
    for (let i=0;i<5;i++) {
      const a = i/5*Math.PI*2;
      parts.push(part(ball(.075,8),petal,{at:[Math.cos(a)*.1,.38+Math.sin(a)*.1,0],size:[1,1,.5]}));
    }
    parts.push(part(ball(.06,8),'#ffbf3c',{at:[0,.38,.035]}));
    return merge(parts);
  }

  function fence() {
    const wood = '#d9a877';
    return merge([
      part(box(.16,1,.16),'#b98355',{at:[0,.45,-1]}),
      part(box(.16,1,.16),'#b98355',{at:[0,.45,1]}),
      part(box(.07,.15,2.25),wood,{at:[.06,.72,0]}),
      part(box(.07,.15,2.25),wood,{at:[.06,.38,0]})
    ]);
  }

  function cloud() {
    const puffs = [[0,0,0,1.5],[1.5,-.2,.2,1.1],[-1.5,-.25,.1,1.15],[.7,.65,-.1,1.05],[-.65,.5,.2,1],[2.5,-.5,0,.7],[-2.5,-.5,0,.65]];
    return merge(puffs.map(([x,y,z,r]) => part(ball(r,16),'#ffffff',{at:[x,y,z],size:[1.1,.8,.9]})));
  }

  // Snow follows the height of each face, not a straight line.
  function mountain(radius,height,snowy) {
    const g = new THREE.ConeGeometry(radius,height,11,6).toNonIndexed();
    const p = g.attributes.position;
    for (let i=0;i<p.count;i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const n = Math.sin(x*.9+y*1.7)*Math.cos(z*1.1-y*.8);
      const loose = 1-(y/height+.5);
      p.setXYZ(i,x+n*loose*radius*.22,y+n*loose*height*.05,z+n*loose*radius*.18);
    }
    const out = part(g,'#8fb4cf',{at:[0,height/2,0]},true);
    const rockTone = new Color('#86aecb'), shade = new Color('#a3c5db'), snow = new Color('#ffffff');
    const q = out.attributes.position, colors = out.attributes.color;
    for (let i=0;i<q.count;i+=3) {
      const mid = (q.getY(i)+q.getY(i+1)+q.getY(i+2))/3/height;
      const c = snowy && mid > .6+.07*Math.sin(i*2.1) ? snow : i%2 ? shade : rockTone;
      for (let j=0;j<3;j++) colors.setXYZ(i+j,c.r,c.g,c.b);
    }
    return out;
  }

  function cottage() {
    const beam = '#7b4a34', wall = '#fbe3bb', roof = '#dc6145', trim = '#fff6e2';
    const parts = [
      part(box(5.5,.4,4.2),'#a9a5a0',{at:[0,.1,0]}),
      part(box(5,2.5,3.7),wall,{at:[0,1.5,0]})
    ];
    for (const x of [-2.5,2.5]) for (const z of [-1.85,1.85]) {
      parts.push(part(box(.24,2.6,.24),beam,{at:[x,1.5,z]}));
    }
    parts.push(part(box(5.2,.2,.14),beam,{at:[0,2.7,1.88]}));
    // The gable is a solid triangle between the two roof slabs.
    const gable = new THREE.Shape();
    gable.moveTo(-2.5,0); gable.lineTo(2.5,0); gable.lineTo(0,2.15); gable.closePath();
    parts.push(part(new THREE.ExtrudeGeometry(gable,{depth:3.6,bevelEnabled:false}),wall,{at:[0,2.72,-1.8]}));
    const pitch = Math.atan2(2.15,2.5);
    for (const side of [-1,1]) {
      const slope = [0,0,-side*pitch];
      parts.push(part(box(4,.2,4.7),roof,{at:[side*1.62,3.68,0],turn:slope}));
      for (let i=0;i<4;i++) {
        const along = -1.45+i*.98;
        parts.push(part(box(.1,.1,4.74),'#c24f36',
          {at:[side*(1.62+along*Math.cos(pitch))+side*.09,3.68-along*Math.sin(pitch)+.09,0],turn:slope}));
      }
      parts.push(part(box(4,.22,.13),trim,{at:[side*1.6,3.64,2.38],turn:slope}));
    }
    parts.push(part(box(.34,.26,4.8),'#b84a33',{at:[0,4.98,0]}));
    parts.push(part(box(.75,2,.75),'#b5644a',{at:[1.5,4.7,-.6]}),
      part(box(.95,.22,.95),'#8d4936',{at:[1.5,5.7,-.6]}));
    // Door, step and a round attic window.
    parts.push(part(box(1.2,1.95,.12),beam,{at:[0,1.25,1.9]}),
      part(box(.95,1.75,.12),'#2b7a70',{at:[0,1.2,1.95]}),
      part(box(.5,.45,.1),'#ffe59a',{at:[0,1.68,2]}),
      part(ball(.06,10),'#ffce52',{at:[.33,1.15,2.05]}),
      part(box(1.7,.16,.75),'#c3bdb4',{at:[0,.24,2.35]}),
      part(box(2.1,.14,1.1),'#b2aca3',{at:[0,.1,2.5]}),
      part(tube(.38,.38,.1,20),beam,{at:[0,3.65,1.82],turn:[Math.PI/2,0,0]}),
      part(tube(.28,.28,.12,20),'#ffe59a',{at:[0,3.65,1.84],turn:[Math.PI/2,0,0]}));
    for (const x of [-1.6,1.6]) {
      parts.push(part(box(1.05,1.05,.1),trim,{at:[x,1.65,1.88]}),
        part(box(.85,.85,.1),'#ffdf8a',{at:[x,1.65,1.92]}),
        part(box(.07,.85,.1),trim,{at:[x,1.65,1.95]}),
        part(box(.85,.07,.1),trim,{at:[x,1.65,1.95]}),
        part(box(.2,1,.08),'#2b7a70',{at:[x-.64,1.65,1.91]}),
        part(box(.2,1,.08),'#2b7a70',{at:[x+.64,1.65,1.91]}),
        part(box(1.15,.24,.32),beam,{at:[x,1.02,2.03]}));
      for (let i=0;i<5;i++) {
        parts.push(part(ball(.12,8),i%2?'#ff8a6b':'#ffd5de',{at:[x-.42+i*.21,1.22,2.08]}));
      }
    }
    return merge(parts);
  }

  // The plane faces +X. Its propeller and banner are separate so they can move.
  function plane() {
    const red = '#e5533d', cream = '#fff3da';
    return merge([
      part(pill(.42,1.9),red,{turn:[0,0,Math.PI/2],size:[1,1,.9]}),
      part(pill(.3,1.5),cream,{at:[.05,-.2,0],turn:[0,0,Math.PI/2],size:[1,1,1]}),
      part(box(.85,.09,4),cream,{at:[.3,.02,0]}),
      part(box(.87,.1,.5),red,{at:[.3,.02,1.78]}),
      part(box(.87,.1,.5),red,{at:[.3,.02,-1.78]}),
      part(ball(.33),'#9fdcf5',{at:[.25,.36,0],size:[1.25,.85,.8]}),
      part(box(.5,.72,.09),red,{at:[-1.25,.48,0],turn:[0,0,.25]}),
      part(box(.45,.07,1.5),cream,{at:[-1.25,.15,0]}),
      part(ball(.16,12),'#33485c',{at:[1.42,0,0]}),
      part(tube(.17,.17,.12,14),'#33485c',{at:[.5,-.68,.42],turn:[Math.PI/2,0,0]}),
      part(tube(.17,.17,.12,14),'#33485c',{at:[.5,-.68,-.42],turn:[Math.PI/2,0,0]}),
      part(box(.07,.4,.07),'#33485c',{at:[.5,-.5,.3]}),
      part(box(.07,.4,.07),'#33485c',{at:[.5,-.5,-.3]})
    ]);
  }

  // The guide from the original site, in the round. Feet at the origin.
  function guide() {
    const skin = '#f2b48c', hair = '#232b3d', jacket = '#f59a33', jeans = '#3e6794', dark = '#1c2432';
    const parts = [
      part(pill(.13,.34),jeans,{at:[-.16,.36,0]}), part(pill(.13,.34),jeans,{at:[.16,.36,0]}),
      part(ball(.16),'#fffaf0',{at:[-.17,.09,.06],size:[.9,.58,1.4]}),
      part(ball(.16),'#fffaf0',{at:[.17,.09,.06],size:[.9,.58,1.4]}),
      // An open jacket over a white shirt.
      part(pill(.27,.36),'#fffaf0',{at:[0,.96,.02],size:[1,1,.8]}),
      part(pill(.2,.42),jacket,{at:[-.18,.95,0],size:[1,1,1.12],turn:[0,0,-.06]}),
      part(pill(.2,.42),jacket,{at:[.18,.95,0],size:[1,1,1.12],turn:[0,0,.06]}),
      part(tube(.1,.12,.16,12),skin,{at:[0,1.36,0]}),
      part(pill(.1,.42),jacket,{at:[-.39,.95,.02],turn:[0,0,-.22]}),
      part(ball(.11),skin,{at:[-.46,.64,.05]}),
      // Head, ears and a soft cap of hair with a side-swept fringe.
      part(ball(.43,24),skin,{at:[0,1.78,0],size:[1,.96,.94]}),
      part(ball(.1),skin,{at:[-.42,1.74,0]}), part(ball(.1),skin,{at:[.42,1.74,0]}),
      part(ball(.46,24),hair,{at:[0,1.89,-.08],size:[1.03,.93,.98]}),
      part(ball(.21),hair,{at:[-.24,2.07,.24],size:[1.1,.7,.8],turn:[0,0,.5]}),
      part(ball(.23),hair,{at:[.03,2.13,.27],size:[1.2,.66,.75],turn:[0,0,.1]}),
      part(ball(.19),hair,{at:[.28,2.05,.2],size:[1,.75,.8],turn:[0,0,-.6]}),
      part(ball(.17),hair,{at:[.12,2.27,0],size:[1.3,.6,1],turn:[0,0,-.35]}),
      part(ball(.15),hair,{at:[-.13,2.27,.02],size:[1.3,.6,1],turn:[0,0,.3]})
    ];
    for (const x of [-.155,.155]) {
      parts.push(part(ball(.058,12),dark,{at:[x,1.77,.385],size:[.85,1.25,.5]}),
        part(ball(.018,8),'#ffffff',{at:[x+.017,1.8,.415]}),
        part(box(.13,.026,.03),hair,{at:[x,1.905,.395],turn:[0,0,x>0?-.12:.12]}),
        part(ball(.055,10),'#f09a80',{at:[x*1.65,1.665,.325],size:[1,.6,.4]}));
    }
    parts.push(part(ball(.035,8),'#e39f78',{at:[0,1.71,.415]}),
      part(new THREE.TorusGeometry(.085,.016,6,14,Math.PI),'#a4503f',{at:[0,1.645,.385],turn:[-.15,0,Math.PI]}));
    // The raised arm turns around the shoulder.
    const arm = merge([part(pill(.1,.4),jacket,{at:[0,.27,0]}), part(ball(.13),skin,{at:[0,.61,0]}),
      part(pill(.04,.07),skin,{at:[-.12,.66,0],turn:[0,0,.9]})]);
    return {body:merge(parts), arm};
  }

  Object.assign(valley,{random,part,merge,box,ball,tube,pine,leafy,rock,grass,flower,fence,cloud,mountain,cottage,plane,guide});
})();
