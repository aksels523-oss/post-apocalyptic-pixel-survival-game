// The friendship part of a person's window (your settlers and townsfolk alike): how close you
// are, what you know about them, and what you can say or do: chat, ask about their life, give a
// gift (what they love and wish for comes first), and, once you are close, a cozy romance.
import { h, icon, button, itemName } from './ui.js';
import { BIO_STEPS, ROMANCE } from '../data/bonds.js';
import { bondLabel, storiesKnown, wishOf, chat, about, giftChoices, give, canAskOut, askOut, spendTime, propose, partWays, itemWords } from '../game/bonds.js';

// who: { key, name, seed, b, entity? }; ctx: { say(text, narr, gain), gifts(), gain (the last change, shown by
// the meter), extra?(opt) for more options }
export function bondBlock(g, who, ctx) {
  const b = who.b, day = g.world.day, w = wishOf(b, day);
  const run = (fn) => () => {
    const r = fn(g, who); if (!r) return;
    if (r.learned) g.sfx('notify');
    if (r.hearts && who.entity && g.fx) g.fx.burst(who.entity.x, who.entity.y - 1, '#ff8aa8', 10, { speed: 1.2 });
    if (r.ok) g.sfx('level_up');
    ctx.say(r.text, !!r.narr, r.gain || 0);
  };
  const wrap = h('div', { class: 'col', style: { gap: '6px' } });
  // how close you are
  wrap.append(h('div', { class: 'row', style: { alignItems: 'center', gap: '8px' } }, icon('ui:heart', 1), h('span', { style: { minWidth: '72px' } }, 'Friendship'),
    h('div', { class: 'meter', title: `${Math.round(b.a)} of 100` }, h('i', { style: { width: Math.round(b.a) + '%', background: b.rom ? 'linear-gradient(#ffb0c4, #d66a9a)' : '' } })),
    h('span', { class: b.a >= 30 ? 'good' : 'dim', style: { minWidth: '110px' } }, bondLabel(b)),
    ctx.gain ? h('span', { class: ctx.gain > 0 ? 'good' : 'bad', style: { minWidth: '28px' } }, (ctx.gain > 0 ? '+' : '') + ctx.gain) : h('span', { style: { minWidth: '28px' } })));
  if (w) wrap.append(h('div', { class: 'dim' }, `Wishes for ${w.n > 1 ? w.n + ' ' : ''}${itemWords(w.id, w.n)} (until day ${w.until}).`));
  // what you know about them
  const known = storiesKnown(b, who.seed);
  if (known.length) {
    const list = h('div', { class: 'col hidden', style: { gap: '4px' } }, ...known.map((s) => h('div', { class: 'desc' }, h('span', { class: 'dim' }, s.label + ': '), s.text)));
    const head = h('button', { class: 'tab', style: { alignSelf: 'flex-start' } }, `What you know about ${who.name} (${known.length}/${BIO_STEPS.length})`);
    head.addEventListener('click', () => list.classList.toggle('hidden'));
    wrap.append(head, list);
  }
  const opts = h('div', { class: 'talk-opts' });
  const opt = (label, fn, o = {}) => opts.append(button(label, fn, { cls: 'small', ...o }));
  opt(b.tk === day ? 'Chat a little more.' : 'How are you today?', run(chat));
  opt('Tell me about yourself.', run(about));
  opt('I brought you something.', () => ctx.gifts(), { icon: 'ui:bag' });
  if (canAskOut(g, who)) opt('Would you like to go for a walk with me sometime?', run(askOut), { icon: 'ui:heart' });
  if (b.rom) opt(b.dd === day ? 'Spend some time together. (done today)' : 'Spend some time together.', run(spendTime), { icon: 'ui:heart' });
  if (b.rom === 1 && b.a >= ROMANCE.partnerAt - 5) opt('Will you be my partner?', run(propose), { icon: 'ui:heart' });
  if (ctx.extra) ctx.extra(opt);
  if (b.rom) opt('I think we should just be friends.', async () => { if (await g.ui.confirm('Just friends?', `End the romance with ${who.name}? You stay friends, but it will sting.`)) run(partWays)(); });
  wrap.append(opts);
  return wrap;
}

// the gift picker that replaces the options for a moment
export function giftBlock(g, who, ctx) {
  const choices = giftChoices(g, who);
  const grid = h('div', { class: 'list scroll', style: { maxHeight: '38vh' } });
  for (const c of choices) {
    const card = h('div', { class: 'card' + (c.enough ? '' : ' off'), title: c.wish && !c.enough ? `They wish for ${who.b.w.n}.` : '' }, icon('i:' + c.id, 2),
      h('div', { class: 'grow' }, h('div', null, itemName(c.id), c.wish ? h('span', { class: 'tag' }, 'wished for') : c.loved ? h('span', { class: 'tag' }, 'loves this') : null), h('div', { class: 'dim' }, `you have ${c.n}`)));
    card.addEventListener('click', () => {
      const r = give(g, who, c.id); if (!r) return;
      g.sfx(r.kind === 'bad' ? 'ui_error' : r.kind === 'again' ? 'ui_click' : 'pickup');
      if (r.kind === 'wish' && ctx.wished) ctx.wished(c.id);
      ctx.done(r.text, r.gain || 0);
    });
    grid.append(card);
  }
  return h('div', { class: 'col' }, h('div', { class: 'dim' }, 'One gift a day. What they love counts most, and a wish most of all.'),
    choices.length ? grid : h('p', { class: 'dim' }, 'Your bag is empty.'), h('div', { class: 'row' }, button('Back', () => ctx.done(null), { cls: 'small' })));
}
