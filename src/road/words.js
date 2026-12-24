/* Everything written on the vehicles: makes, models, number plates, stickers, liveries. All invented. No three.js.
   LIVERY rows are [key, big line, small line, background, ink, accent]; the picture atlas is painted from them. */

export const MAKES = {
  budget: ['Pip', 'Dab', 'Tuppence', 'Bodkin', 'Minnow', 'Crumb', 'Doma', 'Zazu', 'Frugal', 'Noko'],
  family: ['Regent', 'Halden', 'Merrick', 'Fairlow', 'Ostrel', 'Calloway', 'Brisk', 'Norvik', 'Tamber', 'Sorano', 'Veldt'],
  posh: ['Landlord', 'Aurelian', 'Von Tass', 'Marchmont', 'Kestrel', 'Ardent', 'Belvoir', 'Lindqvist'],
  sport: ['Stiletto', 'Vespri', 'Torrente', 'Falchetto', 'Ravager', 'Comet', 'Scalpel', 'Zephyr'],
  work: ['Loaf', 'Hodge', 'Grafter', 'Barge', 'Tarn', 'Ironside', 'Bullock', 'Mule'],
  heavy: ['Grossmann & Sohn', 'Bison', 'Thorvald', 'Mastodon', 'Kolossa', 'Big Ron', 'Hercynia'],
  bike: ['Wasp', 'Kitsu', 'Brawler', 'Thunderbox', 'Ferrit', 'Morello', 'Buzzard'],
  future: ['Volta', 'Quietly', 'Amperon', 'Hush', 'Ion & Co', 'Plinth'],
};
export const MODELS = {
  budget: ['1.0', 'Uno Mas', 'Bubble', 'Junior', 'Micro', 'Hop', 'Snack', 'Bitsy', 'Popover', 'Ditto', 'Tiddler', 'Errand'],
  family: ['400', 'Consort', 'Tuesday', 'Meridian', 'Compromise', 'Vista', 'Cadence', 'Sensible', 'Prelate', 'Borough', 'Average', 'Tempo', 'Monotone', 'Outing', '1800', 'Mortgage'],
  posh: ['Sovereign', 'V8', 'Magnate', 'Imperial', 'Dividend', 'Estate Tax', 'Portfolio', 'Longreach', 'Barrister', 'Chairman'],
  sport: ['GT', 'Spyder', 'RS 5', 'Midlife', 'Turbo S', 'Bandit', 'Cosa Mia', '900 R', 'Lawsuit', 'Fastback', 'Gran Coda'],
  work: ['Carrier', 'Hauler', 'Longbed', 'Foreman', 'Dependable', 'Overtime', 'Half-Ton', 'Packhorse', 'Invoice', 'Yardmaster'],
  heavy: ['480', 'Turnpike', 'Longnose', 'Globetrundler', 'XL 540', 'Nightshift', 'Tugmaster'],
  bike: ['250', '600 RR', 'Cruiser', 'Scrambler', 'Organ Donor', 'Slipstream', 'Nomad', 'Pastime'],
  future: ['One', 'Zero', 'e-3', 'Lounge', 'Pebble', 'Loop', 'Mk Next', 'Silence'],
};
export const PLATES = ['NOT MINE', 'CRUMPL3', 'OOPS 1', 'EXCESS', 'LEASED', 'IM L8', 'NO CLA1M', 'WR1TE 0FF', 'MUMS', 'BRAKE4', 'B4 L4NCH', '2 LOUD',
  'ON LOAN', 'DADS OLD', 'SORRY', '4 SALE', 'TA1LG8R', 'N0 BRAKE', 'SNOOZE', 'U TURN', 'PAID 4', '1N DEBT', 'KA PUT', 'HONK', 'YES DEAR', 'HOLD ON', 'BUMPER', 'DENTED', 'GR8 APE', 'R U OK',
  'FRAG1LE', 'TOW ME', 'LOST', 'W1DE LD', 'UH OH', 'CLOSE 1', 'M1ND GAP', 'OH DEER', '3RD LANE', 'ALMOST'];
export const STICKERS = ['MY OTHER CAR IS ALSO DENTED', 'BABY ON BOARD (SOMEWHERE)', 'HOW IS MY DRIVING? PLEASE DO NOT ANSWER', 'I BRAKE FOR NO REASON', 'IF YOU CAN READ THIS, BRAKE',
  'POWERED BY SPITE', 'HONK IF PARTS FALL OFF', 'THIS STICKER IS STRUCTURAL', 'PROUD PARENT OF AN AVERAGE CHILD', 'STILL MAKING PAYMENTS', 'AIRBAGS SOLD SEPARATELY',
  'NO TOOLS LEFT IN THIS VEHICLE', 'WORLD\'S OKAYEST DRIVER', 'CAUTION: DRIVER SINGING', 'EXCESS: $500', 'KEEP LEFT, KEEP CALM', 'I\'D RATHER BE PARKED', 'VISIT SCENIC HARD SHOULDER',
  'SLOW DOWN, IT\'S A HIRE CAR', 'MIND THE PAINT', 'CLAIMS HANDLER ON BOARD', 'CLEAN ME', 'ALSO AVAILABLE UNDENTED', 'THE DOG CHOSE IT'];

