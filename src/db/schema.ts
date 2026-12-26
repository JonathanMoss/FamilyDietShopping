import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";

export const householdSettings = sqliteTable("household_settings", {
  id: integer("id").primaryKey(),
  householdName: text("household_name").notNull().default("Our Family"),
  updatedAt: integer("updated_at").notNull(),
});

export const members = sqliteTable("members", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  avatarColor: text("avatar_color").notNull().default("#0f766e"),
  role: text("role").notNull().default("MEMBER"), // ADMIN | MEMBER | MANAGED
  username: text("username").unique(),
  passwordHash: text("password_hash"),

  // TDEE & Calorie fields
  sex: text("sex").notNull().default("OTHER"), // MALE | FEMALE | OTHER
  birthYear: integer("birth_year").notNull().default(1990),
  heightCm: real("height_cm").notNull().default(170),
  weightKg: real("weight_kg").notNull().default(70),
  activityLevel: text("activity_level").notNull().default("MODERATE"), // SEDENTARY | LIGHT | MODERATE | ACTIVE | VERY_ACTIVE
  goalType: text("goal_type").notNull().default("MAINTAIN"), // LOSE | MAINTAIN | GAIN
  goalDeltaKcal: integer("goal_delta_kcal").notNull().default(0),
  dailyKcalTarget: integer("daily_kcal_target").notNull().default(2000),
  manualTargetOverride: integer("manual_target_override").notNull().default(0),

  // Dietary profile
  dietType: text("diet_type").notNull().default("OMNIVORE"),
  allergiesJson: text("allergies_json").notNull().default("[]"),
  dislikesJson: text("dislikes_json").notNull().default("[]"),
  dietaryNotes: text("dietary_notes").notNull().default(""),

  // Eating & Fasting Schedule
  fastingEnabled: integer("fasting_enabled").notNull().default(0),
  fastingPreset: text("fasting_preset").notNull().default("16:8"),
  eatingWindowStart: text("eating_window_start").notNull().default("12:00"),
  eatingWindowEnd: text("eating_window_end").notNull().default("20:00"),
  defaultMealSlotsJson: text("default_meal_slots_json")
    .notNull()
    .default(
      JSON.stringify([
        { label: "Breakfast", time: "08:00" },
        { label: "Lunch", time: "13:00" },
        { label: "Dinner", time: "18:30" },
      ])
    ),

  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const sessions = sqliteTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  memberId: text("member_id")
    .notNull()
    .references(() => members.id, { onDelete: "cascade" }),
  expiresAt: integer("expires_at").notNull(),
  createdAt: integer("created_at").notNull(),
});

export const aisleCategories = sqliteTable("aisle_categories", {
  id: text("id").primaryKey(),
  name: text("name").notNull().unique(),
  sortOrder: integer("sort_order").notNull().default(0),
  icon: text("icon").notNull().default("shopping-basket"),
});

export const foods = sqliteTable("foods", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  brand: text("brand"),
  source: text("source").notNull().default("CUSTOM"), // CUSTOM | OPEN_FOOD_FACTS | USDA
  externalId: text("external_id"),
  baseUnit: text("base_unit").notNull().default("g"), // g | ml
  kcalPer100: real("kcal_per_100").notNull().default(0),
  defaultPortionLabel: text("default_portion_label"),
  defaultPortionAmount: real("default_portion_amount"),
  aisleCategoryId: text("aisle_category_id").references(() => aisleCategories.id, {
    onDelete: "set null",
  }),
  imageUrl: text("image_url"),
  abvPercent: real("abv_percent"),
  isPantryStaple: integer("is_pantry_staple").notNull().default(0),
  estimatedPriceGbp: real("estimated_price_gbp"),
  packSizeBase: real("pack_size_base"),
  allergenTagsJson: text("allergen_tags_json").notNull().default("[]"),
  notes: text("notes"),
  createdByMemberId: text("created_by_member_id"),
  createdAt: integer("created_at").notNull(),
});

