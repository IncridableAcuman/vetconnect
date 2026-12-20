export type RoleName = 'USER' | 'PROVIDER' | 'ADMIN';

export type AccountStatus = 'ACTIVE' | 'BLOCKED';

export interface AuthUser {
  id: string;
  phoneNumber: string;
  email: string | null;
  firstName: string;
  lastName: string;
  accountStatus: AccountStatus;
  roles: RoleName[];
  createdAt: string;
  updatedAt: string;
}

export interface AuthSessionData {
  accessToken: string;
  tokenType: string;
  expiresInSeconds: number;
  user: AuthUser;
}

export interface LoginInput {
  phoneNumber: string;
  password: string;
}

export interface RegisterInput {
  phoneNumber: string;
  password: string;
  firstName: string;
  lastName: string;
  email?: string;
}

export interface UpdateProfileInput {
  firstName: string;
  lastName: string;
  email?: string;
}

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export interface ForgotPasswordInput {
  email: string;
}

export interface ResetPasswordInput {
  token: string;
  newPassword: string;
  confirmPassword: string;
}
