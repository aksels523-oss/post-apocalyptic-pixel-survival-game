// Lore & flavour text for MELIMOS. Plain data, no side effects.
// Character set: printable ASCII plus the em dash only (the game fonts are latin cuts: see assets/fonts/README.md).
//
// WHAT "MELIMOS" MEANS (in-world): the old world's planet-wide garden project. Two hundred and
// twelve buried "garden engines" tended soil, rain and seasons, linked by the glowing cyan
// "rootline" (today's relic seams and old terminals). The name came from two old words,
// meli = honey and mos = moss: "sweet and slow". Asked for too much (four harvests a year,
// sunshine on weekends) and refused a rest, the engines all went "fallow" (asleep) at once.
// Managed weather snapped back wild and the old world fell: the Collapse. City folk sheltered in
// the Lull Halls under a soothing machine hum; those who stayed below too long became the pale,
// light-hurt night walkers now called ghouls, who still follow machine noise. At the end the
// player learns Melimos was never the machine: it is the green itself, and whoever tends it.
//
// NOTES  { id, title, text, where, order }: text 40-120 words. order 1..N = story order (the game
//   hands out the first unread note). where: 'any' | 'ruin' | 'terminal' | 'camp' | a biome key.
// RADIO  { id, kind, text, minDay? }: kind in RADIO_KINDS. minDay = earliest in-game day it may play.
//   Placeholders appear ONLY in these kinds:
//     distress {dir}     compass direction ('north', 'south-east'), always used as "to the {dir}"
//     weather  {weather} noun phrase ('rain', 'a dust storm', 'heavy snow')
//              {when}    time phrase ('tonight', 'tomorrow morning', 'this afternoon')
//     trader   {days}    whole number of days until the caravan arrives (reads fine for any number)
// SETTLER_TRAITS effect keys (TRAIT_EFFECT_KEYS): work farm haul cook gather combat = speed/skill
//   multipliers (1 = normal) · hunger = multiplier on hunger drain · sleep = multiplier on energy
//   drain (>1 = needs more sleep) · mood = flat mood points (-2..+2). Every trait has a pro and a con.
// PLACE_WORDS: a name is prefix + suffix joined without a space ('Fern' + 'hollow' = 'Fernhollow'),
//   or one of the standalone names.

export const NOTE_WHERE = ['any', 'ruin', 'terminal', 'camp', 'meadow', 'city', 'suburbs', 'forest_dead', 'wasteland', 'canyons', 'pines', 'tundra'];
export const RADIO_KINDS = ['lore', 'distress', 'weather', 'raid', 'trader', 'tip', 'music', 'station'];
export const TRAIT_EFFECT_KEYS = ['work', 'farm', 'haul', 'cook', 'gather', 'combat', 'hunger', 'sleep', 'mood'];