export const foodPortions = sqliteTable("food_portions", {
  id: text("id").primaryKey(),
  foodId: text("food_id")
    .notNull()
    .references(() => foods.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  amountInBaseUnit: real("amount_in_base_unit").notNull(),
  isDefault: integer("is_default").notNull().default(0),
});

export const recipes = sqliteTable("recipes", {
  id: text("id").primaryKey(),
  kind: text("kind").notNull().default("MEAL"), // MEAL | SNACK | BEVERAGE | ALCOHOL
  title: text("title").notNull(),
  description: text("description"),
  instructions: text("instructions"),
  servings: real("servings").notNull().default(2),
  prepMinutes: integer("prep_minutes").notNull().default(10),
  cookMinutes: integer("cook_minutes").notNull().default(20),
  tagsJson: text("tags_json").notNull().default("[]"),
  dietTagsJson: text("diet_tags_json").notNull().default("[]"),
  cachedKcalPerServing: real("cached_kcal_per_serving").notNull().default(0),
  createdByMemberId: text("created_by_member_id"),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const recipeIngredients = sqliteTable("recipe_ingredients", {
  id: text("id").primaryKey(),
  recipeId: text("recipe_id")
    .notNull()
    .references(() => recipes.id, { onDelete: "cascade" }),
  foodId: text("food_id")
    .notNull()
    .references(() => foods.id, { onDelete: "cascade" }),
  quantity: real("quantity").notNull(),
  unit: text("unit").notNull().default("g"), // g | kg | ml | L | tsp | tbsp | piece | portion
  foodPortionId: text("food_portion_id").references(() => foodPortions.id, {
    onDelete: "set null",
  }),
  notes: text("notes"),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const sharedMeals = sqliteTable("shared_meals", {
  id: text("id").primaryKey(),
  date: text("date").notNull(), // YYYY-MM-DD
  mealTime: text("meal_time").notNull(), // HH:MM
  slotLabel: text("slot_label").notNull().default("Dinner"),
  recipeId: text("recipe_id").references(() => recipes.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  notes: text("notes"),
  createdByMemberId: text("created_by_member_id"),
  createdAt: integer("created_at").notNull(),
});

export const scheduledMeals = sqliteTable("scheduled_meals", {
  id: text("id").primaryKey(),
  memberId: text("member_id")
    .notNull()
    .references(() => members.id, { onDelete: "cascade" }),
  date: text("date").notNull(), // YYYY-MM-DD
  mealTime: text("meal_time").notNull(), // HH:MM
  slotLabel: text("slot_label").notNull().default("Meal"),
  sharedMealId: text("shared_meal_id").references(() => sharedMeals.id, {
    onDelete: "cascade",
  }),
  recipeId: text("recipe_id").references(() => recipes.id, { onDelete: "set null" }),
  foodId: text("food_id").references(() => foods.id, { onDelete: "set null" }),
  foodPortionId: text("food_portion_id").references(() => foodPortions.id, {
    onDelete: "set null",
  }),
  portionAmount: real("portion_amount"),
  portionUnit: text("portion_unit"),
  portionMultiplier: real("portion_multiplier").notNull().default(1.0),
  customTitle: text("custom_title"),
  customKcal: real("custom_kcal"),
  isCompleted: integer("is_completed").notNull().default(0),
  isLeftover: integer("is_leftover").notNull().default(0),
  extraCookServings: real("extra_cook_servings").notNull().default(0),
  isCounterTally: integer("is_counter_tally").notNull().default(0),
  isAdHoc: integer("is_ad_hoc").notNull().default(0),
  notes: text("notes"),
  createdAt: integer("created_at").notNull(),
});

export const weightLogs = sqliteTable("weight_logs", {
  id: text("id").primaryKey(),
  memberId: text("member_id")
    .notNull()
    .references(() => members.id, { onDelete: "cascade" }),
  date: text("date").notNull(), // YYYY-MM-DD
  weightKg: real("weight_kg").notNull(),
  notes: text("notes"),
  createdAt: integer("created_at").notNull(),
});

export const dailyHydration = sqliteTable("daily_hydration", {
  id: text("id").primaryKey(),
  memberId: text("member_id")
    .notNull()
    .references(() => members.id, { onDelete: "cascade" }),
  date: text("date").notNull(), // YYYY-MM-DD
  waterGlasses: integer("water_glasses").notNull().default(0),
  waterGoal: integer("water_goal").notNull().default(8),
  updatedAt: integer("updated_at").notNull(),
});

export const dietTemplates = sqliteTable("diet_templates", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  durationDays: integer("duration_days").notNull().default(7), // 1 or 7
  dietType: text("diet_type"),
  targetKcal: integer("target_kcal"),
  createdByMemberId: text("created_by_member_id"),
  createdAt: integer("created_at").notNull(),
});

export const dietTemplateItems = sqliteTable("diet_template_items", {
  id: text("id").primaryKey(),
  templateId: text("template_id")
    .notNull()
    .references(() => dietTemplates.id, { onDelete: "cascade" }),
  dayOffset: integer("day_offset").notNull().default(0), // 0..6
  mealTime: text("meal_time").notNull().default("12:00"),
  slotLabel: text("slot_label").notNull().default("Meal"),
  recipeId: text("recipe_id").references(() => recipes.id, { onDelete: "set null" }),
  foodId: text("food_id").references(() => foods.id, { onDelete: "set null" }),
  foodPortionId: text("food_portion_id").references(() => foodPortions.id, {
    onDelete: "set null",
  }),
  portionAmount: real("portion_amount"),
  portionUnit: text("portion_unit"),
  portionMultiplier: real("portion_multiplier").notNull().default(1.0),
  customTitle: text("custom_title"),
  customKcal: real("custom_kcal"),
});

export const shoppingLists = sqliteTable("shopping_lists", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  startDate: text("start_date").notNull(),
  endDate: text("end_date").notNull(),
  memberIdsJson: text("member_ids_json").notNull().default("[]"),
  createdByMemberId: text("created_by_member_id"),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const shoppingListItems = sqliteTable("shopping_list_items", {
  id: text("id").primaryKey(),
  shoppingListId: text("shopping_list_id")
    .notNull()
    .references(() => shoppingLists.id, { onDelete: "cascade" }),
  foodId: text("food_id").references(() => foods.id, { onDelete: "set null" }),
  displayName: text("display_name").notNull(),
  brand: text("brand"),
  quantity: real("quantity").notNull().default(1),
  unit: text("unit").notNull().default("piece"),
  displayQuantity: text("display_quantity").notNull(),
  aisleCategoryId: text("aisle_category_id").references(() => aisleCategories.id, {
    onDelete: "set null",
  }),
  isChecked: integer("is_checked").notNull().default(0),
  checkedByMemberId: text("checked_by_member_id"),
  isManual: integer("is_manual").notNull().default(0),
  isPantryStaple: integer("is_pantry_staple").notNull().default(0),
  estimatedCostGbp: real("estimated_cost_gbp"),
  sourceBreakdownJson: text("source_breakdown_json").notNull().default("[]"),
  updatedAt: integer("updated_at").notNull(),
});
