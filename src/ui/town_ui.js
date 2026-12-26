// Town windows: talking to townsfolk, a town's board (the town, its requests, its chronicle and
// its people), the market stalls, caravan rides and the journal's Towns tab. The towns system
// (systems/towns.js) owns the state; these windows show it and call back into it.
import { h, icon, button, esc, itemName } from './ui.js';
import { S } from '../art/core.js';
import { characterSprite } from '../art/characters.js';
import { ITEM } from '../data/items.js';
import { FACTIONS, ROLES, TRUST_LEVELS, FESTIVALS, trustLevel } from '../data/towns.js';
import { ROLE_LINES } from '../data/townlore.js';
import { townStats } from '../systems/town_sim.js';
import { bondBlock, giftBlock } from './bond_ui.js';

const pick = (a) => a[Math.floor(Math.random() * a.length) % a.length];
const FINE = 40;

export function portrait(spec, scale = 3) {
  const c = h('canvas', { class: 'char-preview', width: 32, height: 34 });
  c.style.width = 32 * scale + 'px'; c.style.height = 34 * scale + 'px';
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  S.draw(g, characterSprite(spec, 'down', 'idle', 0), 16, 30);
  return c;
}
function meter(frac, cls = '', title = '') {
  return h('div', { class: 'meter ' + cls, title }, h('i', { style: { width: Math.round(Math.max(0, Math.min(1, frac)) * 100) + '%' } }));
}
export function trustRow(sys, faction) {
  const v = sys.trust[faction] || 0, lv = trustLevel(v);
  return h('div', { class: 'row', style: { alignItems: 'center', gap: '8px' } },
    h('span', { style: { minWidth: '130px' } }, FACTIONS[faction].name),
    meter(Math.abs(v) / 100, 'trust' + (v < 0 ? ' neg' : ''), `${Math.round(v)} of 100`),
    h('span', { class: v < 0 ? 'bad' : v >= 20 ? 'good' : 'dim', style: { minWidth: '64px' } }, lv.name));
}
const nextLevel = (v) => TRUST_LEVELS.find((t) => t.min > v) || null;
const dayText = (d) => (d >= 1 ? `Day ${d}` : 'Before you came');
function payFine(sys, rec) {
  const g = sys.g, p = g.player;
  if (p.inv.count('scrip') < FINE) { g.toast(`The fine is ${FINE} scrip.`, { kind: 'bad' }); g.sfx('ui_error'); return false; }
  p.inv.remove('scrip', FINE);
  sys.trust[rec.faction] = Math.max(sys.trust[rec.faction], -20);
  g.toast(`You paid the fine. The ${FACTIONS[rec.faction].name} will deal with you again.`, { kind: 'good' });
  g.sfx('coins');
  return true;
}

