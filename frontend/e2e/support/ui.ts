import { expect, type Page } from '@playwright/test';
import { uniquePhone, USER_PASSWORD } from './env';

/** UI helpers for workflows that are themselves under test. */

export async function loginViaUi(page: Page, phone: string, password: string): Promise<void> {
  await page.goto('/login');
  await page.getByLabel(/Telefon raqami/i).fill(phone);
  await page.getByLabel(/^Parol$/i).fill(password);
  await page.getByRole('button', { name: /Kirish/i }).click();
  await expect(page).toHaveURL(/\/profile/);
  await expect(page.getByRole('button', { name: 'Chiqish' }).first()).toBeVisible();
}

export interface RegisterFormValues {
  firstName: string;
  lastName: string;
  phone: string;
  password?: string;
}

export async function registerViaUi(
  page: Page,
  values: RegisterFormValues = { firstName: 'E2E', lastName: 'UiUser', phone: uniquePhone() },
): Promise<Required<RegisterFormValues>> {
  const password = values.password ?? USER_PASSWORD;
  await page.goto('/register');
  await page.getByLabel(/Ism/i).fill(values.firstName);
  await page.getByLabel(/Familiya/i).fill(values.lastName);
  await page.getByLabel(/Telefon raqami/i).fill(values.phone);
  await page.getByLabel(/^Parol$/i).fill(password);
  await page.getByLabel(/Parolni tasdiqlash/i).fill(password);
  await page.getByRole('button', { name: /Ro‘yxatdan o‘tish/i }).click();
  await expect(page).toHaveURL(/\/profile/);
  return { ...values, phone: values.phone, password };
}

export async function logoutViaUi(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Chiqish' }).first().click();
  await expect(page).toHaveURL(/\/login/);
}

/** Select the first real region option once options have loaded. */
export async function selectRegionAndDistrict(page: Page): Promise<void> {
  const region = page.getByRole('combobox', { name: /Viloyat/ });
  await expect.poll(async () => region.locator('option').count()).toBeGreaterThan(1);
  await region.selectOption({ index: 1 });
  const district = page.getByRole('combobox', { name: /Tuman/ });
  await expect.poll(async () => district.locator('option').count()).toBeGreaterThan(1);
  await district.selectOption({ index: 1 });
}

/** Fail loudly on horizontal page overflow at the current viewport. */
export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    return doc.scrollWidth - doc.clientWidth;
  });
  expect(overflow, 'page must not overflow horizontally').toBeLessThanOrEqual(1);
}
