/**
 * Product-wide constants.
 *
 * These lists are the single source of truth shared by the UI, the Zod
 * validation schemas and the SQL check constraints. If you change a value here
 * you must ship a matching migration: the database rejects anything else.
 */

export const APP_NAME = "Tribly";
export const APP_TAGLINE = "Find your people through what you love.";
export const APP_DESCRIPTION =
  "Tribly is a place to discover people and communities who share your interests — photography, books, music, cooking, hiking, gaming, travel and more — and turn common passions into real connections.";
export const APP_PROMISE =
  "Discover people who share your interests, join communities, and turn common passions into meaningful connections and experiences.";

export const PROFILE_VISIBILITY_OPTIONS = [
  {
    value: "public",
    label: "Listed in discovery",
    hint: "Members can find you in Discover and open your profile.",
  },
  {
    value: "unlisted",
    label: "Unlisted",
    hint: "You are hidden from Discover, but members who have your link can open your profile.",
  },
  {
    value: "private",
    label: "Private",
    hint: "Only you can see your profile. You can still use communities and sessions.",
  },
] as const;

export type ProfileVisibility =
  (typeof PROFILE_VISIBILITY_OPTIONS)[number]["value"];

export const PROFILE_VISIBILITY_VALUES = PROFILE_VISIBILITY_OPTIONS.map(
  (option) => option.value,
) as [ProfileVisibility, ...ProfileVisibility[]];

/**
 * The gender choices on the account editor.
 *
 * Mirrors `profiles_gender_valid` in supabase/migrations/0014_profile_identity.sql.
 * "Prefer not to say" is a real stored answer rather than an empty value, so a
 * member who chooses it is never asked again — and an empty value means the
 * question has not been answered yet.
 */
export const ACCOUNT_GENDERS = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
  { value: "prefer_not_to_say", label: "Prefer not to say" },
] as const;

export type AccountGender = (typeof ACCOUNT_GENDERS)[number]["value"];

export const ACCOUNT_GENDER_VALUES = ACCOUNT_GENDERS.map(
  (gender) => gender.value,
) as [AccountGender, ...AccountGender[]];

/**
 * The interest catalogue — the vocabulary the whole product is built around.
 *
 * Tribly is interest-first: this list is what onboarding, the account editor and
 * discovery are made of, and it is deliberately *general* rather than a list of
 * job titles or technologies. The technology group that used to sit near the end
 * was removed in supabase/migrations/0031_remove_tech_catalogue.sql, together
 * with the skill catalogue and every topic field that read it.
 *
 * `group` is what lets the pickers draw the catalogue in labelled blocks, so a
 * member scrolling for "Photography" is not made to read unrelated chips first.
 * The group is presentation only — the value is what is stored and what
 * discovery matches on.
 *
 * A value is a stable slug, never a display label: the label can be reworded
 * without rewriting a single stored row. Mirrors `profiles_interests_valid` in
 * supabase/migrations/0031_remove_tech_catalogue.sql — that constraint is the
 * union of this list and the non-technology legacy values the database accepted
 * before, because members have already selected those and the database would
 * reject a row it can no longer recognise. Change this list and you must widen
 * that constraint: the completeness test in tests/unit/discovery-rules.test.ts
 * reads the migration and fails if the two drift apart.
 */
export const INTEREST_GROUPS = [
  { value: "arts", label: "Arts & Creativity", emoji: "🎨" },
  { value: "crafts", label: "Crafts & Making", emoji: "🧶" },
  { value: "culture", label: "Books, Writing & Culture", emoji: "📚" },
  { value: "performing_arts", label: "Music & Performing Arts", emoji: "🎵" },
  { value: "sports", label: "Sports & Physical Activities", emoji: "🏃" },
  { value: "outdoors", label: "Outdoors & Adventure", emoji: "🏕️" },
  { value: "food", label: "Food & Cooking", emoji: "🍳" },
  { value: "wellness", label: "Lifestyle & Wellness", emoji: "🧘" },
  { value: "games", label: "Games & Entertainment", emoji: "🎮" },
  { value: "nature", label: "Animals & Nature", emoji: "🐕" },
  { value: "science", label: "Science & Space", emoji: "🔬" },
  { value: "learning", label: "Learning & Intellectual Interests", emoji: "🎓" },
  { value: "business", label: "Business & Entrepreneurship", emoji: "💼" },
  { value: "media", label: "Media & Content Creation", emoji: "🎬" },
  { value: "community", label: "Community & Social Impact", emoji: "🤝" },
  { value: "collecting", label: "Collecting & Hobbies", emoji: "🏺" },
] as const;

export type InterestGroup = (typeof INTEREST_GROUPS)[number]["value"];

export const INTEREST_GROUP_VALUES = INTEREST_GROUPS.map((group) => group.value) as [
  InterestGroup,
  ...InterestGroup[],
];

