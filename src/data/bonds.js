// People's own stories and what they say as you get to know them: backstories (told in the first
// person, a piece at a time as a friendship grows), small talk by how close you are, wishes, gifts,
// a cozy romance, and the little talks people have with each other. Plain data. Text rules as
// lore.js: printable ASCII plus the em dash, no double spaces. {a} {b} are names, {item} {n} filled in.
// Everyone here is an adult; nobody's romance depends on who they are.

// Friendship levels (affinity 0..100).
export const BOND_LEVELS = [
  { min: 0, key: 'stranger', name: 'Stranger' },
  { min: 10, key: 'acquaintance', name: 'Acquaintance' },
  { min: 30, key: 'friend', name: 'Friend' },
  { min: 60, key: 'good', name: 'Good friend' },
  { min: 85, key: 'close', name: 'Close friend' },
];
export const ROMANCE = { askAt: 50, partnerAt: 80, moveInAt: 40 };
// what you learn about someone, and how close you must be to hear it
export const BIO_STEPS = [
  { key: 'origin', at: 0, label: 'Where they come from' },
  { key: 'love', at: 10, label: 'What they love' },
  { key: 'past', at: 30, label: 'Something that happened' },
  { key: 'hope', at: 50, label: 'What they hope for' },
  { key: 'secret', at: 70, label: 'A secret' },
];