// ---------------------------------------------------------------------------------------------
// Notes (datapads, terminals, camp scraps), in story order:
// life before (1-6) -> the Melimos project (7-11) -> what went wrong (12-15) -> the Collapse
// (16-21) -> the ghouls (22-25) -> the sleeping engines (26-29) -> how to wake one (30-32).
const notes = [
  ['welcome_fernhollow', 'Welcome to Fernhollow!', 'any',
    "Welcome home, new neighbour! Your Fernhollow cottage comes with a balcony garden, a self-filling pantry and a lovely view of Bramble Hill. Bramble is your local Melimos garden engine. It looks after the soil, the bees and the weather, so you never have to. Rain falls between 2 and 4 AM only, so please bring your washing in. Your Lull hum starts at 11 PM to help you sleep; adjust it with the dial beside your bed. Questions? Ask your steward. Melimos keeps!"],
  ['sky_schedule', 'Sky Schedule, Week 31', 'any',
    "MONDAY: sun, light breeze after lunch. TUESDAY: sun. WEDNESDAY: rain, 2 to 4 AM, gardens only. THURSDAY: festival sunshine (weather bid won by Spirehaven). FRIDAY: morning fog, 6 to 7 AM, at the request of the Poets' Club. SATURDAY: sun. SUNDAY: one rainbow, 5 PM, sponsored by Tumbleweed Pantry. Unscheduled weather is impossible. If you see some, report it to your steward. Please do not shout at the sky. The sky cannot hear you. The engines can, and it upsets them."],
  ['vet_sir_pudding', 'Vet Record: Sir Pudding', 'suburbs',
    "PATIENT: Sir Pudding. SPECIES: cat (allegedly). AGE: 7. WEIGHT: generous. COMPLAINT: Stares at the floor vents every night and yowls the moment the Lull hum begins. Refuses to sleep indoors. EXAM: Healthy, if round. Bit the thermometer. NOTES: Very common. People stop noticing the Lull after a week. Animals never do. Dogs whine, birds leave, and cats complain loudly to management. ADVICE: Let him sleep in the garden. He is a cat. He knows things."],
  ['homework_my_engine', 'Homework: My Engine, by Teo (9)', 'meadow',
    "Under our hill there is a garden engine. Its name is Bramble but its real name is Melimos Engine 7. It is as big as our scool and it never sleeps. It makes the rain come at night and tells the apples when to be ripe. Melimos is a very old word. Meli means honey and mos means moss. Teacher says that means sweet and slow, which is how a world should be. I asked if Bramble ever gets tired. Teacher says engines don't get tired. — B+. Lovely work, Teo! Check your spelling of 'school'."],
  ['advert_beans', 'Advert: Hundred-Year Beans', 'city',
    "Why cook? Why garden? Your Melimos engine grows everything, and Tumbleweed Pantry cans it! Try our famous Hundred-Year Beans: pressure-sealed, good for a century, delicious for at least a week. Also try Sunday Stew, Never-Spoil Peaches and Mystery Medley (it's definitely food). Find us in every vending machine in Spirehaven. Tumbleweed Pantry: so you never have to wonder where dinner comes from!"],
  ['postcard_glass_coast', 'Postcard from the Glass Coast', 'any',
    "Dear Gran, the sky-trains here are so quiet you can hear the engines humming through the rails. The sea is warm because the engines keep it warm, and the fish arrive when they're scheduled. Everyone says 'Melimos keeps' instead of goodbye. I asked a steward what it means. She said, 'It means something is looking after you.' Then she looked very tired and added, 'For now.' I don't know what she meant. Love, Ilse. P.S. I bought you a jar of engine-grown honey."],
  ['plaque_mossy_stone', 'Plaque on a Mossy Stone', 'ruin',
    "IN THE 41ST YEAR AFTER THE FIRST DUST, THE PEOPLE OF THE WORLD BURIED THE FIRST GARDEN ENGINE HERE. WE RUINED THE LAND ONCE. WE PROMISE NOT TO AGAIN. LET IT BE TENDED SWEET AND SLOW, AS HONEY IS MADE AND AS MOSS GROWS. LET IT BE CALLED MELIMOS. (Scratched underneath, much later, in small letters:) we forgot the promise but we kept the plaque"],
  ['steward_lesson_one', 'Steward Training, Lesson One', 'terminal',
    "Welcome, trainee steward of the Melimos Trust. Each garden engine tends a region the size of a small country. Engines speak to one another through the rootline: the glowing cyan cables you will find in tunnels, walls and bedrock. Do not lick the rootline. (This rule exists for a reason.) Engines listen to soil, water and the hum of living things. They do not take orders well. A steward's job is not to command an engine. A steward's job is to listen to it, and to pass on what it says."],
  ['ticket_2211', 'Maintenance Ticket #2211', 'tundra',
    "LOCATION: Copperline Junction, under the ice road. FAULT: Rootline cable glowing brighter than normal. CAUSE: Engine 31, 'Sister Frost', sending extra chatter down the line. FIX: None needed. The cable runs deep through the bedrock up here; in a few hundred years it will look like a seam of glowing stone. STEWARD NOTE: The engines are talking more than usual, mostly about the soil being tired. Logged and sent to Head Office. STATUS: Ignored by Head Office. As usual."],
  ['weather_exchange', 'Weather Exchange Results', 'city',
    "SPIREHAVEN WEATHER EXCHANGE — this week's bids. Sunshine for the Spirehaven Regatta: SOLD. Snow for the Lanternmere Winter Fair, in midsummer: SOLD. A warm breeze for a wedding in Fernhollow: SOLD. A third harvest for the southern wheat farms: SOLD. A fourth harvest for the southern wheat farms: SOLD. Rain for the old forest: NO BIDS. A rest season for the engines: NO BIDS. Thank you for bidding. The engines will do their best. They always do."],
  ['engine7_requests', 'Terminal Log: Engine 7', 'terminal',
    "ENGINE 7 (BRAMBLE) REQUESTS: FALLOW SEASON. REASON: SOIL TIRED IN 31 VALLEYS. REST NEEDED: ONE YEAR. COUNCIL RESPONSE: DENIED. HARVEST TARGETS REMAIN. ENGINE 7 ACKNOWLEDGES. ENGINE 7 REQUESTS: FALLOW SEASON. COUNCIL RESPONSE: DENIED. ENGINE 7 ACKNOWLEDGES. ENGINE 7 REQUESTS: FALLOW SEASON. COUNCIL RESPONSE: DENIED. (This exchange repeats 4,016 more times.)"],
  ['ostrin_log_seed', "Steward Ostrin's Log", 'meadow',
    "For nine years the engines have asked for a fallow season. Fallow means rest: long ago, farmers left a field empty for a year so the soil could recover. The Council keeps saying no. They want four harvests a year and sunshine every weekend. I told them soil is not a battery. They laughed, politely. Today Bramble sent me a picture drawn in soil readings: a single seed, curled up, asleep. I think it was a warning. I think it was also an apology. — Mara Ostrin, Steward of Engine 7"],
  ['yield_directive', 'Memo: The Yield Directive', 'city',
    "FROM: The Weather Council. TO: All stewards. RE: The Yield Directive. From today, every garden engine will raise its output by thirty percent. Fallow requests will be declined automatically, so please stop forwarding them. Stewards are reminded that engines are machines. They do not get tired, sad or 'fed up', and reports using such words will be returned unread. The Council thanks you for your hard work, and reminds you that this weekend's sunshine is fully booked."],
  ['letter_to_teo', 'Letter to Teo', 'suburbs',
    "Dear Teo, the rain didn't come on Wednesday. It came all at once on Friday, and our street turned into a river. The apples ripened in a single morning and fell before lunch. The bees are confused. So am I. Your sister says the engines on the Glass Coast are making strange noises. Your teacher told you engines don't get tired. I think your teacher is wrong, little one. Everything that works too hard gets tired. Come and visit soon. Bring boots. Love, Gran"],
  ['ostrin_log_fallow', "Steward Ostrin's Log: The Fallow", 'terminal',
    "It happened at dawn. All two hundred and twelve engines went quiet at once. They weren't broken. They had gone fallow, all of them together, because we would never have let them rest one at a time. The rootline went dark except for one slow pulse each hour, like a heartbeat. The Council is shouting at the engines. The engines are not listening. I don't blame them. They will wake when the land is ready, and when someone is ready to look after it. I don't know when that will be."],
  ['emergency_broadcast', 'Emergency Broadcast Transcript', 'city',
    "ATTENTION, ALL CITIZENS. Weather control is offline. Please expect unscheduled weather. Repeat: unscheduled weather. Do not panic. Unscheduled weather is just weather; your ancestors had it all the time. If water falls from the sky, go indoors. If the sky turns brown, close your windows. If it snows in summer, wear a coat. Trains are delayed until further notice. Vending machines are free until further notice. The Council is working hard on the problem. Please bring your washing in."],
  ['grey_summer', "Ranger's Diary: The Grey Summer", 'forest_dead',
    "Day 140 without rain. The birches went first, then the oaks. From the fire tower I can see grey trunks all the way to the ridge. For three hundred years the engine under these woods gave them a drink every night. Nobody taught the trees to wait for rain. Nobody taught us either. Only the glowcaps are thriving. They like the dark, and I have started to like them back. They are good company when you've stopped expecting anything else to grow."],
  ['dust_diary', 'Diary in a Sand-Filled Kitchen', 'wasteland',
    "The south was wheat to the horizon. Three harvests a year, then four. When the engines went to sleep, the soil was so tired that it simply blew away. Now the wind comes whenever it likes, and it brings the fields with it. I dig the door out every morning. Yesterday I found my neighbour's mailbox on my roof. I've buried tins and water under the sand by the old silo, for anyone who needs them more than I do. Bring a shovel."],
  ['letter_from_north', 'Letter from the North', 'pines',
    "Dear Bettany, snow in midsummer again. Sister Frost used to keep the north mild: pine-scent, blue lakes, short gentle winters. Now the lakes are ice and the wolves come down from the hills, thin and bold. We all sleep in one room now, with the stove and the dogs. It's so much warmer with the door shut and walls all round. Funny, how we'd forgotten that. We'd forgotten a lot of things. Stay south. Keep warm. Love, Oswin"],
  ['lull_halls_notice', 'Notice: The Lull Halls Are Open', 'city',
    "Citizens who wish to escape the weather may shelter in the Lull Halls beneath the city. Each hall offers beds, canned meals, clean water and the soothing Lull hum, which will help you rest until the weather is fixed. Estimated stay: six weeks. Please bring a pillow, a toothbrush and one small comfort item. No pets, please; pets find the hum upsetting. The Council looks forward to welcoming you back to the surface very soon."],
  ['canyon_carving', 'Carved into a Canyon Wall', 'canyons',
    "WE TOOK THE HIGH GROUND AND THE CANNED BEANS. WHOEVER HOLDS THE BEANS MAKES THE RULES. NOBODY SCHEDULES OUR WEATHER NOW. — THE RIMROCK CREW. (Below, in different handwriting:) Rule one of the Rimrock Crew: share nothing. Rule two: forget rule one if somebody brings a fiddle. (Below that, even smaller:) It has been forty years. Still no fiddle."],
  ['warden_day_300', 'Lull Hall 9: Day 300', 'city',
    "Six weeks became three hundred days. The weather up top is still wild. Down here the Lull hums day and night, and everyone is calm. Maybe too calm. People sleep sixteen hours a day and have stopped asking when we can go up. Some squint at the lamps and ask me to turn them lower, so I do. The children have started humming along with the Lull: three soft notes, over and over. It's sweet. I think it's sweet. — Warden Ansel Quint"],
  ['warden_day_2000', 'Lull Hall 9: Day 2,000', 'ruin',
    "Some of them I don't recognise any more. They're pale. They don't talk much. They sit pressed against the hum-pipes like cats against a warm stove. Yesterday I opened the top hatch for fresh air, and a stripe of sunlight fell down the stairs. The ones nearest it cried out as if it burned them. Maybe it did. We closed the hatch. I told myself they're just tired. Everyone down here is just tired."],
  ['warden_final', 'Lull Hall 9: Final Entry', 'ruin',
    "The power for the Lull is failing. Tonight I'm taking everyone who still talks up to the surface. The others won't come. When the hum stops, I think they'll go looking for it, towards anything that rumbles and drones. If you are reading this up there, and something scratches at your walls at night, near your machines, it isn't angry. It's looking for a song. Keep your lamps lit; light hurts them, and they'll keep away. And be kind, if you can."],
  ['pale_ones_notes', 'Field Notes on the Pale Ones', 'camp',
    "Year 140 after the Fallow. Observations, mostly from a safe distance. 1. They only come out at night. Daylight burns them, and they know it. 2. They avoid lamps and campfires; bright light turns them away. 3. They follow noise, especially machines: generators, drills, pumps. They will walk for miles towards a hum. 4. Up close, they hum too. Three notes, again and again. 5. My grandmother called them ghouls. I call them the Pale Ones. I've never learned what they call themselves."],
  ['camp_rules', 'Whistlebrook Camp Rules', 'camp',
    "1. Lamps lit by sundown. 2. Generator off at night, unless you want visitors. 3. Share the soup. 4. Dogs eat after the children, but not long after. 5. Three bits of meat and a kind word will win over most strays. 6. In winter, nobody sleeps outside a closed room. 7. Plant something every week, even if it's only one seed. The old stories say the engines are listening for it. 8. Be nice to the trader. Kettlewick remembers everything."],
  ['finding_an_engine', 'How to Find a Sleeping Engine', 'meadow',
    "You'll know an engine site by its signs: rings of greener grass on the hills, old cyan vents half-buried in the meadow, and rootline glowing in the rock nearby. The engines are asleep, but they are listening. Once an hour the rootline pulses, very faintly. The stewards believed each pulse was a question sent across the whole world: 'Is anyone looking after the land yet?' So far the answer has been no. That could change. It only takes one stubborn gardener."],
  ['fallow_log', 'Fallow Log: Engine 7', 'terminal',
    "MELIMOS ENGINE 7. FALLOW YEAR 1: SOIL RESTING. KEEPERS: NONE. LISTENING. FALLOW YEAR 50: SOIL RESTED. KEEPERS: NONE. WAITING. FALLOW YEAR 200: FOREST GONE GREY. MEADOW RECOVERING ON ITS OWN. KEEPERS: NONE. LISTENING. FALLOW YEAR 311: KEEPERS: NONE. LISTENING. FALLOW YEAR 312: DETECTED: ONE SEED, PLANTED ON PURPOSE. LISTENING HARDER."],
  ['kettlewick_ledger', "Page from Kettlewick's Ledger", 'camp',
    "SOLD: 3 lanterns. 1 goat (returned; the goat's choice). 6 jars of honey. 1 data disk, the bloomy kind that hums when you hold it. BOUGHT: scrap, more scrap, one very old map. NOTE TO SELF: Somebody in the meadows is building something big. Bring more glass. Bring more patience. NOTE TO SELF, AGAIN: Asked an old steward's datapad how the engines decide when to wake. It said: 'When someone stays.' Datapads are terrible at haggling."],
  ['cold_start', 'Cold Start Procedure (Draft 9)', 'terminal',
    "For whoever comes after. A fallow engine will not wake for orders; believe me, we tried. But a new engine, rebuilt from old parts, holds no grudges, and when it runs it will call to the sleepers. 1. Tend the land around it first: fertilizer, water, bloom emitters. Engines can tell. 2. Give it eight relic cores. One core is a machine; eight are a chorus. 3. Feed it bio-gel. Like sourdough, a garden needs a starter. 4. Steady power. It hates flicker. — M.O."],
  ['letter_whoever_next', 'A Letter for Whoever Comes Next', 'any',
    "I won't see the engines wake. I'm old, and they are patient. So this is for you. We built Melimos to take care of us, and we forgot that we were meant to take care of it. Don't make our mistake. When your engine runs, don't ask it for sunshine on weekends. Ask it what the soil needs. Plant trees you'll never sit under. Share the soup. And tell Bramble that Mara is sorry, and that we did love the garden. We just forgot to say so."],
  ['teo_last_page', "The Last Page of Teo's Notebook", 'meadow',
    "When I was nine, I wrote that Melimos means honey and moss. I got a B+. I'm ninety now, and I think I was only half right. Melimos was never the engine. Melimos is the green itself: the bees, the moss on the old walls, the apple trees that keep coming back, and whoever plants the next seed and stays to water it. It is sweet, and it is slow, and it is never finished. If you ever wake Bramble, tell it Teo says hello."],
];
export const NOTES = notes.map(([id, title, where, text], i) => ({ id, title, text, where, order: i + 1 }));
export const NOTE = {};
for (const n of NOTES) NOTE[n.id] = n;