export const INTEREST_OPTIONS = [
  // Arts & Creativity
  { value: "art", label: "Art", emoji: "🎨", group: "arts" },
  { value: "painting", label: "Painting", emoji: "🎨", group: "arts" },
  { value: "sketching", label: "Sketching", emoji: "✏️", group: "arts" },
  { value: "drawing", label: "Drawing", emoji: "🖍️", group: "arts" },
  { value: "graphic_design", label: "Graphic Design", emoji: "🎨", group: "arts" },
  { value: "creativity", label: "Creativity", emoji: "🎨", group: "arts" },
  { value: "calligraphy", label: "Calligraphy", emoji: "✒️", group: "arts" },
  { value: "origami", label: "Origami", emoji: "🎎", group: "arts" },
  { value: "photography", label: "Photography", emoji: "📸", group: "arts" },
  // Crafts & Making
  { value: "crafts", label: "Crafts", emoji: "🧶", group: "crafts" },
  { value: "knitting", label: "Knitting", emoji: "🧶", group: "crafts" },
  { value: "woodworking", label: "Woodworking", emoji: "🪵", group: "crafts" },
  { value: "pottery", label: "Pottery", emoji: "🏺", group: "crafts" },
  { value: "diy_projects", label: "DIY Projects", emoji: "🛠️", group: "crafts" },
  { value: "3d_printing", label: "3D Printing", emoji: "🖨️", group: "crafts" },
  // Books, Writing & Culture
  { value: "reading", label: "Reading", emoji: "📚", group: "culture" },
  { value: "writing", label: "Writing", emoji: "✍️", group: "culture" },
  { value: "culture", label: "Culture", emoji: "🌍", group: "culture" },
  { value: "comic_books", label: "Comic Books", emoji: "📚", group: "culture" },
  { value: "anime_manga", label: "Anime & Manga", emoji: "🇯🇵", group: "culture" },
  { value: "philosophy", label: "Philosophy", emoji: "📜", group: "culture" },
  { value: "history", label: "History", emoji: "🏛️", group: "culture" },
  // Music & Performing Arts
  { value: "music", label: "Music", emoji: "🎵", group: "performing_arts" },
  { value: "singing", label: "Singing", emoji: "🎤", group: "performing_arts" },
  { value: "dancing", label: "Dancing", emoji: "💃", group: "performing_arts" },
  { value: "stand_up_comedy", label: "Stand-up Comedy", emoji: "🎭", group: "performing_arts" },
  { value: "magic_tricks", label: "Magic Tricks", emoji: "🎩", group: "performing_arts" },
  { value: "juggling", label: "Juggling", emoji: "🤹‍♀️", group: "performing_arts" },
  { value: "cosplay", label: "Cosplay", emoji: "🦸‍♀️", group: "performing_arts" },
  // Sports & Physical Activities
  { value: "swimming", label: "Swimming", emoji: "🏊‍♂️", group: "sports" },
  { value: "running", label: "Running", emoji: "🏃‍♂️", group: "sports" },
  { value: "gym", label: "Gym", emoji: "🏋️‍♂️", group: "sports" },
  { value: "archery", label: "Archery", emoji: "🎯", group: "sports" },
  { value: "golf", label: "Golf", emoji: "⛳", group: "sports" },
  { value: "tennis", label: "Tennis", emoji: "🎾", group: "sports" },
  { value: "basketball", label: "Basketball", emoji: "🏀", group: "sports" },
  { value: "soccer", label: "Soccer", emoji: "⚽", group: "sports" },
  { value: "volleyball", label: "Volleyball", emoji: "🏐", group: "sports" },
  { value: "table_tennis", label: "Table Tennis", emoji: "🏓", group: "sports" },
  { value: "martial_arts", label: "Martial Arts", emoji: "🥋", group: "sports" },
  { value: "parkour", label: "Parkour", emoji: "🏃‍♂️", group: "sports" },
  // Outdoors & Adventure
  { value: "hiking", label: "Hiking", emoji: "🥾", group: "outdoors" },
  { value: "rock_climbing", label: "Rock Climbing", emoji: "🧗‍♂️", group: "outdoors" },
  { value: "skiing", label: "Skiing", emoji: "⛷️", group: "outdoors" },
  { value: "snowboarding", label: "Snowboarding", emoji: "🏂", group: "outdoors" },
  { value: "fishing", label: "Fishing", emoji: "🎣", group: "outdoors" },
  { value: "camping", label: "Camping", emoji: "🏕️", group: "outdoors" },
  { value: "horseback_riding", label: "Horseback Riding", emoji: "🏇", group: "outdoors" },
  { value: "scuba_diving", label: "Scuba Diving", emoji: "🤿", group: "outdoors" },
  { value: "surfing", label: "Surfing", emoji: "🏄‍♂️", group: "outdoors" },
  { value: "skydiving", label: "Skydiving", emoji: "🪂", group: "outdoors" },
  { value: "paragliding", label: "Paragliding", emoji: "🪁", group: "outdoors" },
  { value: "sailing", label: "Sailing", emoji: "⛵", group: "outdoors" },
  { value: "horse_racing", label: "Horse Racing", emoji: "🏇", group: "outdoors" },
  { value: "urban_exploration", label: "Urban Exploration", emoji: "🏙️", group: "outdoors" },
  // Food & Cooking
  { value: "cooking", label: "Cooking", emoji: "🍳", group: "food" },
  { value: "baking", label: "Baking", emoji: "🧁", group: "food" },
  { value: "veganism", label: "Veganism", emoji: "🥗", group: "food" },
  { value: "coffee_roasting", label: "Coffee Roasting", emoji: "☕", group: "food" },
  // Lifestyle & Wellness
  { value: "yoga", label: "Yoga", emoji: "🧘‍♀️", group: "wellness" },
  { value: "meditation", label: "Meditation", emoji: "🧘‍♂️", group: "wellness" },
  { value: "mindfulness", label: "Mindfulness", emoji: "🧘‍♀️", group: "wellness" },
  { value: "personal_development", label: "Personal Development", emoji: "🎯", group: "wellness" },
  { value: "ambition", label: "Ambition", emoji: "🌟", group: "wellness" },
  { value: "tattoos", label: "Tattoos", emoji: "💉", group: "wellness" },
  { value: "piercings", label: "Piercings", emoji: "💍", group: "wellness" },
  { value: "travel", label: "Traveling", emoji: "✈️", group: "wellness" },
  // Games & Entertainment
  { value: "chess", label: "Chess", emoji: "♟️", group: "games" },
  { value: "gaming", label: "Gaming", emoji: "🎮", group: "games" },
  { value: "board_games", label: "Board Games", emoji: "🎲", group: "games" },
  // Animals & Nature
  { value: "pets", label: "Pets", emoji: "🐕", group: "nature" },
  { value: "bird_watching", label: "Bird Watching", emoji: "🦜", group: "nature" },
  { value: "aquarium_keeping", label: "Aquarium Keeping", emoji: "🐠", group: "nature" },
  { value: "beekeeping", label: "Beekeeping", emoji: "🐝", group: "nature" },
  { value: "gardening", label: "Gardening", emoji: "🌱", group: "nature" },
  { value: "environmentalism", label: "Environmentalism", emoji: "🌍", group: "nature" },
  // Science & Space
  { value: "science", label: "Science", emoji: "🔬", group: "science" },
  { value: "astronomy", label: "Astronomy", emoji: "🌌", group: "science" },
  { value: "astrology", label: "Astrology", emoji: "♈", group: "science" },
  { value: "space_exploration", label: "Space Exploration", emoji: "🚀", group: "science" },
  { value: "psychology", label: "Psychology", emoji: "🧠", group: "science" },
  { value: "cognitive_science", label: "Cognitive Science", emoji: "🧠", group: "science" },
  { value: "mathematics", label: "Mathematics", emoji: "➗", group: "science" },
  { value: "cryptography", label: "Cryptography", emoji: "🔐", group: "science" },
  { value: "stargazing", label: "Stargazing", emoji: "🌠", group: "science" },
  // Learning & Intellectual Interests
  { value: "learning", label: "Learning", emoji: "🎓", group: "learning" },
  { value: "language_learning", label: "Language Learning", emoji: "🗣️", group: "learning" },
  { value: "sign_language", label: "Sign Language", emoji: "🤟", group: "learning" },
  { value: "critical_thinking", label: "Critical Thinking", emoji: "🧐", group: "learning" },
  { value: "problem_solving", label: "Problem Solving", emoji: "🧩", group: "learning" },
  { value: "debating", label: "Debating", emoji: "🗣️", group: "learning" },
  { value: "conversation", label: "Conversation", emoji: "💬", group: "learning" },
  // Business & Entrepreneurship
  { value: "startups", label: "Startups", emoji: "🚀", group: "business" },
  { value: "entrepreneurship", label: "Entrepreneurship", emoji: "💼", group: "business" },
  { value: "digital_marketing", label: "Digital Marketing", emoji: "📈", group: "business" },
  { value: "ecommerce", label: "E-commerce", emoji: "🛒", group: "business" },
  // Media & Content Creation
  { value: "youtube", label: "YouTube", emoji: "📺", group: "media" },
  { value: "content_creation", label: "Content Creation", emoji: "🎬", group: "media" },
  { value: "social_media", label: "Social Media", emoji: "📱", group: "media" },
  { value: "podcasting", label: "Podcasting", emoji: "🎙️", group: "media" },
  { value: "blogging", label: "Blogging", emoji: "💻", group: "media" },
  { value: "vlogging", label: "Vlogging", emoji: "📹", group: "media" },
  // Community & Social Impact
  { value: "volunteering", label: "Volunteering", emoji: "🤝", group: "community" },
  { value: "community_building", label: "Community Building", emoji: "🏘️", group: "community" },
  // Collecting & Hobbies
  { value: "collecting_stamps", label: "Collecting Stamps", emoji: "📮", group: "collecting" },
  { value: "collecting_coins", label: "Collecting Coins", emoji: "🪙", group: "collecting" },
  { value: "antique_collecting", label: "Antique Collecting", emoji: "🏺", group: "collecting" },
] as const;

export type InterestValue = (typeof INTEREST_OPTIONS)[number]["value"];

export const INTEREST_VALUES = INTEREST_OPTIONS.map((option) => option.value) as [
  InterestValue,
  ...InterestValue[],
];

/** The catalogue grouped, in declaration order, for the labelled pickers. */
export function interestOptionsByGroup(): Array<{
  value: InterestGroup;
  label: string;
  emoji: string;
  options: Array<(typeof INTEREST_OPTIONS)[number]>;
}> {
  return INTEREST_GROUPS.map((group) => ({
    value: group.value,
    label: group.label,
    emoji: group.emoji,
    options: INTEREST_OPTIONS.filter((option) => option.group === group.value),
  })).filter((group) => group.options.length > 0);
}

/**
 * Readable labels for interest values that are no longer selectable.
 *
 * The transformation replaced the catalogue, but members who joined earlier
 * still carry the old slugs on their profile. Those values stay valid in the
 * database (see `profiles_interests_valid`) and are never rewritten, so they
 * have to keep rendering as words rather than as `learning_new_skills`. The map
 * is display-only: nothing here can be selected or written again, and a value
 * missing from both lists still falls back to a humanised slug.
 */
export const LEGACY_INTEREST_LABELS: Record<string, string> = {
  // The general catalogue that briefly preceded this one (0015).
  drawing_illustration: "Drawing & illustration",
  crafts_diy: "Crafts & DIY",
  fiction: "Fiction",
  poetry: "Poetry",
  book_clubs: "Book clubs",
  comics_manga: "Comics & manga",
  music_listening: "Music",
  playing_instruments: "Playing an instrument",
  concerts: "Live concerts",
  music_production: "Music production",
  movies: "Movies",
  tv_series: "TV series",
  anime: "Anime",
  documentaries: "Documentaries",
  theatre: "Theatre",
  video_games: "Video games",
  tabletop_rpg: "Tabletop RPGs",
  esports: "Esports",
  football: "Football",
  cycling: "Cycling",
  gym_training: "Gym training",
  healthy_eating: "Healthy eating",
  backpacking: "Backpacking",
  road_trips: "Road trips",
  languages: "Languages",
  local_exploring: "Exploring my area",
  coffee: "Coffee",
  restaurants_food: "Food & restaurants",
  vegetarian_vegan: "Vegetarian & vegan",
  photo_editing: "Photo editing",
  film_photography: "Film photography",
  learning_new_skills: "Learning new skills",
  study_groups: "Study groups",
  public_speaking: "Public speaking",
  mentoring: "Mentoring",
  space: "Space",
  physics: "Physics",
  biology: "Biology",
  environment_science: "Environmental science",
  nature: "Nature",
  animals_pets: "Animals & pets",
  sustainability: "Sustainability",
  side_projects: "Side projects",
  marketing: "Marketing",
  investing: "Investing",
  community_service: "Community service",
  animal_welfare: "Animal welfare",
  environmental_causes: "Environmental causes",
  fashion: "Fashion",
  home_decor: "Home decor",
  collecting: "Collecting",
  self_improvement: "Self-improvement",
  cars: "Cars",
};

/**
 * What a member is open to doing with others.
 *
 * General "things to do together": learning, books, games, sport,
 * recommendations and shared activities. The developer-only modes (pair
 * programming, code review, open source contribution, portfolio feedback) were
 * removed in supabase/migrations/0031_remove_tech_catalogue.sql. Nothing here is
 * required to belong, and the profile editor marks the whole section optional.
 *
 * Mirrors `profiles_collaboration_goals_valid` in
 * supabase/migrations/0031_remove_tech_catalogue.sql — change one and you must
 * ship the other.
 */
