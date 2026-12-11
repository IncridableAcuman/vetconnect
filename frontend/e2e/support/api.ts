import { expect, type APIRequestContext } from '@playwright/test';
import { ADMIN_PASSWORD, ADMIN_PHONE, API_BASE_URL, USER_PASSWORD, uniqueName, uniquePhone } from './env';

/**
 * API-based test-data helpers. Used ONLY for prerequisite data that is not
 * the workflow under test (e.g. granting PROVIDER role before testing the
 * veterinary UI). Workflows under test always go through the real UI.
 * Every helper asserts its own HTTP contract, so setup failures are loud.
 */
export interface ApiUser {
  id: string;
  phone: string;
  password: string;
  accessToken: string;
  expiresInSeconds: number;
}

function authHeaders(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
}

async function unwrap<T>(response: { ok(): boolean; status(): number; json(): Promise<unknown> }): Promise<T> {
  const body = (await response.json()) as { data: T };
  expect(response.ok(), `API call failed with ${response.status()}: ${JSON.stringify(body)}`).toBeTruthy();
  return body.data;
}

export async function registerUserViaApi(
  request: APIRequestContext,
  names: { firstName?: string; lastName?: string } = {},
): Promise<ApiUser> {
  const phone = uniquePhone();
  const data = await unwrap<{
    accessToken: string;
    expiresInSeconds: number;
    user: { id: string };
  }>(
    await request.post(`${API_BASE_URL}/auth/register`, {
      data: {
        phoneNumber: phone,
        password: USER_PASSWORD,
        firstName: names.firstName ?? 'E2E',
        lastName: names.lastName ?? 'User',
        email: '',
      },
    }),
  );
  return {
    id: data.user.id,
    phone,
    password: USER_PASSWORD,
    accessToken: data.accessToken,
    expiresInSeconds: data.expiresInSeconds,
  };
}

export async function loginViaApi(
  request: APIRequestContext,
  phone: string,
  password: string,
): Promise<ApiUser> {
  const data = await unwrap<{
    accessToken: string;
    expiresInSeconds: number;
    user: { id: string };
  }>(
    await request.post(`${API_BASE_URL}/auth/login`, {
      data: { phoneNumber: phone, password },
    }),
  );
  return {
    id: data.user.id,
    phone,
    password,
    accessToken: data.accessToken,
    expiresInSeconds: data.expiresInSeconds,
  };
}

export async function adminToken(request: APIRequestContext): Promise<string> {
  const admin = await loginViaApi(request, ADMIN_PHONE, ADMIN_PASSWORD);
  expect(admin.expiresInSeconds).toBeGreaterThan(0);
  return admin.accessToken;
}

export async function submitProviderApplicationViaApi(
  request: APIRequestContext,
  userToken: string,
): Promise<string> {
  const data = await unwrap<{ id: string }>(
    await request.post(`${API_BASE_URL}/users/me/provider-applications`, {
      headers: authHeaders(userToken),
      data: { applicationNote: 'E2E provider application (setup)' },
    }),
  );
  return data.id;
}

export async function approveProviderApplicationViaApi(
  request: APIRequestContext,
  adminTok: string,
  applicationId: string,
): Promise<void> {
  await unwrap(
    await request.post(`${API_BASE_URL}/admin/identity/provider-applications/${applicationId}/approve`, {
      headers: authHeaders(adminTok),
      data: {},
    }),
  );
}

export async function rejectProviderApplicationViaApi(
  request: APIRequestContext,
  adminTok: string,
  applicationId: string,
  reason: string,
): Promise<void> {
  await unwrap(
    await request.post(`${API_BASE_URL}/admin/identity/provider-applications/${applicationId}/reject`, {
      headers: authHeaders(adminTok),
      data: { reason },
    }),
  );
}

/** Real provider-onboarding flow through the API (setup for provider UIs). */
export async function makeProviderViaApi(request: APIRequestContext, adminTok: string): Promise<ApiUser> {
  const user = await registerUserViaApi(request);
  const applicationId = await submitProviderApplicationViaApi(request, user.accessToken);
  await approveProviderApplicationViaApi(request, adminTok, applicationId);
  return loginViaApi(request, user.phone, user.password);
}