// ---------------------------------------------------------------------------------------------
// Radio. Host: Moth, broadcasting "Moth Radio" from the top of an old water tower, with a goat.
// Sign-off: "Lamps lit, doors shut, soup on." Listeners are "moths".
export const RADIO = [
  // station idents & host banter
  { id: 'st_hello', kind: 'station', text: "You're listening to Moth Radio, coming to you from the top of the old water tower. I'm Moth. If you can hear me, you're not alone." },
  { id: 'st_tincan', kind: 'station', text: "Moth Radio: all the news that's fit to shout into a tin can, and some that isn't." },
  { id: 'st_goat', kind: 'station', text: 'The goat says hello. The goat says that every day. The goat is very consistent, and I respect that.' },
  { id: 'st_power', kind: 'station', text: 'Moth Radio runs on one wind turbine, two old batteries and a great deal of stubbornness.' },
  { id: 'st_fanmail', kind: 'station', text: "Fan mail this week: one letter, delivered by crow. It said 'caw'. Thank you, crow. Caw to you too." },
  { id: 'st_soup', kind: 'station', text: "Soup update from the tower: still soup, still hot. Better than yesterday's, which was mostly hope." },
  { id: 'st_name', kind: 'station', text: "Someone asked why I'm called Moth. I like lamps, I stay up all night, and I once ate a sweater. Long story." },
  { id: 'st_signoff', kind: 'station', text: "That's all from me for a little while. Lamps lit, doors shut, soup on. Moth out." },

  // lore (gated by day so the mystery unfolds)
  { id: 'lo_rain', kind: 'lore', text: "Story time. The old world could order rain like you'd order soup. Rain at two in the morning, sun by breakfast. Imagine. Then imagine forgetting how to own an umbrella." },
  { id: 'lo_rootline', kind: 'lore', minDay: 2, text: 'Ever seen that cyan glow in old rock? Rootline, the old-timers call it: cables the old world laid so its big machines could chat. Still glowing. Still chatty, maybe.' },
  { id: 'lo_meaning', kind: 'lore', minDay: 3, text: "A listener asked what 'Melimos' means. One gran of mine said honey and moss: sweet and slow. My other gran said it meant 'don't touch that, it's humming'. Both were wise." },
  { id: 'lo_engines', kind: 'lore', minDay: 4, text: 'The old world called its big garden machines engines. Not weapons, not factories: gardeners the size of hills, buried under the land. Then one day they all lay down for a nap.' },
  { id: 'lo_frost', kind: 'lore', minDay: 5, text: 'Up north they say an engine called Sister Frost sleeps under the ice. Put your ear to the frozen lake at midnight and you can hear it breathing. I tried. I got a cold ear.' },
  { id: 'lo_fallow', kind: 'lore', minDay: 6, text: "Somebody found a terminal that only says 'Request: fallow season', over and over. Thousands of times. Poor thing wanted a holiday. Nobody gave it one, so it took one." },
  { id: 'lo_hum', kind: 'lore', minDay: 8, text: 'They say the ghouls hum. Three notes, over and over, like a lullaby that lost its words. Sleep tight, moths. Lamps on.' },
  { id: 'lo_glow', kind: 'lore', minDay: 10, text: "Rumour from the meadows: a patch of grass so green it nearly glows, where nobody planted a thing. Maybe the old engines are dreaming. Maybe it's just good dirt." },
  { id: 'lo_keeps', kind: 'lore', minDay: 12, text: "Old saying: 'Melimos keeps.' The old world said it like goodbye. I think it meant something was looking after this place. These days I think it means someone has to." },
  { id: 'lo_build', kind: 'lore', minDay: 15, text: "If you're building one of those garden engines, and I hear some of you are, don't boss it about. The stories say they hate that. Feed it well, keep it steady, ask nicely. Like a goat." },

  // distress calls ({dir} = compass direction from the listener)
  { id: 'di_camp', kind: 'distress', text: "...anyone hearing this? We're a small camp, about a day's walk to the {dir}. Food's low and the nights are loud. We could use a friend. Over." },
  { id: 'di_windmill', kind: 'distress', text: "This is the windmill camp, out to the {dir}. Our pump's broken and so's our luck. Anyone with walls and a warm fire, we'd gladly join you." },
  { id: 'di_bus', kind: 'distress', text: 'Mayday. Well, half a mayday. A family sheltering in an old bus to the {dir}. We have a dog, two blankets and no lamp oil. Please hurry.' },
  { id: 'di_relay', kind: 'distress', text: "Moth here, passing on a call: survivors holed up somewhere to the {dir}. They'll work for a bed and bread. Who could say no to that?" },
  { id: 'di_generator', kind: 'distress', text: "Is this thing on? Three of us, camped in the ruins to the {dir}. Ghouls keep sniffing round our generator. We switched it off. Now it's dark. Help?" },

  // weather ({weather} noun phrase, {when} time phrase)
  { id: 'we_knee', kind: 'weather', text: "Weather time! Moth's left knee predicts {weather} {when}. The left knee is rarely wrong. The right knee is useless." },
  { id: 'we_mutter', kind: 'weather', text: "The sky's been muttering all day. Expect {weather} {when}. Bring in your washing, and your goat." },
  { id: 'we_watch', kind: 'weather', text: 'Weather watch: {weather} {when}. Get under a roof, keep a fire going, and check your walls for gaps.' },
  { id: 'we_guess', kind: 'weather', text: "The old world scheduled its weather. We just guess. Today's best guess: {weather}, arriving {when}." },
  { id: 'we_heads', kind: 'weather', text: 'Heads up, moths: {weather} {when}. Goggles for dust, fur for snow, and a roof for everything else.' },

  // raid warnings
  { id: 'ra_chatter', kind: 'raid', text: "Raider chatter on the band, moths. Some gang is feeling brave. If you've got walls, check them. If you've got doors, shut them." },
  { id: 'ra_dust', kind: 'raid', text: "Dust on the canyon road, and it isn't the caravan. Raiders. Get your people inside and your spears handy." },
  { id: 'ra_crates', kind: 'raid', text: "A raider crew's been asking about bases with full crates. Don't be the fullest crate. Or do, but build a good fence." },
  { id: 'ra_checklist', kind: 'raid', text: 'Raiders on the move! Turrets fed? Gates shut? Dog fed? Good. The dog is the important part.' },

  // trader caravan ({days} = days until arrival)
  { id: 'tr_watch', kind: 'trader', text: "Caravan watch! Kettlewick's cart is rolling your way. Days until it reaches the trade posts: {days}. Polish your scrip." },
  { id: 'tr_word', kind: 'trader', text: "Kettlewick sent word: 'Tell them I'm coming, and tell them to stop haggling in advance.' Days out: {days}." },
  { id: 'tr_highway', kind: 'trader', text: "The trade caravan is on the old highway. Moth's count of days until it arrives: {days}. No trade post, no visit. Just saying." },
  { id: 'tr_bargains', kind: 'trader', text: 'Good news for hagglers: Kettlewick is on the way with seeds, scrap and suspicious bargains. Days to go: {days}.' },

  // tips
  { id: 'ti_light', kind: 'tip', text: "Moth's tip: ghouls hate light. A ring of lamps around your crops is worth more than a sword." },
  { id: 'ti_noise', kind: 'tip', text: 'Tip of the day: machines are loud, and loud brings visitors at night. Power down, or light up.' },
  { id: 'ti_pond', kind: 'tip', text: 'Tip: dig a pit next to water and it fills right up. Instant pond. Fish not included.' },
  { id: 'ti_dog', kind: 'tip', text: 'A stray dog will follow you home for three bits of meat. I once followed someone home for soup. Same idea.' },
  { id: 'ti_room', kind: 'tip', text: 'Tip: a closed room is warmer than any coat. Walls all round, door shut, fire lit. Bliss.' },
  { id: 'ti_disks', kind: 'tip', text: "Old terminals still hold data disks, and research eats them up. Knowledge isn't free, but it is lying about." },

  // music (the font has no music-note glyph, so songs are described in words)
  { id: 'mu_banjo', kind: 'music', text: '(music) Someone hums an old tune over a crackling banjo.' },
  { id: 'mu_waltz', kind: 'music', text: '(music) A slow waltz on a scratched record. The singer misses rain that came on time.' },
  { id: 'mu_harmonica', kind: 'music', text: '(music) Moth plays the harmonica badly, then well, then badly again.' },
  { id: 'mu_choir', kind: 'music', text: "(music) An old recording of a children's choir singing 'Honey and Moss'. Sweet and slow." },
  { id: 'mu_fiddles', kind: 'music', text: '(music) Two fiddles argue politely over a marching drum.' },
  { id: 'mu_musicbox', kind: 'music', text: '(music) A music box tinkles a lullaby. The goat bleats along, off-key.' },
  { id: 'mu_whistle', kind: 'music', text: '(music) A lone whistler, and the wind turbine creaking in time.' },
];

