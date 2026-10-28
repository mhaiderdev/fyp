import { z } from 'zod';
import { ACCOUNT_STATUSES, ROLES } from '../types/roles.js';
import { CNIC_REGEX } from '../utils/cnic.js';

const cnicSchema = z
  .string()
  .trim()
  .regex(CNIC_REGEX, 'CNIC must be in format 35201-8337506-3');

const passwordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters')
  .max(128, 'Password is too long');

export const loginSchema = z.object({
  email: z.string().min(3).max(180),
  password: z.string().min(1).max(128),
});

export const registerStudentSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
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
    name: z.string().trim().min(2).max(120),
    email: z
      .string()
      .trim()
      .email()
      .max(180)
      .refine((value) => value.toLowerCase().endsWith('@lgu.edu.pk'), {
        message: 'Driver email must end with @lgu.edu.pk',
      }),
    cnic: cnicSchema,
    phone: z.string().trim().min(10).max(30),
    busName: z.string().trim().min(2).max(120),
    busPlateNumber: z.string().trim().min(3).max(32),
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
    name: z.string().trim().min(2).max(120),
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
        phone: z.string().trim().max(30).optional(),
        licenseNumber: z.string().trim().min(3).max(64).optional(),
        emergencyContact: z.string().trim().max(120).optional(),
        notes: z.string().trim().max(500).optional(),
      })
      .optional(),
  })
  .superRefine((value, ctx) => {
    if (value.role === 'STUDENT_STAFF' && !value.universityId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['universityId'],
        message: 'University identifier is required for student/staff accounts',
      });
    }

    if (value.role === 'DRIVER' && !value.profile?.licenseNumber) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['profile', 'licenseNumber'],
        message: 'License number is required for driver accounts',
      });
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
