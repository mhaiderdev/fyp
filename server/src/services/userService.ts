import type { Role } from '../types/roles.js';
import { Bus } from '../models/Bus.js';
import { DriverProfile } from '../models/DriverProfile.js';
import { StudentStaffProfile } from '../models/StudentStaffProfile.js';
import { User } from '../models/User.js';
import type { CreateUserInput } from '../validators/authValidators.js';
import { AppError } from '../utils/errors.js';
import { hashPassword } from '../utils/password.js';
import { writeAuditLog } from '../utils/audit.js';
import { normalizePunjabPlate } from '../utils/plate.js';
import { normalizeRollNumber } from '../utils/rollNumber.js';

const MANAGER_CREATABLE_ROLES: Role[] = ['DRIVER', 'STUDENT_STAFF'];
const ADMIN_CREATABLE_ROLES: Role[] = [
  'SYSTEM_ADMIN',
  'TRANSPORT_MANAGER',
  'DRIVER',
  'STUDENT_STAFF',
];

export function createUserService() {
  async function assertUniqueIdentifiers(input: {
    email: string;
    universityId?: string;
    licenseNumber?: string;
    busPlateNumber?: string;
  }) {
    const existingEmail = await User.findOne({ email: input.email.toLowerCase() });
    if (existingEmail) {
      throw new AppError('An account with this login already exists', 409, 'DUPLICATE_ACCOUNT');
    }

    if (input.universityId) {
      const roll = normalizeRollNumber(input.universityId);
      const existingUniversity = await User.findOne({ universityId: roll });
      if (existingUniversity) {
        throw new AppError(
          'An account with this university identifier already exists',
          409,
          'DUPLICATE_UNIVERSITY_ID',
        );
      }
    }

    if (input.licenseNumber) {
      const existingLicense = await DriverProfile.findOne({
        licenseNumber: input.licenseNumber.toUpperCase(),
      });
      if (existingLicense) {
        throw new AppError(
          'A driver profile with this license number already exists',
          409,
          'DUPLICATE_LICENSE',
        );
      }
    }

    if (input.busPlateNumber) {
      const plate = normalizePunjabPlate(input.busPlateNumber);
      const plateTaken =
        (await Bus.findOne({ registrationNumber: plate })) ||
        (await DriverProfile.findOne({ busRegistrationNumber: plate }));
      if (plateTaken) {
        throw new AppError('This bus plate number is already registered', 409, 'DUPLICATE_PLATE');
      }
    }
  }

  function assertCanCreateRole(actorRole: Role, targetRole: Role) {
    if (actorRole === 'SYSTEM_ADMIN') {
      if (!ADMIN_CREATABLE_ROLES.includes(targetRole)) {
        throw new AppError('Invalid role', 400, 'INVALID_ROLE');
      }
      return;
    }

    if (actorRole === 'TRANSPORT_MANAGER') {
      if (!MANAGER_CREATABLE_ROLES.includes(targetRole)) {
        throw new AppError(
          'Transport managers may only create driver or student/staff accounts',
          403,
          'FORBIDDEN',
        );
      }
      return;
    }

    throw new AppError('You do not have permission for this action', 403, 'FORBIDDEN');
  }

  async function createUser(actor: { userId: string; role: Role }, input: CreateUserInput, ip?: string) {
    assertCanCreateRole(actor.role, input.role);

    if (
      (input.role === 'SYSTEM_ADMIN' || input.role === 'TRANSPORT_MANAGER') &&
      actor.role !== 'SYSTEM_ADMIN'
    ) {
      throw new AppError('You do not have permission for this action', 403, 'FORBIDDEN');
    }

    const universityId =
      input.role === 'STUDENT_STAFF' && input.universityId
        ? normalizeRollNumber(input.universityId)
        : input.universityId?.toUpperCase();

    const licenseNumber = input.profile?.licenseNumber?.toUpperCase().trim();
    const busPlateNumber = input.profile?.busPlateNumber
      ? normalizePunjabPlate(input.profile.busPlateNumber)
      : undefined;
    const busName = input.profile?.busName?.trim();
    const seatCapacity = input.profile?.seatCapacity;

    await assertUniqueIdentifiers({
      email: input.email,
      universityId,
      licenseNumber,
      busPlateNumber,
    });

    const passwordHash = await hashPassword(input.password);

    const user = await User.create({
      name: input.name,
      email: input.email.toLowerCase(),
      universityId,
      passwordHash,
      role: input.role,
      status: input.status ?? 'ACTIVE',
      createdBy: actor.userId,
    });

    if (input.role === 'STUDENT_STAFF') {
      await StudentStaffProfile.create({
        userId: user._id,
        universityId: universityId!,
        department: input.profile?.department,
        program: input.profile?.program,
        batch: input.profile?.batch,
        phone: input.profile?.phone,
      });
    }

    if (input.role === 'DRIVER') {
      let bus = busPlateNumber ? await Bus.findOne({ registrationNumber: busPlateNumber }) : null;
      if (busPlateNumber && busName && seatCapacity != null) {
        if (!bus) {
          bus = await Bus.create({
            code: `BUS-${busPlateNumber.replace(/[^A-Z0-9]/g, '').slice(-8) || Date.now().toString().slice(-6)}`,
            registrationNumber: busPlateNumber,
            displayName: busName,
            capacity: seatCapacity,
            status: 'ACTIVE',
            assignedDriverUserId: user._id,
          });
        } else {
          bus.assignedDriverUserId = user._id;
          bus.displayName = busName;
          bus.capacity = seatCapacity;
          await bus.save();
        }
      }

      await DriverProfile.create({
        userId: user._id,
        licenseNumber: licenseNumber!,
        phone: input.profile?.phone,
        emergencyContact: input.profile?.emergencyContact,
        notes: input.profile?.notes,
        busRegistrationNumber: busPlateNumber,
        busId: bus?._id,
      });
    }

    await writeAuditLog({
      actorId: actor.userId,
      action: 'users.create',
      targetType: 'User',
      targetId: String(user._id),
      metadata: { role: user.role, email: user.email },
      ipAddress: ip,
    });

    return user;
  }

  async function listUsers(actorRole: Role) {
    // Never list admin accounts in the Users portal.
    const query =
      actorRole === 'TRANSPORT_MANAGER'
        ? { role: { $in: MANAGER_CREATABLE_ROLES } }
        : { role: { $ne: 'SYSTEM_ADMIN' } };

    return User.find(query).sort({ createdAt: -1 });
  }

  async function setUserStatus(
    actor: { userId: string; role: Role },
    targetUserId: string,
    status: 'ACTIVE' | 'DISABLED',
    ip?: string,
  ) {
    const target = await User.findById(targetUserId);
    if (!target) {
      throw new AppError('User not found', 404, 'NOT_FOUND');
    }

    if (target.role === 'SYSTEM_ADMIN') {
      throw new AppError('Admin accounts cannot be modified here', 403, 'FORBIDDEN');
    }

    if (actor.role === 'TRANSPORT_MANAGER' && !MANAGER_CREATABLE_ROLES.includes(target.role)) {
      throw new AppError('You do not have permission for this action', 403, 'FORBIDDEN');
    }

    if (String(target._id) === actor.userId && status === 'DISABLED') {
      throw new AppError('You cannot disable your own account', 400, 'INVALID_OPERATION');
    }

    target.status = status;
    await target.save();

    await writeAuditLog({
      actorId: actor.userId,
      action: status === 'ACTIVE' ? 'users.activate' : 'users.deactivate',
      targetType: 'User',
      targetId: String(target._id),
      ipAddress: ip,
    });

    return target;
  }

  async function setUserRole(
    actor: { userId: string; role: Role },
    targetUserId: string,
    role: Role,
    ip?: string,
  ) {
    if (actor.role !== 'SYSTEM_ADMIN') {
      throw new AppError('Only system admins can change roles', 403, 'FORBIDDEN');
    }

    const target = await User.findById(targetUserId);
    if (!target) {
      throw new AppError('User not found', 404, 'NOT_FOUND');
    }

    if (String(target._id) === actor.userId) {
      throw new AppError('You cannot change your own role', 400, 'INVALID_OPERATION');
    }

    const previousRole = target.role;
    target.role = role;
    await target.save();

    await writeAuditLog({
      actorId: actor.userId,
      action: 'users.role_change',
      targetType: 'User',
      targetId: String(target._id),
      metadata: { previousRole, role },
      ipAddress: ip,
    });

    return target;
  }

  async function deleteUser(
    actor: { userId: string; role: Role },
    targetUserId: string,
    ip?: string,
  ) {
    if (actor.role !== 'SYSTEM_ADMIN' && actor.role !== 'TRANSPORT_MANAGER') {
      throw new AppError('You do not have permission for this action', 403, 'FORBIDDEN');
    }

    if (String(targetUserId) === actor.userId) {
      throw new AppError('You cannot delete your own account', 400, 'INVALID_OPERATION');
    }

    const target = await User.findById(targetUserId);
    if (!target) {
      throw new AppError('User not found', 404, 'NOT_FOUND');
    }

    if (target.role === 'SYSTEM_ADMIN') {
      throw new AppError('Admin accounts cannot be deleted here', 403, 'FORBIDDEN');
    }

    if (actor.role === 'TRANSPORT_MANAGER' && !MANAGER_CREATABLE_ROLES.includes(target.role)) {
      throw new AppError('You do not have permission for this action', 403, 'FORBIDDEN');
    }

    const driver = await DriverProfile.findOne({ userId: target._id });
    if (driver?.busId) {
      await Bus.updateOne(
        { _id: driver.busId, assignedDriverUserId: target._id },
        { $unset: { assignedDriverUserId: 1 } },
      );
    }
    await DriverProfile.deleteOne({ userId: target._id });
    await StudentStaffProfile.deleteOne({ userId: target._id });
    await User.deleteOne({ _id: target._id });

    await writeAuditLog({
      actorId: actor.userId,
      action: 'users.delete',
      targetType: 'User',
      targetId: String(target._id),
      metadata: { email: target.email, role: target.role },
      ipAddress: ip,
    });

    return { id: String(target._id), deleted: true as const };
  }

  return {
    createUser,
    listUsers,
    setUserStatus,
    setUserRole,
    deleteUser,
  };
}

export type UserService = ReturnType<typeof createUserService>;