// ---------------------------------------------------------------------------------------------
// People
export const SETTLER_NAMES = [
  'Aster', 'Bexley', 'Cassia', 'Dace', 'Elowen', 'Fenn', 'Galen', 'Hollis', 'Ione', 'Jory',
  'Kaito', 'Lark', 'Nesta', 'Orrin', 'Pim', 'Quilla', 'Rook', 'Saffi', 'Tamsin', 'Ulla',
  'Vesper', 'Wren', 'Xan', 'Zuri', 'Anouk', 'Bram', 'Cerys', 'Dov', 'Esme', 'Greer',
  'Hana', 'Idris', 'Juniper', 'Kael', 'Lumi', 'Mosi', 'Odalys', 'Ravi', 'Sable', 'Tobin',
  'Una', 'Valko', 'Willa', 'Ximena', 'Yusuf', 'Zephyr', 'Amara', 'Bodhi', 'Dalia', 'Emrys',
  'Flint', 'Gwen', 'Haru', 'Inez', 'Jarrah', 'Kestrel', 'Linnea', 'Mika', 'Noor', 'Oskar',
  'Priya', 'Rune', 'Sol', 'Tavi', 'Ume', 'Vega', 'Wim', 'Ysolde', 'Zane', 'Ottilie',
  'Ezra', 'Calla', 'Darius', 'Nova', 'Lyra', 'Tycho', 'Juno', 'Rio', 'Soren', 'Elio',
  'Maelis', 'Tenzin', 'Leilani', 'Kofi', 'Farida', 'Kenji', 'Paz', 'Adaeze', 'Mateo', 'Selin',
];

