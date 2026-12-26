// What townsfolk say: greetings by faction, talk about their work, evening talk at the fire, and
// the town chronicle's lines. Plain data. Text rules as lore.js: printable ASCII plus the em dash,
// no double spaces. {name} {town} {what} {camp} {n} are filled in by the towns system.

export const TOWN_GREET = {
  green: ['Mind the seedlings, friend.', 'Welcome. The soil is kind this year.', 'Sweet and slow. Come in, come in.', 'If you are hungry, there is stew at the fire.', 'Wipe your boots on the moss, it likes that.', 'You look like someone who could use a carrot.'],
  rootline: ['Quiet steps, please. The engines are listening.', 'Need something fixed? Everyone does.', 'Hey. Do not touch the blue cables.', 'Welcome. We keep it quiet here, for good reason.', 'You walk loud. Out there, that gets you eaten.', 'Got any copper on you? No? Still welcome.'],
  lamp: ['There is a light for you here.', 'Rest a while. The road can wait.', 'Hush now. Some are sleeping.', 'Welcome, traveller. Are you hurt?', 'The lamps are lit. You are safe tonight.', 'Sit by a lamp. It helps, I promise.'],
  caravan: ['Every road is somebody\'s way home. Welcome to ours.', 'Buying? Selling? Both? Good.', 'A new face! The stalls are on the square.', 'Kettlewick sends their best, I expect.', 'Mind the carts. They do not stop for anyone.', 'Travellers get the warm seat. House rule.'],
};
export const ROLE_LINES = {
  elder: ['I keep the board. If you want work, it is all pinned there.', 'Every family here had somewhere else, once. Now they have this.', 'We argue a lot. That is how you know a town is alive.', 'The young ones think the walls are for raiders. They are for sleeping well.'],
  farmer: ['Potatoes forgive everything. Tomatoes forgive nothing.', 'Rain tonight, I can smell it in the soil.', 'The crows and I have an understanding. It is mostly shouting.', 'Pull a weed a day and the field stays yours.'],
  builder: ['One more wall and then lunch. That is what I said yesterday.', 'Every plank here I carried in on my back.', 'You want a house that lasts? Start with the floor.', 'Hand me that hammer, would you? Thanks.'],
  guard: ['Eyes on the road. Always the road.', 'Quiet night so far. I do not trust quiet nights.', 'Raiders come from the camp past the hills. Not today, though.', 'If the bell rings, you run toward the walls, not away.'],
  trader: ['Fair prices and a fair word. That is the trade.', 'Everything has a price. Friendship gets you a better one.', 'Have a look. Touch with your eyes first.', 'The caravan brought salt and stories. Mostly stories.'],
  crafter: ['Bent nails make honest chairs.', 'Bring me scrap and I will bring you something useful.', 'The workshop smells of sawdust and old coffee. Best smell there is.', 'Measure twice, cut once, swear three times.'],
  cook: ['Soup is just patience you can eat.', 'There is always a bowl for whoever walks in hungry.', 'Do not tell anyone, but the secret is mushrooms.', 'Sit, eat. Then tell me where you have been.'],
  healer: ['Hold still. This will sting, and then it will not.', 'Rest is a medicine too. Nobody takes enough of it.', 'The lamp house never closes. Neither do I, apparently.', 'Clean water, clean cloth, kind words. Most of healing.'],
  mechanic: ['Listen. Hear that hum? That is a happy engine.', 'The old machines are not cursed. They are just lonely.', 'Quiet engines, quiet nights. Loud ones bring the ghouls.', 'Hand me the small wrench. No, the smaller one.'],
  lamplighter: ['Every lamp I light is somebody\'s way home.', 'Dusk is my hour. I like the hush before the dark.', 'Oil, wick, flame. Three words and the night is smaller.', 'We keep one lamp for everyone still out on the roads.'],
  scout: ['The road east is clear. The road north is not.', 'I count the crows. Many crows, trouble nearby.', 'Saw your fire from the ridge once. Nice spot.', 'Walk with the wind in your face and they will not smell you.'],
  gatherer: ['Wood in, stone in, scrap in. That is the whole job.', 'The old ruins still give, if you know where to dig.', 'My back says rest. The storehouse says more wood.', 'Found a whole spoon today. Silver. Well, silver-ish.'],
};
export const EVENING_LINES = ['Pass the bread, would you?', 'Remember the storm last spring? The roof flew right off.', 'Somebody sing something. Not you.', 'The stars are clear tonight. Good sign.', 'I swear that fox steals my socks.', 'Long day. Good day, though.', 'Who is on watch tonight? Not me, I hope.', 'My grandmother said the lights in the sky were old satellites. Still are.', 'Another week and the new roof is done.', 'Tell the story about the bear again.', 'This fire is the best part of the day.', 'Shh, listen. Hear the crickets?'];
export const NIGHT_LINES = ['Mm? Oh. It is late, traveller.', 'Shh, people are sleeping.', 'Come back in the morning.', 'The inn might still have a bed.'];
export const MORNING_LINES = ['Morning! Big day.', 'Coffee first. Talk later.', 'The dew is on the fields. Lovely.', 'Up with the sun, as always.'];
export const STEAL_LINES = ['Hey! That is ours!', 'Thief! Put that back!', 'We saw that, stranger.', 'Is that how you repay a welcome?'];
export const THANKS_LINES = ['Thank you, truly.', 'You are a good one. We will remember this.', 'That helps more than you know.', 'The whole town owes you.'];
export const RAID_LINES = ['Raiders at the gate!', 'To the walls!', 'Get inside, get inside!', 'Hold the line!'];