export const COLLABORATION_GOALS = [
  { value: "learn_together", label: "Learn something together" },
  { value: "explore_hobby", label: "Explore a shared hobby" },
  { value: "book_club", label: "Discuss books and ideas" },
  { value: "play_games", label: "Play games together" },
  { value: "practice_sport", label: "Practise a sport together" },
  { value: "exchange_recommendations", label: "Exchange recommendations" },
  { value: "attend_activities", label: "Attend activities together" },
  { value: "create_together", label: "Create something together" },
  { value: "volunteer_together", label: "Volunteer together" },
  { value: "share_experiences", label: "Share experiences" },
  { value: "meet_people", label: "Meet people with similar interests" },
  { value: "networking", label: "Networking" },
  { value: "build_together", label: "Build something together" },
  { value: "study_group", label: "Study groups" },
  { value: "mentoring", label: "Mentoring" },
] as const;

/**
 * A community is where an interest is explored together.
 *
 * The list covers hobbies, causes and culture. The technology categories the
 * product started with are no longer offered — 0031 removed them from the
 * product — but a community created before that migration keeps its stored
 * category, so {@link LEGACY_TRIBE_CATEGORY_LABELS} is what the interface draws
 * for one. Nothing here is a route or a filter key beyond `category=`.
 */
export const TRIBE_CATEGORIES = [
  { value: "art", label: "Art & creativity" },
  { value: "books", label: "Books & reading" },
  { value: "music", label: "Music" },
  { value: "movies", label: "Movies & TV" },
  { value: "gaming", label: "Gaming" },
  { value: "sports", label: "Sports" },
  { value: "fitness", label: "Fitness & wellness" },
  { value: "travel", label: "Travel" },
  { value: "food", label: "Food & cooking" },
  { value: "photography", label: "Photography" },
  { value: "education", label: "Education & learning" },
  { value: "science", label: "Science" },
  { value: "nature", label: "Nature & outdoors" },
  { value: "entrepreneurship", label: "Entrepreneurship" },
  { value: "volunteering", label: "Volunteering & causes" },
  { value: "lifestyle", label: "Lifestyle & hobbies" },
  { value: "crafts", label: "Crafts & making" },
  { value: "outdoors", label: "Outdoors & adventure" },
  { value: "media", label: "Media & content" },
  { value: "collecting", label: "Collecting & hobbies" },
] as const;

export type TribeCategory = (typeof TRIBE_CATEGORIES)[number]["value"];

export const TRIBE_CATEGORY_VALUES = TRIBE_CATEGORIES.map((category) => category.value) as [
  TribeCategory,
  ...TribeCategory[],
];

/**
 * Categories a community may still carry from before 0031.
 *
 * A stored category is somebody else's community, so it is never rewritten; the
 * interface keeps drawing it as a word. Display-only: none of these can be
 * selected for a new community or a new filter.
 */
export const LEGACY_TRIBE_CATEGORY_LABELS: Record<string, string> = {
  frontend: "Frontend",
  backend: "Backend",
  full_stack: "Full-stack",
  ai_ml: "AI & ML",
  design: "Design",
  devops: "DevOps & platform",
  mobile: "Mobile",
  data: "Data",
  open_source: "Open source",
  freelancing: "Freelancing",
  indie_hacking: "Indie hacking",
  career: "Career & growth",
  technology: "Technology",
};

export const TRIBE_VISIBILITY_OPTIONS = [
  {
    value: "public",
    label: "Public tribe",
    hint: "Anyone can see the community and join instantly.",
  },
  {
    value: "private",
    label: "Private tribe",
    hint: "Anyone can see the community exists and ask to join. A moderator decides.",
  },
  {
    value: "invite_only",
    label: "Invite only",
    hint: "Only members see the community. Nobody can ask to join: a moderator invites them.",
  },
  {
    value: "password",
    label: "Password protected",
    hint: "Anyone can find the community, but joining needs the password. Only members see its posts, events and gallery.",
  },
] as const;

export type TribeVisibility = (typeof TRIBE_VISIBILITY_OPTIONS)[number]["value"];

export const TRIBE_VISIBILITY_VALUES = TRIBE_VISIBILITY_OPTIONS.map(
  (option) => option.value,
) as [TribeVisibility, ...TribeVisibility[]];

export const SESSION_FORMATS = [
  { value: "online", label: "Online" },
  { value: "in_person", label: "In person" },
] as const;

/**
 * The three presentations of the one events query.
 *
 * A view is not a filter: Cards, Calendar and Schedule answer the same question
 * with the same rows, and switching keeps the search, the activity, the area and
 * the date window. The value travels in `?view=` so a shared link opens the
 * presentation the sender was looking at.
 */
export const SESSION_VIEWS = [
  { value: "cards", label: "Cards" },
  { value: "calendar", label: "Calendar" },
  { value: "schedule", label: "Schedule" },
] as const;

export type SessionView = (typeof SESSION_VIEWS)[number]["value"];

export const SESSION_VIEW_VALUES = SESSION_VIEWS.map((view) => view.value) as [
  SessionView,
  ...SessionView[],
];

/**
 * What kind of meetup a session is.
 *
 * This is the IRL discovery axis, so it is deliberately about *doing something
 * together* rather than about a skill: a study session and a board-game night
 * are different plans even when both are in the same city. `coworking` is
 * the default because the feature started as collaborative working sessions and
 * every row that predates 0023 really is one.
 *
 * Mirrors `cowork_sessions_activity_category_valid` in
 * supabase/migrations/0023_irl_meetup_categories.sql, widened by
 * 0030_irl_activity_categories.sql - change one and you must ship the other,
 * or the database rejects the value.
 *
 * The six values at the end (padel, movie night, reading, dance, music and
 * trivia) are the IRL grid's own plans. They are real meetup categories too,
 * so an activity card and a scheduled event use one vocabulary.
 */
export const SESSION_CATEGORIES = [
  { value: "coworking", label: "Coworking" },
  { value: "coffee", label: "Coffee & conversation" },
  { value: "study", label: "Study session" },
  { value: "outdoors", label: "Walk or run" },
  { value: "games", label: "Games night" },
  { value: "creative", label: "Creative workshop" },
  { value: "community", label: "Community gathering" },
  { value: "food", label: "Food & drink" },
  { value: "wellness", label: "Wellness & movement" },
  { value: "padel", label: "Padel" },
  { value: "movie-night", label: "Movie night" },
  { value: "reading", label: "Reading" },
  { value: "dance", label: "Dance" },
  { value: "music", label: "Music" },
  { value: "trivia", label: "Trivia" },
] as const;

export type SessionCategory = (typeof SESSION_CATEGORIES)[number]["value"];

export const SESSION_CATEGORY_VALUES = SESSION_CATEGORIES.map(
  (category) => category.value,
) as [SessionCategory, ...SessionCategory[]];

/**
 * The member interests that make an event category worth flagging as
 * "matches your interests" on the events directory.
 *
 * The interest catalogue and the event categories are different vocabularies —
 * a member picks `dancing`, an event is filed under `dance` — so the link is a
 * curated mapping rather than a string comparison. A category the member did
 * not pick an interest for simply draws no badge; nothing is inferred and no
 * interest is ever invented. `sessionMatchesInterests` in
 * `features/sessions/rules.ts` is the only reader.
 */
export const SESSION_CATEGORY_INTEREST_MATCHES: Record<SessionCategory, readonly string[]> = {
  coworking: [
    "startups",
    "entrepreneurship",
    "digital_marketing",
    "ecommerce",
    "content_creation",
    "learning",
    "conversation",
  ],
  coffee: ["coffee_roasting", "conversation"],
  study: [
    "learning",
    "language_learning",
    "critical_thinking",
    "problem_solving",
    "mathematics",
    "science",
    "psychology",
    "debating",
    "history",
  ],
  outdoors: [
    "hiking",
    "running",
    "camping",
    "rock_climbing",
    "parkour",
    "urban_exploration",
    "fishing",
    "surfing",
    "sailing",
    "scuba_diving",
    "photography",
    "bird_watching",
    "environmentalism",
    "travel",
  ],
  games: ["gaming", "board_games", "chess"],
  creative: [
    "art",
    "painting",
    "drawing",
    "sketching",
    "graphic_design",
    "creativity",
    "photography",
    "calligraphy",
    "crafts",
    "pottery",
    "knitting",
    "woodworking",
    "diy_projects",
    "3d_printing",
    "origami",
    "cosplay",
    "content_creation",
    "writing",
  ],
  community: ["volunteering", "community_building", "conversation", "debating", "culture"],
  food: ["cooking", "baking", "veganism", "coffee_roasting"],
  wellness: [
    "yoga",
    "meditation",
    "mindfulness",
    "personal_development",
    "gym",
    "swimming",
    "martial_arts",
    "running",
    "ambition",
  ],
  padel: ["tennis", "table_tennis"],
  "movie-night": ["anime_manga", "comic_books", "gaming"],
  reading: ["reading", "writing", "philosophy", "history", "culture", "comic_books", "psychology"],
  dance: ["dancing", "music"],
  music: ["music", "singing"],
  trivia: [
    "chess",
    "board_games",
    "debating",
    "critical_thinking",
    "gaming",
    "history",
    "science",
    "psychology",
    "mathematics",
  ],
};

