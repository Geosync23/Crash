// Vehicle definitions. Metres, kg. x is forward, y up, z right; origin on the ground at mid-length.
const base = { // pre: spring preload trim, measured so each car rolls at its drawn ride height
  n: 2.7, noseLen: .85, tailLen: .6, sill: .22, chin: .2, bumperTop: .56, tailBumperTop: .6,
  // outward offset of the skin against height fraction: [t, side, nose, tail]
  prof: [[0, -.06, -.1, -.1], [.08, -.015, -.035, -.05], [.3, .004, 0, 0], [.55, .012, -.012, -.004], [.7, .0, -.035, -.012], [.74, .012, -.05, -.02], [.9, -.012, -.085, -.03], [.97, -.034, -.12, -.05], [1, -.075, -.17, -.09]],
  crown: .055, flare: .028, spokes: 5, rim: '#c9ccd0', seatRows: 2, power: 1, stiff: 1, door2: true, lid: 'deck', price: 24000,
};
export const CARS = {
  sedan: { ...base, name: 'Regent 400', pre: [1.332, 1.015], blurb: 'Sensible four-door saloon', L: 4.74, W: 1.84, mass: 1480, r: .335, xF: 1.44, xR: -1.36,
    H: [[2.37, .69], [2.0, .8], [1.5, .885], [.9, .955], [0, .965], [-1, .985], [-1.7, 1.03], [-2.2, 1.04], [-2.37, 1.02]],
    xA: .92, xC: -1.62, xRF: .2, xRR: -1.0, yRF: 1.385, yRR: 1.39, roofUp: .06, zR: .6, xB: -.2, xD0: .98, xD2: -.98, cPil: .8, bow: .1, price: 31500, colors: ['#8d1420', '#dfe3e6', '#1f3f6e', '#3b4045'] },
  hatch: { ...base, name: 'Pip 1.0', pre: [1.199, 1.121], blurb: 'City hatchback, first car, last car', L: 3.86, W: 1.7, mass: 1040, r: .305, xF: 1.2, xR: -1.24, noseLen: .7, tailLen: .5, n: 2.9,
    H: [[1.93, .74], [1.65, .84], [1.25, .925], [.85, .985], [0, 1.0], [-1, 1.03], [-1.93, 1.03]],
    xA: .86, xC: -1.76, xRF: .16, xRR: -1.5, yRF: 1.46, yRR: 1.42, roofUp: .055, zR: .57, xB: -.18, xD0: .8, xD2: -.88, cPil: .79, bow: .1, lid: 'hatch', price: 14200, spokes: 7, colors: ['#f2b705', '#e9543a', '#6fc3c0', '#f3f3ee'] },
  coupe: { ...base, name: 'Stiletto GT', pre: [1.075, .945], blurb: 'Low, wide and heavily financed', L: 4.5, W: 1.93, mass: 1390, r: .345, xF: 1.4, xR: -1.3, noseLen: 1.05, tailLen: .6, n: 2.4, sill: .15, chin: .13, bumperTop: .47, tailBumperTop: .52,
    H: [[2.25, .56], [1.9, .665], [1.4, .765], [.9, .8], [0, .8], [-.7, .85], [-1.3, .905], [-1.9, .93], [-2.25, .9]],
    xA: .8, xC: -1.72, xRF: -.06, xRR: -.72, yRF: 1.16, yRR: 1.16, roofUp: .04, zR: .53, xB: -.42, xD0: .84, xD2: -.42, cPil: .74, bow: .17, crown: .045, flare: .05, door2: false, seatRows: 1, spokes: 10, rim: '#2c2e31', spoiler: true, price: 148000, colors: ['#ff5a14', '#d9d400', '#0e5a50', '#f1f1f1'] },
  suv: { ...base, name: 'Landlord V8', pre: [1.419, .975], blurb: 'Two point three tonnes of opinion', L: 4.92, W: 1.98, mass: 2280, r: .4, xF: 1.52, xR: -1.45, noseLen: .6, tailLen: .45, n: 3.5, sill: .36, chin: .34, bumperTop: .74, tailBumperTop: .74,
    H: [[2.46, 1.0], [2.2, 1.07], [1.6, 1.13], [1.0, 1.165], [0, 1.175], [-1, 1.19], [-2.46, 1.2]],
    xA: 1.0, xC: -2.27, xRF: .44, xRR: -2.0, yRF: 1.76, yRR: 1.77, roofUp: .04, zR: .68, xB: -.12, xD0: 1.02, xD2: -1.0, cPil: .74, bow: .08, lid: 'hatch', rails: true, spokes: 6, stiff: 1.35, price: 88000, colors: ['#23262a', '#4d5b45', '#e8e6df', '#5a1f28'] },
  van: { ...base, name: 'Loaf Transit', pre: [1.287, .949], blurb: 'Bakery van, contents assorted', L: 4.95, W: 1.96, mass: 1980, r: .345, xF: 1.6, xR: -1.42, noseLen: .55, tailLen: .3, n: 3.8, sill: .28, chin: .26, bumperTop: .66, tailBumperTop: .6,
    H: [[2.48, .94], [2.2, 1.03], [1.8, 1.1], [1.3, 1.14], [0, 1.15], [-2.48, 1.15]],
    xA: 1.5, xC: -2.36, xRF: .78, xRR: -2.28, yRF: 1.95, yRR: 1.99, roofUp: .02, zR: .8, xB: .2, xD0: 1.2, xD2: -.98, cPil: .3, bow: .1, lid: 'hatch', cargo: true, door2: false, seatRows: 1, spokes: 5, rim: '#9da1a5', price: 27400, colors: ['#f4f1e8', '#c8d8dc', '#d8a13a', '#a9372b'] },
};