// What a townsperson says about their town and their people (Ask about the town).
export const TOWN_TALK = {
  green: ['We came here with three bags of seed and a stubborn goat. The goat is still the boss.', 'The Green-tenders have one rule: take a little, plant a little more.', 'Some towns build walls first. We built a seed house. Priorities.'],
  rootline: ['The rootline runs under the hills here. It glows if you dig deep enough. We do not dig too deep.', 'Machines are like people: treat them gently and they keep going.', 'We keep the engines quiet. Noise brings ghouls, and ghouls bring nothing good.'],
  lamp: ['Many of us walked out of the Lull Halls with nothing but a lamp each. We kept the habit.', 'We heal whoever comes in. Raider, farmer, stray dog. A hurt is a hurt.', 'The hum still frightens some of us. So we light lamps, and listen to the wind instead.'],
  caravan: ['Our families walked the old roads for twenty years. Then the children asked to stay somewhere. So we stayed.', 'The caravans still run between the towns. Ask at the post if you want a ride.', 'Every market day the square fills up. You should see it.'],
};

// The town chronicle (journal) and Moth Radio news.
export const CHRONICLE = {
  founded: ['{town} was founded by {n} families of the {faction}.', 'The {faction} raised their first tents at {town}.'],
  built: ['{town} finished {what}.', 'The people of {town} built {what}.', 'At {town}, {what} is done.'],
  arrive: ['{name} came to live at {town}.', 'A traveller called {name} settled at {town}.', '{name} walked into {town} and stayed.'],
  leave: ['{name} left {town} in search of better luck.', 'Hard times at {town}: {name} moved away.'],
  hungry: ['{town} is short of food.', 'Empty pantries at {town}.'],
  blight: ['A blight hit the fields at {town}.', 'Crows and rot ruined a harvest at {town}.'],
  raid_held: ['Raiders from {camp} were driven off at the gates of {town}.', '{town} held its walls against {camp}.'],
  raid_hit: ['Raiders from {camp} broke into {town} and wrecked {what}.', '{camp} raided {town}. They took food and broke {what}.'],
  raid_helped: ['You helped {town} drive off the raiders of {camp}.', 'With your help, {town} beat back {camp}.'],
  repaired: ['{town} repaired {what}.'],
  festival: ['{town} held its {what}.'],
  moved: ['{name} left {town} to live at your outpost.', '{name} packed up at {town} and moved to your outpost.'],
};
