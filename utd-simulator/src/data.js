// UT Dallas campus definition. Units are metres; +x is east, +z is south. The origin is the Trellis Plaza at the
// north end of the Campus Mall. The layout is a hand-placed, stylised take on the real campus, not survey data.

export const WORLD = { minX: -800, maxX: 800, minZ: -750, maxZ: 950 };

// [code, name, x, z, width(x), depth(z), height, style]
export const BUILDINGS = [
  // Central campus, west of the Mall
  ['FO', 'Founders Building', -105, 70, 70, 60, 16, 'brick'],
  ['FN', 'Founders North', -105, 0, 60, 40, 14, 'brick'],
  ['BE', 'Lloyd V. Berkner Hall', -205, 40, 70, 90, 14, 'brick'],
  ['SLC', 'Science Learning Center', -195, -60, 70, 50, 16, 'glass'],
  ['SCI', 'Sciences Building', -290, -10, 80, 100, 20, 'glass'],
  ['GR', 'Cecil H. Green Hall', -105, 160, 70, 50, 14, 'brick'],
  ['HH', 'Hoblitzelle Hall', -105, 245, 70, 50, 10, 'brick'],
  ['PHY', 'Physics Building', -205, 160, 60, 50, 12, 'concrete'],
  ['MP', 'Multipurpose Building', -110, 335, 80, 60, 10, 'concrete'],
  ['AD', 'Administration Building', -110, 420, 70, 50, 12, 'concrete'],
  // Central campus, east of the Mall
  ['JO', 'Erik Jonsson Academic Center', 100, 148, 80, 60, 16, 'brick'],
  ['', 'Jonsson Performance Hall', 100, 92, 44, 30, 12, 'concrete'],
  ['CB', 'Classroom Building', 95, 235, 60, 40, 8, 'brick'],
  ['SSA', 'Student Services Addition', 100, 310, 70, 50, 16, 'glass'],
  ['SSB', 'Student Services Building', 105, 385, 80, 50, 16, 'green'],
  ['VCB', 'Visitor Center & Bookstore', 120, 470, 80, 50, 9, 'white'],
  // Heart of campus
  ['MC', 'Eugene McDermott Library', 0, -75, 80, 70, 20, 'concrete'],
  ['SU', 'Student Union', 165, -45, 80, 90, 12, 'white'],
  ['AB', 'Activity Center', 275, -50, 90, 100, 14, 'concrete'],
  ['ATC', "Edith O'Donnell Arts & Technology Building", 85, -175, 130, 70, 18, 'white'],
  // Engineering, north campus
  ['ECSS', 'Engineering & Computer Science South', -90, -190, 90, 90, 18, 'brick'],
  ['ECSN', 'Engineering & Computer Science North', -90, -330, 100, 70, 16, 'brick'],
  ['ECSW', 'Engineering & Computer Science West', -215, -250, 90, 130, 20, 'glass'],
  ['NSERL', 'Natural Science & Engineering Research Lab', -80, -440, 120, 60, 20, 'steel'],
  ['BSB', 'Bioengineering & Sciences Building', 70, -440, 130, 60, 20, 'glass'],
  ['PS3', 'Parking Structure 3', 215, -300, 80, 120, 15, 'parking'],
  // Housing, west campus
  ['RHN', 'Residence Hall North', -470, -335, 30, 90, 16, 'dorm'],
  ['RHS', 'Residence Hall South', -470, -215, 30, 90, 16, 'dorm'],
  ['RHNW', 'Residence Hall Northwest', -560, -365, 30, 90, 16, 'dorm'],
  ['RHW', 'Residence Hall West', -560, -260, 30, 90, 16, 'dorm'],
  ['RHSW', 'Residence Hall Southwest', -560, -160, 30, 80, 16, 'dorm'],
  ['DHW', 'Dining Hall West', -470, -90, 60, 40, 8, 'white'],
  ['RCW', 'Recreation Center West', -575, -60, 60, 50, 10, 'concrete'],
  ['PS4', 'Parking Structure 4', -400, -320, 70, 110, 15, 'parking'],
  // East campus
  ['JSOM', 'Naveen Jindal School of Management', 300, 262, 90, 110, 18, 'glass'],
  ['JSOM II', 'JSOM II', 300, 140, 80, 60, 18, 'glass'],
  ['DGA', 'Davidson-Gundy Alumni Center', 300, 385, 70, 50, 9, 'white'],
  ['PS1', 'Parking Structure 1', 445, 230, 80, 120, 15, 'parking'],
  ['CRA', 'Callier Center Richardson', 450, 390, 70, 60, 10, 'brick'],
  ['ATH', "O'Donnell Athenaeum · Crow Museum of Asian Art", 240, 610, 90, 70, 14, 'white'],
  // Northside, across Synergy Park Blvd
  ['', 'Northside', -210, -625, 80, 50, 17, 'north'],
  ['', 'Northside', -110, -625, 80, 50, 14, 'dorm'],
  ['', 'Northside', 0, -625, 90, 50, 17, 'north'],
  ['', 'Northside', 110, -625, 80, 50, 14, 'dorm'],
  ['', 'Northside', 210, -625, 80, 50, 17, 'north'],
];