export async function firstRegionAndDistrict(
  request: APIRequestContext,
  token: string,
): Promise<{ regionId: string; districtId: string }> {
  const regions = await unwrap<{ id: string }[]>(
    await request.get(`${API_BASE_URL}/locations/regions`, { headers: authHeaders(token) }),
  );
  expect(regions.length).toBeGreaterThan(0);
  const regionId = regions[0].id;
  const districts = await unwrap<{ id: string }[]>(
    await request.get(`${API_BASE_URL}/locations/regions/${regionId}/districts`, {
      headers: authHeaders(token),
    }),
  );
  expect(districts.length).toBeGreaterThan(0);
  return { regionId, districtId: districts[0].id };
}

export async function createListingViaApi(
  request: APIRequestContext,
  owner: ApiUser,
  title: string,
): Promise<string> {
  const { regionId, districtId } = await firstRegionAndDistrict(request, owner.accessToken);
  const data = await unwrap<{ id: string }>(
    await request.post(`${API_BASE_URL}/my/livestock`, {
      headers: authHeaders(owner.accessToken),
      data: {
        title,
        description: 'E2E listing (setup)',
        livestockType: 'CATTLE',
        breed: 'Holstein',
        gender: 'FEMALE',
        ageInMonths: 24,
        quantity: 2,
        price: 1000000,
        currency: 'UZS',
        regionId,
        districtId,
        address: 'E2E manzil',
        contactPhone: '+998901234567',
      },
    }),
  );
  return data.id;
}

export async function moderateListingViaApi(
  request: APIRequestContext,
  adminTok: string,
  listingId: string,
  action: 'approve' | 'reject',
  reason?: string,
): Promise<void> {
  await unwrap(
    await request.post(`${API_BASE_URL}/admin/livestock/${listingId}/${action}`, {
      headers: authHeaders(adminTok),
      data: action === 'reject' ? { reason: reason ?? 'E2E rejection' } : {},
    }),
  );
}

export async function createVetProfileViaApi(
  request: APIRequestContext,
  provider: ApiUser,
  firstName: string,
): Promise<string> {
  const { regionId, districtId } = await firstRegionAndDistrict(request, provider.accessToken);
  const data = await unwrap<{ id: string }>(
    await request.post(`${API_BASE_URL}/provider/veterinary-profile`, {
      headers: authHeaders(provider.accessToken),
      data: {
        firstName,
        lastName: 'E2EDoctor',
        professionalTitle: 'Dr. vet. med.',
        specialization: 'Cattle',
        experienceYears: 5,
        education: 'Veterinary institute',
        description: 'E2E doctor profile (setup)',
        phone: '+998901234567',
        regionId,
        districtId,
        address: 'E2E address',
      },
    }),
  );
  return data.id;
}

export async function moderateVetProfileViaApi(
  request: APIRequestContext,
  adminTok: string,
  profileId: string,
  action: 'approve' | 'reject',
  reason?: string,
): Promise<void> {
  await unwrap(
    await request.post(`${API_BASE_URL}/admin/veterinarians/${profileId}/${action}`, {
      headers: authHeaders(adminTok),
      data: action === 'reject' ? { reason: reason ?? 'E2E rejection' } : {},
    }),
  );
}

export async function createBranchViaApi(
  request: APIRequestContext,
  provider: ApiUser,
  name: string,
): Promise<string> {
  const { regionId, districtId } = await firstRegionAndDistrict(request, provider.accessToken);
  const data = await unwrap<{ id: string }>(
    await request.post(`${API_BASE_URL}/provider/pharmacies`, {
      headers: authHeaders(provider.accessToken),
      data: {
        name,
        description: 'E2E branch (setup)',
        phone: '+998901234567',
        regionId,
        districtId,
        address: 'E2E address',
        workingHours: '08:00-20:00',
      },
    }),
  );
  return data.id;
}

export async function moderateBranchViaApi(
  request: APIRequestContext,
  adminTok: string,
  branchId: string,
  action: 'approve' | 'reject',
  reason?: string,
): Promise<void> {
  await unwrap(
    await request.post(`${API_BASE_URL}/admin/pharmacies/${branchId}/${action}`, {
      headers: authHeaders(adminTok),
      data: action === 'reject' ? { reason: reason ?? 'E2E rejection' } : {},
    }),
  );
}

export function uniqueTitle(prefix: string): string {
  return uniqueName(prefix);
}