export const ORIGINS = [
  'I grew up on a rooftop farm in the drowned suburbs. We fished from the gutters.',
  'I was born in a caravan, somewhere between two towns that do not exist any more.',
  'I walked out of the Lull Halls the night the hum stopped. I still do not know why I could.',
  'My family kept the lighthouse on the old reservoir. No ships, but we kept it lit anyway.',
  'I grew up in a bunker under a shopping mall. The first sky I ever saw was grey, and I loved it.',
  'I was a courier, running letters between camps. Most of the letters said: I am still alive.',
  'I come from the canyon towns. Red dust, short tempers, long songs.',
  'The Lamp-keepers raised me after they found me asleep on the road with a lantern in my hands.',
  'We lived in a train that never moved. Twelve carriages, forty people, one stubborn cat.',
  'I grew up in the pine country, where the trees grow back faster than people do.',
  'My parents ran a salvage yard. I could strip an engine before I could read.',
  'I come from a fishing camp on the black lake. We only ever fished in daylight.',
  'I spent my childhood in an old school. We kept the books and burned the desks.',
  'I was born in the cold north, in a town built around a hot spring.',
  'I grew up in a repair shop. Everyone brought us something broken, and a story with it.',
  'I come from a mushroom farm in a parking garage. Yes, I still dream about mushrooms.',
  'My family herded goats across the wasteland. The goats were in charge, honestly.',
  'I lived in a museum with my grandparents. We slept under a whale skeleton.',
  'I was a guard on the old dam, until the dam stopped needing guards.',
  'I grew up on the road, following whatever work there was. This is the first place that feels like home.',
];
// what they love, and the gift that goes with it
export const LOVES = [
  ['I keep bees. Well, they keep me, really. Nothing tastes like the first honey of the year.', 'honey'],
  ['I bake. Badly, mostly, but with great enthusiasm. Fresh bread is my whole personality.', 'bread'],
  ['I brew tea from anything that grows. Some of it is even good.', 'herbal_tea'],
  ['I press flowers between the pages of old books. Some books are more flower than book now.', 'flower_seeds'],
  ['I knit. Socks, hats, a scarf as long as a road. I can never have enough cotton.', 'cotton'],
  ['I love fishing. Not the catching part, the sitting part. And the eating part.', 'cooked_fish'],
  ['I fix music boxes. There is nothing like the first note after years of silence.', 'gear'],
  ['I whittle little birds from scrap wood. About two hundred so far. None of them fly.', 'feather'],
  ['I grow things on every windowsill I can find. A room without a plant is just a box.', 'potted_plant'],
  ['I collect old songs. Wind chimes are the closest thing to a song that plays itself.', 'wind_chime'],
  ['I love the stars. I named a few of them after friends. A good lamp helps you find your way home after.', 'lantern'],
  ['I pick berries on every walk I take. My hands are purple from spring to autumn.', 'berries'],
  ['I make pies for anyone who looks sad. It works more often than you would think.', 'berry_pie'],
  ['I map things. Paths, ruins, where the berries grow. A good rope gets you to the best spots.', 'rope'],
  ['I make little windows out of old bottles. The light through coloured glass is the best light there is.', 'glass'],
  ['I cook stew for the whole street when it rains. Big pot, bigger heart, my grandmother said.', 'veggie_stew'],
  ['I walk the roads at night with a lamp, just to see the world asleep.', 'oil_lamp'],
  ['I sew. Patches, bags, curtains, the odd hat. Give me cloth and an afternoon.', 'cloth'],
  ['I love apples. Eating them, growing them, arguing about which kind is best.', 'apple'],
  ['I keep a garden of glowcaps in the dark of my cellar. They hum, a little, if you listen.', 'glowcap'],
];
export const PASTS = [
  'Once I spent a whole winter in an old library, reading by candlelight. I came out a different person.',
  'I lost my sister on the roads years ago. I still look for her in every caravan that comes in.',
  'I was lost in a dust storm for three days once. A stray dog led me out. I never found out where it came from.',
  'I helped build a bridge across the river with nothing but rope and stubbornness. It still stands.',
  'I used to be afraid of everything. Then one night I had to be brave for someone else, and it stuck.',
  'I once traded my boots for a jar of honey. Walked barefoot for a week. Worth it.',
  'There was a flood the year I turned twenty. We lost the house, but we all got out.',
  'I hid from raiders in a dry well for a whole night. I still do not like wells, if I am honest.',
  'I nursed a whole camp through a fever once. Everyone pulled through. I am still proud of that.',
  'I followed a song on the radio for a hundred miles, hoping to find who was playing it. I never did.',
  'I rode with raiders for one season, when I was young and hungry. I left, and I have been making up for it since.',
  'I found a working piano in a ruin and played it until the sun came up.',
  'My best friend and I swore we would see the sea together. I am still going, for both of us.',
  'I once walked into a town that had been empty for years and found the kettle still warm. Never solved that one.',
  'I spent a year alone on a hill, keeping a signal fire. Nobody came, but I kept it lit.',
  'The day my first field came up green, I cried in the dirt like a child.',
  'I got lost in the Lull Halls as a child. The hum sang me to sleep, and I woke up outside. I do not know how.',
  'I carried a hurt stranger for two days to the nearest healer. They are my oldest friend now.',
];
export const HOPES = [
  'I want to see the sea. Just once. I want to know if it is really as big as they say.',
  'One day I will open a bakery. Real bread, every morning, for anyone who walks in.',
  'I hope to find my old dog. I know, I know. But dogs are clever.',
  'I want to map the whole valley, every road and ruin, so nobody gets lost again.',
  'I would like to plant an orchard that outlives me. Shade for strangers.',
  'I want to fix the old radio towers, so every town can talk to every other town.',
  'I hope to learn to read the old books properly, the ones with all the numbers.',
  'Someday I will build a house with a round window. I have always wanted a round window.',
  'I want to write down every song I know before they are forgotten.',
  'I hope the Terraformer is real. Green hills, as far as you can see. Imagine it.',
  'I would like a garden so big I get lost in it.',
  'I want a quiet life. A porch, a chair, a cup of tea, and nothing to be afraid of.',
  'I hope to see the lights of a city at night, the way the old photos show it.',
  'I want to start a school. People should know what the world was, and what it can be.',
  'I would like to sail a boat down the big river, all the way to wherever it goes.',
  'I want to visit every town of the four factions, and leave a lamp lit in each one.',
];
export const SECRETS = [
  'I am terrified of thunder. Do not tell anyone. I have a reputation.',
  'I talk to the plants when nobody is listening. They are very good listeners.',
  'I cannot actually swim. I just stand in the water and look confident.',
  'I still sleep with a little light on. Old habit from the Lull years.',
  'I write poems. Terrible ones. I have never shown anyone. Maybe someday.',
  'I keep a stone from my old home in my pocket. I hold it when I am nervous.',
  'I cried at the last festival. The lanterns, all those names. I told everyone it was the smoke.',
  'I named the crows. All of them. They have names and families and feuds.',
  'I am not as brave as I look. I just keep walking anyway.',
  'Sometimes I go up on the roof at night and wave at the stars, in case someone is waving back.',
  'I have been practising a dance for the next festival. In secret. In the barn.',
  'I am afraid of being forgotten. That is why I tell so many stories.',
  'I once ate a whole pie meant for the harvest supper and blamed the fox. The fox was innocent.',
  'I keep every letter anyone ever wrote me. All eleven of them.',
  'I think the old machines dream. I have heard them sigh at night.',
  'I am happier here than I have ever been, and it scares me a little.',
];
// what someone may come to wish for: [item, how many]
export const WISHES = [['honey', 1], ['bread', 2], ['berry_pie', 1], ['herbal_tea', 2], ['veggie_stew', 1], ['fish_soup', 1], ['jerky', 2], ['cooked_fish', 2], ['apple', 3],
  ['berries', 5], ['cloth', 2], ['rope', 2], ['glass', 2], ['flower_seeds', 3], ['potted_plant', 1], ['flower_pot', 1], ['wind_chime', 1], ['oil_lamp', 1], ['lantern', 1], ['straw_hat', 1], ['cotton', 4], ['feather', 4], ['roast_corn', 2], ['baked_potato', 2]];
