import crypto from 'crypto';
import { Bus } from '../models/Bus.js';
import { DriverProfile } from '../models/DriverProfile.js';
import { FeeRecord } from '../models/FeeRecord.js';
import { Route } from '../models/Route.js';
import { Stop } from '../models/Stop.js';
import { StudentStaffProfile } from '../models/StudentStaffProfile.js';
import { Trip } from '../models/Trip.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/errors.js';
import { hashPassword } from '../utils/password.js';
import { notifyRoles, notifyUser } from './notificationService.js';
import { BoardingRecord } from '../models/BoardingRecord.js';
import { verifyBoarding } from './boardingService.js';
import { LocationUpdate } from '../models/LocationUpdate.js';
import {
  buildGuardianMessage,
  buildGuardianWaUrl,
  sendGuardianWhatsApp,
  toWhatsAppDigits,
  type WhatsAppSendResult,
} from './whatsappService.js';
import type { EnvConfig } from '../config/env.js';
import { getSocketServer } from '../sockets/index.js';
import { cnicDigits, formatCnic } from '../utils/cnic.js';

function mapsLink(lat: number, lng: number) {
  return `https://maps.google.com/?q=${lat},${lng}`;
}

function formatCoordLine(lat: number, lng: number, label: string) {
  return `${label}: ${lat.toFixed(5)}, ${lng.toFixed(5)}\n${mapsLink(lat, lng)}`;
}

async function findUserByCnic(cnic: string) {
  const formatted = formatCnic(cnic);
  const digits = cnicDigits(cnic);
  return User.findOne({ $or: [{ cnic: formatted }, { cnic: digits }] });
}

function normalizePhone(phone: string) {
  return phone.replace(/\D/g, '');
}

function normalizeDriverEmail(email: string) {
  return email.toLowerCase().trim();
}

export async function registerStudent(input: {
  name: string;
  email: string;
  password: string;
  cnic: string;
}) {
  const email = input.email.toLowerCase().trim();
  const cnic = formatCnic(input.cnic);
  if (await User.findOne({ email })) {
    throw new AppError('An account with this email already exists', 409, 'DUPLICATE_ACCOUNT');
  }
  if (cnicDigits(cnic).length === 13 && (await findUserByCnic(cnic))) {
    throw new AppError('An account with this CNIC already exists', 409, 'DUPLICATE_CNIC');
  }

  const user = await User.create({
    name: input.name.trim(),
    email,
    cnic: cnic || undefined,
    passwordHash: await hashPassword(input.password),
    role: 'STUDENT_STAFF',
    status: 'ACTIVE',
  });

  await StudentStaffProfile.create({
    userId: user._id,
    universityId: `STU-${String(user._id).slice(-8).toUpperCase()}`,
    cnic: cnic || undefined,
    boardingCardStatus: 'NONE',
  });

  await notifyRoles(['SYSTEM_ADMIN'], {
    eventType: 'user.registered',
    title: 'New student registered',
    message: `${user.name} (${user.email}) created a student account.`,
    dedupeKey: `user.registered.student:${user._id}`,
  });

  return { id: String(user._id), email: user.email, loginHint: user.email };
}