// Apartment rows: Canyon Creek Heights and University Village.
for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) BUILDINGS.push(['', 'Canyon Creek Heights', -610 + c * 60, 90 + r * 60, 44, 16, 9, 'apt']);
for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) {
  if (r < 2 && c > 3) continue;
  BUILDINGS.push(['', 'University Village', -620 + c * 56, 400 + r * 62, 40, 15, 8, 'apt']);
}

// [x, z, width, depth, kind]
export const ROADS = [
  [0, 880, 1600, 24, 'W Campbell Rd'],
  [0, -540, 1600, 16, 'Synergy Park Blvd'],
  [-700, 100, 18, 1700, 'Waterview Pkwy'],
  [700, 100, 18, 1700, 'N Floyd Rd'],
  [375, 170, 12, 1420, 'Rutford Ave'],
  [-350, -10, 10, 1060, 'Drive A'],
  [-162, 520, 1075, 10, 'Franklyn Jenifer Dr'],
  [-7.5, 680, 7, 400, 'University Pkwy'],
  [7.5, 680, 7, 400, 'University Pkwy'],
];

export const CIRCLE = { x: 0, z: 452, r: 30, inner: 15 };

export const LOTS = [
  [-230, 620, 180, 150], [170, 740, 200, 120], [-150, 760, 200, 110], [480, 620, 160, 180], [510, 0, 110, 90],
  [330, -430, 70, 150], [-270, -430, 110, 90], [-450, 30, 110, 60], [230, 500, 110, 30], [-560, -480, 180, 60],
  [520, -480, 200, 70], [-240, 300, 90, 120],
];

// Sports: [x, z, w, d, kind]
export const FIELDS = [
  [540, -130, 70, 110, 'soccer'], [450, -130, 70, 110, 'soccer'], [570, -330, 100, 100, 'baseball'],
  [450, -330, 80, 80, 'baseball'], [470, 80, 36, 36, 'tennis'], [512, 80, 36, 36, 'tennis'], [554, 80, 36, 36, 'tennis'],
  [-640, -60, 30, 18, 'tennis'], [-470, -30, 28, 15, 'volley'],
];

export const POOLS = [
  [0, 75, 8, 70], [0, 165, 8, 70], [0, 255, 8, 70], [0, 340, 8, 60],
];
export const PONDS = [[-90, -262, 5], [0, 452, 6]]; // round fountains: TI Plaza, traffic circle

export const PLAZAS = [
  [0, 205, 44, 395, '#cfc6b4'],   // the Mall promenade
  [0, -5, 60, 34, '#d8cfbd'],     // Trellis Plaza
  [85, -108, 30, 26, '#d2c9b8'],  // Chess Plaza apron
  [-90, -262, 80, 44, '#d5ccba'], // TI Plaza
  [215, 30, 34, 26, '#cfc6b4'],   // Spirit Rocks
  [-15, -140, 22, 18, '#d2c9b8'], // Love Jack
  [0, -585, 470, 12, '#cfc6b4'],  // Northside walk
];