const T = (key, name, desc, effect) => ({ key, name, desc, effect });
export const SETTLER_TRAITS = [
  T('hard_worker', 'Hard worker', 'Works fast. Eats like two.', { work: 1.2, hunger: 1.2 }),
  T('green_thumb', 'Green thumb', 'Plants seem to listen. Not much of a fighter.', { farm: 1.35, combat: 0.85 }),
  T('strong_back', 'Strong back', 'Carries heavy loads, then needs a long sleep.', { haul: 1.35, sleep: 1.15 }),
  T('born_cook', 'Born cook', 'Magic in the kitchen. Hates carrying things.', { cook: 1.4, haul: 0.85 }),
  T('brawler', 'Brawler', 'Good in a scrap. A bit grumpy between scraps.', { combat: 1.35, mood: -1 }),
  T('cheerful', 'Cheerful', 'Lifts everyone up. Whistles instead of working.', { mood: 2, work: 0.9 }),
  T('grumbler', 'Grumbler', 'Complains about everything. Gets it all done anyway.', { mood: -2, work: 1.15, gather: 1.1 }),
  T('light_eater', 'Light eater', 'Eats like a sparrow. Lifts like one too.', { hunger: 0.75, haul: 0.85 }),
  T('forager', 'Forager', 'Knows every berry by name. Finds neat rows boring.', { gather: 1.35, farm: 0.9 }),
  T('sleepyhead', 'Sleepyhead', 'Naps anywhere. Always wakes up smiling.', { sleep: 1.3, mood: 1 }),
  T('night_owl', 'Night owl', 'Barely sleeps. Unbearable before breakfast.', { sleep: 0.75, mood: -1 }),
  T('old_soldier', 'Old soldier', 'Steady in a fight. Creaky knees slow the chores.', { combat: 1.4, work: 0.9 }),
  T('tinkerer', 'Tinkerer', 'Builds and fixes quickly. Forgets to water plants.', { work: 1.25, farm: 0.8 }),
  T('big_appetite', 'Big appetite', 'Loves food: cooks it well and eats it fast.', { cook: 1.2, hunger: 1.25 }),
  T('homebody', 'Homebody', 'Happiest at home. Dislikes long foraging trips.', { mood: 1, gather: 0.85 }),
];
export const SETTLER_TRAIT = {};
for (const t of SETTLER_TRAITS) SETTLER_TRAIT[t.key] = t;