// ---------------------------------------------------------------- talking to someone in town
export function talkPanel(sys, e) {
  const g = sys.g, rec = sys.recs.get(e.town), f = FACTIONS[rec.faction];
  let said = e.say || sys.greeting(e), narr = false, mode = 'talk', gain = 0;
  const person = sys.person(e);
  const panel = {
    id: 'talk', title: e.name, icon: 'ui:person',
    build() {
      if (!person || !rec.people.includes(person)) return h('p', { class: 'dim' }, `${e.name} has gone.`);
      const role = ROLES[e.role] || { name: 'Townsperson', desc: '' };
      const lv = sys.level(rec.faction), hostile = lv.key === 'hostile';
      const who = sys.whoOf(rec, person, e);
      const head = h('div', { class: 'row', style: { gap: '10px', alignItems: 'center' } }, portrait(e.spec, 3),
        h('div', { class: 'col', style: { gap: '2px' } }, h('b', null, e.name), h('div', null, `${role.name} of ${rec.name}`),
          h('div', { class: 'desc' }, role.desc), h('div', { class: 'dim' }, `${f.name} · you are ${lv.name.toLowerCase()} with them`)));
      const say = (t, n = false, gn = 0) => { if (t) { said = t; narr = n; if (!n) { e.say = t; e.sayT = 4; } } gain = gn; mode = 'talk'; panel.refresh(); };
      const quote = h('div', { class: 'quote' + (narr ? ' dim' : '') }, narr ? said : '\u201c' + said + '\u201d');
      if (hostile) {
        const opts = h('div', { class: 'talk-opts' });
        opts.append(button(`I want to make amends. (pay a fine of ${FINE} scrip)`, () => { if (payFine(sys, rec)) say('Fine. We will see if you mean it.'); }, { cls: 'small' }));
        opts.append(button('Goodbye.', () => g.ui.close('talk'), { cls: 'small' }));
        return h('div', { class: 'col' }, head, quote, opts);
      }
      if (mode === 'gifts') {
        return h('div', { class: 'col' }, head, quote, giftBlock(g, who, { done: (t, gn) => say(t, false, gn), wished: () => sys.addTrust(rec.faction, 2, 'for your kindness') }));
      }
      const fest = FESTIVALS[f.festival];
      const block = bondBlock(g, who, {
        say, gain, refresh: () => panel.refresh(), gifts: () => { mode = 'gifts'; panel.refresh(); },
        extra(opt) {
          opt('What do you do here?', () => say(pick(ROLE_LINES[e.role] || ROLE_LINES.gatherer)));
          opt(`Tell me about ${rec.name}.`, () => say(sys.aboutTown(rec)));
          opt('Heard any news?', () => say(sys.rumourFor(rec, e)));
          if (sys.festNow(rec) && rec.fj !== sys.today()) opt(`Join the ${fest.name}!`, () => say(sys.joinFestival(rec, e), true), { icon: 'ui:star' });
          if (e.role === 'trader') opt('Let us trade.', () => { g.ui.close('talk'); g.ui.open(marketPanel(sys, rec, e)); }, { icon: 'ui:trade' });
          if (e.role === 'elder') opt('Is there any work for me?', () => { g.ui.close('talk'); g.ui.open(townPanel(sys, rec, 'requests')); }, { icon: 'ui:notes' });
          if (e.role === 'cook' && sys.index(rec).guest.length) opt('Is there a bed for the night?', () => say(lv.key === 'kin' ? 'For you? Always, and free. Take any bed at the inn.' : 'Six scrip a night. Click a bed at the inn.'));
          if (e.role === 'healer' && g.player.hp < g.player.maxHp - 1) opt(`Could you patch me up? (${sys.healPrice(rec) ? sys.healPrice(rec) + ' scrip' : 'free for friends'})`, () => say(sys.heal(rec, e)), { icon: 'ui:health' });
          if (sys.canAskMoveIn(rec, person)) opt('Would you like to live at my outpost?', () => { const t = sys.moveIn(rec, e); say(t); }, { icon: 'ui:home' });
        },
      });
      return h('div', { class: 'col' }, head, quote, block, h('div', { class: 'talk-opts' }, button('Goodbye.', () => g.ui.close('talk'), { cls: 'small' })));
    },
  };
  return panel;
}

