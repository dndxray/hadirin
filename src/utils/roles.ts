import type { Role } from '@/types/attendance';

type RoleOwner = { role?: unknown; roles?: unknown } | null | undefined;

const ALLOWED_ROLES: Role[] = ['praktikan', 'asprak', 'aslab', 'asisten'];

function isValidRole(value: unknown): value is Role {
  return typeof value === 'string' && ALLOWED_ROLES.includes(value as Role);
}

export function roleList(owner: RoleOwner): Role[] {
  const result = new Set<Role>();

  if (isValidRole(owner?.role)) {
    result.add(owner.role);
  }

  if (Array.isArray(owner?.roles)) {
    owner.roles.forEach((item) => {
      if (isValidRole(item)) result.add(item);
    });
  }

  return Array.from(result);
}

export function hasRole(owner: RoleOwner, role: Role): boolean {
  const list = roleList(owner);
  if (list.includes(role)) return true;
  if (role === 'asprak' || role === 'asisten') {
    return list.includes('asprak') || list.includes('asisten');
  }
  return false;
}

export function roleLabel(role: Role): string {
  switch (role) {
    case 'aslab':
      return 'Aslab';
    case 'asprak':
      return 'Asprak';
    case 'asisten':
      return 'Asisten';
    default:
      return 'Praktikan';
  }
}