export const LIVERY = [
  ['peas', 'PETIT & POIS', 'frozen peas, moving briskly', '#1f6b3a', '#f4f1e4', '#a9d15b'],
  ['ducks', 'DUCKWORTH BATHROOMS', 'every bath a rubber duck', '#f2c53d', '#1c3550', '#ffffff'],
  ['late', 'EVENTUALLY LOGISTICS', 'it is on its way, probably', '#1d2f49', '#ffffff', '#ff7a2f'],
  ['glass', 'BRITTLE BROS. GLASS', 'please stay well back', '#dfe9ea', '#1d5c6b', '#ff5a4a'],
  ['cheese', 'HOLE FOODS CHEESE CO.', 'mostly cheese', '#f4b72f', '#5b2b12', '#fff4d0'],
  ['soup', 'GRANDMA\'S INDUSTRIAL SOUP', 'made with love, by the tonne', '#a92a22', '#fff3e0', '#f2c14b'],
  ['pillow', 'SOFT LANDINGS PILLOWS', 'the safest lorry on the road', '#b9c9e8', '#2b3a63', '#ffffff'],
  ['post', 'PARCELLUS', 'left with a neighbour since 1974', '#4b2a78', '#ffffff', '#ffb02e'],
  ['piano', 'FORTE PIANO MOVERS', 'we have only dropped three', '#17181c', '#e9ddc3', '#c9a24b'],
  ['fish', 'TOMORROW\'S CATCH', 'fresh fish, yesterday\'s prices', '#0f6f86', '#ffffff', '#ffd66b'],
  ['moving', 'HEAVE & HOE REMOVALS', 'mind the wardrobe', '#e8e1d2', '#8a2b25', '#25415c'],
  ['nut', 'NUTS TO THAT FASTENERS', '40 million loose screws', '#c7cbcf', '#23282d', '#e2491f'],
  ['milk', 'UDDERLY FINE DAIRY', 'shaken, by road', '#f3f5f2', '#1b1c1e', '#7fc4e8'],
  ['gas', 'CALM GAS', 'perfectly safe, we checked twice', '#d9dcdd', '#c0261d', '#1f3b63'],
  ['bread', 'LOAF AFFAIRS', 'bread, and what bread leads to', '#c98a3f', '#fff6e2', '#5d3413'],
  ['ins', 'SMALL PRINT INSURANCE', 'terms, conditions, more terms', '#1b6d78', '#ffffff', '#f7c3cd'],
  ['toy', 'JUMBLE TOYS', 'some assembly, some tears', '#e5402f', '#ffffff', '#ffd43a'],
  ['plant', 'FROND OF YOU PLANTS', 'do not water the driver', '#2f7d4f', '#f0f7e6', '#f29bb4'],
  ['bank', 'MATTRESS SAVINGS BANK', 'your money, resting', '#223a30', '#e6d9a8', '#ffffff'],
  ['ice', 'BRAIN FREEZE', 'eat it before the junction', '#f7b9cc', '#6b2b4a', '#ffffff'],
  ['tax', 'TOTAL TAXIS', 'the long way round', '#f2b90f', '#17181a', '#ffffff'],
  ['cone', 'CONES & TAPE DEPT.', 'causing the queue since 1962', '#f08a1d', '#1b1d1f', '#ffffff'],
  ['bus', 'CROSSTOWN 13', 'NOT IN SERVICE', '#17181a', '#ffb52e', '#ffb52e'],
  ['coach', 'WANDERLUST & SON', 'coach tours of other car parks', '#f1eee6', '#7a1f3d', '#e0a33a'],
  ['school', 'SCHOOL BUS', 'send snacks', '#f0a81c', '#17181a', '#17181a'],
  ['clean', 'SPOTLESS REPUTATION', 'dry cleaning and light law', '#ffffff', '#2457a6', '#7fc4e8'],
  ['drain', 'DRAIN, DRAIN, GO AWAY', 'blockages politely discussed', '#2b6fb0', '#ffffff', '#ffe04a'],
  ['grave', 'REST ASSURED', 'funeral directors, no rush', '#121214', '#c9b27a', '#c9b27a'],
  ['horse', 'HAY FEVER LIVESTOCK', 'no horses today', '#5c4a33', '#f1e7d0', '#d59a3a'],
  ['sand', 'GRIT EXPECTATIONS', 'sand, gravel, feelings', '#d9a441', '#2a2118', '#ffffff'],
  ['box', 'BOX BOX BOXES', 'boxes, in boxes', '#b98a56', '#3a2513', '#ffffff'],
  ['rent', 'U-DENT RENTALS', 'you return it, we sigh', '#f36f21', '#ffffff', '#1c2b4a'],
];
export const CONTAINERS = [['OVERSEA', '#8c2f22'], ['BIG BLUE BOX', '#1f4f86'], ['EVENTUAL', '#2f6b48'], ['MERELY', '#7fa9b8'], ['PONDEROUS', '#c96a1e'], ['TARE & FRET', '#5a5f66'], ['HULLABALOO', '#d9b42c']];
export const VANS = ['peas', 'cheese', 'post', 'fish', 'bread', 'ins', 'toy', 'plant', 'clean', 'drain', 'cone', 'rent', 'glass', 'soup'];
export const LORRIES = ['peas', 'ducks', 'late', 'glass', 'cheese', 'soup', 'pillow', 'post', 'piano', 'fish', 'nut', 'milk', 'bread', 'ins', 'toy', 'plant', 'bank', 'box'];

const AZ = 'ABCDEFGHJKLMNPRSTUVWXYZ', D9 = '0123456789';
export function plate(R) {
  if (R() < .3) return PLATES[R() * PLATES.length | 0];
  const s = (t, n) => { let o = ''; for (let i = 0; i < n; i++) o += t[R() * t.length | 0]; return o; };
  const k = R() * 4 | 0;
  return k === 0 ? s(AZ, 3) + ' ' + s(D9, 3) : k === 1 ? s(D9, 1) + s(AZ, 3) + s(D9, 3) : k === 2 ? s(AZ, 2) + s(D9, 2) + ' ' + s(AZ, 3) : s(AZ, 1) + s(D9, 3) + ' ' + s(AZ, 2);
}
