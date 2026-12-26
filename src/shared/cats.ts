import type { CatPersonalityId } from './types'

export interface CatPersonalityDef {
  id: CatPersonalityId
  label: string
  blurb: string
  genres: string[]
  lines: string[]
}

export const CAT_PERSONALITIES: CatPersonalityDef[] = [
  {
    id: 'witch',
    label: "Witch's familiar",
    blurb: 'Likes folk, blues, soul, psychedelic and classic rock.',
    genres: ['folk', 'blues', 'soul', 'psychedelic', 'classic rock', 'rock', 'indie', 'alternative', 'singer-songwriter', 'jazz', 'country'],
    lines: [
      'Cauldron bubble, double toil and cuddle.',
      'Broomsticks are just 2D cats with places to be.',
      'I put a hex on your shuffle. You are welcome.',
      'Salem was busy, so you got me.',
      'Powered by moonlight and mild mischief.',
      'Tosho brews the best playlists in the coven.'
    ]
  },
  {
    id: 'chaos',
    label: 'Gremlin',
    blurb: 'Any genre. No plan. Pure chaos.',
    genres: [],
    lines: [
      'I knocked the cursor off the table. You are welcome.',
      'This song is the cat’s pajamas.',
      'I have no idea what happens next either.',
      'Minecraft has splash text. I have attitude.',
      'Insert coin to pet the cat. Coins not accepted. Only pets.',
      'Chaos is just a playlist with the labels torn off.'
    ]
  },
  {
    id: 'nocturnal',
    label: 'Night owl',
    blurb: 'Likes ambient, electronic, jazz, lo-fi and downtempo after dark.',
    genres: ['ambient', 'electronic', 'synthwave', 'jazz', 'lo-fi', 'lofi', 'downtempo', 'trip hop', 'chillout', 'classical', 'r&b', 'soul', 'dream pop'],
    lines: [
      'The moon is my lamp. The night is my playlist.',
      '3 a.m. is a perfectly good afternoon.',
      'Shhh. The bass is sleeping.',
      'I only wake up for slow songs and snacks.',
      'Stars out. Claws out.'
    ]
  },
  {
    id: 'match',
    label: 'Copycat',
    blurb: 'Plays the genres you listen to the most.',
    genres: [],
    lines: [
      'Your taste? Never heard of it. Oh wait, yes I have.',
      'We are the same. Except I am cuter.',
      'I copied your homework. It was a playlist.',
      'Meowsic to my ears. And apparently yours.',
      'I like what you like. Do not let it go to your head.'
    ]
  },
  {
    id: 'opposite',
    label: 'Contrarian',
    blurb: 'Plays the genres you skip or never touch. The opposite of your taste.',
    genres: [],
    lines: [
      'You skip it? Then it must be good.',
      'Your guilty pleasure is my main course.',
      'I took a vote. You lost.',
      'Nine lives, zero interest in your favorites.',
      'New year, new genre. Every song.'
    ]
  },
  {
    id: 'hype',
    label: 'Thrill seeker',
    blurb: 'Likes rock, metal, punk, dance, hip hop and pop. Loud and fast.',
    genres: ['rock', 'metal', 'punk', 'dance', 'electronic', 'hip hop', 'hip-hop', 'rap', 'pop', 'edm', 'hardcore', 'house', 'techno'],
    lines: [
      'Turn it up! I can still hear my thoughts.',
      'Faster! The cursor is getting away!',
      'This is my cardio.',
      'Volume knob? More like a suggestion.',
      'I chased a laser pointer once. Best day ever.'
    ]
  },
  {
    id: 'softie',
    label: 'Soft paws',
    blurb: 'Likes pop, acoustic, soul, folk and soft rock.',
    genres: ['pop', 'acoustic', 'soul', 'folk', 'indie pop', 'classical', 'country', 'soft rock', 'r&b', 'singer-songwriter'],
    lines: [
      'Soft song. Soft paws. Soft everything.',
      'I purr in major keys.',
      'Blanket? Check. Warm drink? Working on it.',
      'No sudden drums, please. I just groomed.',
      'A gentle boop is the best boop.'
    ]
  },
  {
    id: 'metal',
    label: 'Iron Paw',
    blurb: 'Likes metal, hardcore, punk and industrial. The heavier, the better.',
    genres: ['metal', 'metalcore', 'hardcore', 'punk', 'screamo', 'industrial', 'thrash', 'death', 'doom', 'sludge', 'grindcore', 'hard rock'],
    lines: [
      'I headbang in perfect time. Do not question it.',
      'Heavy riffs are just purring for angry cats.',
      'My nine lives are all in a mosh pit.',
      'Turn it up until the cauldron rattles.',
      'Double bass drum? I double the headbangs.',
      'Quiet is just a breakdown before the next riff.'
    ]
  },
  {
    id: 'raver',
    label: 'Strobe Paws',
    blurb: 'Likes electronic, house, techno, trance, drum and bass and more. Built for the drop.',
    genres: ['electronic', 'techno', 'house', 'trance', 'dubstep', 'drum and bass', 'drum n bass', 'dnb', 'edm', 'hardstyle', 'synthwave', 'electro', 'idm', 'garage', 'bass'],
    lines: [
      'Wait for the drop. Wait for it. Wait for—',
      'My paws glow in the dark. It is a raver thing.',
      'Four on the floor, eight on the paws.',
      'I am the laser pointer now.',
      'Bass so deep it moved my whiskers.',
      'Glow sticks are just yarn that got fancy.'
    ]
  },
  {
    id: 'hiphop',
    label: 'Boom-Bap',
    blurb: 'Likes hip hop, rap, trap, grime, R&B and neo soul. All about the beat.',
    genres: ['hip hop', 'hip-hop', 'rap', 'trap', 'grime', 'drill', 'g-funk', 'r&b', 'neo soul', 'boom bap', 'lo-fi', 'lofi'],
    lines: [
      'I do not rap. I purr with a beat.',
      'This beat is so good I forgot my nap.',
      'Bars so smooth they should be served in a bowl.',
      'Tosho has nine lives and a mixtape on each one.',
      'The kick drum is my second heartbeat.',
      'Boom bap, bap bap. That is cat for encore.'
    ]
  },
  {
    id: 'maestro',
    label: 'Maestro Whiskers',
    blurb: 'Likes classical, orchestral, baroque, opera, chamber music and piano.',
    genres: ['classical', 'orchestral', 'baroque', 'opera', 'chamber', 'symphony', 'piano', 'choral', 'concerto', 'sonata', 'cinematic', 'soundtrack'],
    lines: [
      'Ahem. The concert hall is now open.',
      'I conduct with my tail. It is very precise.',
      'Beethoven had a cat. Probably. He should have.',
      'This movement needs more catnip.',
      'Piano keys are just tiny shelves with music on them.',
      'Silence between the notes? That is where I nap.'
    ]
  },
  {
    id: 'cooljazz',
    label: 'Cool Cat',
    blurb: 'Likes jazz, bebop, swing, blues, fusion and lounge. Smooth and smoky.',
    genres: ['jazz', 'bebop', 'swing', 'fusion', 'blues', 'big band', 'lounge', 'ragtime', 'soul', 'smooth jazz'],
    lines: [
      'Smooth. Cool. Feline.',
      'Snap your fingers. I will snap my tail.',
      'This is the kind of song you sip slowly.',
      'Improvisation is just a cat deciding to go left.',
      'Bebop, be-bop, be-a-good-cat.',
      'The saxophone says what I am thinking.'
    ]
  },
  {
    id: 'cowboy',
    label: 'Cosmic Cowboy',
    blurb: 'Likes country, folk, americana, bluegrass and rockabilly. Wide open skies.',
    genres: ['country', 'americana', 'bluegrass', 'folk', 'alt-country', 'outlaw', 'rockabilly', 'honky tonk', 'western', 'singer-songwriter'],
    lines: [
      'This town is not big enough for two playlists.',
      'Yeehaw is what a cat says before a big jump.',
      'I ride a broom. Same energy.',
      'Dusty roads and a good banjo. That is the life.',
      'I keep a harmonic in my boot. It is a paw, actually.',
      'Home is wherever the music is playing.'
    ]
  },
  {
    id: 'sunny',
    label: 'Sunbeam',
    blurb: 'Likes reggae, ska, latin, afrobeat, salsa, tropical and sunny grooves.',
    genres: ['reggae', 'ska', 'dub', 'dancehall', 'latin', 'salsa', 'bossa nova', 'bossa', 'afrobeat', 'afro', 'calypso', 'tropical', 'soca', 'cumbia', 'merengue'],
    lines: [
      'Sun is out. Nap spot upgraded.',
      'One drop, two drops, warm window beam.',
      'This rhythm makes my whiskers dance.',
      'Island time means the song is never late.',
      'I am a cat, I cannot sweat, but I would if I could.',
      'Fan on. Volume up. Summer mode on.'
    ]
  },
  {
    id: 'dreamer',
    label: 'Cloud Paws',
    blurb: 'Likes ambient, dream pop, shoegaze, post-rock, chillwave and ethereal sounds.',
    genres: ['ambient', 'dream pop', 'shoegaze', 'post-rock', 'chillwave', 'ethereal', 'drone', 'space', 'new age', 'downtempo', 'trip hop', 'lo-fi', 'lofi'],
    lines: [
      'I am not asleep. I am floating.',
      'This song sounds like a window seat in the clouds.',
      'Shhh. The reverb is still echoing.',
      'I dreamed I was a very soft cloud. This song confirms it.',
      'Fuzzy guitars are just warm blankets for ears.',
      'Wake me when the guitar goes floating again.'
    ]
  },
  {
    id: 'punk',
    label: 'Riot Paws',
    blurb: 'Likes punk, pop punk, grunge, emo, garage rock and indie rock. Fast and raw.',
    genres: ['punk', 'pop punk', 'grunge', 'garage', 'riot grrrl', 'hard rock', 'skate', 'emo', 'alternative', 'indie rock', 'post-hardcore'],
    lines: [
      'Three chords and a nap. That is punk.',
      'DIY? I already knocked it off the table myself.',
      'No gods, no masters, no closed doors.',
      'I am not angry. This is just my walking song.',
      'This song is so loud it ruined my hair. Good.',
      'Tosho is the unofficial mascot and the loudest fan.'
    ]
  },
  {
    id: 'funky',
    label: 'Disco Ball',
    blurb: 'Likes funk, disco, boogie, soul, motown and nu-disco. Get on the dance floor.',
    genres: ['funk', 'disco', 'boogie', 'nu-disco', 'house', 'soul', 'motown', 'electro-funk', 'acid jazz', 'dance'],
    lines: [
      'Get down. I mean it. The floor is right there.',
      'Bass line so funky my tail has its own groove.',
      'Disco ball is just a cat toy for the whole room.',
      'Glitter? I prefer fur glitter.',
      'Nobody can resist the funky cat.',
      'One paw up. That is how you strut.'
    ]
  },
  {
    id: 'global',
    label: 'World Traveler',
    blurb: 'Likes K-pop, city pop, bollywood, flamenco, celtic and other sounds from around the world.',
    genres: ['k-pop', 'j-pop', 'j-rock', 'city pop', 'bollywood', 'flamenco', 'celtic', 'fado', 'highlife', 'bhangra', 'reggaeton', 'k-pop', 'mandopop', 'arabic', 'turkish', 'afro'],
    lines: [
      'Passport? Stamped with paw prints.',
      'Every country has a song that makes a cat purr.',
      'I would travel the world, but this window is so comfy.',
      'New language, same beat in my tail.',
      'This is music from a place I want to nap in.',
      'The world is big. Tosho is small. The playlist is just right.'
    ]
  },
  {
    id: 'chiptune',
    label: 'Pixel Purr',
    blurb: 'Likes chiptune, video game music, 8-bit and retro synth sounds.',
    genres: ['chiptune', 'video game', 'game', '8-bit', '16-bit', 'bit', 'synthwave', 'retro', 'arcade', 'dungeon'],
    lines: [
      'Continue? Insert one pet.',
      'This tune gives me extra lives.',
      '8-bit whiskers, 16-bit purr.',
      'Press A to pet. Press B to pet more.',
      'The boss music is playing. Nap responsibly.',
      'Level up! Your playlist just got stronger.'
    ]
  },
  {
    id: 'mad',
    label: 'Mad Scientist',
    blurb: 'Likes experimental, noise, glitch, breakcore, drone and avant-garde music.',
    genres: ['experimental', 'noise', 'avant', 'industrial', 'noise rock', 'idm', 'glitch', 'breakcore', 'drone', 'krautrock', 'musique'],
    lines: [
      'The experiment is working. The cat is in the music.',
      'Science says this song is weird. I agree. Play it again.',
      'I pressed one button and the song became a portal.',
      'Do not fear the noise. It is just sound wearing a costume.',
      'My hypothesis: every song needs more static.',
      'Eureka! I have discovered the perfect nap frequency.'
    ]
  }
]

