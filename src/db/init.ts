import type Database from "better-sqlite3";

export const DEFAULT_AISLES = [
  { id: "aisle-produce", name: "Produce", sortOrder: 1, icon: "carrot" },
  { id: "aisle-meat", name: "Meat & Fish", sortOrder: 2, icon: "beef" },
  { id: "aisle-dairy", name: "Dairy & Eggs", sortOrder: 3, icon: "milk" },
  { id: "aisle-bakery", name: "Bakery", sortOrder: 4, icon: "croissant" },
  { id: "aisle-pantry", name: "Pantry & Grains", sortOrder: 5, icon: "wheat" },
  { id: "aisle-canned", name: "Canned & Jarred", sortOrder: 6, icon: "package" },
  { id: "aisle-spices", name: "Oils, Sauces & Spices", sortOrder: 7, icon: "flame" },
  { id: "aisle-frozen", name: "Frozen", sortOrder: 8, icon: "snowflake" },
  { id: "aisle-beverages", name: "Beverages", sortOrder: 9, icon: "cup-soda" },
  { id: "aisle-other", name: "Household & Other", sortOrder: 10, icon: "shopping-basket" },
];

const STARTER_FOODS = [
  {
    id: "food-chicken-breast",
    name: "Chicken Breast (Raw)",
    brand: null,
    baseUnit: "g",
    kcalPer100: 120,
    defaultPortionLabel: "1 breast",
    defaultPortionAmount: 175,
    aisleCategoryId: "aisle-meat",
    allergens: [],
    portions: [
      { id: "fp-chicken-1", label: "1 medium breast", amount: 175, isDefault: 1 },
      { id: "fp-chicken-2", label: "1 small breast", amount: 125, isDefault: 0 },
    ],
  },
  {
    id: "food-salmon-fillet",
    name: "Salmon Fillet",
    brand: null,
    baseUnit: "g",
    kcalPer100: 208,
    defaultPortionLabel: "1 fillet",
    defaultPortionAmount: 140,
    aisleCategoryId: "aisle-meat",
    allergens: ["fish"],
    portions: [{ id: "fp-salmon-1", label: "1 fillet", amount: 140, isDefault: 1 }],
  },
  {
    id: "food-eggs",
    name: "Free-Range Eggs",
    brand: null,
    baseUnit: "g",
    kcalPer100: 143,
    defaultPortionLabel: "1 large egg",
    defaultPortionAmount: 55,
    aisleCategoryId: "aisle-dairy",
    allergens: ["eggs"],
    portions: [{ id: "fp-egg-1", label: "1 large egg", amount: 55, isDefault: 1 }],
  },
  {
    id: "food-greek-yogurt",
    name: "Greek Yogurt 0%",
    brand: "Fage",
    baseUnit: "g",
    kcalPer100: 54,
    defaultPortionLabel: "1 pot",
    defaultPortionAmount: 150,
    aisleCategoryId: "aisle-dairy",
    allergens: ["dairy"],
    portions: [
      { id: "fp-yogurt-1", label: "1 pot", amount: 150, isDefault: 1 },
      { id: "fp-yogurt-2", label: "1 large bowl", amount: 200, isDefault: 0 },
    ],
  },
  {
    id: "food-semi-skimmed-milk",
    name: "Semi-Skimmed Milk",
    brand: null,
    baseUnit: "ml",
    kcalPer100: 47,
    defaultPortionLabel: "1 glass",
    defaultPortionAmount: 250,
    aisleCategoryId: "aisle-dairy",
    allergens: ["dairy"],
    portions: [
      { id: "fp-milk-1", label: "1 glass", amount: 250, isDefault: 1 },
      { id: "fp-milk-2", label: "Splash for tea/coffee", amount: 30, isDefault: 0 },
    ],
  },
  {
    id: "food-rolled-oats",
    name: "Rolled Oats",
    brand: "Quaker",
    baseUnit: "g",
    kcalPer100: 374,
    defaultPortionLabel: "1 bowl",
    defaultPortionAmount: 45,
    aisleCategoryId: "aisle-pantry",
    allergens: ["gluten"],
    portions: [
      { id: "fp-oats-1", label: "1 bowl", amount: 45, isDefault: 1 },
      { id: "fp-oats-2", label: "Large bowl", amount: 70, isDefault: 0 },
    ],
  },
  {
    id: "food-basmati-rice",
    name: "Basmati Rice (Dry)",
    brand: "Tilda",
    baseUnit: "g",
    kcalPer100: 350,
    defaultPortionLabel: "1 portion (dry)",
    defaultPortionAmount: 75,
    aisleCategoryId: "aisle-pantry",
    allergens: [],
    portions: [{ id: "fp-rice-1", label: "1 portion (dry)", amount: 75, isDefault: 1 }],
  },
  {
    id: "food-wholemeal-bread",
    name: "Wholemeal Bread",
    brand: "Hovis",
    baseUnit: "g",
    kcalPer100: 235,
    defaultPortionLabel: "1 slice",
    defaultPortionAmount: 40,
    aisleCategoryId: "aisle-bakery",
    allergens: ["gluten"],
    portions: [{ id: "fp-bread-1", label: "1 slice", amount: 40, isDefault: 1 }],
  },
  {
    id: "food-pasta-penne",
    name: "Penne Pasta (Dry)",
    brand: "Barilla",
    baseUnit: "g",
    kcalPer100: 359,
    defaultPortionLabel: "1 portion (dry)",
    defaultPortionAmount: 85,
    aisleCategoryId: "aisle-pantry",
    allergens: ["gluten"],
    portions: [{ id: "fp-pasta-1", label: "1 portion (dry)", amount: 85, isDefault: 1 }],
  },
  {
    id: "food-olive-oil",
    name: "Extra Virgin Olive Oil",
    brand: null,
    baseUnit: "ml",
    kcalPer100: 824,
    defaultPortionLabel: "1 tbsp",
    defaultPortionAmount: 15,
    aisleCategoryId: "aisle-spices",
    allergens: [],
    portions: [
      { id: "fp-oil-1", label: "1 tbsp", amount: 15, isDefault: 1 },
      { id: "fp-oil-2", label: "1 tsp", amount: 5, isDefault: 0 },
    ],
  },
  {
    id: "food-broccoli",
    name: "Broccoli",
    brand: null,
    baseUnit: "g",
    kcalPer100: 34,
    defaultPortionLabel: "1 serving",
    defaultPortionAmount: 100,
    aisleCategoryId: "aisle-produce",
    allergens: [],
    portions: [{ id: "fp-broc-1", label: "1 serving", amount: 100, isDefault: 1 }],
  },
  {
    id: "food-banana",
    name: "Banana",
    brand: null,
    baseUnit: "g",
    kcalPer100: 89,
    defaultPortionLabel: "1 medium banana",
    defaultPortionAmount: 118,
    aisleCategoryId: "aisle-produce",
    allergens: [],
    portions: [{ id: "fp-banana-1", label: "1 medium banana", amount: 118, isDefault: 1 }],
  },
  {
    id: "food-baby-spinach",
    name: "Baby Spinach",
    brand: null,
    baseUnit: "g",
    kcalPer100: 23,
    defaultPortionLabel: "1 handful",
    defaultPortionAmount: 40,
    aisleCategoryId: "aisle-produce",
    allergens: [],
    portions: [{ id: "fp-spinach-1", label: "1 handful", amount: 40, isDefault: 1 }],
  },
  {
    id: "food-chopped-tomatoes",
    name: "Chopped Tomatoes (Tinned)",
    brand: "Mutti",
    baseUnit: "g",
    kcalPer100: 26,
    defaultPortionLabel: "1 tin",
    defaultPortionAmount: 400,
    aisleCategoryId: "aisle-canned",
    allergens: [],
    portions: [
      { id: "fp-tom-1", label: "1 tin", amount: 400, isDefault: 1 },
      { id: "fp-tom-2", label: "Half tin", amount: 200, isDefault: 0 },
    ],
  },
  {
    id: "food-peanut-butter",
    name: "Smooth Peanut Butter",
    brand: "Meridian",
    baseUnit: "g",
    kcalPer100: 596,
    defaultPortionLabel: "1 tbsp",
    defaultPortionAmount: 15,
    aisleCategoryId: "aisle-pantry",
    allergens: ["peanuts"],
    portions: [{ id: "fp-pb-1", label: "1 tbsp", amount: 15, isDefault: 1 }],
  },
];