// ---------------------------------------------------------------- the town board
export function townPanel(sys, rec, tab0 = 'town') {
  const g = sys.g, f = FACTIONS[rec.faction];
  let tab = tab0;
  const panel = {
    id: 'town', title: rec.name, icon: 'ui:mk_town', wide: true,
    build() {
      const reqs = sys.requestsFor(rec);
      const tabs = h('div', { class: 'tabs' });
      for (const [k, n] of [['town', 'The town'], ['requests', `Requests (${reqs.length})`], ['chronicle', 'Chronicle'], ['people', `People (${rec.people.length})`]]) {
        const b = h('button', { class: 'tab' + (tab === k ? ' sel' : '') }, n);
        b.addEventListener('click', () => { tab = k; panel.refresh(); });
        tabs.append(b);
      }
      let body;
      if (tab === 'town') body = townBody(sys, rec, panel);
      else if (tab === 'requests') {
        const p = g.player, hostile = sys.level(rec.faction).key === 'hostile';
        body = h('div', { class: 'col' },
          h('p', { class: 'dim' }, 'Bring what the town needs: you are paid in scrip, the town grows with what you bring, and the ' + f.name + ' will trust you more.'),
          h('div', { class: 'list' }, ...reqs.map((q) => {
            const have = p.inv.count(q.id), ok = have >= q.n && !hostile, left = q.until - g.world.day;
            return h('div', { class: 'card' + (ok ? '' : ' off'), style: { cursor: 'default' } }, icon('i:' + q.id, 2),
              h('div', { class: 'col grow', style: { gap: '1px' } }, h('div', null, `Bring ${q.n} ${itemName(q.id)}`, q.for ? h('span', { class: 'tag' }, 'the builders need it for ' + q.for) : null),
                h('div', { class: 'dim' }, `You have ${have} · ${left > 1 ? left + ' days left' : 'last day'}`)),
              h('span', { class: 'cost' }, icon('i:scrip', 1), String(q.pay)), h('span', { class: 'good' }, `+${q.trust} trust`),
              button('Deliver', () => { if (sys.turnIn(rec, q)) panel.refresh(); }, { cls: 'small primary', disabled: !ok }));
          })),
          reqs.length ? null : h('p', { class: 'dim' }, 'Nothing pinned up today. Check again tomorrow.'));
      } else if (tab === 'chronicle') {
        const lines = rec.log.slice().reverse();
        body = h('div', { class: 'list' }, ...lines.map(([d, t]) => h('div', { class: 'card', style: { cursor: 'default' } }, h('span', { class: 'dim', style: { whiteSpace: 'nowrap', minWidth: '96px' } }, dayText(d)), h('span', { class: 'desc' }, t))));
      } else {
        const list = h('div', { class: 'list' });
        for (const person of rec.people) {
          const role = ROLES[person.r] || { name: person.r };
          list.append(h('div', { class: 'card', style: { cursor: 'default' } }, portrait(sys.specOf(rec, person), 1.5),
            h('div', { class: 'col grow', style: { gap: '1px' } }, h('b', null, person.n), h('div', { class: 'dim' }, role.name + (person.d <= rec.founded ? ' · one of the founders' : person.d >= 1 ? ` · came on day ${person.d}` : ''))),
            sys.personTag ? sys.personTag(rec, person) : null));
        }
        body = list;
      }
      return h('div', { class: 'col' }, tabs, h('div', { class: 'scroll', style: { maxHeight: '58vh' } }, body));
    },
  };
  return panel;
}
function townBody(sys, rec, panel) {
  const g = sys.g, f = FACTIONS[rec.faction], plan = sys.plan(rec), st = townStats(rec, plan), lv = sys.level(rec.faction);
  const now = plan.pieces[rec.built], age = sys.today() - rec.founded;
  const fest = FESTIVALS[f.festival], next = sys.nextFestival(rec);
  const v = sys.trust[rec.faction] || 0, nl = nextLevel(v);
  const stage = rec.built >= plan.pieces.length ? 'a finished town' : now.stage <= 1 ? 'a young settlement' : now.stage === 2 ? 'a growing village' : 'a thriving town';
  return h('div', { class: 'col' },
    h('p', null, h('b', null, f.name), ' · ', h('span', { class: 'dim' }, '\u201c' + f.motto + '\u201d')),
    h('p', { class: 'desc' }, f.desc),
    h('div', { class: 'kv' },
      h('span', null, 'Founded'), h('span', null, `${age} day${age === 1 ? '' : 's'} ago · ${stage}`),
      h('span', null, 'People'), h('span', null, `${rec.people.length} (beds for ${st.beds})`),
      h('span', null, 'Stores'), h('span', null, `${Math.floor(rec.stock.food)} food · ${Math.floor(rec.stock.wood)} wood · ${Math.floor(rec.stock.stone)} stone · ${Math.floor(rec.stock.metal)} metal`),
      h('span', null, 'Building'), now ? h('div', { class: 'row', style: { alignItems: 'center', gap: '8px' } }, h('span', null, now.name), meter(rec.prog / Math.max(1, now.work), '', `${Math.round(100 * rec.prog / Math.max(1, now.work))}%`),
        rec.paid ? null : h('span', { class: 'dim' }, `needs ${[['wood', now.cost.wood], ['stone', now.cost.stone], ['metal', now.cost.metal]].filter(([, n]) => n > 0).map(([k, n]) => n + ' ' + k).join(', ') || 'hands'}`)) : h('span', null, 'Nothing: the town is complete'),
      h('span', null, 'Damage'), h('span', { class: rec.broken.length ? 'bad' : '' }, rec.broken.length ? `${rec.broken.length} thing${rec.broken.length > 1 ? 's' : ''} broken by raiders, being mended` : 'None'),
      h('span', null, 'Defence'), h('span', null, `${Math.round(st.def + rec.people.filter((q) => q.r === 'guard').length * 1.5)} (walls, lookouts and guards)`),
      h('span', null, 'Festival'), h('span', null, `${fest.name}, every ${fest.every} days · ${next === sys.today() ? 'today!' : next ? 'next on day ' + next : ''}`)),
    h('div', { class: 'desc' }, fest.desc),
    h('div', { class: 'sep' }),
    h('h3', null, 'Your standing'), trustRow(sys, rec.faction),
    h('div', { class: 'desc' }, lv.desc + (nl ? ` At ${nl.min} trust you will be ${nl.name.toLowerCase()}: ${nl.desc.charAt(0).toLowerCase() + nl.desc.slice(1)}` : '')),
    lv.key === 'hostile' ? h('div', { class: 'row' }, button(`Pay a fine of ${FINE} scrip`, () => { if (payFine(sys, rec)) panel.refresh(); }, { cls: 'primary' })) : null,
    h('div', { class: 'dim' }, 'Trust grows when you trade, deliver what the board asks for, and help in a raid.'));
}

