// Each string is a row of hexadecimal bit masks, one digit per pixel row.
// Four-pixel lettering keeps the longer message readable on a narrow screen.
const bannerGlyphs = {
  B:'e99e99e', D:'e99999e', G:'788b997', H:'999f999',
  J:'7111196', K:'99aca99', Q:'69999b7', T:'f444444',
  U:'9999996', V:'9999966', X:'9966699', Y:'9996444', Z:'f11248f',
  A:'699f999', C:'7888887', E:'f88e88f', F:'f88e888',
  I:'e44444e', L:'888888f', M:'9ff9999', N:'99ddbb9',
  O:'6999996', P:'e99e888', R:'e99ea99', S:'788611e',
  W:'9999ff9', '!':'8888808', ' ':'0000000'
};

// Prepare the columns once. The ribbon can then ripple without blurring text.
function makeBanner(message, fabric, lettering) {
  const columns = [];
  for (const letter of message.toUpperCase()) {
    const glyph = bannerGlyphs[letter] ?? bannerGlyphs[' '];
    const count = letter === '!' ? 1 : ' I'.includes(letter) ? 3 : 4;
    for (let x=0; x<count; x++) {
      const dots = [];
      for (let y=0; y<7; y++) {
        if (parseInt(glyph[y],16) & (8 >> x)) dots.push(y);
      }
      columns.push(dots);
    }
    columns.push([]);
  }
  return {columns, fabric, lettering, length: columns.length+10};
}

const flights = [
  makeBanner('Welcome!', '#ffda73', '#18364b'),
  makeBanner('Open for commissions', '#fff9dc', '#154a47'),
  null // A regular flyby.
];

function towBanner(banner,x,y) {
  const edge = '#214054';
  const hook = x-13;
  const cable = 11;
  // The lines meet at the tail and fan out to the two corners.
  for (let i=0;i<cable;i++) {
    const spread = Math.round(i*.55);
    rect(hook-i,y-spread,1,1,edge);
    rect(hook-i,y+spread,1,1,edge);
  }
  for (let i=0;i<banner.length;i++) {
    const behind = banner.length-1-i;
    const wave = Math.sin(behind*.082-seconds*2.6)*Math.min(1.2,behind/35);
    const left = hook-cable-behind;
    const top = y+Math.round(wave)-7;
    rect(left,top,1,15,edge);
    if (i===0 || behind===0) continue;
    rect(left,top+1,1,13,banner.fabric);
    const dots = banner.columns[i-5];
    if (dots) for (const row of dots) rect(left,top+4+row,1,1,banner.lettering);
  }
}

function flyPlanes(altitude) {
  // Offset the first pass so the welcome is visible on page load. Each
  // plane clears the screen with its entire banner before the next enters.
  const cycle = seconds/12 + .5;
  const banner = flights[Math.floor(cycle)%flights.length];
  const t = cycle%1;
  const progress = t + .11*Math.sin(2*Math.PI*t);
  const tail = banner ? 24+banner.length : 14;
  const x = Math.round(-16+(width+tail+18)*progress);
  const y = Math.round(altitude+1.5*Math.sin(seconds*.85));
  if (banner) towBanner(banner,x,y);
  sprite(plane,x,y,1);
}