export const PLINTH = { x: 85, z: -45, w: 60, d: 50, h: 1.2 };
export const CHESS = { x: 85, z: -108, size: 14 };
export const LOVEJACK = { x: -15, z: -140 };
export const ROCKS = { x: 215, z: 30 };
export const TRELLIS = { x: 0, z: -5, w: 44, d: 22 };

// Walkway graph: nodes, then edges by name. Sidewalks are drawn from this and NPCs walk it.
export const NODES = {
  Wa: [-50, 8], Wb: [-50, 120], Wc: [-50, 210], Wd: [-50, 300], We: [-50, 378], Wf: [-50, 440],
  Ea: [50, 8], Eb: [50, 120], Ec: [50, 193], Ed: [50, 270], Ee: [50, 347], Ef: [50, 440],
  Ma: [0, 8], Mb: [0, 120], Mc: [0, 210], Md: [0, 300], Me: [0, 410],
  La: [-17, 20], Lb: [-17, 120], Lc: [-17, 210], Ld: [-17, 300], Le: [-17, 400],
  Ra: [17, 20], Rb: [17, 120], Rc: [17, 210], Rd: [17, 300], Re: [17, 400],
  Sw: [-22, 500], Se: [22, 500], Cw: [-22, 868], Ce: [22, 868],
  Bw: [-152, 120], Bn: [-152, -128], Nw: [-50, -128], Nm: [-12, -128], Ne: [48, -128], Nx: [150, -128],
  Pe: [48, 8], Ps: [85, -12], Sr: [215, 14], Rr: [366, 14], Su: [240, 14],
  Tp: [-12, -262], Tw: [-160, -262], Xn: [-12, -395], Xw: [-270, -395], Xe: [300, -395], Xs: [300, -128],
  Dw: [-343, -128], Hd: [-515, -128], Hn: [-515, -410], Hs: [-515, -30],
  Je: [366, 193], Jm: [240, 193], Ja: [240, 330], Jb: [366, 330],
  Vw: [-240, 210], Vd: [-343, 210], Vs: [-343, 378], Vx: [-240, 378],
  Ns: [-12, -532], Nn: [-12, -585], Na: [-230, -585], Nb: [230, -585],
};
export const EDGES = [
  'Wa Wb', 'Wb Wc', 'Wc Wd', 'Wd We', 'We Wf', 'Ea Eb', 'Eb Ec', 'Ec Ed', 'Ed Ee', 'Ee Ef',
  'Wa Ma', 'Ma Ea', 'Wb Lb', 'Lb Mb', 'Mb Rb', 'Rb Eb', 'Wc Lc', 'Lc Mc', 'Mc Rc', 'Rc Ec', 'Wd Ld', 'Ld Md', 'Md Rd', 'Rd Ed',
  'La Lb', 'Lb Lc', 'Lc Ld', 'Ld Le', 'Ra Rb', 'Rb Rc', 'Rc Rd', 'Rd Re', 'La Ma', 'Ra Ma', 'Le Me', 'Re Me',
  'Wf Sw', 'Ef Se', 'Sw Cw', 'Se Ce', 'We Le', 'Ee Re',
  'Wb Bw', 'Bw Bn', 'Bn Nw', 'Wa Nw', 'Nw Nm', 'Nm Ne', 'Ne Nx', 'Ea Pe', 'Pe Ne', 'Pe Ps', 'Pe Su', 'Su Sr', 'Su Rr',
  'Nm Tp', 'Tp Tw', 'Tp Xn', 'Xn Xw', 'Xn Xe', 'Xe Xs', 'Xs Nx', 'Bn Dw', 'Dw Hd', 'Hd Hn', 'Hd Hs',
  'Ec Jm', 'Jm Je', 'Jm Ja', 'Ja Jb', 'Jb Je', 'Je Rr',
  'Wc Vw', 'Vw Vd', 'Vd Vs', 'Vs Vx', 'Vx We', 'Vd Dw',
  'Xn Ns', 'Ns Nn', 'Nn Na', 'Nn Nb',
];

