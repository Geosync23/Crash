/* Which cameras there are, what they are called and in which order they stand. Every mode takes its row from here, so that the
   same thing has the same name in the same place everywhere. A mode names the ones it can offer: row(['auto', 'orbit', ...]). */
export const VIEWS = [['auto', 'Director'], ['orbit', 'Free'], ['place', 'Place'], ['chase', 'Chase'], ['cab', 'Cab'], ['wing', 'Wing'], ['belly', 'Belly'], ['cabin', 'Cabin'], ['window', 'Window'], ['cockpit', 'Cockpit'], ['hold', 'Cargo hold'],
  ['inside', 'Inside'], ['bogie', 'Bogie'], ['cross', 'Crossing'], ['flood', 'Flooding'], ['cut', 'Cutaway'], ['saloon', 'Saloons'], ['rooms', 'Cabins'], ['engine', 'Machinery'], ['bridge', 'Bridge'], ['odd', 'Odd angles'], ['under', 'Underwater'],
  ['ground', 'Ground'], ['drone', 'Drone'], ['over', 'Overhead'], ['rescue', 'Rescue']];
export const STYLES = [
  { id: 'doc', name: 'Long lens', hint: 'A patient documentary crew, a very long way off.' }, { id: 'phone', name: 'Bystander', hint: 'Somebody with a phone and no training.' },
  { id: 'news', name: 'News chopper', hint: 'Circling. Always circling.' }, { id: 'action', name: 'Action film', hint: 'Low, close, tilted and in a hurry.' },
  { id: 'cctv', name: 'Security', hint: 'Bolted to a pole. Does not care.' }, { id: 'wreck', name: 'Wreck cam', hint: 'Bolted to a part. The part may leave.' },
  { id: 'seat', name: 'Passengers', hint: 'From seat to seat, then out with the luggage.' }, { id: 'top', name: 'Investigator', hint: 'Straight down, north up, no opinion.' },
  { id: 'take', name: 'One take', hint: 'A single shot from cruise to claim.' }];
/* the directors. The first three belong to each mode; the others are shared (impact.js) */
export const DIRECTORS = ['Classic', 'Action', 'Wide', 'Impact', 'Impact, drone', 'Blame'];
export const HINTS = { Impact: 'Works out who is about to meet whom, and is there first.', 'Impact, drone': 'The same sums, from above.', Blame: 'One long shot that follows the blame from one party to the next.' };
export const STYLED = new Set(STYLES.map(q => q.id));
export const row = ids => VIEWS.filter(q => ids.includes(q[0]));
export const nameOf = id => VIEWS.find(q => q[0] === id)?.[1] || STYLES.find(q => q.id === id)?.name || '';
