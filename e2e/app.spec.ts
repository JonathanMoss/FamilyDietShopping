import { expect, test } from "@playwright/test";

test.describe.serial("Family Diet & Shopping — End-to-End Browser Flow", () => {
  test("1. Completes first-run setup wizard and enters Today dashboard", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/setup/);

    await page.getByPlaceholder("e.g. The Moss Family").fill("The Test Family");
    await page.getByPlaceholder("e.g. Alex", { exact: true }).fill("Alex");
    await page.getByPlaceholder("e.g. alex", { exact: true }).fill("alex");
    await page.locator('input[type="password"]').fill("password123");
    await page.getByRole("button", { name: /Create Admin & Enter App/i }).click();

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByText("Daily Calorie Budget")).toBeVisible();
    await expect(page.getByText("Beverage & Snack Bank")).toBeVisible();
  });

  test("2. Logs weigh-ins on Profile & renders interactive Weight History SVG graph", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.locator("#login-username").fill("alex");
    await page.locator("#login-password").fill("password123");
    await page.getByRole("button", { name: /Sign In/i }).click();
    await expect(page).toHaveURL(/\/$/);

    await page.goto("/profile");
    await expect(page.getByText("Weight Check-In History")).toBeVisible();

    const dateInput = page.locator('input[type="date"]').first();
    const weightInput = page.getByPlaceholder("Weight (kg)");
    const logBtn = page.getByRole("button", { name: /^Log$/ });

    await dateInput.fill("2026-12-01");
    await weightInput.fill("82.4");
    await logBtn.click();
    await expect(page.getByText("82.4 kg").first()).toBeVisible();

    await dateInput.fill("2026-12-15");
    await weightInput.fill("81.1");
    await logBtn.click();
    await expect(page.getByText("81.1 kg").first()).toBeVisible();

    await expect(page.getByRole("img", { name: "Weight history chart" })).toBeVisible();
    await expect(page.getByText("-1.3 kg").first()).toBeVisible();
  });

  test("3. Creates custom branded food, builds Go-To Drink, and verifies 2-key UK Lookup UI", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.locator("#login-username").fill("alex");
    await page.locator("#login-password").fill("password123");
    await page.getByRole("button", { name: /Sign In/i }).click();
    await expect(page).toHaveURL(/\/$/);

    await page.goto("/recipes");

    // Create custom branded food with per-serving kcal
    await page.getByRole("button", { name: /New Custom Food \/ Brand/i }).click();
    await page.getByPlaceholder("e.g. Baked Beans, Protein Yogurt").fill("Baked Beans");
    await page.getByPlaceholder("e.g. Heinz, Fage, Alpro").fill("Heinz");
    await page.getByRole("button", { name: /Save Food Item/i }).click();

    await page.getByRole("button", { name: /Foods & Brands/i }).click();
    await expect(page.getByText("Baked Beans").first()).toBeVisible();
    await expect(page.getByText("Heinz").first()).toBeVisible();

    // Build a Go-To Alcoholic Drink: Double JD & Pepsi Max
    await page.getByRole("button", { name: /New Drink \/ Snack/i }).click();
    await page.getByRole("button", { name: /Alcoholic Drink/i }).click();
    await page
      .getByPlaceholder(/Double JD & Pepsi Max/i)
      .fill("Double JD & Pepsi Max");
    await page.getByRole("button", { name: /Tennessee Whiskey/i }).click();
    await page.getByRole("button", { name: /Pepsi Max/i }).click();
    await page.getByRole("button", { name: /Save Go-To Item/i }).click();

    await expect(page.getByText("Double JD & Pepsi Max").first()).toBeVisible();

    // Check External Lookup 2-key UK Shop pills render cleanly
    await page.getByRole("button", { name: /External Lookup/i }).click();
    await expect(page.getByRole("button", { name: "Aldi" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Tesco" })).toBeVisible();
  });

  test("4. Uses Today +1 Beverage Bank, Water Counter, Eating Out modal, and inline kcal edit", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.locator("#login-username").fill("alex");
    await page.locator("#login-password").fill("password123");
    await page.getByRole("button", { name: /Sign In/i }).click();
    await expect(page).toHaveURL(/\/$/);

    // Compact Weight Trend preview visible from Test 2
    await expect(page.getByText(/Weight Trend — 81.1 kg/i)).toBeVisible();

    // Tap +1 twice on Double JD & Pepsi Max in Beverage & Snack Bank
    const addDrinkBtn = page.getByRole("button", {
      name: /Add one Double JD & Pepsi Max/i,
    });
    await addDrinkBtn.click();
    await expect(page.getByText(/1u\b|2u\b/).first()).toBeVisible();
    await addDrinkBtn.click();

    // Increment Water Today
    await page.getByRole("button", { name: /Add glass of water/i }).click();
    await expect(page.getByText("0.25 L / 2.0 L")).toBeVisible();

    // Log Eating Out / Ad-Hoc Meal
    await page.getByRole("button", { name: /Eating Out \/ Ad-Hoc/i }).first().click();
    await page.getByPlaceholder(/Chinese Takeaway/i).fill("Chinese Takeaway");
    await page.getByRole("button", { name: /^Log Meal$/ }).click();
    await expect(page.getByText("Chinese Takeaway").first()).toBeVisible();

    // Update Eating Out calories inline from 850 -> 1100
    await page.getByRole("button", { name: /850 kcal/i }).click();
    const kcalEditInput = page.locator('form input[type="number"]').first();
    await kcalEditInput.fill("1100");
    await page.getByRole("button", { name: /^Save$/ }).click();
    await expect(page.getByText("1100 kcal").first()).toBeVisible();
  });

  test("5. Generates merged Family Shopping List, adds manual item, and checks off", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.locator("#login-username").fill("alex");
    await page.locator("#login-password").fill("password123");
    await page.getByRole("button", { name: /Sign In/i }).click();
    await expect(page).toHaveURL(/\/$/);

    await page.goto("/shopping");
    await page.getByRole("button", { name: /Generate from Schedule/i }).click();
    await page.getByRole("button", { name: /^Generate List$/ }).click();

    // Should contain drinks from Beverage & Snack Bank, and NOT "Chinese Takeaway"
    await expect(page.getByText("Pepsi Max").first()).toBeVisible();
    await expect(page.getByText("Chinese Takeaway")).toHaveCount(0);

    // Add manual item and tick it off
    await page.getByPlaceholder(/Add extra item/i).fill("Kitchen Roll");
    await page.getByRole("button", { name: /^Add$/ }).click();
    await expect(page.getByText("Kitchen Roll").first()).toBeVisible();

    await page.getByRole("button", { name: /Kitchen Roll/i }).click();
    await expect(page.getByText(/1 of \d+ items ticked/i)).toBeVisible();
  });
});
