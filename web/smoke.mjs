import { chromium, expect } from "@playwright/test";
const browser = await chromium.launch({ channel: "chrome" });
const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
p.setDefaultTimeout(5000);
const click = (name) => p.getByRole("button", { name, exact: true }).click();
const fill = (name, value) =>
  p.locator('input[name="' + name + '"]').fill(value);
try {
  await p.goto(process.argv[2]);
  await click("New to Stashd? Sign Up");
  await fill("name", "Priya");
  await fill("phone", "9999999999");
  await fill("password", "testing123");
  await fill("confirm", "testing123");
  await click("Create Account");
  await p.getByText("Start a shared pool").waitFor();
  await fill("name", "Family Stash");
  await click("Create Pool");
  const poolId = (
    await p
      .locator("main")
      .getByText(/Pool ID ·/)
      .innerText()
  )
    .split("·")[1]
    .trim();
  const guest = await browser.newPage();
  guest.setDefaultTimeout(5000);
  await guest.goto(process.argv[2]);
  await guest.getByText("New to Stashd? Sign Up").click();
  for (const [name, value] of Object.entries({
    name: "Asha",
    phone: "8888888888",
    password: "testing123",
    confirm: "testing123",
  })) {
    await guest.locator('input[name="' + name + '"]').fill(value);
  }
  await guest.getByRole("button", { name: "Create Account" }).click();
  await guest.getByText("Skip for now →").click();
  await guest.getByLabel("Pool ID").fill(poolId);
  await guest.getByText("Request to join").click();
  await guest.getByText(/Request pending/).waitFor();
  await click("Refresh");
  await click("Accept");
  await p.getByRole("button", { name: /Asha/ }).waitFor();
  await guest.getByText("Refresh").click();
  await guest
    .locator("main")
    .getByRole("button", { name: "Family Stash" })
    .click();
  await guest.locator(".hero").waitFor();
  await guest.close();
  await click("Go to dashboard →");
  await click("Family Stash");
  const picker = p.getByRole("dialog");
  await expect(picker).toBeVisible();
  await click("Close");
  await expect(picker).toBeHidden();
  await click("Family Stash");
  await picker.getByRole("button", { name: "Create pool" }).click();
  await fill("name", "Travel");
  await click("Create Pool");
  await click("Travel");
  await picker.getByRole("button", { name: /Family Stash/ }).click();
  await expect(picker).toBeHidden();
  await expect(p.locator(".pool-trigger")).toHaveText("Family Stash");
  await click("Add");
  await p.getByRole("button", { name: /Money In/ }).click();
  await fill("amount", "13000.50");
  await fill("title", "Salary");
  await click("Record Income");
  await p.getByText("Salary", { exact: true }).waitFor();
  await click("Home");
  await expect(p.locator(".hero h1")).toHaveText("₹13,000.5");
  await p.reload();
  await expect(p.locator(".hero h1")).toHaveText("₹13,000.5");
  await click("Sign out");
  await fill("phone", "9999999999");
  await fill("password", "testing123");
  await click("Sign In");
  await expect(p.locator(".hero h1")).toHaveText("₹13,000.5");
  await click("Activity");
  await click("Edit");
  await fill("amount", "2200");
  await click("Save changes");
  await click("Home");
  await expect(p.locator(".hero h1")).toHaveText("₹2,200");
  await click("Activity");
  p.on("dialog", (d) => d.accept());
  await click("Delete");
  await p.getByText("No transactions yet.").waitFor();
  await click("Family Stash");
  await click("Pool settings");
  await fill("name", "Home Fund");
  await click("Save settings");
  await click("Home Fund");
  await click("Edit profile");
  await fill("name", "Priya S");
  await click("Save profile");
  await p.getByText("Priya S (You)").waitFor();
  await click("Home Fund");
  await click("Pool settings");
  await p.getByText("Delete pool", { exact: true }).click();
  await fill("confirm", "Home Fund");
  await click("Delete pool permanently");
  await expect(p.locator(".pool-trigger")).toHaveText("Travel");
} catch (e) {
  console.log((await p.locator("body").innerText()).slice(0, 400));
  throw e;
} finally {
  await browser.close();
}