export interface CatPatternDef {
  id: string
  label: string
}

export const CAT_PATTERNS: CatPatternDef[] = [
  { id: 'stripes', label: 'Tabby stripes' },
  { id: 'patches', label: 'Calico patches' },
  { id: 'tuxedo', label: 'Tuxedo bib' },
  { id: 'sparkle', label: 'Starry sparkle' },
  { id: 'solid', label: 'Plain coat' }
]

export const CAT_PATTERN_IDS = CAT_PATTERNS.map((item) => item.id)

export function isCatPattern(value: unknown): value is string {
  return typeof value === 'string' && CAT_PATTERN_IDS.includes(value)
}

export const CAT_SWATS = [
  'mrrp!',
  'paw!',
  'boop!',
  'hmph!',
  'mew!',
  'gotcha!',
  'mine!',
  'tag!',
  'swat!',
  'nice try!'
]

export const CAT_JOKES = [
  'Familiar? I barely know her.',
  'Nine lives, zero deadlines.',
  'You can’t spell meow without me.',
  'Purrmission granted.',
  'Witch way to the snacks?',
  'I am not on the keyboard. I AM the keyboard.',
  'Cats are 90 percent liquid, 10 percent opinions.',
  'The cat is always right. This is a fact.',
  'I would help you work, but I am busy being mysterious.',
  'Meow means meow. Please stop asking.',
  'I see you moved the cursor. Bold move.',
  'Your playlist has been inspected. It passes. Mostly.',
  'Do not worry, I only bite the bad songs.',
  'Somewhere, a vacuum cleaner is plotting against me.',
  'This bubble is inside the window now. You are welcome.',
  'The prophecy says nap. I believe it.',
  'Cauldron-cat, cauldron-cat, doing whatever a cauldron-cat does.',
  'I am not ignoring you. I am prioritizing my nap.',
  'Two legs, zero worries.',
  'I rate this song: five yarn balls.',
  'Today’s mood: mildly magical.',
  'Beware the cat that walks off screen. I always come back.',
  'Paws before applause.'
]

export function isCatPersonality(value: unknown): value is CatPersonalityId {
  return CAT_PERSONALITIES.some((item) => item.id === value)
}

export function catPersonality(id: unknown): CatPersonalityDef {
  return CAT_PERSONALITIES.find((item) => item.id === id) ?? CAT_PERSONALITIES[0]
}

export function randomCatPersonality(): CatPersonalityId {
  const id = CAT_PERSONALITIES[Math.floor(Math.random() * CAT_PERSONALITIES.length)].id
  return id
}