// gifts nobody wants
export const DISLIKED = ['raw_meat', 'dirty_water', 'bone', 'scrap', 'coal', 'dirt', 'crude_oil', 'fertilizer', 'stone', 'sand', 'fiber'];

export const CHAT = {
  stranger: ['Hello again. You are the traveller everyone talks about.', 'Nice day for it, whatever it turns out to be.', 'Still finding your way around? It takes a while.',
    'Mind the puddles. Some of them are deeper than they look.', 'Busy, busy. Always something that needs doing.', 'Have you come far? You have that road look about you.'],
  acquaintance: ['Oh, it is you. Good. I was hoping for a friendly face.', 'Sit a while, if you like. My feet could use the rest too.', 'I saved you a smile. Not much else to save these days.',
    'You keep turning up. I am starting to like it.', 'How are your boots holding up? Mine are held together by hope.', 'I heard you helped out around here. That means something.'],
  friend: ['There you are! I was just telling someone about you.', 'Every time you come by, the day gets a little better.', 'If you ever need a hand, you know where I am.',
    'I made a bet you would come today. I won a carrot.', 'You know, you are easy to talk to. Not everyone is.', 'Tell me something good. I collect good things.'],
  good: ['My favourite traveller, back again.', 'I keep thinking of things to tell you, then I see you and forget them all.', 'Whatever happens out there, you always have a place here.',
    'I am glad the road brought you here. Truly.', 'When you are away, I wonder what you are seeing.'],
  close: ['You are family now, you know that? Whether you like it or not.', 'Some people make a place feel like home. You are one of them.', 'I do not say it enough: thank you, for everything.'],
  dating: ['I was hoping you would come by. I kept looking at the road.', 'You look nice today. You always do, but today especially.', 'Shall we watch the sunset later? I know a good spot.', 'I have been smiling all morning. People are starting to ask why.'],
  partner: ['There you are, love. I missed you.', 'Come here, you. How was the road?', 'I made extra supper. I always make extra now.', 'Every day with you is a good day. Even the muddy ones.'],
  again: ['Back so soon? Not that I mind.', 'We just talked! But all right, I have more to say.', 'You again! Good.'],
};
export const WISH_LINES = ['I have been craving {item} for days. If you find some, think of me?', 'Do you know what would make my week? {n} {item}. Just saying.',
  'I keep dreaming about {item}. Is that strange?', 'If you ever have {n} {item} to spare, I would be so grateful.'];
export const LIKE_HINTS = ['Between you and me, I would do almost anything for {item}.', 'Nothing cheers me up like {item}. Nothing.', 'If you ever want to make me smile, {item} is the way.'];
export const TELL_MORE = ['Ask me again when we know each other a little better.', 'That is all I am telling a near stranger. Come back and talk to me more.', 'Some stories need a friend to hear them. We will get there.'];
export const TOLD_ALL = ['You know all my stories now. Well, nearly all.', 'I have told you everything. You are a good listener, you know.'];
export const GIFT_LINES = {
  wish: ['You remembered! Thank you, thank you. That is the kindest thing.', 'Oh! Exactly what I wished for. You are wonderful.'],
  like: ['For me? Oh, I love this!', 'How did you know? This is my favourite.', 'You really know me. Thank you!'],
  ok: ['That is kind of you. Thank you.', 'Oh, a present! I will find a use for it.', 'Thank you. It is the thought that counts, and it is a nice thought.'],
  bad: ['Oh. Um. Thank you. I think.', 'That is... very thoughtful. I will put it somewhere safe. Far away.', 'Ah. Well. You tried, and that counts.'],
  again: ['You already gave me something today. Save it for tomorrow!'],
};
export const ROMANCE_LINES = {
  yes: ['A walk? With you? Yes. Yes, I would like that very much.', 'I was hoping you would ask. Yes!', 'Oh! I mean, yes. Of course yes.'],
  notYet: ['That is sweet. But let us be friends a while longer first.', 'I like you. Give it time, and ask me again.'],
  taken: ['Are you not seeing someone already? I am not that kind of person.'],
  partnerYes: ['Partners? With you? I thought you would never ask. Yes!', 'Yes. A hundred times, yes.'],
  partnerNotYet: ['I care about you. Let us not rush it. Ask me again some other day.'],
  apart: ['Oh. I understand. Friends, then. It will take me a little while.', 'If that is what you want. I will be all right.'],
  gift: ['I made you this. Do not make a fuss.', 'Here. I saw this and thought of you.', 'For you. Because.'],
};
// spending time together (said by the game, to you)
export const DATE_LINES = ['You sit together by the fire and talk about nothing much, and it is lovely.', 'You watch the sunset together. Neither of you says a word, and it is perfect.',
  'You share a bowl of soup and laugh about something silly until it gets dark.', 'You count the stars together, lose count, and start again.',
  'You take a long walk around the walls. The crickets do all the talking.', 'You trade stories of the road until the lamps burn low.'];