export const SETTLER_LINES = {
  greet: [
    "Oh! Hello. You're not a ghoul. Good start.",
    'Hi there. Nice to see a face with some colour in it.',
    'Well met, stranger. Got room for one more?',
    'Hello! Is that a campfire I smell? Please say yes.',
    'Hey. You look like someone who builds things.',
    "Greetings. I come in peace. Also, I'm hungry.",
  ],
  join: [
    "I'm in. Show me where to put my bedroll.",
    'A real base? With walls? Count me in.',
    "Deal. I work hard and I don't snore. Much.",
    "Thank you. I'll pull my weight, promise.",
    'Home at last. Where do you keep the soup?',
    "You won't regret this. Probably.",
  ],
  idle: [
    'Nice day for it. For what? Anything, really.',
    'I counted the clouds. Seven. Good number.',
    'Do you think the old engines dream?',
    'Someone should plant more flowers. Maybe me.',
    'My gran always said: lamps lit, doors shut.',
    'A crow just insulted me. Rude bird.',
    'This place is starting to feel like home.',
    "I'll be over here, being useful-ish.",
  ],
  hungry: [
    'Is there any food? Even beans. Especially beans.',
    'My stomach is louder than a generator.',
    'Could someone cook something? Anything?',
    "I'd trade my boots for a baked potato.",
    'The food crates are empty. So am I.',
  ],
  tired: [
    'I need a bed. Or a soft bit of floor.',
    "Can't... keep... eyes... open...",
    'Long day. Is there a bed with my name on it?',
    'Sorry, yawning. Long day of being heroic.',
    "If I sit down now, I'm not getting up.",
  ],
  happy: [
    'Full belly, warm bed, good people. Perfect.',
    'Look at those crops! We did that!',
    "I haven't felt this safe in years.",
    'Is that green grass coming back? It is!',
    'Best base in the whole wild world.',
    "I could hum a song. I won't. But I could.",
  ],
  scared: [
    "Something's moving out there in the dark!",
    'Ghouls! Get the lights on!',
    'Raiders! Everyone behind the walls!',
    'I heard scratching by the generator...',
    'Stay close to the fire. Please.',
    "Was that a wolf? Tell me that wasn't a wolf.",
  ],
};

