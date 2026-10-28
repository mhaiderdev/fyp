export type Role =
  | 'SYSTEM_ADMIN'
  | 'TRANSPORT_MANAGER'
  | 'DRIVER'
  | 'STUDENT_STAFF';

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  universityId: string | null;
  status: string;
  lastLoginAt?: string | null;
  createdAt?: string;
  phone?: string | null;
  licenseNumber?: string | null;
  busPlateNumber?: string | null;
  busName?: string | null;
  seatCapacity?: number | null;
};

export type AuthResponse = {
  user: AuthUser;
  permissions: string[];
  csrfToken?: string;
};