// Named places for the HUD. First hit wins: [name, district, x, z, w, d]
export const AREAS = [
  ['The Plinth', 'Heart of Campus', 85, -45, 66, 56],
  ['Trellis Plaza', 'Heart of Campus', 0, -5, 62, 36],
  ['Chess Plaza', 'Heart of Campus', 85, -108, 32, 28],
  ['Spirit Rocks', 'Heart of Campus', 215, 30, 44, 36],
  ['Love Jack', 'Heart of Campus', -15, -140, 26, 22],
  ['Reflecting Pools', 'Campus Mall', 0, 205, 30, 395],
  ['Campus Mall', 'Central Campus', 0, 205, 100, 400],
  ['TI Plaza', 'Engineering', -90, -262, 84, 48],
  ['Comet Circle', 'South Campus', 0, 452, 80, 80],
  ['University Parkway', 'South Campus', 0, 690, 70, 400],
  ['Engineering Quad', 'North Campus', -60, -300, 420, 330],
  ['Residence Halls', 'West Campus', -520, -230, 240, 420],
  ['Canyon Creek Heights', 'West Campus', -520, 180, 280, 280],
  ['University Village', 'Southwest Campus', -480, 530, 380, 340],
  ['Northside', 'Across Synergy Park', 0, -640, 560, 140],
  ['Comet Fields', 'East Campus', 510, -220, 260, 380],
  ['Tennis Center', 'East Campus', 512, 80, 140, 60],
  ['Jindal School', 'East Campus', 300, 230, 150, 260],
];

export const CHECKPOINTS = [
  { name: 'Reflecting Pools', x: 0, z: 210 },
  { name: 'The Plinth', x: 85, z: -45 },
  { name: 'Spirit Rocks', x: 215, z: 30 },
  { name: 'Chess Plaza', x: 85, z: -108 },
  { name: 'Love Jack', x: -15, z: -133 },
];

// Title-screen flyover: slow dollies over open ground. from/to are camera positions, at is what it looks at.
export const TOUR = [
  { from: [-34, 30, 190], to: [24, 26, 70], at: [30, 9, -70], cap: 'The Plinth · McDermott Library · Heart of campus' },
  { from: [-46, 24, 470], to: [40, 30, 380], at: [0, 4, 190], cap: 'Campus Mall · Reflecting pools · Magnolia allée' },
  { from: [70, 46, -118], to: [-20, 40, -140], at: [-120, 6, -290], cap: 'Engineering Quad · ECSS · ECSN · ECSW' },
  { from: [226, 30, 60], to: [180, 34, -128], at: [60, 6, -120], cap: 'Spirit Rocks · Chess Plaza · ATEC' },
];

export const SPAWN = { x: 0, z: 30, yaw: Math.PI };

export const BOT_NAMES = ['Temoc', 'Enarc', 'Whoosh', 'Comet 42', 'ECS Gremlin', 'JSOM Suit', 'Chess GM', 'ATEC Kid', 'Plinth Regular',
  'Tobor Fan', 'Nebula', 'Late for CS 3345', 'Boba Run', 'Pub Trivia', 'Radio UTD', 'Night Owl', 'Mercury Staff', 'Orbit', 'Halley',
  'Res Hall RA', 'Makerspace', 'Hackathon', 'Founders Ghost', 'Green Fellow', 'McDermott Scholar', 'Stargazer', 'Comet Cab', 'NSERL Glow',
  'Parking Hunter', 'SU Pianist', 'Discrete Math', 'Soph Slump', 'Senior Design', 'Coursebook', 'eLearning Down', 'Galaxy Brain',
  'Tailgate', 'Intramural', 'Photon', 'Zenith'];

export const BOT_LINES = ['whoosh 🧡💚', 'anyone seen an open spot in PS3?', 'meet at the Plinth in 5', 'the mist at the Trellis hits different in August',
  'chess plaza is undefeated', 'who has the CS 3345 notes', 'Tobor just cut me off', 'boba at the SU?', 'library 4th floor is silent, I repeat silent',
  'spirit rocks got repainted again', 'go comets', 'ECSW or ECSS for studying?', 'the magnolias are blooming', 'career fair in the AB tomorrow',
  'fountain… I mean reflecting pool hop?', 'race you to Love Jack', 'JSOM atrium has the best chairs', 'dining hall west run, who is in',
  'it is 104 outside and I walked from Northside', 'whoosh'];