// ---------------------------------------------------------------- a market stall
export function marketPanel(sys, rec, keeper) {
  const g = sys.g, p = g.player, f = FACTIONS[rec.faction];
  const panel = {
    id: 'market', title: `${keeper.name}'s stall`, icon: 'ui:trade', wide: true,
    build() {
      if (!sys.canTrade(rec)) return h('p', { class: 'bad' }, `${keeper.name} will not trade with you.`);
      const scrip = p.inv.count('scrip'), lv = sys.level(rec.faction);
      const buy = h('div', { class: 'list' }), sell = h('div', { class: 'list' });
      for (const e of sys.stock(rec)) {
        if (e.n <= 0 || !ITEM[e.id]) continue;
        const price = sys.buyPrice(rec, e.id), afford = scrip >= price;
        buy.append(h('div', { class: 'card' + (afford ? '' : ' off'), title: ITEM[e.id].desc || '' }, icon('i:' + e.id, 2),
          h('div', { class: 'grow' }, h('div', null, itemName(e.id)), h('div', { class: 'dim' }, `${e.n} left`)),
          h('span', { class: 'cost' }, icon('i:scrip', 1), String(price)),
          button('Buy', () => { if (sys.buy(rec, e, 1)) panel.refresh(); }, { cls: 'small', disabled: !afford }),
          e.n > 1 ? button('\u00d75', () => { if (sys.buy(rec, e, Math.max(1, Math.min(5, e.n, Math.floor(p.inv.count('scrip') / price))))) panel.refresh(); }, { cls: 'small', disabled: !afford }) : null));
      }
      const mine = [...p.inv.totals()].filter(([id]) => sys.sellPrice(rec, id) > 0)
        .sort((a, b) => (f.wants.includes(b[0]) - f.wants.includes(a[0])) || itemName(a[0]).localeCompare(itemName(b[0])));
      for (const [id, n] of mine) {
        const pr = sys.sellPrice(rec, id), wanted = f.wants.includes(id);
        sell.append(h('div', { class: 'card' }, icon('i:' + id, 2),
          h('div', { class: 'grow' }, h('div', null, itemName(id), wanted ? h('span', { class: 'tag' }, 'wanted') : null), h('div', { class: 'dim' }, `you have ${n}`)),
          h('span', { class: 'cost' }, icon('i:scrip', 1), String(pr)),
          button('Sell', () => { if (sys.sell(rec, id, 1)) panel.refresh(); }, { cls: 'small' }),
          n > 1 ? button('All', () => { if (sys.sell(rec, id, n)) panel.refresh(); }, { cls: 'small' }) : null));
      }
      const deal = lv.price && lv.price !== 1 ? ` (${lv.price < 1 ? Math.round((1 - lv.price) * 100) + '% off' : Math.round((lv.price - 1) * 100) + '% more'}: you are ${lv.name.toLowerCase()})` : '';
      return h('div', { class: 'col' },
        h('div', { class: 'row', style: { alignItems: 'center', gap: '8px' } }, icon('i:scrip', 2), h('b', null, `${scrip} scrip`), h('span', { class: 'grow' }), h('span', { class: 'dim' }, `${rec.name}${deal}`)),
        h('div', { class: 'dim' }, `What you sell goes into the town's stores and helps ${rec.name} grow. The ${f.name} pay half again for what they need.`),
        h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' } },
          h('div', { class: 'col' }, h('h3', null, 'Buy'), h('div', { class: 'scroll', style: { maxHeight: '50vh' } }, buy.childElementCount ? buy : h('p', { class: 'dim' }, 'Sold out for today.'))),
          h('div', { class: 'col' }, h('h3', null, 'Sell'), h('div', { class: 'scroll', style: { maxHeight: '50vh' } }, sell.childElementCount ? sell : h('p', { class: 'dim' }, 'Nothing to sell.')))));
    },
  };
  return panel;
}