/**
 * The illustrations a host may pick for a meetup.
 *
 * These are the only four pictures the product ships (public/img/), so the
 * database stores one of these stable keys rather than an arbitrary URL:
 * `cowork_sessions_cover_key_valid` in 0029 mirrors this list. `src` is a
 * public asset path, not a Storage path — nothing is uploaded for a meetup
 * cover, so there is no bucket to authorize.
 *
 * `alt` is written for a decorative image that sits beside the meetup title, so
 * cards pass an empty alt and rely on the title for the accessible name.
 */
export const MEETUP_COVERS = [
  { value: "coffee", label: "Coffee", src: "/img/coffee.png", alt: "A cup of coffee" },
  { value: "run", label: "Run", src: "/img/run.png", alt: "A person running" },
  { value: "padel", label: "Padel", src: "/img/padel.png", alt: "A padel racket and ball" },
  {
    value: "board-games",
    label: "Board games",
    src: "/img/board-games.png",
    alt: "A stack of board games and dice",
  },
] as const;

export type MeetupCoverKey = (typeof MEETUP_COVERS)[number]["value"];

export const MEETUP_COVER_VALUES = MEETUP_COVERS.map(
  (cover) => cover.value,
) as [MeetupCoverKey, ...MeetupCoverKey[]];

/** When a host picks no picture, the activity suggests the closest illustration. */
export const MEETUP_CATEGORY_COVERS: Partial<Record<SessionCategory, MeetupCoverKey>> = {
  coffee: "coffee",
  food: "coffee",
  outdoors: "run",
  wellness: "run",
  padel: "padel",
  games: "board-games",
};

/**
 * How far ahead the IRL list may look.
 *
 * Rolling windows rather than calendar days: the browser knows the member's time
 * zone and the database does not, so "next 7 days" is a fact both agree on while
 * "today" or "this weekend" would silently change meaning by an hour or two.
 */
export const SESSION_DATE_WINDOWS = [
  { value: "any", label: "Any time", days: null },
  { value: "week", label: "Next 7 days", days: 7 },
  { value: "month", label: "Next 30 days", days: 30 },
] as const;

export type SessionDateWindow = (typeof SESSION_DATE_WINDOWS)[number]["value"];

export const SESSION_DATE_WINDOW_VALUES = SESSION_DATE_WINDOWS.map(
  (window) => window.value,
) as [SessionDateWindow, ...SessionDateWindow[]];

/** Mirrors `cowork_sessions_city_length` in 0023. */
export const SESSION_CITY_LENGTH = { min: 2, max: 80 } as const;

/**
 * The cities the IRL line is open in, and the areas inside each one.
 *
 * This is product configuration, not member data: a city is a place Tribly is
 * prepared to match people in, and an area is the coarsest place a member is
 * asked to share. Nothing here is a claim about how many people or meetups
 * exist — every count drawn beside it comes from the database.
 *
 * `value` is stored, `label` is drawn. Adding a city or an area is a change to
 * this list (the database stores whatever the form validated, so no migration is
 * needed for a new area); removing one leaves existing queue rows that the
 * interface simply stops offering.
 */
export const IRL_CITIES = [
  {
    value: "alexandria",
    label: "Alexandria",
    country: "Egypt",
    areas: [
      { value: "downtown", label: "Downtown" },
      { value: "stanley-gleem", label: "Stanley & Gleem" },
      { value: "roushdy", label: "Roushdy" },
      { value: "smouha", label: "Smouha" },
      { value: "montaza", label: "Montaza" },
    ],
  },
  {
    value: "cairo",
    label: "Cairo",
    country: "Egypt",
    areas: [
      { value: "downtown-cairo", label: "Downtown Cairo" },
      { value: "zamalek", label: "Zamalek" },
      { value: "maadi", label: "Maadi" },
      { value: "heliopolis", label: "Heliopolis" },
      { value: "nasr-city", label: "Nasr City" },
      { value: "new-cairo", label: "New Cairo" },
    ],
  },
  {
    value: "giza",
    label: "Giza",
    country: "Egypt",
    areas: [
      { value: "dokki", label: "Dokki" },
      { value: "mohandessin", label: "Mohandessin" },
      { value: "6th-october", label: "6th October City" },
      { value: "sheikh-zayed", label: "Sheikh Zayed" },
      { value: "haram", label: "Haram" },
      { value: "faisal", label: "Faisal" },
    ],
  },
  {
    value: "qalyubia",
    label: "Banha",
    country: "Egypt",
    areas: [
      { value: "banha-center", label: "Banha Center" },
      { value: "shubra", label: "Shubra" },
      { value: "al-mohandessin", label: "Al-Mohandessin" },
      { value: "al-khanka", label: "El-Khanka" },
    ],
  },
  {
    value: "sharqia",
    label: "Zagazig",
    country: "Egypt",
    areas: [
      { value: "zagazig-center", label: "Zagazig Center" },
      { value: "al-sarayat", label: "Al-Sarayat" },
      { value: "al-nasr", label: "Al-Nasr" },
      { value: "10th-of-ramadan", label: "10th of Ramadan" },
      { value: "belbeis", label: "Belbeis" },
    ],
  },
  {
    value: "dakahlia",
    label: "Mansoura",
    country: "Egypt",
    areas: [
      { value: "mansoura-center", label: "Mansoura Center" },
      { value: "soldal", label: "Soldal" },
      { value: "gohar", label: "Gohar" },
      { value: "open-bridge", label: "Open Bridge" },
      { value: "twin-villas", label: "Twin Villas" },
      { value: "talkha", label: "Talkha" },
    ],
  },
  {
    value: "gharbia",
    label: "Tanta",
    country: "Egypt",
    areas: [
      { value: "tanta-center", label: "Tanta Center" },
      { value: "el-badawi", label: "El-Badawi" },
      { value: "el-shahed", label: "El-Shahed" },
      { value: "el-raml", label: "El-Raml" },
      { value: "el-manteq", label: "El-Manteq" },
      { value: "mahalla", label: "Mahalla" },
    ],
  },
  {
    value: "kafr-el-sheikh",
    label: "Kafr El Sheikh",
    country: "Egypt",
    areas: [
      { value: "desouk", label: "Desouk" },
      { value: "el-riyadia", label: "El-Riyadia" },
      { value: "el-saeed", label: "El-Saeed" },
      { value: "kafr-center", label: "Kafr Center" },
    ],
  },
  {
    value: "monufia",
    label: "Shibin El Kom",
    country: "Egypt",
    areas: [
      { value: "shibin-center", label: "Shibin Center" },
      { value: "al-sahel", label: "Al-Sahel" },
      { value: "sadat-city", label: "Sadat City" },
    ],
  },
  {
    value: "beheira",
    label: "Damanhur",
    country: "Egypt",
    areas: [
      { value: "damanhur-center", label: "Damanhur Center" },
      { value: "al-rasheed", label: "Al-Rasheed" },
      { value: "kafr-el-dawwar", label: "Kafr El-Dawwar" },
      { value: "abou-hummos", label: "Abou Hummos" },
    ],
  },
  {
    value: "damietta",
    label: "Damietta",
    country: "Egypt",
    areas: [
      { value: "damietta-center", label: "Damietta Center" },
      { value: "el-riyadia-damietta", label: "El-Riyadia" },
      { value: "ras-el-bar", label: "Ras El-Bar" },
      { value: "az-zarqa", label: "Az-Zarqa" },
    ],
  },
  {
    value: "beni-suef",
    label: "Beni Suef",
    country: "Egypt",
    areas: [
      { value: "beni-suef-center", label: "Beni Suef Center" },
      { value: "nasser", label: "Nasser" },
      { value: "al-wasta", label: "Al-Wasta" },
      { value: "august-30", label: "August 30" },
      { value: "al-salam", label: "Al-Salam" },
    ],
  },
  {
    value: "minya",
    label: "Minya",
    country: "Egypt",
    areas: [
      { value: "minya-center", label: "Minya Center" },
      { value: "el-mahdi", label: "El-Mahdi" },
      { value: "el-bahari", label: "El-Bahari" },
      { value: "el-sahel", label: "El-Sahel" },
      { value: "mallawi", label: "Mallawi" },
      { value: "al-qawsiyya", label: "Al-Qawsiyya" },
    ],
  },
  {
    value: "assiut",
    label: "Assiut",
    country: "Egypt",
    areas: [
      { value: "assiut-center", label: "Assiut Center" },
      { value: "el-hemmaiyat", label: "El-Hemmaiyat" },
      { value: "el-walid", label: "El-Walid" },
      { value: "el-sawari", label: "El-Sawari" },
      { value: "el-azbakeyya", label: "El-Azbakeyya" },
      { value: "el-bohaira", label: "El-Bohaira" },
    ],
  },
  {
    value: "sohag",
    label: "Sohag",
    country: "Egypt",
    areas: [
      { value: "sohag-center", label: "Sohag Center" },
      { value: "el-maragha", label: "El-Maragha" },
      { value: "el-ayat", label: "El-Ayat" },
      { value: "taha", label: "Taha" },
      { value: "el-hawamdeya", label: "El-Hawamdeya" },
    ],
  },
  {
    value: "qena",
    label: "Qena",
    country: "Egypt",
    areas: [
      { value: "qena-center", label: "Qena Center" },
      { value: "al-qus", label: "Al-Qus" },
      { value: "naqada", label: "Naqada" },
      { value: "qift", label: "Qift" },
      { value: "tod", label: "Tod" },
    ],
  },
  {
    value: "luxor",
    label: "Luxor",
    country: "Egypt",
    areas: [
      { value: "al-gezira", label: "Al-Gezira" },
      { value: "al-karnak", label: "Al-Karnak" },
      { value: "al-qurna", label: "Al-Qurna" },
      { value: "maameer", label: "Ma'ameer" },
      { value: "esna", label: "Esna" },
    ],
  },
  {
    value: "aswan",
    label: "Aswan",
    country: "Egypt",
    areas: [
      { value: "aswan-center", label: "Aswan Center" },
      { value: "al-daraw", label: "Al-Daraw" },
      { value: "el-silwal", label: "El-Silwal" },
      { value: "kima", label: "Kima" },
      { value: "elephantine", label: "Elephantine" },
    ],
  },
  {
    value: "fayoum",
    label: "Fayoum",
    country: "Egypt",
    areas: [
      { value: "fayoum-center", label: "Fayoum Center" },
      { value: "senuris", label: "Senuris" },
      { value: "ibshaway", label: "Ibshaway" },
      { value: "yousefia", label: "Yousefia" },
    ],
  },
  {
    value: "new-valley",
    label: "Kharga",
    country: "Egypt",
    areas: [
      { value: "kharga-center", label: "Kharga Center" },
      { value: "dakhla", label: "Dakhla" },
      { value: "baris", label: "Baris" },
    ],
  },
  {
    value: "suez",
    label: "Suez",
    country: "Egypt",
    areas: [
      { value: "suez-center", label: "Suez Center" },
      { value: "ain-sokhna", label: "Ain Sokhna" },
      { value: "al-ganayen", label: "Al-Ganayen" },
    ],
  },
  {
    value: "ismailia",
    label: "Ismailia",
    country: "Egypt",
    areas: [
      { value: "ismailia-center", label: "Ismailia Center" },
      { value: "al-gomhoreya", label: "Al-Gomhoreya" },
      { value: "al-qasisin", label: "Al-Qasisin" },
      { value: "al-ferdous", label: "Al-Ferdous" },
      { value: "al-saddel", label: "Al-Saddel" },
    ],
  },
  {
    value: "port-said",
    label: "Port Said",
    country: "Egypt",
    areas: [
      { value: "port-said-center", label: "Port Said Center" },
      { value: "al-arab", label: "Al-Arab" },
      { value: "al-matar", label: "Al-Matar" },
      { value: "al-amir-fahmy", label: "Al-Amir Fahmy" },
      { value: "al-zarea", label: "Al-Zarea" },
    ],
  },
  {
    value: "north-sinai",
    label: "Arish",
    country: "Egypt",
    areas: [
      { value: "arish-center", label: "Arish Center" },
      { value: "sheikh-zuweid", label: "Sheikh Zuweid" },
      { value: "rafah", label: "Rafah" },
    ],
  },
  {
    value: "south-sinai",
    label: "Sharm El Sheikh",
    country: "Egypt",
    areas: [
      { value: "sharm-center", label: "Sharm Center" },
      { value: "dahab", label: "Dahab" },
      { value: "nuweiba", label: "Nuweiba" },
      { value: "taba", label: "Taba" },
    ],
  },
  {
    value: "red-sea",
    label: "Hurghada",
    country: "Egypt",
    areas: [
      { value: "hurghada-center", label: "Hurghada Center" },
      { value: "el-dahar", label: "El-Dahar" },
      { value: "el-sakkala", label: "El-Sakkala" },
      { value: "safaga", label: "Safaga" },
      { value: "el-quseir", label: "El-Quseir" },
      { value: "marsa-alam", label: "Marsa Alam" },
    ],
  },
  {
    value: "matruh",
    label: "Marsa Matruh",
    country: "Egypt",
    areas: [
      { value: "marsa-matruh-center", label: "Marsa Matruh Center" },
      { value: "sidi-barrani", label: "Sidi Barrani" },
      { value: "al-alamein", label: "Al-Alamein" },
      { value: "siwa", label: "Siwa" },
    ],
  },
] as const;

