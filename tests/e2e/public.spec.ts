import { test, expect } from "@playwright/test";

test.describe("public catalogue", () => {
  test("home page presents the hero and featured fields", async ({ page }) => {
    await page.goto("/");

    await expect(page).toHaveTitle(/PlayZone/i);
    await expect(page.getByRole("heading", { level: 1, name: /Trouvez le terrain parfait/i })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Les terrains les plus demandés/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /Tout explorer/i })).toBeVisible();

    // At least one seeded demonstration field should be rendered.
    await expect(page.getByRole("link", { name: "Réserver" }).first()).toBeVisible();
  });

  test("fields catalogue lists results and opens a field detail page", async ({ page }) => {
    await page.goto("/fields");

    await expect(page.getByRole("heading", { level: 1, name: "Tous les terrains" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Filtres" })).toBeVisible();

    const firstBookLink = page.getByRole("link", { name: "Réserver" }).first();
    await expect(firstBookLink).toBeVisible();
    await firstBookLink.click();

    await expect(page).toHaveURL(/\/fields\/[a-z0-9-]+/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Réserver ce terrain" })).toBeVisible();
  });

  test("filters can be submitted with a city", async ({ page }) => {
    await page.goto("/fields");

    const citySelect = page.locator("#filter-city");
    await citySelect.selectOption({ index: 1 });
    await page.getByRole("button", { name: "Appliquer" }).click();

    await expect(page).toHaveURL(/\/fields\?.*city=/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });
});

test.describe("authentication", () => {
  test("login page exposes the form and demo accounts", async ({ page }) => {
    await page.goto("/login");

    await expect(page.getByRole("heading", { level: 1, name: "Se connecter" })).toBeVisible();
    await expect(page.getByLabel("Adresse e-mail")).toBeVisible();
    await expect(page.getByLabel("Mot de passe", { exact: true })).toBeVisible();
    await expect(page.getByText("client@playzone.ma")).toBeVisible();
  });

  test("a demo customer can sign in and reach their bookings", async ({ page }) => {
    await page.goto("/login?callbackUrl=/my-bookings");

    await page.getByLabel("Adresse e-mail").fill("client@playzone.ma");
    await page.getByLabel("Mot de passe", { exact: true }).fill("PlayZone123!");
    await page.getByRole("button", { name: /Se connecter/i }).click();

    await expect(page).toHaveURL(/\/my-bookings/);
    await expect(page.getByRole("heading", { level: 1, name: /Mes réservations/i })).toBeVisible();
  });

  test("invalid credentials show a French error message", async ({ page }) => {
    await page.goto("/login");

    await page.getByLabel("Adresse e-mail").fill("nobody@playzone.ma");
    await page.getByLabel("Mot de passe", { exact: true }).fill("wrong-password");
    await page.getByRole("button", { name: /Se connecter/i }).click();

    await expect(page.getByText("Adresse e-mail ou mot de passe incorrect.")).toBeVisible();
  });
});

test.describe("mobile navigation", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the mobile menu opens and links to the catalogue", async ({ page }) => {
    await page.goto("/");

    const header = page.locator("header").first();
    await header.locator("summary").click();

    const mobileNav = page.getByRole("navigation", { name: "Navigation mobile" });
    await expect(mobileNav).toBeVisible();
    await expect(mobileNav.getByRole("link", { name: "Terrains" })).toBeVisible();

    await mobileNav.getByRole("link", { name: "Terrains" }).click();
    await expect(page).toHaveURL(/\/fields/);
    await expect(page.getByRole("heading", { level: 1, name: "Tous les terrains" })).toBeVisible();

    const overflows = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflows).toBe(false);
  });
});