// ---------------------------------------------------------------- caravan rides
export function caravanPanel(sys, rec) {
  const g = sys.g, f = FACTIONS[rec.faction];
  const panel = {
    id: 'caravan', title: `${rec.name}: caravan post`, icon: 'ui:trade',
    build() {
      const lv = sys.level(rec.faction), ok = lv.min >= 20, scrip = g.player.inv.count('scrip');
      const dest = [...sys.recs.values()].filter((r) => r.known && r.id !== rec.id)
        .sort((a, b) => Math.hypot(a.x0 - rec.x0, a.y0 - rec.y0) - Math.hypot(b.x0 - rec.x0, b.y0 - rec.y0));
      const list = h('div', { class: 'list' });
      for (const to of dest) {
        const cost = sys.rideCost(rec, to), hrs = sys.rideHours(rec, to), d = Math.round(Math.hypot(to.x0 - rec.x0, to.y0 - rec.y0));
        list.append(h('div', { class: 'card' + (ok && scrip >= cost ? '' : ' off'), style: { cursor: 'default' } }, icon('ui:mk_town', 2),
          h('div', { class: 'col grow', style: { gap: '1px' } }, h('b', null, to.name), h('div', { class: 'dim' }, `${FACTIONS[to.faction].name} · ${d} m · about ${hrs} hour${hrs > 1 ? 's' : ''} on the road`)),
          h('span', { class: 'cost' }, icon('i:scrip', 1), String(cost)),
          button('Ride', () => sys.ride(rec, to), { cls: 'small primary', disabled: !ok || scrip >= cost === false })));
      }
      return h('div', { class: 'col' },
        h('p', { class: 'desc' }, `The caravans of ${rec.name} carry travellers to any town you have been to. Your pets come along.`),
        ok ? null : h('p', { class: 'bad' }, `The caravan masters only carry friends of the ${f.name} (Friendly, 20 trust). Trade here, take work from the board, or help in a raid.`),
        dest.length ? list : h('p', { class: 'dim' }, 'You have not been to any other town yet. Once you have, you can ride there from here.'));
    },
  };
  return panel;
}

// ---------------------------------------------------------------- the journal's Towns tab
export function journalTowns(sys) {
  const g = sys.g, p = g.player;
  const known = [...sys.recs.values()].filter((r) => r.known).sort((a, b) => Math.hypot(a.x0 + 32 - p.x, a.y0 + 32 - p.y) - Math.hypot(b.x0 + 32 - p.x, b.y0 + 32 - p.y));
  const COMPASS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
  const dir = (dx, dy) => COMPASS[((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8];
  const towns = h('div', { class: 'list' }, ...known.map((r) => {
    const dx = r.x0 + 32 - p.x, dy = r.y0 + 32 - p.y, d = Math.round(Math.hypot(dx, dy));
    const c = h('div', { class: 'card' }, icon('ui:mk_town', 2), h('div', { class: 'col grow', style: { gap: '1px' } }, h('b', null, r.name),
      h('div', { class: 'dim' }, `${FACTIONS[r.faction].name} · ${r.people.length} people · ${d < 40 ? 'you are here' : d + ' m ' + dir(dx, dy)}`)));
    c.addEventListener('click', () => { g.ui.open(townPanel(sys, r, 'chronicle')); });
    return c;
  }));
  const news = sys.news.slice().reverse().slice(0, 12);
  return h('div', { class: 'col' },
    h('h3', null, 'Your standing'), ...Object.keys(FACTIONS).map((k) => trustRow(sys, k)),
    h('div', { class: 'sep' }), h('h3', null, 'Towns you know'),
    known.length ? towns : h('p', { class: 'dim' }, 'You have not found a town yet. Travellers talk of a market town of the Caravan Clans: look for it on your map (M).'),
    news.length ? h('h3', null, 'News') : null,
    news.length ? h('div', { class: 'list' }, ...news.map((n) => h('div', { class: 'card', style: { cursor: 'default' } }, h('span', { class: 'dim', style: { whiteSpace: 'nowrap' } }, `Day ${n.day}`), h('span', { class: 'desc' }, esc(n.text))))) : null);
}
