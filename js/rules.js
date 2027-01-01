// Every number and rules switch in the game. Change the game here.
export const RULES = {
  lengths: { Short: 6, Medium: 8, Long: 10 }, // days in a game: chosen at the start
  days: 8,             // unless somebody chooses
  queue: 5,            // customers waiting in the street
  trays: 2,            // doughnuts in progress
  shelf: 4,            // supply shelf spaces
  morningDraws: 3,     // tokens drawn to get started each day
  endsOnEvent: 3,      // this event ends the day
  copiesPerEvent: 2,   // of each of the four events, out of the three there are: a different two each day
  copiesForTwo: 3,     // the same, when only two shops are playing
  pay: { 1: [3, 1], 2: [5, 3], 3: [7, 5] }, // ingredients: [coins, points]
  special: [1, 3],     // extra coins and points for a house special
  extraShelf: 2,       // spaces an Extra Shelf adds for the day
  biggestPoints: 10,   // largest points token
  coinsPerPoint: 3,    // at the very end
  price: { ingredient: 1, wild: 6, shelf: 4, tray: 2, comein: 3, equipment: 3, special: 8, point: 3 },
  startBag: ['jam', 'jam', 'custard', 'toffee', 'vanilla', 'vanilla', 'raspberry', 'chocolate', 'sprinkles', 'nuts', 'sugar', 'sugar', 'shelf', 'comein'],
};

export const STAFF = {
  taster:     { name: 'Keith the Taster',     hire: 4, wage: 1, joke: 'Hard to say. I’d better have another.', does: 'Once a day, draw three tokens and keep one.' },
  scraper:    { name: 'Winston the Scraper',  hire: 2, wage: 1, joke: 'Nobody saw that. We start again.', does: 'Once a day, move an ingredient from a doughnut to your shelf.' },
  tidier:     { name: 'Agnes the Tidier',     hire: 2, wage: 1, joke: 'If I can’t see it, it’s tidy.', does: 'Once a day, put two shelf tokens back in your bag.' },
  greeter:    { name: 'Gary the Greeter',     hire: 4, wage: 1, joke: 'Welcome! Please ignore the smoke.', does: 'Once a day, reserve a customer for your shop.' },
  worrier:    { name: 'Sandra the Worrier',   hire: 2, wage: 1, joke: 'I’ve got a feeling. It’s never a nice one.', does: 'Once a day, look at the next two customer cards.' },
  improviser: { name: 'Priya the Improviser', hire: 4, wage: 1, joke: 'We’re out of jam, but this is also red.', does: 'Once a day, swap an ingredient for another of its type.' },
};

export const EVENTS = {
  fire:      { name: 'Fryer Fire',       tool: 'ext',     jokes: ['It’s meant to be that colour.', 'Well, we won’t need the heating on.', 'We came for the fire. We stayed for jam.'] },
  power:     { name: 'Power Cut',        tool: 'candles', jokes: ['That wasn’t a doughnut. Sorry, Keith.', 'Everyone is now icing by feel.', 'Pedal faster, Gary. I can nearly see.'] },
  dough:     { name: 'Dough Overload',   tool: 'pin',     jokes: ['It’s found the stairs. It likes the stairs.', 'Has anyone seen Sandra?', 'Dave gets grumpy if he isn’t walked.'] },
  inspector: { name: 'Health Inspector', tool: 'cert',    jokes: ['Nobody ever looks at the ceiling.', 'There is no back room. Stop asking.', 'That’s not a mouse. That’s the manager.'] },
};

export const FILLINGS = ['jam', 'custard', 'toffee'];
export const GLAZES = ['vanilla', 'raspberry', 'chocolate'];
export const TOPPINGS = ['sprinkles', 'nuts', 'sugar'];
export const INGREDIENTS = [...FILLINGS, ...GLAZES, ...TOPPINGS];
export const WILDS = ['wildf', 'wildg', 'wildt'];
export const TOOLS = ['ext', 'candles', 'pin', 'cert'];

export const TOKENS = {
  jam: ['Jam', 'Filling'], custard: ['Custard', 'Filling'], toffee: ['Toffee', 'Filling'],
  vanilla: ['Vanilla glaze', 'Glaze'], raspberry: ['Raspberry glaze', 'Glaze'], chocolate: ['Chocolate glaze', 'Glaze'],
  sprinkles: ['Sprinkles', 'Topping. Needs a glaze.'], nuts: ['Nuts', 'Topping. Needs a glaze.'], sugar: ['Sugar', 'Topping. Never with a glaze.'],
  wildf: ['Wild filling', 'Counts as any filling'], wildg: ['Wild glaze', 'Counts as any glaze'], wildt: ['Wild topping', 'Counts as any topping'],
  shelf: ['Extra Shelf', '2 more shelf spaces today, then draw again'], tray: ['Extra Tray', 'Room for 1 more doughnut today, then draw again'],
  comein: ['Come On In', 'Reserve a customer, then draw again'],
  ext: ['Fire extinguisher', 'Saves you on a day with a fryer fire'], candles: ['Emergency candles', 'Save you on a day with a power cut'],
  pin: ['Extra-large rolling pin', 'Saves you on a day with a dough overload'], cert: ['Suspiciously clean certificate', 'Saves you on a day with a health inspector'],
};

/** The two-ingredient pairs a house special can name: any two that can be on the same doughnut. */
export const PAIRS = [
  ...FILLINGS.flatMap((f) => GLAZES.map((g) => [f, g])),
  ...FILLINGS.flatMap((f) => TOPPINGS.map((t) => [f, t])),
  ...GLAZES.flatMap((g) => ['sprinkles', 'nuts'].map((t) => [g, t])),
];
