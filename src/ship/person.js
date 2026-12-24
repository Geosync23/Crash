// One shape for everybody aboard. A person collects some 150 properties from the swimmers, the crowd, the lifeboats, the rescue service and
// the cameras. Added one by one, that many turn an object into a slow dictionary; declared here together, reading them costs next to nothing.
// Those that change every picture begin as a fraction, so that they are stored as plain numbers for good; the others begin undefined, which
// some of the code asks for.
export class Person {
  constructor(o) {
    this.gx = .5; this.gz = .5; this.ac = .5; this.v = .5; this.th = .5; this.now = .5; this.pr = .5; this.pk = .5; this.blk = .5; this.bal = .5; this.fear = .5; this.lift = .5;
    this.brink = .5; this.tl = .5; this.wd = .5; this.dep = .5; this.h = .5; this.ox = .5; this.oz = .5; this.dx = .5; this.dz = .5; this.want_ = .5; this.gt = .5; this.free = .5;
    this.bt = .5; this.bd = .5; this.gone = .5; this.best = .5; this.cool = .5; this.actT = .5; this.actN = .5; this.mixT = .5; this.look_ = .5; this.dt = .5; this.gett = .5; this.surf = .5;
    this.slow = .5; this.pd = .5; this.owe = .5; this.hx = .5; this.hz = .5; this.stuck = .5; this.fd = .5; this.fr_ = .5; this.far = .5; this.bs = .5; this.arc = .5; this.idle_ = .5;
    this.mt = .5; this.rt = .5; this.rt2 = .5; this.gt2 = .5; this.ew = .5; this.lat = .5; this.pace = .5; this.firm = .5; this.fast = .5; this.str = .5; this.nerve = .5; this.trip = .5;
    this.frozen = .5; this.w0 = .5; this.vt = .5; this.nd = .5; this.ed = .5; this.jt_ = .5; this.E = .5; this.air = .5; this.wait = .5; this.t = .5; this.hh = .5; this.hd = .5;
    this.ko = .5; this.still = .5; this.sx = .5; this.sz = .5;
    this.parts = undefined; this.body = undefined; this.live = undefined; this.i = undefined; this.ev = undefined; this.node = undefined; this.from = undefined; this.ek = undefined; this.act = undefined;
    this.trait = undefined; this.held = undefined; this.led = undefined; this.at = undefined; this.onl = undefined; this.lostway = undefined; this.crew = undefined; this.job = undefined; this.face = undefined;
    this.spot = undefined; this.want = undefined; this.aim_ = undefined; this.boatOf = undefined; this.seat = undefined; this.side = undefined; this.rs = undefined; this.errand = undefined; this.bag = undefined;
    this.vest = undefined; this.vf = undefined; this.on_ = undefined; this.grab = undefined; this.sw = undefined; this.brace = undefined; this.wear = undefined; this.full = undefined; this.set = undefined;
    this.lodn = undefined; this.mode = undefined; this.style = undefined; this.skill = undefined; this.rate = undefined; this.done = undefined; this.asleep = undefined; this.flee = undefined; this.way = undefined;
    this.win = undefined; this.to = undefined; this.boat = undefined; this.idle = undefined; this.cur = undefined; this.dir = undefined; this.goal = undefined; this.nb = undefined; this.ni = undefined;
    this.nh = undefined; this.wp = undefined; this.sb = undefined; this.sd = undefined; this.safe = undefined; this.lit = undefined; this.mate = undefined; this.guard = undefined; this.px = undefined;
    this.fl = undefined; this.go = undefined; this.fs = undefined; this.ct = undefined; this.look = undefined; this.shy = undefined; this.push_ = undefined; this.gap = undefined; this.wx = undefined;
    this.boatN = undefined; this.went = undefined; this.froze = undefined; this.jumped = undefined; this.home = undefined; this.tb = undefined; this.rk = undefined; this.ft = undefined; this.down = undefined; this.shut = undefined;
    this.map = undefined; this.jt = undefined; this.nm = undefined; this.lostSide = undefined; this.lost_ = undefined; this.hop = undefined; this.hold = undefined; this.sf = undefined; this.src = undefined;
    this.j = undefined; this.r = undefined; this.u = undefined; this.f = undefined; this.bl = undefined; this.bx = undefined; this.who = undefined; this.last = undefined;
    this.gx = 0; this.gz = 0; this.ac = 0; this.v = 0; this.th = 0; this.now = 0; this.pr = 0; this.pk = 0; this.blk = 0; this.bal = 0; this.fear = 0; this.lift = 0; this.brink = 0; this.tl = 0;
    this.wd = 0; this.dep = 0; this.h = 0; this.ox = 0; this.oz = 0; this.dx = 0; this.dz = 0; this.want_ = 0; this.gt = 0; this.free = 0; this.bt = 0; this.bd = 0; this.gone = 0; this.best = 0;
    this.cool = 0; this.actT = 0; this.actN = 0; this.mixT = 0; this.look_ = 0; this.dt = 0; this.gett = 0; this.surf = 0; this.slow = 0; this.pd = 0; this.owe = 0; this.hx = 0; this.hz = 0; this.stuck = 0;
    this.fd = 0; this.fr_ = 0; this.far = 0; this.bs = 0; this.arc = 0; this.idle_ = 0; this.mt = 0; this.rt = 0; this.rt2 = 0; this.gt2 = 0; this.ew = 0; this.lat = 0; this.pace = 0; this.firm = 0;
    this.fast = 0; this.str = 0; this.nerve = 0; this.trip = 0; this.frozen = 0; this.w0 = 0; this.vt = 0; this.nd = 0; this.ed = 0; this.jt_ = 0; this.E = 0; this.air = 0; this.wait = 0; this.t = 0;
    this.hh = 0; this.hd = 0; this.ko = 0; this.still = 0; this.sx = 0; this.sz = 0;
    for (const k in o) this[k] = o[k];
  }
}
export const settleIn = people => people.map(o => { const P = new Person(o); for (const c of P.parts) c.person = P; return P; });