export async function registerDriver(input: {
  name: string;
  email: string;
  cnic: string;
  phone: string;
  busName: string;
  busPlateNumber: string;
  seatCapacity: number;
  password: string;
  licenseNumber?: string;
}) {
  const phone = normalizePhone(input.phone);
  const cnic = formatCnic(input.cnic);
  const plate = input.busPlateNumber.toUpperCase().trim();
  const busName = input.busName.trim();
  const seatCapacity = input.seatCapacity;
  const licenseNumber = (input.licenseNumber || plate).toUpperCase().trim();
  const email = normalizeDriverEmail(input.email);

  if (!email.endsWith('@lgu.edu.pk')) {
    throw new AppError('Driver email must end with @lgu.edu.pk', 400, 'INVALID_EMAIL');
  }
  if (await User.findOne({ email })) {
    throw new AppError('An account with this email already exists', 409, 'DUPLICATE_ACCOUNT');
  }
  if (cnicDigits(cnic).length === 13 && (await findUserByCnic(cnic))) {
    throw new AppError('An account with this CNIC already exists', 409, 'DUPLICATE_CNIC');
  }
  if (await DriverProfile.findOne({ licenseNumber })) {
    throw new AppError('This license / plate is already registered', 409, 'DUPLICATE_LICENSE');
  }
  if (
    (await Bus.findOne({ registrationNumber: plate })) ||
    (await DriverProfile.findOne({ busRegistrationNumber: plate }))
  ) {
    throw new AppError('This bus plate number is already registered', 409, 'DUPLICATE_PLATE');
  }

  const user = await User.create({
    name: input.name.trim(),
    email,
    cnic: cnic || undefined,
    passwordHash: await hashPassword(input.password),
    role: 'DRIVER',
    status: 'PENDING',
  });

  let bus = await Bus.findOne({ registrationNumber: plate });
  if (!bus) {
    bus = await Bus.create({
      code: `BUS-${plate.replace(/[^A-Z0-9]/g, '').slice(-8) || Date.now().toString().slice(-6)}`,
      registrationNumber: plate,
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

  await DriverProfile.create({
    userId: user._id,
    licenseNumber,
    phone,
    cnic: cnic || undefined,
    busRegistrationNumber: plate,
    busId: bus._id,
  });

  await notifyRoles(['SYSTEM_ADMIN'], {
    eventType: 'user.registered',
    title: 'New driver pending assignment',
    message: `${user.name} registered bus ${plate} (${seatCapacity} seats). Assign a route to activate the account.`,
    dedupeKey: `user.registered.driver:${user._id}`,
  });

  return {
    id: String(user._id),
    name: user.name,
    email,
    role: user.role,
    universityId: user.universityId ?? null,
    status: user.status,
    phone,
    licenseNumber,
    busPlateNumber: plate,
    busName,
    seatCapacity,
  };
}

export async function driverAccountDetails(userId: string) {
  const profile = await DriverProfile.findOne({ userId }).populate(
    'busId',
    'registrationNumber displayName capacity',
  );
  if (!profile) {
    return {
      phone: null,
      licenseNumber: null,
      busPlateNumber: null,
      busName: null,
      seatCapacity: null,
    };
  }
  const bus = profile.busId as {
    registrationNumber?: string;
    displayName?: string;
    capacity?: number;
  } | null;
  return {
    phone: profile.phone ?? null,
    licenseNumber: profile.licenseNumber ?? null,
    busPlateNumber: profile.busRegistrationNumber || bus?.registrationNumber || null,
    busName: bus?.displayName ?? null,
    seatCapacity: bus?.capacity ?? null,
  };
}

export async function assignDriverRoute(driverProfileId: string, routeId: string) {
  const driver = await DriverProfile.findById(driverProfileId);
  if (!driver) throw new AppError('Driver not found', 404, 'NOT_FOUND');
  const route = await Route.findById(routeId);
  if (!route || !route.active) throw new AppError('Route not found or inactive', 400, 'INVALID_ROUTE');

  driver.assignedRouteId = route._id;
  await driver.save();

  const user = await User.findById(driver.userId);
  if (user) {
    user.status = 'ACTIVE';
    await user.save();
  }

  await notifyUser({
    recipientUserId: driver.userId,
    eventType: 'driver.activated',
    title: 'Route assigned',
    message: `Admin assigned you to ${route.code} — ${route.name}. You can now sign in and start trips.`,
    routeId: route._id,
    dedupeKey: `driver.activated:${driver._id}:${route._id}`,
  });

  return driver;
}

export async function routeAvailability() {
  const routes = await Route.find({ active: true }).sort({ code: 1 });
  const buses = await Bus.find({ status: 'ACTIVE' });
  const defaultCapacity = buses[0]?.capacity || 40;

  const rows = await Promise.all(
    routes.map(async (route) => {
      const booked = await StudentStaffProfile.countDocuments({
        assignedRouteId: route._id,
        boardingCardStatus: { $in: ['APPLIED', 'VOUCHER_ISSUED', 'PAID', 'PASS_ISSUED'] },
      });
      const capacity = defaultCapacity;
      return {
        _id: route._id,
        code: route.code,
        name: route.name,
        fare: route.fare ?? 15000,
        totalSeats: capacity,
        booked,
        available: Math.max(0, capacity - booked),
      };
    }),
  );
  return rows;
}

export async function searchRoutesByStop(query: string) {
  const q = query.trim();
  if (q.length < 2) return [];

  const stops = await Stop.find({
    active: true,
    name: { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' },
  })
    .sort({ sequence: 1 })
    .limit(80);

  const routeIds = [...new Set(stops.map((s) => String(s.routeId)))];
  if (!routeIds.length) return [];

  const availability = await routeAvailability();
  const availMap = new Map(availability.map((r) => [String(r._id), r]));

  const routes = await Route.find({ _id: { $in: routeIds }, active: true }).sort({ code: 1 });
  const drivers = await DriverProfile.find({ assignedRouteId: { $in: routeIds } })
    .populate('userId', 'name email status')
    .populate('busId', 'code registrationNumber displayName capacity status');

  return routes.map((route) => {
    const id = String(route._id);
    const matchedStops = stops
      .filter((s) => String(s.routeId) === id)
      .map((s) => ({ name: s.name, sequence: s.sequence }));
    const avail = availMap.get(id);
    const routeDrivers = drivers.filter((d) => String(d.assignedRouteId) === id);
    const buses = routeDrivers
      .map((d) => {
        const bus = d.busId as {
          _id?: unknown;
          code?: string;
          registrationNumber?: string;
          displayName?: string;
          capacity?: number;
          status?: string;
        } | null;
        const user = d.userId as { name?: string } | null;
        if (!bus || bus.status === 'INACTIVE') return null;
        return {
          busId: String(bus._id || d.busId),
          plate: bus.registrationNumber || d.busRegistrationNumber,
          busName: bus.displayName || bus.code,
          capacity: bus.capacity,
          driverName: user?.name || 'Driver',
        };
      })
      .filter(Boolean);

    return {
      _id: route._id,
      code: route.code,
      name: route.name,
      fare: avail?.fare ?? route.fare ?? 15000,
      available: avail?.available ?? 0,
      totalSeats: avail?.totalSeats ?? 40,
      matchedStops,
      buses,
    };
  });
}

export async function applyBoardingCard(
  userId: string,
  input: {
    fullName: string;
    guardianName: string;
    guardianAddress: string;
    studentAddress: string;
    studentPhone: string;
    guardianPhone: string;
    rollNumber: string;
    routeId: string;
    selectedStopName?: string;
  },
) {
  const route = await Route.findById(input.routeId);
  if (!route || !route.active) throw new AppError('Route not found', 400, 'INVALID_ROUTE');

  const availability = (await routeAvailability()).find((r) => String(r._id) === String(route._id));
  if (availability && availability.available <= 0) {
    throw new AppError('No seats available on this route', 409, 'ROUTE_FULL');
  }

  const user = await User.findById(userId);
  if (!user) throw new AppError('User not found', 404, 'NOT_FOUND');

  const roll = input.rollNumber.toUpperCase().trim();
  const takenByUser = await User.findOne({ universityId: roll, _id: { $ne: user._id } });
  const takenByProfile = await StudentStaffProfile.findOne({
    userId: { $ne: user._id },
    $or: [{ rollNumber: roll }, { universityId: roll }],
  });
  if (takenByUser || takenByProfile) {
    throw new AppError(
      'This roll number is already registered to another account. Use your own roll number.',
      409,
      'DUPLICATE_ROLL',
    );
  }

  user.name = input.fullName.trim();
  user.universityId = roll;
  await user.save();

  const existingProfile = await StudentStaffProfile.findOne({ userId });
  const profile = await StudentStaffProfile.findOneAndUpdate(
    { userId },
    {
      userId,
      universityId: existingProfile?.universityId || roll,
      guardianName: input.guardianName.trim(),
      guardianAddress: input.guardianAddress.trim(),
      studentAddress: input.studentAddress.trim(),
      phone: normalizePhone(input.studentPhone),
      guardianPhone: normalizePhone(input.guardianPhone),
      rollNumber: roll,
      selectedStopName: input.selectedStopName?.trim() || undefined,
      assignedRouteId: route._id,
      boardingCardStatus: 'VOUCHER_ISSUED',
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );

  // Keep CNIC on profile for challan / ID card fields when available from registration.
  if (user.cnic && !profile.cnic) {
    profile.cnic = user.cnic;
    await profile.save();
  }

  const period = `BOARDING-${route.code}`;
  const issuedAt = new Date();
  const dueDate = new Date(issuedAt.getTime() + 14 * 24 * 60 * 60 * 1000);
  const voucherCode = `LGU-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const challanNo = `CHL-${route.code}-${issuedAt.getFullYear()}${String(issuedAt.getMonth() + 1).padStart(2, '0')}${String(issuedAt.getDate()).padStart(2, '0')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  const existingFee = await FeeRecord.findOne({ userId, period });
  const fee = await FeeRecord.findOneAndUpdate(
    { userId, period },
    {
      userId,
      period,
      amount: route.fare ?? 15000,
      currency: 'PKR',
      status: existingFee?.status === 'PAID' || existingFee?.status === 'WAIVED' ? existingFee.status : 'PENDING',
      managedManually: true,
      routeId: route._id,
      voucherCode: existingFee?.voucherCode || voucherCode,
      challanNo: existingFee?.challanNo || challanNo,
      issuedAt: existingFee?.issuedAt || issuedAt,
      dueDate: existingFee?.dueDate || dueDate,
      notes: `Boarding fee challan for ${route.code} — ${route.name}`,
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );

  await notifyRoles(['SYSTEM_ADMIN'], {
    eventType: 'boarding.applied',
    title: 'Boarding card application',
    message: `${user.name} applied for ${route.code}. Challan ${fee.challanNo || fee.voucherCode} is pending payment verification.`,
    dedupeKey: `boarding.applied:${userId}:${period}`,
  });

  return { profile, fee, route, challan: await buildFeeChallan(userId) };
}

async function buildFeeChallan(userId: string) {
  const user = await User.findById(userId);
  const profile = await StudentStaffProfile.findOne({ userId });
  if (!user || !profile) return null;

  const fee =
    (await FeeRecord.findOne({ userId, period: { $regex: /^BOARDING-/i } }).sort({ updatedAt: -1 })) ||
    (await FeeRecord.findOne({ userId }).sort({ updatedAt: -1 }));
  if (!fee) return null;

  const route = fee.routeId
    ? await Route.findById(fee.routeId).select('code name fare')
    : profile.assignedRouteId
      ? await Route.findById(profile.assignedRouteId).select('code name fare')
      : null;

  const issuedAt = fee.issuedAt || fee.createdAt || new Date();
  const dueDate = fee.dueDate || new Date(new Date(issuedAt).getTime() + 14 * 24 * 60 * 60 * 1000);

  return {
    university: 'Lahore Garrison University',
    title: 'Transport Fee Challan',
    challanNo: fee.challanNo || fee.voucherCode || '—',
    voucherCode: fee.voucherCode || '—',
    issuedAt,
    issuedDate: new Date(issuedAt).toLocaleDateString('en-PK', { timeZone: 'Asia/Karachi' }),
    issuedTime: new Date(issuedAt).toLocaleTimeString('en-PK', { timeZone: 'Asia/Karachi' }),
    dueDate,
    dueDateLabel: new Date(dueDate).toLocaleDateString('en-PK', { timeZone: 'Asia/Karachi' }),
    status: fee.status,
    amount: fee.amount,
    currency: fee.currency || 'PKR',
    amountInWords: `Rupees ${Number(fee.amount).toLocaleString('en-PK')} only`,
    student: {
      fullName: user.name,
      rollNumber: profile.rollNumber || user.universityId || '—',
      cnic: profile.cnic || user.cnic || '—',
      phone: profile.phone || '—',
      address: profile.studentAddress || '—',
      email: user.email || '—',
    },
    guardian: {
      name: profile.guardianName || '—',
      phone: profile.guardianPhone || '—',
      address: profile.guardianAddress || '—',
    },
    route: {
      code: route?.code || '—',
      name: route?.name || '—',
      stop: profile.selectedStopName || '—',
    },
    paymentInstructions:
      'Deposit this challan amount at LGU Accounts Office / designated bank. After payment, Admin will mark the voucher Paid, then generate your boarding pass (expire date will appear on the pass).',
    expectedPassExpireAfterPayment: fee.validUntil
      ? new Date(fee.validUntil).toLocaleDateString('en-PK', { timeZone: 'Asia/Karachi' })
      : fee.dueDate
        ? new Date(new Date(fee.dueDate).getTime() + 30 * 24 * 60 * 60 * 1000).toLocaleDateString(
            'en-PK',
            { timeZone: 'Asia/Karachi' },
          )
        : null,
  };
}

export async function studentBoardingPass(userId: string) {
  const user = await User.findById(userId);
  const profile = await StudentStaffProfile.findOne({ userId }).populate('assignedRouteId');
  if (!user || !profile) throw new AppError('Student profile not found', 404, 'NOT_FOUND');

  const latestFee =
    (await FeeRecord.findOne({ userId, period: { $regex: /^BOARDING-/i } }).sort({ updatedAt: -1 })) ||
    (await FeeRecord.findOne({ userId }).sort({ updatedAt: -1 }));
  const paid = latestFee?.status === 'PAID' || latestFee?.status === 'WAIVED';
  const expired =
    profile.boardingCardStatus === 'EXPIRED' ||
    Boolean(profile.passValidUntil && profile.passValidUntil.getTime() < Date.now());

  // After Admin marks (next) month Paid, status becomes PAID → student must generate pass again.
  if (paid && !expired && profile.boardingCardStatus === 'PASS_ISSUED' && latestFee?.paidAt) {
    const passIssuedAt = profile.passIssuedAt;
    if (!passIssuedAt || latestFee.paidAt.getTime() > passIssuedAt.getTime()) {
      profile.boardingCardStatus = 'PAID';
      profile.set('passIssuedAt', undefined);
      await profile.save();
    }
  }

  if (paid && !expired && profile.boardingCardStatus !== 'PAID' && profile.boardingCardStatus !== 'PASS_ISSUED') {
    profile.boardingCardStatus = 'PAID';
    await profile.save();
  }

  const issued = profile.boardingCardStatus === 'PASS_ISSUED';

  // Backfill voucher issuedAt for older records so UI always shows date/time.
  if (latestFee && !latestFee.issuedAt) {
    const issuedAt = latestFee.createdAt || new Date();
    latestFee.issuedAt = issuedAt;
    if (!latestFee.dueDate) {
      latestFee.dueDate = new Date(issuedAt.getTime() + 14 * 24 * 60 * 60 * 1000);
    }
    if (!latestFee.challanNo && latestFee.voucherCode) {
      latestFee.challanNo = `CHL-${latestFee.voucherCode}`;
    }
    await latestFee.save();
  }

  // Backfill 1-month validity for already-paid fees that predate this feature.
  if (paid && latestFee && !latestFee.validUntil) {
    const { activatePassValidity } = await import('./passValidityService.js');
    await activatePassValidity(
      userId,
      String(latestFee._id),
      latestFee.paidAt || latestFee.updatedAt || latestFee.createdAt || new Date(),
    );
  }
  const freshProfile = await StudentStaffProfile.findOne({ userId });
  const passValidFrom = freshProfile?.passValidFrom || profile.passValidFrom || latestFee?.paidAt;
  const passValidUntil = freshProfile?.passValidUntil || profile.passValidUntil || latestFee?.validUntil;
  const nextPaymentDueOn =
    freshProfile?.nextPaymentDueOn || profile.nextPaymentDueOn || passValidUntil;
  const stillExpired =
    (freshProfile?.boardingCardStatus || profile.boardingCardStatus) === 'EXPIRED' ||
    Boolean(passValidUntil && new Date(passValidUntil).getTime() < Date.now());

  const route = profile.assignedRouteId
    ? await Route.findById(profile.assignedRouteId).select('code name')
    : null;
  const driverOnRoute = profile.assignedRouteId
    ? await DriverProfile.findOne({ assignedRouteId: profile.assignedRouteId }).populate(
        'busId',
        'code registrationNumber displayName',
      )
    : null;
  const busDoc = driverOnRoute?.busId as
    | { registrationNumber?: string; code?: string; displayName?: string }
    | null
    | undefined;
  const bus =
    busDoc ||
    (profile.assignedRouteId
      ? await Bus.findOne({ status: 'ACTIVE' }).sort({ createdAt: 1 })
      : null);

  const challan = await buildFeeChallan(userId);
  const statusLabel = stillExpired
    ? 'Pass expired — pay next month challan'
    : issued
      ? 'Pass issued (valid 1 month)'
      : paid
        ? 'Challan Paid / Valid'
        : profile.boardingCardStatus;

  // Full history so student can see previous months: issued, paid/submitted, pass expire.
  const allBoardingFees = await FeeRecord.find({
    userId,
    period: { $regex: /^BOARDING-/i },
  }).sort({ issuedAt: -1, createdAt: -1 });
  const challanHistory = allBoardingFees.map((f) => {
    const issuedAt = f.issuedAt || f.createdAt || null;
    const paidAt = f.paidAt || null;
    const expireAt = f.validUntil || null;
    const isCurrent = latestFee && String(f._id) === String(latestFee._id);
    return {
      id: String(f._id),
      period: f.period,
      challanNo: f.challanNo || f.voucherCode || '—',
      voucherCode: f.voucherCode || '—',
      amount: f.amount,
      currency: f.currency || 'PKR',
      status: f.status,
      issuedAt,
      paidAt,
      submittedAt: paidAt,
      passExpireAt: expireAt,
      isCurrent: Boolean(isCurrent),
      notes: f.notes || '',
    };
  });

  const hasSavedDetails = Boolean(
    profile.assignedRouteId && profile.rollNumber && profile.guardianName && profile.phone,
  );
  const canGenerateNextChallan =
    hasSavedDetails &&
    (paid ||
      issued ||
      stillExpired ||
      profile.boardingCardStatus === 'PAID' ||
      profile.boardingCardStatus === 'PASS_ISSUED' ||
      profile.boardingCardStatus === 'EXPIRED' ||
      latestFee?.status === 'OVERDUE');

  const expireDateLabel = passValidUntil
    ? new Date(passValidUntil).toLocaleDateString('en-PK', { timeZone: 'Asia/Karachi' })
    : null;
  const expireDateTimeLabel = passValidUntil
    ? new Date(passValidUntil).toLocaleString('en-PK', { timeZone: 'Asia/Karachi' })
    : null;

  // Unlock Generate after first payment AND after every renewed month payment.
  const paymentNewerThanPass = Boolean(
    latestFee?.paidAt &&
      (!(freshProfile?.passIssuedAt || profile.passIssuedAt) ||
        latestFee.paidAt.getTime() >
          new Date(freshProfile?.passIssuedAt || profile.passIssuedAt || 0).getTime()),
  );
  const canGenerate =
    paid &&
    !stillExpired &&
    ((freshProfile?.boardingCardStatus || profile.boardingCardStatus) === 'PAID' ||
      (!issued && paymentNewerThanPass) ||
      paymentNewerThanPass);

  // Latest trip check-in (first board + every re-scan) for boarding pass UI.
  const latestBoarding = await BoardingRecord.findOne({
    passengerUserId: userId,
    status: 'ACCEPTED',
  })
    .sort({ lastScanAt: -1, boardedAt: -1 })
    .populate('tripId', 'code state');
  const latestTrip = latestBoarding?.tripId as
    | { _id?: unknown; code?: string; state?: string }
    | null
    | undefined;
  const latestScan = latestBoarding
    ? {
        boardingId: String(latestBoarding._id),
        tripId: String(latestTrip?._id || latestBoarding.tripId),
        tripCode: latestTrip?.code || '—',
        tripState: latestTrip?.state || null,
        boardedAt: latestBoarding.boardedAt || null,
        lastScanAt: latestBoarding.lastScanAt || latestBoarding.boardedAt || null,
        scanCount: latestBoarding.scanCount || 1,
      }
    : null;

  const passPayload =
    issued && !stillExpired
      ? {
          fullName: user.name,
          guardianName: profile.guardianName,
          studentPhone: profile.phone,
          guardianPhone: profile.guardianPhone,
          rollNumber: profile.rollNumber || user.universityId,
          cnic: profile.cnic || user.cnic || '—',
          studentAddress: profile.studentAddress || '—',
          guardianAddress: profile.guardianAddress || '—',
          selectedStop: profile.selectedStopName || '—',
          routeCode: route?.code || '—',
          routeName: route?.name || '—',
          busNumber: bus?.registrationNumber || bus?.code || 'Pending assignment',
          busName: (bus as { displayName?: string } | null)?.displayName || '—',
          route: profile.assignedRouteId,
          feeAmount: latestFee?.amount,
          challanNo: latestFee?.challanNo || latestFee?.voucherCode,
          issuedAt: latestFee?.issuedAt || latestFee?.createdAt,
          paidAt: passValidFrom,
          validUntil: passValidUntil,
          expireDate: passValidUntil,
          expireDateLabel,
          expireDateTimeLabel,
          nextPaymentDueOn,
          latestScan,
        }
      : null;

  return {
    canGenerate,
    canGenerateNextChallan,
    status: statusLabel,
    fee: latestFee,
    challan,
    challanHistory,
    latestScan,
    validity: {
      paidAt: passValidFrom || null,
      validUntil: passValidUntil || null,
      nextPaymentDueOn: nextPaymentDueOn || null,
      expired: stillExpired,
      expireDateLabel,
      expireDateTimeLabel,
      note: passValidUntil
        ? stillExpired
          ? `Pass expired on ${expireDateLabel}. Click Generate next month challan (no need to re-enter details), pay it, then generate a new boarding pass.`
          : `Pass expires on ${expireDateLabel}. Before that date, click Generate next month challan — your saved name/route/guardian details are reused.`
        : 'Validity starts when Admin marks your challan Paid.',
    },
    pass: passPayload,
  };
}

export async function renewBoardingChallan(userId: string) {
  const { generateNextMonthChallan } = await import('./passValidityService.js');
  const renewedFee = await generateNextMonthChallan(userId);
  const card = await studentBoardingPass(userId);
  return { ...card, renewedFee };
}

export async function markPassIssued(userId: string) {
  const profile = await StudentStaffProfile.findOne({ userId });
  if (!profile) throw new AppError('Student profile not found', 404, 'NOT_FOUND');
  const fee =
    (await FeeRecord.findOne({ userId, period: { $regex: /^BOARDING-/i } }).sort({ updatedAt: -1 })) ||
    (await FeeRecord.findOne({ userId }).sort({ updatedAt: -1 }));
  if (!fee || (fee.status !== 'PAID' && fee.status !== 'WAIVED')) {
    throw new AppError('Payment is not verified yet. Ask Admin to mark this month’s challan Paid.', 403, 'INELIGIBLE');
  }
  if (profile.passValidUntil && profile.passValidUntil.getTime() < Date.now()) {
    throw new AppError(
      'Your previous month pass has expired. Generate next month challan, pay it, then generate the pass again.',
      403,
      'PASS_EXPIRED',
    );
  }
  if (!profile.passValidUntil && fee) {
    const { activatePassValidity } = await import('./passValidityService.js');
    await activatePassValidity(userId, String(fee._id), fee.paidAt || new Date());
  }

  // Re-issue allowed every time a new month is Paid (first month or renewal).
  const fresh = await StudentStaffProfile.findOne({ userId });
  if (!fresh) throw new AppError('Student profile not found', 404, 'NOT_FOUND');
  fresh.boardingCardStatus = 'PASS_ISSUED';
  fresh.passIssuedAt = new Date();
  await fresh.save();
  return studentBoardingPass(userId);
}

function normalizeBoardingToken(raw: string) {
  let token = String(raw || '')
    .trim()
    .replace(/^["'`]+|["'`]+$/g, '')
    .replace(/\s+/g, '');
  try {
    token = decodeURIComponent(token);
  } catch {
    // keep
  }
  try {
    if (token.includes('token=') || token.includes('://') || token.startsWith('/')) {
      const url = token.includes('://') ? new URL(token) : new URL(token, 'http://localhost');
      const fromQuery = url.searchParams.get('token');
      if (fromQuery) token = fromQuery.trim();
    }
  } catch {
    // keep
  }
  const match = token.match(/(?:^|[?&#])token=([^&]+)/i);
  if (match?.[1]) {
    try {
      token = decodeURIComponent(match[1]).trim();
    } catch {
      token = match[1].trim();
    }
  }
  return token;
}

export async function studentScanTripQr(
  env: EnvConfig,
  actor: { userId: string; role: string },
  token: string,
  studentCoords?: { latitude: number; longitude: number },
) {
  const normalized = normalizeBoardingToken(token);
  if (!normalized || normalized.length < 6) {
    throw new AppError('QR token is missing or incomplete', 400, 'INVALID_TOKEN');
  }

  let trip = await Trip.findOne({
    boardingQrToken: normalized,
    state: { $in: ['SCHEDULED', 'IN_PROGRESS'] },
  })
    .populate('routeId', 'code name')
    .populate('busId', 'code registrationNumber');

  if (!trip) {
    const anyState = await Trip.findOne({ boardingQrToken: normalized }).select('code state');
    if (anyState) {
      throw new AppError(
        `This QR belongs to trip ${anyState.code}, but that trip is ${anyState.state}. Ask Admin/Driver to start a live/scheduled trip for this route.`,
        400,
        'TOKEN_INACTIVE',
      );
    }
    throw new AppError(
      'Invalid trip QR. Scan the QR shown on the driver My trips page (or Admin trip QR), not an old/cancelled one.',
      400,
      'INVALID_TOKEN',
    );
  }

  const user = await User.findById(actor.userId);
  const profile = await StudentStaffProfile.findOne({ userId: actor.userId });
  if (!user || !profile) throw new AppError('Student profile not found', 404, 'NOT_FOUND');

  const tripRouteId = String((trip.routeId as { _id?: unknown })?._id || trip.routeId);
  if (!profile.assignedRouteId || String(profile.assignedRouteId) !== tripRouteId) {
    throw new AppError('Your registered route does not match this bus', 403, 'ROUTE_MISMATCH');
  }
  const roll = (profile.rollNumber || user.universityId || '').toUpperCase();
  if (!roll) {
    throw new AppError('Roll number is not registered on your account', 403, 'ROLL_MISMATCH');
  }
  if (user.universityId && roll !== user.universityId.toUpperCase()) {
    throw new AppError('Roll number does not match your account', 403, 'ROLL_MISMATCH');
  }
  if (!user.email) {
    throw new AppError('Student email is missing on the account', 403, 'EMAIL_MISMATCH');
  }

  // Re-scan is allowed: notify + WhatsApp again, but seats count only once.
  const existingBoarding = await BoardingRecord.findOne({
    tripId: trip._id,
    passengerUserId: actor.userId,
    status: 'ACCEPTED',
  });
  const alreadyBoarded = Boolean(existingBoarding);
  const scannedAt = new Date();

  let passengerCount = trip.passengerCount;
  let capacity = 0;
  const busDoc = await Bus.findById(trip.busId);
  capacity = busDoc?.capacity || 0;
  let scanCount = 1;
  let boardingRecord = existingBoarding;

  if (!alreadyBoarded) {
    const result = await verifyBoarding(
      { userId: actor.userId, role: 'SYSTEM_ADMIN' },
      { tripId: String(trip._id), passengerUserId: actor.userId },
    );
    passengerCount = result.passengerCount;
    capacity = result.capacity;
    boardingRecord = result.record;
    if (boardingRecord) {
      boardingRecord.lastScanAt = scannedAt;
      boardingRecord.scanCount = 1;
      await boardingRecord.save();
    }
  } else if (existingBoarding) {
    existingBoarding.lastScanAt = scannedAt;
    existingBoarding.scanCount = (existingBoarding.scanCount || 1) + 1;
    scanCount = existingBoarding.scanCount;
    await existingBoarding.save();
    boardingRecord = existingBoarding;
    passengerCount = trip.passengerCount;
    await notifyUser({
      recipientUserId: actor.userId,
      eventType: 'boarding.already',
      title: 'QR scanned again',
      message: `Check-in #${scanCount} on trip ${trip.code}. Seat unchanged. Driver + guardian notified with fresh location.`,
      tripId: trip._id,
      dedupeKey: `boarding.already:${trip._id}:${actor.userId}:${scannedAt.getTime()}`,
    });
  }

  const scanLabel = alreadyBoarded
    ? `scanned QR again (check-in #${scanCount})`
    : 'boarded';
  await notifyUser({
    recipientUserId: trip.driverUserId,
    eventType: 'boarding.accepted',
    title: alreadyBoarded ? 'Student scanned again' : 'Student onboard',
    message: `${user.name} (${profile.rollNumber || user.email}) ${scanLabel} on ${trip.code}.`,
    tripId: trip._id,
    // Unique every scan so driver always gets a fresh notification (morning + return trip).
    dedupeKey: `boarding.driver:${trip._id}:${actor.userId}:${scannedAt.getTime()}`,
  });

  const io = getSocketServer();
  const boardPayload = {
    tripId: String(trip._id),
    studentName: user.name,
    rollNumber: profile.rollNumber,
    alreadyBoarded,
    scanCount,
    lastScanAt: scannedAt.toISOString(),
  };
  io?.to(`trip:${String(trip._id)}`).emit('boarding:accepted', boardPayload);
  io?.to(`driver:${String(trip.driverUserId)}`).emit('boarding:accepted', boardPayload);

  const trackingUrl = `${env.FRONTEND_URL.replace(/\/$/, '')}/live`;

  let driverLat = trip.lastLocation?.latitude;
  let driverLng = trip.lastLocation?.longitude;
  if (driverLat == null || driverLng == null) {
    const latest = await LocationUpdate.findOne({ tripId: trip._id }).sort({ receivedAt: -1 }).lean();
    if (latest) {
      driverLat = latest.latitude;
      driverLng = latest.longitude;
    }
  }
  // Website GPS only (no hardware bus tracker):
  // - Driver location = last point while driver site has GPS sharing ON
  // - Student location = phone GPS at scan time (if allowed)
  // If student GPS is off but driver GPS is on → still send driver location to guardian.
  // If driver GPS is off but student GPS is on → still send student location to guardian.
  const driverLocationText =
    driverLat != null && driverLng != null
      ? formatCoordLine(driverLat, driverLng, 'Driver live GPS (website)')
      : 'Driver location OFF / not sharing yet (driver must keep My trips GPS on).';

  const studentLocationText = studentCoords
    ? formatCoordLine(studentCoords.latitude, studentCoords.longitude, 'Student live GPS at scan')
    : driverLat != null && driverLng != null
      ? `${formatCoordLine(driverLat, driverLng, 'Student GPS was OFF — using driver location instead')}`
      : 'Student GPS OFF and driver GPS also not available yet.';

  const bus = trip.busId as { registrationNumber?: string; code?: string } | null;

  // Auto-send is ON by default; admin may turn it OFF in Settings.
  const { getSystemSettings } = await import('./settingsService.js');
  const systemSettings = await getSystemSettings();
  const autoSendOn = systemSettings.guardianWhatsAppAutoSend !== false;

  const waInput = {
    guardianPhone: profile.guardianPhone || '',
    studentName: user.name,
    studentLocationText,
    driverLocationText,
    trackingUrl,
    busCode: bus?.registrationNumber || bus?.code,
    alreadyBoarded,
  };
  const fallbackMessage = buildGuardianMessage(waInput);
  const fallbackWaUrl = buildGuardianWaUrl(waInput.guardianPhone, fallbackMessage);
  const fallbackPhone = toWhatsAppDigits(waInput.guardianPhone) || null;

  let whatsapp: WhatsAppSendResult = {
    sent: false,
    mode: 'wa_me',
    detail: autoSendOn
      ? 'Guardian WhatsApp ready — opening chat with locations.'
      : 'Guardian WhatsApp auto-send is OFF (Admin Settings). Use the Send button to alert the guardian.',
    waUrl: fallbackWaUrl,
    guardianPhoneE164: fallbackPhone,
    message: fallbackMessage,
  };

  if (autoSendOn && waInput.guardianPhone) {
    // Keep gateway warm so every scan can deliver without student tapping Send.
    if (env.WHATSAPP_WEB_ENABLED) {
      const { startWhatsAppWebGateway } = await import('./whatsappWebGateway.js');
      void startWhatsAppWebGateway();
    }
    // Never block boarding verify on a slow WhatsApp path (re-scan must return fast).
    whatsapp = await Promise.race([
      sendGuardianWhatsApp(env, waInput),
      new Promise<WhatsAppSendResult>((resolve) => {
        setTimeout(() => {
          resolve({
            sent: false,
            mode: 'wa_me',
            detail:
              'WhatsApp send is taking too long — boarding still verified. Open WhatsApp to alert guardian.',
            waUrl: fallbackWaUrl,
            guardianPhoneE164: fallbackPhone,
            message: fallbackMessage,
          });
        }, 9000);
      }),
    ]);
    // Always keep wa.me fallback so the student phone can still deliver the alert
    // when the university WhatsApp session is not linked yet.
    if (!whatsapp.sent && !whatsapp.waUrl) {
      whatsapp = { ...whatsapp, waUrl: fallbackWaUrl, message: whatsapp.message || fallbackMessage };
    }
  }

  if (profile.guardianPhone) {
    await notifyUser({
      recipientUserId: actor.userId,
      eventType: 'guardian.alert',
      title: whatsapp.sent
        ? 'Guardian notified on WhatsApp'
        : whatsapp.waUrl
          ? 'Open WhatsApp to alert guardian'
          : 'Guardian alert pending',
      message: whatsapp.sent
        ? 'Your guardian was sent boarding location and a live tracking link.'
        : whatsapp.detail,
      tripId: trip._id,
      dedupeKey: `guardian.alert:${trip._id}:${actor.userId}:${Date.now()}`,
    });
  }

  return {
    alreadyBoarded,
    scanCount,
    lastScanAt: scannedAt,
    verified: true,
    message: alreadyBoarded
      ? whatsapp.sent
        ? `QR verified again (check-in #${scanCount}). Seat unchanged. Driver notified + guardian got fresh locations.`
        : `QR verified again (check-in #${scanCount}). Seat unchanged. Driver notified.`
      : whatsapp.sent
        ? 'Boarded successfully. Driver notified + guardian got locations. You can scan this same QR again later (e.g. return trip).'
        : 'Boarded successfully. You can scan this same driver QR again anytime for another location alert.',
    record: boardingRecord || undefined,
    passengerCount,
    capacity,
    trip,
    whatsapp,
    locations: {
      student: studentCoords
        ? studentCoords
        : driverLat != null && driverLng != null
          ? { latitude: driverLat, longitude: driverLng, fromBusGps: true }
          : null,
      driver:
        driverLat != null && driverLng != null
          ? { latitude: driverLat, longitude: driverLng }
          : null,
      trackingUrl,
    },
  };
}