export type IrlCityValue = (typeof IRL_CITIES)[number]["value"];

export const IRL_CITY_VALUES = IRL_CITIES.map((city) => city.value) as [
  IrlCityValue,
  ...IrlCityValue[],
];

/**
 * When in the week a member is free.
 *
 * Multi-select, at least one. Stored as a text array so "both" is two facts
 * rather than a third value that every query has to translate.
 * Mirrors `irl_queue_entries_days_valid` in 0024.
 */
export const IRL_DAYS = [
  { value: "weekday", label: "Weekday", hint: "Monday through Friday", initial: "W" },
  { value: "weekend", label: "Weekend", hint: "Saturday or Sunday", initial: "S" },
] as const;

export type IrlDay = (typeof IRL_DAYS)[number]["value"];

export const IRL_DAY_VALUES = IRL_DAYS.map((day) => day.value) as [IrlDay, ...IrlDay[]];

/**
 * Rough time-of-day preferences. Optional on purpose: a member who does not
 * mind should not have to invent an answer.
 *
 * Mirrors `irl_queue_entries_times_valid` in 0024.
 */
export const IRL_TIMES = [
  { value: "morning", label: "Morning", emoji: "🌅" },
  { value: "afternoon", label: "Afternoon", emoji: "☀️" },
  { value: "evening", label: "Evening", emoji: "🌙" },
] as const;

export type IrlTime = (typeof IRL_TIMES)[number]["value"];

export const IRL_TIME_VALUES = IRL_TIMES.map((time) => time.value) as [
  IrlTime,
  ...IrlTime[],
];

/** How many areas one member may pick. Mirrors the array check in 0024. */
export const IRL_MAX_AREAS = 8;

/**
 * How long a place in the line stays live.
 *
 * A line is a plan for the next few days, not a permanent status, so an entry
 * that nobody refreshed stops counting. Opening the line page or changing the
 * plan refreshes it; leaving deletes it.
 */
export const IRL_LINE_TTL_HOURS = 12;

/**
 * How often the waiting page re-reads the line while it is open.
 *
 * A plain interval rather than a Realtime subscription because the queue table
 * is readable only by its owner; the page asks for the match list, which is a
 * `security definer` read, on a slow poll. Twenty seconds is quick enough to
 * feel live and slow enough not to hammer the database for a member who has the
 * tab open all afternoon.
 */
export const IRL_LINE_REFRESH_SECONDS = 20;

/** The most matched people one line screen draws. Mirrors the function's limit. */
export const IRL_MATCH_LIMIT = 24;

/**
 * How often a Meetups surface re-reads itself while it is open.
 *
 * The line's own screen polls every 20 s (`IRL_LINE_REFRESH_SECONDS`) because
 * the member is actively waiting. The directory is a browsing surface, so it is
 * slower: a minute is enough to notice a meetup that was just added, a seat
 * that was just taken or a line that expired, and it does not re-run six server
 * queries for a tab nobody is looking at (the client pauses while hidden).
 *
 * Polling rather than Realtime is deliberate: `irl_queue_entries` is readable
 * only by its owner, so a Postgres-changes subscription could not deliver
 * another member's line. See `MeetupsLiveRefresh`.
 */
export const MEETUPS_REFRESH_SECONDS = 60;


/* ---------------------------------------------------------------------------
 * The Connection Game room (0025)
 * ------------------------------------------------------------------------ */

/**
 * The three deck lengths.
 *
 * A deck is short on purpose: the game is a way into a conversation, not an
 * evening's programme. Three rounds suit a first meeting, five a meetup, seven a
 * long table. Mirrors `connection_games_round_count_valid` in 0025.
 */
export const CONNECTION_GAME_ROUND_OPTIONS = [
  { value: 3, label: "3 rounds", hint: "A quick warm-up" },
  { value: 5, label: "5 rounds", hint: "The usual table" },
  { value: 7, label: "7 rounds", hint: "A longer evening" },
] as const;

export type ConnectionGameRoundCount = (typeof CONNECTION_GAME_ROUND_OPTIONS)[number]["value"];

export const CONNECTION_GAME_ROUND_VALUES = CONNECTION_GAME_ROUND_OPTIONS.map(
  (option) => option.value,
) as [ConnectionGameRoundCount, ...ConnectionGameRoundCount[]];

export const CONNECTION_GAME_DEFAULT_ROUNDS: ConnectionGameRoundCount = 5;

/** Mirrors the `p_joined >= 8` and `v_total >= 8` checks in 0025. */
export const CONNECTION_GAME_MAX_PLAYERS = 8;

/** A game needs one other person. Mirrors `GAME_NEEDS_PLAYERS`. */
export const CONNECTION_GAME_MIN_PLAYERS = 2;