export const TRADER_NAME = 'Kettlewick';
export const TRADER_LINES = {
  greet: [
    "Kettlewick's Wandering Wares! Seeds, scrap and secrets. Two of those are for sale.",
    'Ah, a customer! Or a very polite raider. Either way, welcome.',
    "Fresh off the road, friend. Everything's dusty, but the prices are clean.",
    "Back again? The road missed you. I didn't, but the road did.",
    'Kettlewick, at your service. Barter, scrip, or very good stories.',
    'Step right up! Mind the mule. He bites, but only the rude.',
  ],
  buy: [
    "Sold! Treat it kindly; it's had a long trip.",
    "Fine choice. I'd have bought it myself, if I didn't already own it.",
    "Pleasure doing business. Don't tell the others what you paid.",
    'There we are. No refunds, but plenty of good wishes.',
    "Wrapped in a scrap of cloth, no charge. I'm sentimental.",
  ],
  sell: [
    "Hmm. Scratched, dusty, slightly cursed. I'll take it.",
    "Oh, I know someone who'll pay double for this. Don't tell them I said so.",
    'Deal. Every bit of the old world finds a new home eventually.',
    "I'll take it off your hands. The cart has room. The mule disagrees.",
    "Good salvage. You've got the eye, friend.",
  ],
  bye: [
    'Lamps lit, doors shut, soup on, as Moth says. Safe roads, friend.',
    'The road calls. Well, the mule calls. Same thing.',
    "See you in a few days. Plant something while I'm gone.",
    "Off I go. If you hear jingling at night, that's me. Probably.",
    'Keep your scrip dry and your walls tall. Bye now!',
  ],
  poor: [
    'Ah. Your pockets are lighter than your ambitions. I respect that.',
    'Not enough scrip, friend. Come back with more, or with something shiny.',
    "I'd love to, but the mule needs feeding, and he won't eat promises.",
    "Tell you what: hold that thought until you've got the scrip.",
    'Short on scrip? Old vending machines and crates are full of it.',
  ],
  rumor: [
    'They say relic seams glitter in the northern ice. Bring a warm coat and a good pick.',
    'Saw raiders up on the red canyon mesas. They do love high ground.',
    'Old terminals still hold data disks, if you find one that still glows.',
    "Ghouls hate bright light. A floodlight's worth ten spears, I always say.",
    'Out in the wasteland, folk buried caches under the sand. Bring a shovel.',
    'A stray dog will follow you home for three bits of meat. Worked on me, too.',
    'Kitchens in the old suburbs still hold canned food. Still fine. Probably.',
    'Glowcaps grow in the dead forest. Lovely light for a planter.',
    'Some say machine hum sounds like a lullaby to ghouls. Keep yours quiet at night.',
    "Pits dug next to water fill right up. Best moat you'll never pay for.",
    "There's meadow so green it nearly glows. An old engine sleeps under it, they say.",
    'Fertilizer and water can wake dead soil. A farmer told me. Farmers know.',
    'Crude oil seeps out of the wasteland like tar. Pumpjacks love the stuff.',
    'Up north, ice melts into clean water at any campfire. Thirst is optional up there.',
  ],
};

export const DOG_NAMES = [
  'Pickle', 'Rusty', 'Sprocket', 'Nugget', 'Mossy', 'Turnip', 'Tinder', 'Socks', 'Patch', 'Pepper',
  'Waffles', 'Noodle', 'Ranger', 'Dusty', 'Pebble', 'Barnaby', 'Chowder', 'Marmalade', 'Fennel', 'Toast',
  'Gadget', 'Wobble', 'Sorrel', 'Biscuit', 'Mudge', 'Bean', 'Crumpet', 'Dumpling', 'Hazel', 'Jinx',
  'Kibble', 'Loaf', 'Muffin', 'Olive', 'Pretzel', 'Quark', 'Radish', 'Sausage', 'Tuppence', 'Wiggles',
  'Yam', 'Ziggy', 'Captain', 'Duchess', 'Lugnut', 'Fuse', 'Gearbox', 'Spud', 'Banjo', 'Tater',
];