// Additional brew, drink, alcohol & snack staples seeded idempotently for new and existing installs
const DRINK_AND_SNACK_STAPLES = [
  {
    id: "food-decaf-coffee",
    name: "Decaf Coffee Powder",
    brand: null,
    baseUnit: "g",
    kcalPer100: 2,
    defaultPortionLabel: "1 tsp",
    defaultPortionAmount: 2,
    aisleCategoryId: "aisle-beverages",
    allergens: [],
    portions: [
      { id: "fp-decaf-1", label: "1 tsp", amount: 2, isDefault: 1 },
      { id: "fp-decaf-2", label: "1 heaped tsp", amount: 3, isDefault: 0 },
    ],
  },
  {
    id: "food-instant-coffee",
    name: "Instant Coffee",
    brand: null,
    baseUnit: "g",
    kcalPer100: 2,
    defaultPortionLabel: "1 tsp",
    defaultPortionAmount: 2,
    aisleCategoryId: "aisle-beverages",
    allergens: [],
    portions: [{ id: "fp-icoffee-1", label: "1 tsp", amount: 2, isDefault: 1 }],
  },
  {
    id: "food-tea-bag",
    name: "Tea Bag (Black / Breakfast Tea)",
    brand: null,
    baseUnit: "g",
    kcalPer100: 0,
    defaultPortionLabel: "1 tea bag",
    defaultPortionAmount: 3,
    aisleCategoryId: "aisle-beverages",
    allergens: [],
    portions: [{ id: "fp-tea-1", label: "1 tea bag", amount: 3, isDefault: 1 }],
  },
  {
    id: "food-brown-sugar",
    name: "Brown Sugar",
    brand: null,
    baseUnit: "g",
    kcalPer100: 380,
    defaultPortionLabel: "1 tsp",
    defaultPortionAmount: 4,
    aisleCategoryId: "aisle-pantry",
    allergens: [],
    portions: [
      { id: "fp-bsugar-1", label: "1 tsp", amount: 4, isDefault: 1 },
      { id: "fp-bsugar-2", label: "1 tbsp", amount: 12, isDefault: 0 },
    ],
  },
  {
    id: "food-white-sugar",
    name: "White Sugar",
    brand: null,
    baseUnit: "g",
    kcalPer100: 387,
    defaultPortionLabel: "1 tsp",
    defaultPortionAmount: 4,
    aisleCategoryId: "aisle-pantry",
    allergens: [],
    portions: [
      { id: "fp-wsugar-1", label: "1 tsp", amount: 4, isDefault: 1 },
      { id: "fp-wsugar-2", label: "1 tbsp", amount: 12, isDefault: 0 },
    ],
  },
  {
    id: "food-coffee-mate",
    name: "Coffee-Mate Original",
    brand: "Nestlé",
    baseUnit: "g",
    kcalPer100: 540,
    defaultPortionLabel: "1 tsp",
    defaultPortionAmount: 4,
    aisleCategoryId: "aisle-beverages",
    allergens: ["dairy"],
    portions: [
      { id: "fp-cmate-1", label: "1 tsp", amount: 4, isDefault: 1 },
      { id: "fp-cmate-2", label: "1 heaped tsp", amount: 6, isDefault: 0 },
    ],
  },
  {
    id: "food-whole-milk",
    name: "Whole Milk",
    brand: null,
    baseUnit: "ml",
    kcalPer100: 64,
    defaultPortionLabel: "Splash for tea/coffee",
    defaultPortionAmount: 30,
    aisleCategoryId: "aisle-dairy",
    allergens: ["dairy"],
    portions: [
      { id: "fp-wmilk-1", label: "Splash for tea/coffee", amount: 30, isDefault: 1 },
      { id: "fp-wmilk-2", label: "Generous splash", amount: 50, isDefault: 0 },
      { id: "fp-wmilk-3", label: "1 glass", amount: 200, isDefault: 0 },
    ],
  },
  {
    id: "food-skimmed-milk",
    name: "Skimmed Milk",
    brand: null,
    baseUnit: "ml",
    kcalPer100: 35,
    defaultPortionLabel: "Splash for tea/coffee",
    defaultPortionAmount: 30,
    aisleCategoryId: "aisle-dairy",
    allergens: ["dairy"],
    portions: [
      { id: "fp-smilk-1", label: "Splash for tea/coffee", amount: 30, isDefault: 1 },
      { id: "fp-smilk-2", label: "1 glass", amount: 200, isDefault: 0 },
    ],
  },
  {
    id: "food-oat-milk",
    name: "Oat Drink",
    brand: "Oatly",
    baseUnit: "ml",
    kcalPer100: 46,
    defaultPortionLabel: "Splash for tea/coffee",
    defaultPortionAmount: 30,
    aisleCategoryId: "aisle-dairy",
    allergens: ["gluten"],
    portions: [
      { id: "fp-omilk-1", label: "Splash for tea/coffee", amount: 30, isDefault: 1 },
      { id: "fp-omilk-2", label: "1 glass", amount: 200, isDefault: 0 },
    ],
  },
  {
    id: "food-jack-daniels",
    name: "Tennessee Whiskey (40% ABV)",
    brand: "Jack Daniel's",
    baseUnit: "ml",
    kcalPer100: 222,
    defaultPortionLabel: "Single (25ml)",
    defaultPortionAmount: 25,
    aisleCategoryId: "aisle-beverages",
    allergens: [],
    portions: [
      { id: "fp-jd-1", label: "Single (25ml)", amount: 25, isDefault: 1 },
      { id: "fp-jd-2", label: "Double (50ml)", amount: 50, isDefault: 0 },
    ],
  },
  {
    id: "food-pepsi-max",
    name: "Pepsi Max",
    brand: "Pepsi",
    baseUnit: "ml",
    kcalPer100: 0.4,
    defaultPortionLabel: "1 glass / mixer",
    defaultPortionAmount: 250,
    aisleCategoryId: "aisle-beverages",
    allergens: [],
    portions: [
      { id: "fp-pmax-1", label: "1 glass / mixer", amount: 250, isDefault: 1 },
      { id: "fp-pmax-2", label: "1 can (330ml)", amount: 330, isDefault: 0 },
      { id: "fp-pmax-3", label: "1 bottle (500ml)", amount: 500, isDefault: 0 },
    ],
  },
  {
    id: "food-gin",
    name: "London Dry Gin (40% ABV)",
    brand: null,
    baseUnit: "ml",
    kcalPer100: 222,
    defaultPortionLabel: "Single (25ml)",
    defaultPortionAmount: 25,
    aisleCategoryId: "aisle-beverages",
    allergens: [],
    portions: [
      { id: "fp-gin-1", label: "Single (25ml)", amount: 25, isDefault: 1 },
      { id: "fp-gin-2", label: "Double (50ml)", amount: 50, isDefault: 0 },
    ],
  },
  {
    id: "food-slimline-tonic",
    name: "Slimline Tonic Water",
    brand: "Schweppes",
    baseUnit: "ml",
    kcalPer100: 2,
    defaultPortionLabel: "1 mixer can (150ml)",
    defaultPortionAmount: 150,
    aisleCategoryId: "aisle-beverages",
    allergens: [],
    portions: [
      { id: "fp-stonic-1", label: "1 mixer can (150ml)", amount: 150, isDefault: 1 },
      { id: "fp-stonic-2", label: "1 glass (200ml)", amount: 200, isDefault: 0 },
    ],
  },
  {
    id: "food-red-wine",
    name: "Red Wine (13% ABV)",
    brand: null,
    baseUnit: "ml",
    kcalPer100: 85,
    defaultPortionLabel: "Medium glass (175ml)",
    defaultPortionAmount: 175,
    aisleCategoryId: "aisle-beverages",
    allergens: ["sulphites"],
    portions: [
      { id: "fp-rwine-1", label: "Small glass (125ml)", amount: 125, isDefault: 0 },
      { id: "fp-rwine-2", label: "Medium glass (175ml)", amount: 175, isDefault: 1 },
      { id: "fp-rwine-3", label: "Large glass (250ml)", amount: 250, isDefault: 0 },
    ],
  },
  {
    id: "food-white-wine",
    name: "Dry White Wine (12% ABV)",
    brand: null,
    baseUnit: "ml",
    kcalPer100: 82,
    defaultPortionLabel: "Medium glass (175ml)",
    defaultPortionAmount: 175,
    aisleCategoryId: "aisle-beverages",
    allergens: ["sulphites"],
    portions: [
      { id: "fp-wwine-1", label: "Small glass (125ml)", amount: 125, isDefault: 0 },
      { id: "fp-wwine-2", label: "Medium glass (175ml)", amount: 175, isDefault: 1 },
      { id: "fp-wwine-3", label: "Large glass (250ml)", amount: 250, isDefault: 0 },
    ],
  },
  {
    id: "food-lager",
    name: "Lager / Beer (4.5% ABV)",
    brand: null,
    baseUnit: "ml",
    kcalPer100: 42,
    defaultPortionLabel: "1 pint (568ml)",
    defaultPortionAmount: 568,
    aisleCategoryId: "aisle-beverages",
    allergens: ["gluten"],
    portions: [
      { id: "fp-lager-1", label: "1 bottle (330ml)", amount: 330, isDefault: 0 },
      { id: "fp-lager-2", label: "1 can (440ml)", amount: 440, isDefault: 0 },
      { id: "fp-lager-3", label: "1 pint (568ml)", amount: 568, isDefault: 1 },
    ],
  },
  {
    id: "food-celery",
    name: "Celery Sticks",
    brand: null,
    baseUnit: "g",
    kcalPer100: 14,
    defaultPortionLabel: "1 stick",
    defaultPortionAmount: 40,
    aisleCategoryId: "aisle-produce",
    allergens: ["celery"],
    portions: [
      { id: "fp-celery-1", label: "1 stick", amount: 40, isDefault: 1 },
      { id: "fp-celery-2", label: "Handful of sticks", amount: 80, isDefault: 0 },
    ],
  },
  {
    id: "food-carrots",
    name: "Carrots",
    brand: null,
    baseUnit: "g",
    kcalPer100: 41,
    defaultPortionLabel: "1 medium carrot",
    defaultPortionAmount: 60,
    aisleCategoryId: "aisle-produce",
    allergens: [],
    portions: [
      { id: "fp-carrot-1", label: "1 medium carrot", amount: 60, isDefault: 1 },
      { id: "fp-carrot-2", label: "Handful of carrot sticks", amount: 80, isDefault: 0 },
    ],
  },
];