/** Mirrors `connection_game_answers_length` in 0025. */
export const CONNECTION_GAME_ANSWER_MAX = 280;

/** The longest a name or answer is allowed to be before the database refuses it. */
export const CONNECTION_GAME_SEARCH_MIN = 1;

/**
 * How often the room re-reads itself when Realtime is unavailable.
 *
 * Realtime is the fast path; this poll is the one that still works behind a
 * proxy that blocks websockets. Twenty seconds matches the IRL line's pace.
 */
export const CONNECTION_GAME_REFRESH_SECONDS = 20;

/** The canonical room path. `/irl/game` remains an alias for old links. */
export const CONNECTION_GAME_PATH = "/irl/connection-game";

export const CONNECTION_GAME_STATUSES = [
  { value: "waiting", label: "Waiting for players" },
  { value: "playing", label: "Playing" },
  { value: "finished", label: "Finished" },
  { value: "cancelled", label: "Cancelled" },
] as const;

export type ConnectionGameStatus = (typeof CONNECTION_GAME_STATUSES)[number]["value"];

export const CONNECTION_GAME_STATUS_VALUES = CONNECTION_GAME_STATUSES.map(
  (status) => status.value,
) as [ConnectionGameStatus, ...ConnectionGameStatus[]];

export const CONNECTION_GAME_PLAYER_STATUSES = [
  { value: "invited", label: "Invited" },
  { value: "joined", label: "In the room" },
  { value: "declined", label: "Declined" },
  { value: "removed", label: "Removed" },
] as const;

export type ConnectionGamePlayerStatus =
  (typeof CONNECTION_GAME_PLAYER_STATUSES)[number]["value"];

export const SESSION_DURATION_OPTIONS = [
  { value: 30, label: "30 minutes" },
  { value: 45, label: "45 minutes" },
  { value: 60, label: "1 hour" },
  { value: 90, label: "1 hour 30 minutes" },
  { value: 120, label: "2 hours" },
  { value: 180, label: "3 hours" },
] as const;

export type SessionFormat = (typeof SESSION_FORMATS)[number]["value"];

export const SESSION_FORMAT_VALUES = SESSION_FORMATS.map((format) => format.value) as [
  SessionFormat,
  ...SessionFormat[],
];

export const SESSION_DURATION_VALUES = SESSION_DURATION_OPTIONS.map(
  (option) => option.value,
) as [number, ...number[]];

/** Mirrors the `cowork_sessions_capacity_valid` constraint. */
export const SESSION_CAPACITY = { min: 2, max: 100, defaultValue: 6 } as const;

export const REPORT_REASONS = [
  { value: "spam", label: "Spam or advertising" },
  { value: "harassment", label: "Harassment or abuse" },
  { value: "impersonation", label: "Impersonation" },
  { value: "inappropriate_content", label: "Inappropriate content" },
  { value: "scam", label: "Scam or fraud" },
  { value: "other", label: "Something else" },
] as const;

export const REPORT_SUBJECT_TYPES = ["profile", "tribe", "session", "post"] as const;
export type ReportSubjectType = (typeof REPORT_SUBJECT_TYPES)[number];

/**
 * Route names that must never be claimed as a username.
 *
 * A profile's address is `/<username>`, so every top-level destination is here:
 * a member named `events` would otherwise be unreachable behind the `/events`
 * page. Mirrored by `public.is_reserved_username()` in
 * supabase/migrations/0032_short_profile_address.sql — change one, ship the
 * other.
 */
export const RESERVED_USERNAMES = new Set([
  "about",
  "account",
  "admin",
  "api",
  "assessment",
  "auth",
  "connections",
  "dashboard",
  "discover",
  "error",
  "events",
  "feed",
  "feedback",
  "forgot-password",
  "friends",
  "help",
  "irl",
  "leaf",
  "login",
  "logout",
  "me",
  "members",
  "messages",
  "new",
  "not-found",
  "onboarding",
  "privacy",
  "reset-password",
  "sessions",
  "settings",
  "sign-out",
  "sign-up",
  "support",
  "terms",
  "tribly",
  "tribes",
]);

export const PAGINATION = {
  defaultPageSize: 12,
  maxPageSize: 24,
} as const;

/**
 * The four lists of favourites a member writes about themselves.
 *
 * Mirrors the `profile_favorites_kind_valid` constraint in
 * supabase/migrations/0013_profile_favorites.sql — change one and you must ship
 * the other. The kind is not only a label: it decides which of the entry's
 * three optional fields that entry may carry at all.
 *
 *   * `book`    — a credit (the author).
 *   * `channel` — a credit (the handle, as the member writes it).
 *   * `movie`   — a year.
 *   * `show`    — a year, and an optional end year (null: still running).
 *
 * `profile_favorites_shape_valid` enforces that shape in the database; this list
 * is what stops a value the interface has no card for from reaching it.
 */
export const FAVORITE_KINDS = [
  { value: "book", label: "Favorite Books" },
  { value: "channel", label: "Favorite Channels" },
  { value: "movie", label: "Favorite Movies" },
  { value: "show", label: "Favorite Shows" },
] as const;

export type FavoriteKind = (typeof FAVORITE_KINDS)[number]["value"];

export const FAVORITE_KIND_VALUES = FAVORITE_KINDS.map((kind) => kind.value) as [
  FavoriteKind,
  ...FavoriteKind[],
];

/**
 * How many entries one list may hold.
 *
 * Mirrors `profile_favorites_position_valid` (positions 0..9, unique per
 * profile and kind), which is what makes a list at most ten long;
 * `set_profile_favorites` refuses an eleventh by name.
 */
export const MAX_PROFILE_FAVORITES = 10;

/** Entry text limits. Mirror the length checks in 0038_profile_favorite_providers.sql. */
export const FAVORITE_TITLE_LENGTH = { min: 1, max: 200 } as const;
export const FAVORITE_CREDIT_LENGTH = { min: 0, max: 200 } as const;

/**
 * The catalogues a favourite can be picked from.
 *
 * The identifiers are stored, so they are stable slugs rather than the
 * provider's display name. `kind` is the shelf a provider fills; TMDB fills two
 * (films and shows) because one catalogue holds both.
 *
 * `env` is the server-side variable that turns the search on. Google Books
 * works without a key for light use, so its variable is optional and the
 * provider stays available; the other two return an honest "not configured"
 * state until their variable exists. No value is ever read in the browser.
 */
export const FAVORITE_PROVIDERS = [
  {
    value: "google_books",
    label: "Google Books",
    kind: "book",
    env: "GOOGLE_BOOKS_API_KEY",
    keyRequired: false,
  },
  {
    value: "youtube",
    label: "YouTube",
    kind: "channel",
    env: "YOUTUBE_DATA_API_KEY",
    keyRequired: true,
  },
  {
    value: "tmdb",
    label: "TMDB",
    kind: "movie",
    env: "TMDB_READ_ACCESS_TOKEN",
    keyRequired: true,
  },
] as const;

export type FavoriteProvider = (typeof FAVORITE_PROVIDERS)[number]["value"];

export const FAVORITE_PROVIDER_VALUES = FAVORITE_PROVIDERS.map(
  (provider) => provider.value,
) as [FavoriteProvider, ...FavoriteProvider[]];

/**
 * Search limits shared by the route handler and the editor.
 *
 * `debounceMs` is what keeps a member typing "clean code" from spending six
 * YouTube quota units; `resultLimit` is what one request draws. The cache is the
 * server's, so two members searching the same title within five minutes cost the
 * provider once.
 */
export const FAVORITE_SEARCH = {
  queryMin: 2,
  queryMax: 80,
  resultLimit: 10,
  debounceMs: 350,
  cacheSeconds: 300,
  /** Requests one signed-in member may make per minute. */
  requestsPerMinute: 20,
  timeoutMs: 8000,
} as const;

/**
 * The years a film or a show may carry. Mirrors `profile_favorites_year_valid`.
 */
export const FAVORITE_YEAR_RANGE = { min: 1800, max: 2200 } as const;

/**
 * How many entries of a profile list are drawn before the card offers the rest.
 *
 * Five, which is what the design reference draws and what keeps a profile from
 * becoming one member's taste in full. Nothing is hidden: the card says how many
 * more there are and opens them in place. Shared by the interests card and the
 * favourite cards, so the two cannot fold at different counts.
 */
export const LIST_PREVIEW_COUNT = 5;

/**
 * Profile pictures.
 *
 * Mirrors the `avatars` bucket definition and the `profiles_avatar_path_owned_folder`
 * constraint in supabase/migrations/0005_profile_avatars.sql. The browser checks
 * first so a member gets a readable message; Storage and the database enforce
 * afterwards so posting the request directly cannot skip either check. Change one
 * and you must ship the other.
 */
export const AVATAR_BUCKET = "avatars";
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
export const AVATAR_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export type AvatarMimeType = (typeof AVATAR_MIME_TYPES)[number];

/** The extension stored for each accepted type. Kept narrow: the database
 * constraint only accepts exactly these three. */
export const AVATAR_FILE_EXTENSIONS: Record<AvatarMimeType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** What the file input advertises, derived from the list above. */
export const AVATAR_ACCEPT = AVATAR_MIME_TYPES.join(",");