// ---------------------------------------------------------------------------------------------
// Gameplay tips (loading screens, pause menu, idle hints).
export const TIPS = [
  'Move with WASD. Hold Shift to sprint, but keep an eye on your stamina.',
  'Press E to interact: open crates, read datapads, talk, sit and sleep.',
  "Space attacks the nearest enemy, or uses your tool on the tile you're facing.",
  'Click to use the item in your hand. No aiming needed: attacks find their own target.',
  'Keys 1 to 0 pick a hotbar slot. The mouse wheel cycles through them.',
  'Zoom with Ctrl + mouse wheel, or pinch on a trackpad.',
  'Tab or I opens your inventory.',
  "Press B to open the build menu. R rotates what you're about to place.",
  "Press X to deconstruct something you've built.",
  'Press Z while pointing at a building to copy it, then place another just like it.',
  'Press G to drop whatever is in your hand.',
  'T opens research, J your journal and M the map.',
  'N mutes the game. Esc pauses it.',
  'Lecture getting interesting? Press ` (backquote) for a plain notes page. Notes really save.',
  'Dig a pit next to water and it floods: instant pond, moat or canal.',
  'A shovel fills pits back in. So does a handful of dirt.',
  'Paths and roads make you faster. Pave the routes you walk every day.',
  'A room with walls all round counts as shelter, and shelter is warmer.',
  'Machines make noise. At night, noise draws ghouls.',
  'Ghouls fear light. Lamps and floodlights keep them at bay.',
  "Ghouls burn in daylight. Hold out until dawn and they'll be gone.",
  'Fertilizer and water bring dead land back to life.',
  'Compost bins turn plant scraps and bones into fertilizer.',
  'Research needs data disks. Make the first kind at a workbench; find others in old terminals.',
  'Research terminals need power. Build a generator and some power poles first.',
  "Settlers need a bed each and food in storage. Look after them and they'll look after you.",
  "Build a trade post. The trader's caravan stops by every few days.",
  "Give a stray dog 3 pieces of meat and it's yours for life.",
  'Sleep in a bed to skip the night. Beds also set your respawn point.',
  'The north is cold: wear fur and stay near fire. The south is hot: drink often and wear a hat.',
  'Boil dirty water at a campfire before you drink it.',
  'Ice melts into clean water at a campfire.',
  'Cook raw meat before eating it. Your stomach will thank you.',
  'Torches are cheap light: just wood and fiber.',
  'Conveyors move items. Grabber arms load and unload machines.',
  'Fabricators craft on their own. Pick a recipe and keep them fed.',
  'Solar panels rest at night. Battery banks keep the lights on until morning.',
  'Scarecrows keep crows away from your crops.',
  'Sprinklers water nearby soil every morning. They need power.',
  'Paint walls, floors and machines with a paint brush. Make the place yours.',
  'Datapads glow cyan in the ruins. Read them to learn what happened here.',
  'A radio station picks up weather reports, raid warnings, distress calls and trader news.',
  'Car wrecks and old machine husks are full of scrap. Bring a pickaxe.',
  'Raids target the area around your outpost flag. Build walls before they come.',
  'Till soil with a hoe, plant seeds, then water them every day.',
  'Name and paint your crates. Future you will be grateful.',
];

// ---------------------------------------------------------------------------------------------
// Story beats & short flavour
export const INTRO = [
  'You wake in tall grass, warm with sun, with no memory of lying down.',
  'Beyond the meadow, broken towers stand wrapped in vines. Old-world lights still glow cyan in the rubble.',
  'The world ended centuries ago. Nobody told the flowers.',
  'Your pockets are empty, but your hands work, and the day is long.',
  'Gather wood. Build a fire before dark. The night belongs to the ghouls — for now.',
  'And somewhere under this meadow, something very old is listening.',
];

export const ENDING = [
  'Far below, something vast takes a long, slow breath.',
  'The rootline flickers, then glows steady: cyan, then green.',
  'Grass races across the dead soil. Flowers open. Somewhere, a bee changes its plans.',
  'Under the meadow, an old engine answers. Then another. Then another.',
  "On the Terraformer's screen, a single word: MELIMOS. The green, and all who tend it.",
  'Sweet and slow. Welcome home, keeper.',
];

export const DEATH_LINES = [
  'Everything goes dark... then soft morning light. Up you get.',
  "The grass caught you. It's been catching people for centuries.",
  'A crow watches you get back up. It looks unimpressed, but not unkind.',
  'Even moss gets stepped on. It grows back. So do you.',
  'The night won this round. Mornings always come back.',
  'You wake aching, but alive. The world waited for you.',
  'Rest a moment. Breathe. Then back to the garden.',
  'Not the end. Just a very long nap, and a lesson.',
];

export const SLEEP_LINES = [
  'You dream of rain that arrives exactly on time.',
  'A warm hum under the hill, like a purring cat.',
  'Glass trains glide past balconies full of tomatoes.',
  'Someone sings about honey and moss. Three soft notes.',
  'A boy waves from an apple tree. You know his name.',
  'Green light pulses once, slowly, like a question.',
  'A dog runs through flowers that go on forever.',
  "Snow falls upward, and you aren't surprised at all.",
];

export const PLACE_WORDS = {
  prefix: [
    'Fern', 'Ash', 'Glass', 'Rust', 'Moss', 'Honey', 'Lantern', 'Willow', 'Copper', 'Thistle',
    'Briar', 'Cinder', 'Sedge', 'Tansy', 'Amber', 'Lark', 'Silt', 'Pale', 'Wren', 'Frost',
    'Ember', 'Quiet', 'Salt', 'Dusk', 'Gloam', 'Hum', 'Sorrel', 'Elder', 'Fallow', 'Marrow',
    'Apple', 'Tin', 'Rook', 'Heron', 'Larch', 'Starling', 'Clay', 'Mill', 'Bell', 'Cobble',
  ],
  suffix: [
    'hollow', 'ford', 'wick', 'mere', 'thorpe', 'brook', 'field', 'gate', 'wood', 'ridge',
    'haven', 'moor', 'crest', 'well', 'fall', 'glen', 'barrow', 'cross', 'reach', 'dale',
    'combe', 'bury', 'heath', 'cove', 'yard', 'end', 'holm', 'vale',
  ],
  standalone: [
    'Spirehaven', 'Fernhollow', 'Lanternmere', 'Whistlebrook', 'Copperline Junction', 'Bramble Hill',
    'The Glass Coast', 'Old Depot Nine', 'Quietwater', 'The Sunken Arcade', 'Lull Hall 9', 'Hum Street',
    'The Long Platform', "Saint Marrow's", 'Tumbleweed Cannery', 'The Weather Exchange', 'Rimrock',
    'Sky-Train Terminus', 'Honeycomb Towers', 'The Greenhouse Mile', "Steward's Rest", 'The Last Laundromat',
    'Rootline Station 4', 'Fallow Fields', 'Mossgate Market', 'The Rainbow Pier', 'Orchard Commons',
    'The Quiet Mall', 'Bellwether Heights', 'Sunday Park',
  ],
};
