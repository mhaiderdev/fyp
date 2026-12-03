import { z } from 'zod';
import { ACCOUNT_STATUSES, ROLES } from '../types/roles.js';
import { CNIC_REGEX } from '../utils/cnic.js';
import { normalizePunjabPlate, PUNJAB_PLATE_REGEX } from '../utils/plate.js';
import { normalizePhoneDigits, PK_PHONE_REGEX } from '../utils/phone.js';
import { normalizeRollNumber, ROLL_NUMBER_REGEX } from '../utils/rollNumber.js';

const cnicSchema = z
  .string()
  .trim()
  .regex(CNIC_REGEX, 'CNIC must be in format 35201-8337506-3');

const passwordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters')
  .max(128, 'Password is too long');

/** Full display name: alphabetic first + last (optional middle words), letters and single spaces only. */
const personNameSchema = z
  .string()
  .trim()
  .min(3, 'Name must include first and last name')
  .max(120)
  .regex(
    /^[A-Za-z]+(?: [A-Za-z]+)+$/,
    'Name may only contain letters (A–Z / a–z); use first and last name',
  );

const pkPhoneSchema = z
  .string()
  .trim()
  .transform(normalizePhoneDigits)
  .refine((v) => PK_PHONE_REGEX.test(v), {
    message: 'Phone must be 03084456467 or 923084456467 (digits only)',
  });

export const loginSchema = z.object({
  email: z.string().min(3).max(180),
  password: z.string().min(1).max(128),
});

/** Student/Driver only — verify with CNIC, set a new password. */
export const resetPasswordSchema = z
  .object({
    email: z.string().email().max(180),
    cnic: cnicSchema,
    password: z.string().min(8).max(128),
    confirmPassword: z.string().min(8).max(128),
  })
  .refine((v) => v.password === v.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const registerStudentSchema = z
  .object({
    name: personNameSchema,
    email: z.string().email().max(180),
    password: z.string().min(8).max(128),
    confirmPassword: z.string().min(8).max(128),
    cnic: cnicSchema,
  })
  .refine((v) => v.password === v.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const registerDriverSchema = z
  .object({
    name: personNameSchema,
    email: z
      .string()
      .trim()
      .email()
      .max(180)
      .refine((value) => value.toLowerCase().endsWith('@lgu.edu.pk'), {
        message: 'Driver email must end with @lgu.edu.pk',
      }),
    cnic: cnicSchema,
    phone: pkPhoneSchema,
    busName: z.string().trim().min(2).max(120),
    busPlateNumber: z
      .string()
      .trim()
      .transform(normalizePunjabPlate)
      .refine((v) => PUNJAB_PLATE_REGEX.test(v), {
        message: 'Bus plate must be Punjab format AAA-00-0000 (e.g. LEA-22-1234)',
      }),
    seatCapacity: z.coerce.number().int().min(1).max(120),
    password: z.string().min(8).max(128),
    confirmPassword: z.string().min(8).max(128),
    /** Optional; defaults to bus plate when omitted. */
    licenseNumber: z.string().trim().min(3).max(64).optional(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const createUserSchema = z
  .object({
    name: personNameSchema,
    email: z.string().email().max(180),
    password: passwordSchema,
    role: z.enum(ROLES),
    universityId: z.string().trim().min(2).max(64).optional(),
    status: z.enum(ACCOUNT_STATUSES).optional().default('ACTIVE'),
    profile: z
      .object({
        department: z.string().trim().max(120).optional(),
        program: z.string().trim().max(120).optional(),
        batch: z.string().trim().max(40).optional(),
        phone: pkPhoneSchema.optional(),
        licenseNumber: z.string().trim().min(3).max(64).optional(),
        busName: z.string().trim().min(2).max(120).optional(),
        busPlateNumber: z.string().trim().min(3).max(32).optional(),
        seatCapacity: z.coerce.number().int().min(1).max(120).optional(),
        emergencyContact: z.string().trim().max(120).optional(),
        notes: z.string().trim().max(500).optional(),
      })
      .optional(),
  })
  .superRefine((value, ctx) => {
    if (value.role === 'STUDENT_STAFF' || value.role === 'DRIVER') {
      if (!value.email.toLowerCase().endsWith('@lgu.edu.pk')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['email'],
          message: 'Email must end with @lgu.edu.pk',
        });
      }
    }

    if (value.role === 'STUDENT_STAFF') {
      if (!value.universityId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['universityId'],
          message: 'University roll number is required for student accounts',
        });
      } else if (!ROLL_NUMBER_REGEX.test(normalizeRollNumber(value.universityId))) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['universityId'],
          message: 'Roll number must look like SP-23/BSCS/070',
        });
      }
    }

    if (value.role === 'DRIVER') {
      if (!value.profile?.licenseNumber) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['profile', 'licenseNumber'],
          message: 'License number is required for driver accounts',
        });
      }
      if (!value.profile?.phone) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['profile', 'phone'],
          message: 'Phone number is required for driver accounts',
        });
      }
      if (!value.profile?.busName) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['profile', 'busName'],
          message: 'Bus name is required for driver accounts',
        });
      } else if (!/^[A-Za-z]+(?: [A-Za-z]+)*$/.test(value.profile.busName.trim())) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['profile', 'busName'],
          message: 'Bus name may only contain letters (A–Z / a–z)',
        });
      }
      const plateRaw = value.profile?.busPlateNumber;
      if (!plateRaw) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['profile', 'busPlateNumber'],
          message: 'Bus plate number is required for driver accounts',
        });
      } else if (!PUNJAB_PLATE_REGEX.test(normalizePunjabPlate(plateRaw))) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['profile', 'busPlateNumber'],
          message: 'Bus plate must be Punjab format AAA-00-0000 (e.g. LEA-22-1234)',
        });
      }
      if (value.profile?.seatCapacity == null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['profile', 'seatCapacity'],
          message: 'Seat capacity is required for driver accounts',
        });
      }
    }
  });

export const updateUserStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'DISABLED']),
});

export const updateUserRoleSchema = z.object({
  role: z.enum(ROLES),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