export function initializeDatabase(sqlite: Database.Database): void {
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS household_settings (
      id INTEGER PRIMARY KEY,
      household_name TEXT NOT NULL DEFAULT 'Our Family',
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS members (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      avatar_color TEXT NOT NULL DEFAULT '#0f766e',
      role TEXT NOT NULL DEFAULT 'MEMBER',
      username TEXT UNIQUE,
      password_hash TEXT,
      sex TEXT NOT NULL DEFAULT 'OTHER',
      birth_year INTEGER NOT NULL DEFAULT 1990,
      height_cm REAL NOT NULL DEFAULT 170,
      weight_kg REAL NOT NULL DEFAULT 70,
      activity_level TEXT NOT NULL DEFAULT 'MODERATE',
      goal_type TEXT NOT NULL DEFAULT 'MAINTAIN',
      goal_delta_kcal INTEGER NOT NULL DEFAULT 0,
      daily_kcal_target INTEGER NOT NULL DEFAULT 2000,
      manual_target_override INTEGER NOT NULL DEFAULT 0,
      diet_type TEXT NOT NULL DEFAULT 'OMNIVORE',
      allergies_json TEXT NOT NULL DEFAULT '[]',
      dislikes_json TEXT NOT NULL DEFAULT '[]',
      dietary_notes TEXT NOT NULL DEFAULT '',
      fasting_enabled INTEGER NOT NULL DEFAULT 0,
      fasting_preset TEXT NOT NULL DEFAULT '16:8',
      eating_window_start TEXT NOT NULL DEFAULT '12:00',
      eating_window_end TEXT NOT NULL DEFAULT '20:00',
      default_meal_slots_json TEXT NOT NULL DEFAULT '[{"label":"Breakfast","time":"08:00"},{"label":"Lunch","time":"13:00"},{"label":"Dinner","time":"18:30"}]',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS aisle_categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      sort_order INTEGER NOT NULL DEFAULT 0,
      icon TEXT NOT NULL DEFAULT 'shopping-basket'
    );

    CREATE TABLE IF NOT EXISTS foods (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      brand TEXT,
      source TEXT NOT NULL DEFAULT 'CUSTOM',
      external_id TEXT,
      base_unit TEXT NOT NULL DEFAULT 'g',
      kcal_per_100 REAL NOT NULL DEFAULT 0,
      default_portion_label TEXT,
      default_portion_amount REAL,
      aisle_category_id TEXT REFERENCES aisle_categories(id) ON DELETE SET NULL,
      image_url TEXT,
      abv_percent REAL,
      is_pantry_staple INTEGER NOT NULL DEFAULT 0,
      estimated_price_gbp REAL,
      pack_size_base REAL,
      allergen_tags_json TEXT NOT NULL DEFAULT '[]',
      notes TEXT,
      created_by_member_id TEXT,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS food_portions (
      id TEXT PRIMARY KEY,
      food_id TEXT NOT NULL REFERENCES foods(id) ON DELETE CASCADE,
      label TEXT NOT NULL,
      amount_in_base_unit REAL NOT NULL,
      is_default INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS recipes (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL DEFAULT 'MEAL',
      title TEXT NOT NULL,
      description TEXT,
      instructions TEXT,
      servings REAL NOT NULL DEFAULT 2,
      prep_minutes INTEGER NOT NULL DEFAULT 10,
      cook_minutes INTEGER NOT NULL DEFAULT 20,
      tags_json TEXT NOT NULL DEFAULT '[]',
      diet_tags_json TEXT NOT NULL DEFAULT '[]',
      cached_kcal_per_serving REAL NOT NULL DEFAULT 0,
      created_by_member_id TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS recipe_ingredients (
      id TEXT PRIMARY KEY,
      recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
      food_id TEXT NOT NULL REFERENCES foods(id) ON DELETE CASCADE,
      quantity REAL NOT NULL,
      unit TEXT NOT NULL DEFAULT 'g',
      food_portion_id TEXT REFERENCES food_portions(id) ON DELETE SET NULL,
      notes TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS shared_meals (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      meal_time TEXT NOT NULL,
      slot_label TEXT NOT NULL DEFAULT 'Dinner',
      recipe_id TEXT REFERENCES recipes(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      notes TEXT,
      created_by_member_id TEXT,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS scheduled_meals (
      id TEXT PRIMARY KEY,
      member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      meal_time TEXT NOT NULL,
      slot_label TEXT NOT NULL DEFAULT 'Meal',
      shared_meal_id TEXT REFERENCES shared_meals(id) ON DELETE CASCADE,
      recipe_id TEXT REFERENCES recipes(id) ON DELETE SET NULL,
      food_id TEXT REFERENCES foods(id) ON DELETE SET NULL,
      food_portion_id TEXT REFERENCES food_portions(id) ON DELETE SET NULL,
      portion_amount REAL,
      portion_unit TEXT,
      portion_multiplier REAL NOT NULL DEFAULT 1.0,
      custom_title TEXT,
      custom_kcal REAL,
      is_completed INTEGER NOT NULL DEFAULT 0,
      is_leftover INTEGER NOT NULL DEFAULT 0,
      extra_cook_servings REAL NOT NULL DEFAULT 0,
      is_counter_tally INTEGER NOT NULL DEFAULT 0,
      is_ad_hoc INTEGER NOT NULL DEFAULT 0,
      notes TEXT,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS weight_logs (
      id TEXT PRIMARY KEY,
      member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      weight_kg REAL NOT NULL,
      notes TEXT,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS daily_hydration (
      id TEXT PRIMARY KEY,
      member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      water_glasses INTEGER NOT NULL DEFAULT 0,
      water_goal INTEGER NOT NULL DEFAULT 8,
      updated_at INTEGER NOT NULL,
      UNIQUE(member_id, date)
    );

    CREATE TABLE IF NOT EXISTS diet_templates (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      duration_days INTEGER NOT NULL DEFAULT 7,
      diet_type TEXT,
      target_kcal INTEGER,
      created_by_member_id TEXT,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS diet_template_items (
      id TEXT PRIMARY KEY,
      template_id TEXT NOT NULL REFERENCES diet_templates(id) ON DELETE CASCADE,
      day_offset INTEGER NOT NULL DEFAULT 0,
      meal_time TEXT NOT NULL DEFAULT '12:00',
      slot_label TEXT NOT NULL DEFAULT 'Meal',
      recipe_id TEXT REFERENCES recipes(id) ON DELETE SET NULL,
      food_id TEXT REFERENCES foods(id) ON DELETE SET NULL,
      food_portion_id TEXT REFERENCES food_portions(id) ON DELETE SET NULL,
      portion_amount REAL,
      portion_unit TEXT,
      portion_multiplier REAL NOT NULL DEFAULT 1.0,
      custom_title TEXT,
      custom_kcal REAL
    );

    CREATE TABLE IF NOT EXISTS shopping_lists (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      member_ids_json TEXT NOT NULL DEFAULT '[]',
      created_by_member_id TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS shopping_list_items (
      id TEXT PRIMARY KEY,
      shopping_list_id TEXT NOT NULL REFERENCES shopping_lists(id) ON DELETE CASCADE,
      food_id TEXT REFERENCES foods(id) ON DELETE SET NULL,
      display_name TEXT NOT NULL,
      brand TEXT,
      quantity REAL NOT NULL DEFAULT 1,
      unit TEXT NOT NULL DEFAULT 'piece',
      display_quantity TEXT NOT NULL,
      aisle_category_id TEXT REFERENCES aisle_categories(id) ON DELETE SET NULL,
      is_checked INTEGER NOT NULL DEFAULT 0,
      checked_by_member_id TEXT,
      is_manual INTEGER NOT NULL DEFAULT 0,
      is_pantry_staple INTEGER NOT NULL DEFAULT 0,
      estimated_cost_gbp REAL,
      source_breakdown_json TEXT NOT NULL DEFAULT '[]',
      updated_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_scheduled_meals_member_date ON scheduled_meals(member_id, date);
    CREATE INDEX IF NOT EXISTS idx_scheduled_meals_date ON scheduled_meals(date);
    CREATE INDEX IF NOT EXISTS idx_food_portions_food ON food_portions(food_id);
    CREATE INDEX IF NOT EXISTS idx_recipe_ingredients_recipe ON recipe_ingredients(recipe_id);
    CREATE INDEX IF NOT EXISTS idx_shopping_items_list ON shopping_list_items(shopping_list_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_member ON sessions(member_id);
    CREATE INDEX IF NOT EXISTS idx_weight_logs_member ON weight_logs(member_id, date);
    CREATE INDEX IF NOT EXISTS idx_hydration_member_date ON daily_hydration(member_id, date);
  `);

  const now = Date.now();

  // Safe backwards-compatible column upgrades for existing databases
  const foodCols = sqlite.pragma("table_info(foods)") as Array<{ name: string }>;
  const addColIfMissing = (
    table: string,
    cols: Array<{ name: string }>,
    colName: string,
    ddl: string
  ) => {
    if (!cols.some((c) => c.name === colName)) {
      sqlite.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
    }
  };
  addColIfMissing("foods", foodCols, "image_url", "image_url TEXT");
  addColIfMissing("foods", foodCols, "abv_percent", "abv_percent REAL");
  addColIfMissing(
    "foods",
    foodCols,
    "is_pantry_staple",
    "is_pantry_staple INTEGER NOT NULL DEFAULT 0"
  );
  addColIfMissing("foods", foodCols, "estimated_price_gbp", "estimated_price_gbp REAL");
  addColIfMissing("foods", foodCols, "pack_size_base", "pack_size_base REAL");

  const recipeCols = sqlite.pragma("table_info(recipes)") as Array<{ name: string }>;
  addColIfMissing("recipes", recipeCols, "kind", "kind TEXT NOT NULL DEFAULT 'MEAL'");

  const schedCols = sqlite.pragma("table_info(scheduled_meals)") as Array<{ name: string }>;
  addColIfMissing(
    "scheduled_meals",
    schedCols,
    "is_leftover",
    "is_leftover INTEGER NOT NULL DEFAULT 0"
  );
  addColIfMissing(
    "scheduled_meals",
    schedCols,
    "extra_cook_servings",
    "extra_cook_servings REAL NOT NULL DEFAULT 0"
  );
  addColIfMissing(
    "scheduled_meals",
    schedCols,
    "is_counter_tally",
    "is_counter_tally INTEGER NOT NULL DEFAULT 0"
  );
  addColIfMissing(
    "scheduled_meals",
    schedCols,
    "is_ad_hoc",
    "is_ad_hoc INTEGER NOT NULL DEFAULT 0"
  );

  const shopCols = sqlite.pragma("table_info(shopping_list_items)") as Array<{ name: string }>;
  addColIfMissing(
    "shopping_list_items",
    shopCols,
    "is_pantry_staple",
    "is_pantry_staple INTEGER NOT NULL DEFAULT 0"
  );
  addColIfMissing(
    "shopping_list_items",
    shopCols,
    "estimated_cost_gbp",
    "estimated_cost_gbp REAL"
  );

  // Seed household settings
  const hasSettings = sqlite.prepare("SELECT COUNT(*) as c FROM household_settings").get() as { c: number };
  if (hasSettings.c === 0) {
    sqlite
      .prepare("INSERT INTO household_settings (id, household_name, updated_at) VALUES (1, 'Our Family', ?)")
      .run(now);
  }

  // Seed default aisles and starter foods only once (when aisles table is empty)
  const hasAisles = sqlite.prepare("SELECT COUNT(*) as c FROM aisle_categories").get() as { c: number };
  if (hasAisles.c === 0) {
    const insertAisle = sqlite.prepare(
      "INSERT INTO aisle_categories (id, name, sort_order, icon) VALUES (?, ?, ?, ?)"
    );
    const insertFood = sqlite.prepare(`
      INSERT INTO foods (
        id, name, brand, source, external_id, base_unit, kcal_per_100,
        default_portion_label, default_portion_amount, aisle_category_id,
        allergen_tags_json, notes, created_by_member_id, created_at
      ) VALUES (?, ?, ?, 'CUSTOM', NULL, ?, ?, ?, ?, ?, ?, NULL, NULL, ?)
    `);
    const insertPortion = sqlite.prepare(`
      INSERT INTO food_portions (id, food_id, label, amount_in_base_unit, is_default)
      VALUES (?, ?, ?, ?, ?)
    `);

    const seedTx = sqlite.transaction(() => {
      for (const a of DEFAULT_AISLES) {
        insertAisle.run(a.id, a.name, a.sortOrder, a.icon);
      }
      for (const f of STARTER_FOODS) {
        insertFood.run(
          f.id,
          f.name,
          f.brand,
          f.baseUnit,
          f.kcalPer100,
          f.defaultPortionLabel,
          f.defaultPortionAmount,
          f.aisleCategoryId,
          JSON.stringify(f.allergens),
          now
        );
        for (const p of f.portions) {
          insertPortion.run(p.id, f.id, p.label, p.amount, p.isDefault);
        }
      }
    });
    seedTx();
  }

  // Idempotently ensure brew/drink/alcohol/snack staples exist (safe on existing databases)
  const insertFoodIgnore = sqlite.prepare(`
    INSERT OR IGNORE INTO foods (
      id, name, brand, source, external_id, base_unit, kcal_per_100,
      default_portion_label, default_portion_amount, aisle_category_id,
      allergen_tags_json, notes, created_by_member_id, created_at
    ) VALUES (?, ?, ?, 'CUSTOM', NULL, ?, ?, ?, ?, ?, ?, NULL, NULL, ?)
  `);
  const insertPortionIgnore = sqlite.prepare(`
    INSERT OR IGNORE INTO food_portions (id, food_id, label, amount_in_base_unit, is_default)
    VALUES (?, ?, ?, ?, ?)
  `);
  const seedDrinksTx = sqlite.transaction(() => {
    for (const f of DRINK_AND_SNACK_STAPLES) {
      insertFoodIgnore.run(
        f.id,
        f.name,
        f.brand,
        f.baseUnit,
        f.kcalPer100,
        f.defaultPortionLabel,
        f.defaultPortionAmount,
        f.aisleCategoryId,
        JSON.stringify(f.allergens),
        now
      );
      for (const p of f.portions) {
        insertPortionIgnore.run(p.id, f.id, p.label, p.amount, p.isDefault);
      }
    }
  });
  seedDrinksTx();

  // Populate default ABV% on seeded alcoholic drinks & pantry staple flag on oils/sugars/tea/coffee (only when unset)
  const setAbv = sqlite.prepare(
    "UPDATE foods SET abv_percent = ? WHERE id = ? AND abv_percent IS NULL"
  );
  setAbv.run(40, "food-jack-daniels");
  setAbv.run(40, "food-gin");
  setAbv.run(13, "food-red-wine");
  setAbv.run(12, "food-white-wine");
  setAbv.run(4.5, "food-lager");

  const setPantry = sqlite.prepare(
    "UPDATE foods SET is_pantry_staple = 1 WHERE id = ? AND is_pantry_staple = 0"
  );
  for (const stapleId of [
    "food-olive-oil",
    "food-brown-sugar",
    "food-white-sugar",
    "food-tea-bag",
    "food-decaf-coffee",
    "food-instant-coffee",
  ]) {
    setPantry.run(stapleId);
  }
}