/**
 * Longest edge the browser downscales to before uploading. An avatar is never
 * rendered wider than 56px (the `lg` size), so this is generous even on a 3x
 * display while keeping a phone photo far below AVATAR_MAX_BYTES.
 */
export const AVATAR_MAX_EDGE = 512;

/**
 * Community feed limits. Mirrors the CHECK constraints and the rate-limit
 * triggers in supabase/migrations/0004_post_feed.sql — change one and you must
 * change the other.
 */
export const POST_CONTENT_LENGTH = { min: 1, max: 2000 } as const;
export const POST_COMMENT_LENGTH = { min: 1, max: 1000 } as const;

/** Private product feedback. Mirrors `product_feedback_body_length` in 0019. */
export const FEEDBACK_BODY_LENGTH = { min: 1, max: 2000 } as const;

/**
 * A post's stored audience.
 *
 * Mirrors `posts_audience_valid` in supabase/migrations/0033_post_audience_and_comments.sql.
 * "Specific Communities" is not a fourth stored value: a post shared with one
 * community keeps `everyone` and sets `tribe_id`, which the existing tribe
 * policy already narrows to the community's members. The composer's selector
 * still shows the four choices the reference product offers.
 */
export const POST_AUDIENCES = ["everyone", "friends", "only_me"] as const;

export type PostAudience = (typeof POST_AUDIENCES)[number];

export const POST_AUDIENCE_LABELS: Record<PostAudience, string> = {
  everyone: "Everyone",
  friends: "Friends",
  only_me: "Only Me",
};

/**
 * The four choices the composer's audience popover draws, in reference order.
 *
 * `specific_communities` is a UI state derived from `tribe_id`. It never travels
 * to the database as an audience value.
 */
export const POST_VISIBILITY_OPTIONS = [
  {
    value: "everyone",
    label: "Everyone",
    description: "Anyone can see this post",
  },
  {
    value: "friends",
    label: "Friends",
    description: "Only your friends can see this post",
  },
  {
    value: "specific_communities",
    label: "Specific Communities",
    description: "Only members of a community you belong to. Its managers can share it to the global feed",
  },
  {
    value: "only_me",
    label: "Only Me",
    description: "Only you can see this post",
  },
] as const;

export type PostVisibility = (typeof POST_VISIBILITY_OPTIONS)[number]["value"];

/** The only focus-session lengths a member may publish into the feed. */
export const FOCUS_POST_MINUTES = [25, 50, 90] as const;

export const POST_RATE_LIMITS = {
  /** `posts_enforce_rate_limit` rejects the 11th post in an hour. */
  postsPerHour: 10,
  /** `post_comments_enforce_rate_limit` rejects the 31st comment in an hour. */
  commentsPerHour: 30,
} as const;

/** How many comments one post page loads before it says so. */
export const POST_COMMENT_PAGE_SIZE = 50;

/**
 * The pictures attached to a post.
 *
 * The bucket is private — a picture is read through a short-lived signed URL
 * minted for a member who may see the post — and its size and type limits
 * mirror the bucket row and the `post_images_object_path` constraint in 0028.
 * The browser downscales to POST_IMAGE_MAX_EDGE before upload, so a phone
 * photo normally arrives well under the limit; the bucket still accepts up to
 * 2 MiB for a client that could not resize.
 */
export const POST_IMAGE_BUCKET = "post-images";
export const POST_IMAGE_MAX_BYTES = 2 * 1024 * 1024;
export const POST_IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export type PostImageMimeType = (typeof POST_IMAGE_MIME_TYPES)[number];

export const POST_IMAGE_FILE_EXTENSIONS: Record<PostImageMimeType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export const POST_IMAGE_ACCEPT = POST_IMAGE_MIME_TYPES.join(",");

/**
 * Longest edge the browser downscales to before upload.
 *
 * A picture in the feed is never drawn wider than the feed column, so 1600px is
 * generous even on a 3x display while keeping four pictures inside the Server
 * Action body limit.
 */
export const POST_IMAGE_MAX_EDGE = 1600;

/**
 * How many pictures one post may carry.
 *
 * Mirrors `enforce_post_image_limit` in 0028 — the database refuses a fifth
 * picture whatever the interface says.
 */
export const POST_IMAGE_MAX_COUNT = 4;

/**
 * How many bytes the pictures of one post may take together.
 *
 * A request is one body: four pictures of 2 MiB each would not fit through the
 * Server Action limit, so the browser refuses the combination and says so
 * rather than letting the request fail at the server.
 */
export const POST_IMAGE_MAX_TOTAL_BYTES = 4 * 1024 * 1024;

/** How long a minted picture URL stays valid. */
export const POST_IMAGE_URL_TTL_SECONDS = 60 * 60;

/**
 * Tribe slugs live at /tribes/<slug>, so route names are off limits.
 *
 * The workspace tabs sit *below* the slug (`/tribes/<slug>/chat`), so they are
 * not reserved: a tribe called "chat" at /tribes/chat cannot shadow them.
 */
export const RESERVED_TRIBE_SLUGS = new Set(["new"]);

/**
 * Community chat limits. Mirrors the CHECK constraint and the rate-limit trigger in
 * supabase/migrations/0007_tribe_workspace.sql — change one and you must change
 * the other.
 */
export const TRIBE_MESSAGE_LENGTH = { min: 1, max: 2000 } as const;

/**
 * Community profile limits.
 *
 * Mirror the CHECK constraints in supabase/migrations/0044_communities.sql.
 * The short line is what the directory card draws; the long description is
 * still the "About" text.
 */
export const COMMUNITY_SHORT_DESCRIPTION_LENGTH = { max: 160 } as const;
export const COMMUNITY_CITY_LENGTH = { min: 2, max: 80 } as const;
export const COMMUNITY_WEBSITE_MAX_LENGTH = 300;
export const COMMUNITY_PASSWORD_LENGTH = { min: 8, max: 128 } as const;
export const COMMUNITY_GALLERY_CAPTION_LENGTH = { max: 280 } as const;

/**
 * The membership roles a community understands.
 *
 * Mirrors `tribe_memberships_role_valid` in 0044. This list is what the role
 * picker draws; the database re-checks the value and who may assign it.
 */
export const TRIBE_ROLES = [
  { value: "owner", label: "Owner", hint: "Everything, including ownership transfer." },
  {
    value: "admin",
    label: "Admin",
    hint: "Community details, events and members.",
  },
  {
    value: "moderator",
    label: "Moderator",
    hint: "Approve members and moderate posts, events and the gallery.",
  },
  { value: "member", label: "Member", hint: "Take part in the community." },
] as const;

export type TribeRoleValue = (typeof TRIBE_ROLES)[number]["value"];

/** The role values a role control may assign. The owner is transferred, not assigned. */
export const TRIBE_ASSIGNABLE_ROLE_VALUES = ["admin", "moderator", "member"] as const;

/**
 * The links a community may put on its page.
 *
 * Keys are stored in `tribes.social_links`; values are always https URLs. The
 * list is presentation, so adding a platform is a change here and no migration.
 */
export const COMMUNITY_SOCIAL_PLATFORMS = [
  { value: "website", label: "Website" },
  { value: "instagram", label: "Instagram" },
  { value: "facebook", label: "Facebook" },
  { value: "x", label: "X" },
  { value: "linkedin", label: "LinkedIn" },
  { value: "youtube", label: "YouTube" },
  { value: "telegram", label: "Telegram" },
] as const;

/** Community pictures: an avatar and cover are public; the gallery is private. */
export const COMMUNITY_ASSET_BUCKET = "community-assets";
export const COMMUNITY_ASSET_MAX_BYTES = 2 * 1024 * 1024;
export const COMMUNITY_ASSET_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const COMMUNITY_ASSET_ACCEPT = COMMUNITY_ASSET_MIME_TYPES.join(",");

export type CommunityAssetMimeType = (typeof COMMUNITY_ASSET_MIME_TYPES)[number];

export const COMMUNITY_ASSET_FILE_EXTENSIONS: Record<CommunityAssetMimeType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** Longest edge the browser downscales a cover or avatar to before upload. */
export const COMMUNITY_ASSET_MAX_EDGE = 1600;

export const COMMUNITY_GALLERY_BUCKET = "community-gallery";
export const COMMUNITY_GALLERY_MAX_BYTES = 8 * 1024 * 1024;
export const COMMUNITY_GALLERY_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const COMMUNITY_GALLERY_ACCEPT = COMMUNITY_GALLERY_MIME_TYPES.join(",");

export type CommunityGalleryMimeType = (typeof COMMUNITY_GALLERY_MIME_TYPES)[number];

export const COMMUNITY_GALLERY_FILE_EXTENSIONS: Record<CommunityGalleryMimeType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** How long a minted gallery URL stays valid. */
export const COMMUNITY_GALLERY_URL_TTL_SECONDS = 60 * 60;

/** Messages the chat loads first, and per "load older" step. */
export const TRIBE_MESSAGE_PAGE_SIZE = 30;

export const CHAT_RATE_LIMITS = {
  /** `tribe_messages_enforce_rate_limit` rejects the 21st message in a minute. */
  messagesPerMinute: 20,
} as const;

