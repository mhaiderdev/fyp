export const ROLES = [
  'SYSTEM_ADMIN',
  'TRANSPORT_MANAGER',
  'DRIVER',
  'STUDENT_STAFF',
] as const;

export type Role = (typeof ROLES)[number];

export const ACCOUNT_STATUSES = ['ACTIVE', 'DISABLED', 'PENDING'] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export const PERMISSIONS = [
  'users:manage',
  'users:manage_limited',
  'system:configure',
  'buses:manage',
  'routes:manage',
  'trips:manage',
  'emergencies:manage',
  'analytics:view',
  'fees:manage',
  'trips:own_view',
  'trips:own_control',
  'location:own_submit',
  'location:student_submit',
  'passengers:verify_own_trip',
  'profile:own_view',
  'fees:own_view',
  'tracking:view_authorized',
  'boarding:own_history',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  SYSTEM_ADMIN: [
    'users:manage',
    'system:configure',
    'buses:manage',
    'routes:manage',
    'trips:manage',
    'emergencies:manage',
    'analytics:view',
    'fees:manage',
    'tracking:view_authorized',
  ],
  TRANSPORT_MANAGER: [
    'users:manage_limited',
    'buses:manage',
    'routes:manage',
    'trips:manage',
    'emergencies:manage',
    'analytics:view',
    'fees:manage',
    'tracking:view_authorized',
  ],
  DRIVER: [
    'trips:own_view',
    'trips:own_control',
    'location:own_submit',
    'passengers:verify_own_trip',
    'profile:own_view',
  ],
  STUDENT_STAFF: [
    'profile:own_view',
    'fees:own_view',
    'tracking:view_authorized',
    'boarding:own_history',
    'location:student_submit',
  ],
};

export function roleHasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}