export const DATE_AGAIN = 'You have already spent time together today. Tomorrow, then.';
export const GIFT_FROM_PARTNER = ['flower_seeds', 'herbal_tea', 'bread', 'honey', 'apple', 'berry_pie'];

// little talks between two people who are near each other ({a} speaks first, {b} answers; then in turn)
export const CONVOS = [
  ['{b}, did you hear that noise last night?', 'That was me snoring, {a}. Sorry.'],
  ['If you could have any meal right now, {b}?', 'Hot bread and butter. Real butter.', 'Stop it, now I am hungry.'],
  ['Do you think the old world was happier?', 'Busier, maybe. I like the quiet better.'],
  ['{b}, your turn to do the dishes.', 'I did them yesterday!', 'You did one cup, {b}.'],
  ['Look at the sky. Rain tomorrow.', 'Good. The fields need it.'],
  ['I had the strangest dream about a talking crow.', 'Did it say anything useful?', 'It wanted my sandwich.'],
  ['What was your first job, {b}?', 'Counting goats. I was bad at it.', 'How bad?', 'We had more goats than I could count.'],
  ['You have been humming that song all day.', 'It is stuck in my head, {a}. Now it is stuck in yours.'],
  ['I am going to build a bigger bed one day.', 'You say that every night.'],
  ['{b}, have you seen my good hammer?', 'The one you left by the well?', '...Maybe.'],
  ['Thank you for today.', 'For what?', 'For being here. It helps.'],
  ['Tell me a story, {b}.', 'Once upon a time, someone asked for a story at bedtime...', 'Very funny.'],
  ['Do you miss where you came from?', 'Sometimes. But I would rather be here, with all of you.'],
  ['I think this place is starting to feel like home.', 'It has felt like home for a while, {a}.'],
  ['Who ate the last jar of honey?', '...The fox?', 'We do not have a fox, {b}.'],
  ['Race you to the well tomorrow.', 'You will lose.', 'I always lose. I like the running part.'],
  ['Do you ever wonder what the crows talk about?', 'Us, probably. And not kindly.'],
  ['{b}, I fixed the squeaky door.', 'Which one?', '...There is more than one?'],
  ['Remember when we first got here?', 'Mud, everywhere. And that one tent.', 'Look at us now.'],
  ['Pass the salt, {b}?', 'We ran out of salt last week.', 'Pass the pretending, then.'],
];
// what two of your settlers become
export const SOCIAL = {
  friendAt: 30, coupleAt: 75,
  friends: ['{a} and {b} have become good friends.', '{a} and {b} are thick as thieves these days.'],
  couple: ['{a} and {b} are a couple now.', 'Something sweet: {a} and {b} have fallen for each other.'],
};
// a townsperson's job, and the knack they bring to your outpost
export const ROLE_TRAIT = { farmer: 'green_thumb', builder: 'hard_worker', guard: 'old_soldier', trader: 'cheerful', crafter: 'tinkerer', cook: 'born_cook',
  healer: 'cheerful', mechanic: 'tinkerer', lamplighter: 'night_owl', scout: 'forager', gatherer: 'strong_back', elder: 'grumbler' };
export const MOVE_LINES = {
  yes: ['Live at your outpost? I have been hoping you would ask. Let me pack my things.', 'A fresh start, with you? Yes. I will meet you there.'],
  no: ['I like you, but I am not ready to leave all this. Not yet.', 'My life is here, for now. Ask me again when we are closer.'],
  elder: ['I cannot leave. Who would keep the board? But thank you for asking.'],
  few: ['The town is too small to lose anyone just now. Maybe when it has grown.'],
};