/**
 * Shared projects inside a tribe. Mirrors the CHECK constraints in
 * supabase/migrations/0007_tribe_workspace.sql.
 */
export const PROJECT_STATUSES = [
  { value: "planning", label: "Planning" },
  { value: "active", label: "In progress" },
  { value: "shipped", label: "Shipped" },
  { value: "paused", label: "Paused" },
] as const;

export type ProjectStatus = (typeof PROJECT_STATUSES)[number]["value"];

export const PROJECT_STATUS_VALUES = PROJECT_STATUSES.map((status) => status.value) as [
  ProjectStatus,
  ...ProjectStatus[],
];

export const TRIBE_PROJECT_TITLE_LENGTH = { min: 3, max: 80 } as const;
export const TRIBE_PROJECT_SUMMARY_LENGTH = { min: 10, max: 1000 } as const;

/**
 * Lightweight shared tasks. Mirrors the CHECK constraints in
 * supabase/migrations/0007_tribe_workspace.sql.
 */
export const TASK_STATUSES = [
  { value: "todo", label: "To do" },
  { value: "in_progress", label: "In progress" },
  { value: "done", label: "Done" },
] as const;

export type TaskStatus = (typeof TASK_STATUSES)[number]["value"];

export const TASK_STATUS_VALUES = TASK_STATUSES.map((status) => status.value) as [
  TaskStatus,
  ...TaskStatus[],
];

export const TRIBE_TASK_TITLE_LENGTH = { min: 3, max: 120 } as const;
export const TRIBE_TASK_DETAILS_LENGTH = { min: 1, max: 500 } as const;

/**
 * Notification kinds.
 *
 * Mirrors the `notifications_kind_valid` constraint as extended by
 * supabase/migrations/0035_direct_message_notifications.sql — change one and you
 * must ship the other. The database writes these rows from triggers, so a kind this list does
 * not know about is either a migration that has not been applied yet or a
 * constraint that was widened without the interface being taught what to say.
 */
export const NOTIFICATION_KINDS = [
  "follow",
  "post_like",
  "post_comment",
  "tribe_invitation",
  "membership_approved",
  "friend_request",
  "friend_accepted",
  "circle_invitation",
  "direct_message",
  "admin_warning",
] as const;

export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

/**
 * How a member stands with another member.
 *
 * Unlike every other list in this file, these are *derived* rather than stored:
 * `public.friendship_status()` in supabase/migrations/0011_friendship.sql reads
 * the one stored state (`public.friendships.status`, which is only ever
 * 'pending' or 'accepted') and turns it into the four answers the interface
 * needs about the viewer:
 *
 *   * `none`             — nothing between them.
 *   * `pending_outgoing` — the viewer asked and is waiting.
 *   * `pending_incoming` — the other member asked and the viewer has not answered.
 *   * `friends`          — both said yes.
 *
 * Change a value here and the switch arms in `features/friends/rules.ts` stop
 * compiling, which is the point: a new state has to be given a button.
 */
export const FRIENDSHIP_STATUSES = [
  "none",
  "pending_outgoing",
  "pending_incoming",
  "friends",
] as const;

export type FriendshipStatus = (typeof FRIENDSHIP_STATUSES)[number];

/** What a member can decide to do about a relationship, in one word. */
export const FRIENDSHIP_INTENTS = [
  "request",
  "cancel",
  "accept",
  "decline",
  "remove",
] as const;

export type FriendshipIntent = (typeof FRIENDSHIP_INTENTS)[number];

/**
 * How many rows a list on /connections loads at once.
 *
 * Requests are capped rather than paged — a member with hundreds of unanswered
 * requests is a problem the list should not hide, so the panel says how many it
 * is not showing instead of pretending the list ended.
 */
export const FRIEND_PAGE_SIZE = 12;
export const FRIEND_REQUEST_LIST_LIMIT = 50;

/**
 * The colours a member may give a circle.
 *
 * A circle's colour is chosen by its owner when they create it and stored on the
 * row; it is not a theme token, because two circles may deliberately share a
 * colour. Every value is dark enough for the white icon, name and member count
 * drawn on top — the light tints the design reference uses for some discs failed
 * contrast, and a circle is a label first and decoration second.
 *
 * Mirrors `circles_color_valid` in
 * supabase/migrations/0020_circles.sql. Change one and ship the other.
 */
export const CIRCLE_COLORS = [
  { value: "#be185d", label: "Rose" },
  { value: "#7e22ce", label: "Violet" },
  { value: "#047857", label: "Emerald" },
  { value: "#0369a1", label: "Ocean" },
  { value: "#b45309", label: "Amber" },
  { value: "#c2410c", label: "Orange" },
  { value: "#0f766e", label: "Teal" },
  { value: "#4338ca", label: "Indigo" },
] as const;

export type CircleColor = (typeof CIRCLE_COLORS)[number]["value"];

export const CIRCLE_COLOR_VALUES = CIRCLE_COLORS.map((colour) => colour.value) as [
  CircleColor,
  ...CircleColor[],
];

/**
 * The small set of symbols a circle may carry.
 *
 * Stored as a stable slug rather than an emoji so the database constraint is
 * ASCII and a future rendering change does not rewrite rows. The emoji lives
 * beside the label in the interface (`src/lib/labels.ts`).
 *
 * Mirrors `circles_icon_valid` in supabase/migrations/0020_circles.sql.
 */
export const CIRCLE_ICONS = [
  { value: "people", label: "People", emoji: "👥" },
  { value: "coffee", label: "Coffee", emoji: "☕" },
  { value: "star", label: "Star", emoji: "⭐" },
  { value: "heart", label: "Heart", emoji: "❤️" },
  { value: "beach", label: "Beach", emoji: "🏖️" },
  { value: "target", label: "Goal", emoji: "🎯" },
  { value: "seedling", label: "Growing", emoji: "🌱" },
  { value: "palette", label: "Creative", emoji: "🎨" },
  { value: "idea", label: "Ideas", emoji: "💡" },
  { value: "headphones", label: "Music", emoji: "🎧" },
  { value: "run", label: "Running", emoji: "🏃" },
  { value: "food", label: "Food", emoji: "🍜" },
] as const;

export type CircleIcon = (typeof CIRCLE_ICONS)[number]["value"];

export const CIRCLE_ICON_VALUES = CIRCLE_ICONS.map((icon) => icon.value) as [
  CircleIcon,
  ...CircleIcon[],
];

/**
 * A circle is a small, personal grouping — not a second community.
 *
 * The owner is always a member, so the limit includes them. The database
 * function enforces the same number after de-duplicating the submitted friends.
 */
export const CIRCLE_MEMBER_LIMIT = 24;
export const CIRCLE_NAME_LENGTH = { min: 2, max: 40 } as const;
export const CIRCLE_DESCRIPTION_LENGTH = { min: 0, max: 160 } as const;

/**
 * A circle's own chat. A separate table from the community chat and the direct
 * inbox, with its own length limit and page size.
 *
 * Mirrors the `circle_messages_body_length` constraint in
 * supabase/migrations/0022_circles_workspace.sql.
 */
export const CIRCLE_MESSAGE_LENGTH = { min: 1, max: 2000 } as const;
export const CIRCLE_MESSAGE_PAGE_SIZE = 30;

/**
 * The shared album.
 *
 * The bucket is private — objects are read through short-lived signed URLs that
 * only a member can mint — and its size and type limits mirror the bucket row
 * and the `circle_album_items_object_path` constraint in 0022. The browser
 * downscales to CIRCLE_ALBUM_MAX_EDGE before upload, so a phone photo normally
 * arrives well under the 3 MB Server Action body limit; the bucket still accepts
 * up to 8 MB for a client that could not resize.
 */
export const CIRCLE_ALBUM_BUCKET = "circle-album";
export const CIRCLE_ALBUM_MAX_BYTES = 8 * 1024 * 1024;
export const CIRCLE_ALBUM_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export type CircleAlbumMimeType = (typeof CIRCLE_ALBUM_MIME_TYPES)[number];

export const CIRCLE_ALBUM_FILE_EXTENSIONS: Record<CircleAlbumMimeType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export const CIRCLE_ALBUM_ACCEPT = CIRCLE_ALBUM_MIME_TYPES.join(",");
export const CIRCLE_ALBUM_MAX_EDGE = 1600;

/** How many pictures the album draws in one read. */
export const CIRCLE_ALBUM_PAGE_SIZE = 60;

/** Caption limit, mirroring `circle_album_items_caption_length`. */
export const CIRCLE_ALBUM_CAPTION_LENGTH = { max: 200 } as const;

/** How long a minted album URL stays valid. */
export const CIRCLE_ALBUM_URL_TTL_SECONDS = 60 * 60;

/** The invite token is 128 random bits rendered as 32 hex characters. */
export const CIRCLE_SHARE_TOKEN_LENGTH = 32;

/**
 * How many notifications the bell panel loads in one go.
 *
 * The newest slice, not the whole inbox: the panel says how many there are in
 * total whenever it is showing fewer, so nothing is quietly hidden.
 */
export const NOTIFICATION_PAGE_SIZE = 20;

