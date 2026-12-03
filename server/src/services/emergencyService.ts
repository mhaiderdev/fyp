import crypto from 'crypto';
import { Bus } from '../models/Bus.js';
import { DriverProfile } from '../models/DriverProfile.js';
import {
  EMERGENCY_REASONS,
  EmergencyIncident,
  type EmergencyReason,
  type EmergencyState,
} from '../models/EmergencyIncident.js';
import { Route } from '../models/Route.js';
import { StudentStaffProfile } from '../models/StudentStaffProfile.js';
import { Trip } from '../models/Trip.js';
import { AppError } from '../utils/errors.js';
import { writeAuditLog } from '../utils/audit.js';
import { notifyRouteStudents, notifyUser } from './notificationService.js';
import { createTrip, transitionTrip } from './tripService.js';

export const DEFAULT_STUDENT_EMERGENCY_MESSAGE =
  'Emergency Alert! Your regular bus is unavailable. A backup bus is on the way. Kindly wait at your designated stop. You can track the backup bus live. Thank you for your patience.';

const POPULATE = [
  { path: 'routeId', select: 'code name fare active' },
  { path: 'affectedBusId', select: 'code registrationNumber displayName status capacity' },
  {
    path: 'affectedDriverProfileId',
    select: 'phone licenseNumber busRegistrationNumber userId',
    populate: { path: 'userId', select: 'name email status' },
  },
  { path: 'affectedTripId', select: 'code state lastLocation passengerCount liveEndsAt' },
  { path: 'backupBusId', select: 'code registrationNumber displayName status capacity' },
  {
    path: 'backupDriverProfileId',
    select: 'phone licenseNumber busRegistrationNumber userId assignedRouteId',
    populate: { path: 'userId', select: 'name email status' },
  },
  { path: 'backupTripId', select: 'code state lastLocation passengerCount scheduledDepartureAt' },
  { path: 'createdByUserId', select: 'name email' },
  { path: 'approvedByUserId', select: 'name email' },
] as const;

function reasonLabel(reason: EmergencyReason) {
  return reason.replaceAll('_', ' ').toLowerCase();
}

async function loadEmergency(id: string) {
  const row = await EmergencyIncident.findById(id).populate(POPULATE as any);
  if (!row) throw new AppError('Emergency not found', 404, 'NOT_FOUND');
  return row;
}

async function studentsOnRoute(routeId: string) {
  const profiles = await StudentStaffProfile.find({ assignedRouteId: routeId })
    .populate('userId', 'name email status')
    .select('userId rollNumber phone selectedStopName boardingCardStatus');
  return profiles.map((p) => {
    const u = p.userId as { _id?: unknown; name?: string; email?: string; status?: string } | null;
    return {
      userId: u?._id ? String(u._id) : String(p.userId),
      name: u?.name || '—',
      email: u?.email || '—',
      status: u?.status || '—',
      rollNumber: p.rollNumber || '—',
      phone: p.phone || '—',
      stop: p.selectedStopName || '—',
      boardingCardStatus: p.boardingCardStatus || '—',
    };
  });
}

export async function listEmergencies(filter?: { state?: EmergencyState }) {
  const q: Record<string, unknown> = {};
  if (filter?.state) q.state = filter.state;
  return EmergencyIncident.find(q).populate(POPULATE as any).sort({ createdAt: -1 }).limit(100);
}

export async function getEmergencyDetail(id: string) {
  const emergency = await loadEmergency(id);
  const students = await studentsOnRoute(String(emergency.routeId._id || emergency.routeId));
  return { emergency, students, studentCount: students.length };
}

export async function createEmergency(
  actor: { userId: string },
  input: {
    reason: EmergencyReason;
    reasonNotes?: string;
    routeId: string;
    affectedBusId: string;
    affectedTripId?: string;
    latitude?: number;
    longitude?: number;
  },
  ip?: string,
) {
  if (!EMERGENCY_REASONS.includes(input.reason)) {
    throw new AppError('Invalid emergency reason', 400, 'INVALID_REASON');
  }
  const [route, bus] = await Promise.all([
    Route.findById(input.routeId),
    Bus.findById(input.affectedBusId),
  ]);
  if (!route) throw new AppError('Route not found', 404, 'INVALID_ROUTE');
  if (!bus) throw new AppError('Affected bus not found', 404, 'INVALID_BUS');

  let affectedTrip = input.affectedTripId ? await Trip.findById(input.affectedTripId) : null;
  if (!affectedTrip) {
    affectedTrip = await Trip.findOne({
      routeId: route._id,
      busId: bus._id,
      state: { $in: ['SCHEDULED', 'IN_PROGRESS'] },
    }).sort({ updatedAt: -1 });
  }

  const affectedDriver =
    affectedTrip
      ? await DriverProfile.findById(affectedTrip.driverId)
      : await DriverProfile.findOne({ busId: bus._id }).sort({ updatedAt: -1 });

  const location =
    input.latitude != null && input.longitude != null
      ? { latitude: input.latitude, longitude: input.longitude, capturedAt: new Date() }
      : affectedTrip?.lastLocation
        ? {
            latitude: affectedTrip.lastLocation.latitude,
            longitude: affectedTrip.lastLocation.longitude,
            capturedAt: affectedTrip.lastLocation.capturedAt,
          }
        : undefined;

  const code = `EMG-${route.code}-${Date.now().toString().slice(-8)}`;
  const emergency = await EmergencyIncident.create({
    code,
    reason: input.reason,
    reasonNotes: input.reasonNotes?.trim(),
    state: 'OPEN',
    routeId: route._id,
    affectedBusId: bus._id,
    affectedDriverProfileId: affectedDriver?._id,
    affectedTripId: affectedTrip?._id,
    affectedLocation: location,
    createdByUserId: actor.userId,
    studentAlertMessage: DEFAULT_STUDENT_EMERGENCY_MESSAGE,
  });

  await writeAuditLog({
    actorId: actor.userId,
    action: 'emergencies.create',
    targetType: 'EmergencyIncident',
    targetId: String(emergency._id),
    ipAddress: ip,
  });

  return loadEmergency(String(emergency._id));
}

export async function assignBackup(
  actor: { userId: string },
  emergencyId: string,
  input: { backupBusId: string; backupDriverProfileId: string },
  ip?: string,
) {
  const emergency = await EmergencyIncident.findById(emergencyId);
  if (!emergency) throw new AppError('Emergency not found', 404, 'NOT_FOUND');
  if (!['OPEN', 'READY'].includes(emergency.state)) {
    throw new AppError('Backup can only be assigned while OPEN or READY', 400, 'INVALID_STATE');
  }

  const [bus, driver] = await Promise.all([
    Bus.findById(input.backupBusId),
    DriverProfile.findById(input.backupDriverProfileId).populate('userId', 'name status role'),
  ]);
  if (!bus || bus.status !== 'ACTIVE') {
    throw new AppError('Backup bus not found or not ACTIVE', 400, 'INVALID_BACKUP_BUS');
  }
  if (String(bus._id) === String(emergency.affectedBusId)) {
    throw new AppError('Backup bus must be different from the affected bus', 400, 'SAME_BUS');
  }
  if (!driver) throw new AppError('Backup driver not found', 400, 'INVALID_BACKUP_DRIVER');
  const driverUser = driver.userId as { _id?: unknown; status?: string; role?: string } | null;
  if (!driverUser || driverUser.role !== 'DRIVER' || driverUser.status === 'DISABLED') {
    throw new AppError('Backup driver account is not available', 400, 'INVALID_BACKUP_DRIVER');
  }
  if (
    emergency.affectedDriverProfileId &&
    String(driver._id) === String(emergency.affectedDriverProfileId)
  ) {
    throw new AppError('Backup driver must be different from the affected driver', 400, 'SAME_DRIVER');
  }

  emergency.backupBusId = bus._id;
  emergency.backupDriverProfileId = driver._id;
  emergency.state = 'READY';
  await emergency.save();

  await writeAuditLog({
    actorId: actor.userId,
    action: 'emergencies.assign_backup',
    targetType: 'EmergencyIncident',
    targetId: String(emergency._id),
    ipAddress: ip,
  });

  return loadEmergency(String(emergency._id));
}

async function forceCloseTripForEmergency(
  actor: { userId: string },
  tripId: string,
  reason: string,
  ip?: string,
) {
  const trip = await Trip.findById(tripId);
  if (!trip) return;
  if (trip.state !== 'SCHEDULED' && trip.state !== 'IN_PROGRESS') return;

  if (trip.state === 'SCHEDULED') {
    await transitionTrip(
      { userId: actor.userId, role: 'SYSTEM_ADMIN' },
      String(trip._id),
      'CANCELLED',
      { cancellationReason: reason },
      ip,
    );
    return;
  }

  // Live trips normally auto-end only; emergency may force-close so backup can take the route.
  const updated = await Trip.findOneAndUpdate(
    { _id: trip._id, state: 'IN_PROGRESS' },
    {
      $set: {
        state: 'CANCELLED',
        cancellationReason: reason,
        cancelledAt: new Date(),
        cancelledBy: actor.userId,
        liveEndsAt: undefined,
        actualArrivalAt: new Date(),
      },
    },
    { new: true },
  );
  if (updated) {
    await writeAuditLog({
      actorId: actor.userId,
      action: 'trips.cancelled_emergency',
      targetType: 'Trip',
      targetId: String(updated._id),
      metadata: { reason },
      ipAddress: ip,
    });
  }
}

export async function approveEmergency(
  actor: { userId: string; role: string },
  emergencyId: string,
  input?: { studentAlertMessage?: string },
  ip?: string,
) {
  const emergency = await EmergencyIncident.findById(emergencyId);
  if (!emergency) throw new AppError('Emergency not found', 404, 'NOT_FOUND');
  if (emergency.state !== 'READY') {
    throw new AppError('Assign backup bus and driver before approval', 400, 'NOT_READY');
  }
  if (!emergency.backupBusId || !emergency.backupDriverProfileId) {
    throw new AppError('Backup bus and driver are required', 400, 'MISSING_BACKUP');
  }

  const closeReason = `Emergency ${emergency.code}: ${reasonLabel(emergency.reason)}`;
  if (emergency.affectedTripId) {
    await forceCloseTripForEmergency(actor, String(emergency.affectedTripId), closeReason, ip);
  }
  const activeOnRoute = await Trip.find({
    routeId: emergency.routeId,
    state: { $in: ['SCHEDULED', 'IN_PROGRESS'] },
  });
  for (const t of activeOnRoute) {
    await forceCloseTripForEmergency(actor, String(t._id), closeReason, ip);
  }

  const now = new Date();
  const departure = new Date(now.getTime() + 2 * 60 * 1000);
  const arrival = new Date(now.getTime() + 90 * 60 * 1000);

  const backupTrip = await createTrip(
    { userId: actor.userId },
    {
      code: `EMG-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      routeId: String(emergency.routeId),
      busId: String(emergency.backupBusId),
      driverProfileId: String(emergency.backupDriverProfileId),
      scheduledDepartureAt: departure.toISOString(),
      scheduledArrivalAt: arrival.toISOString(),
    },
    ip,
  );

  const message =
    input?.studentAlertMessage?.trim() ||
    emergency.studentAlertMessage ||
    DEFAULT_STUDENT_EMERGENCY_MESSAGE;

  emergency.state = 'APPROVED';
  emergency.backupTripId = backupTrip._id;
  emergency.approvedByUserId = actor.userId as any;
  emergency.approvedAt = now;
  emergency.studentAlertMessage = message;
  await emergency.save();

  const backupDriver = await DriverProfile.findById(emergency.backupDriverProfileId);
  const route = await Route.findById(emergency.routeId);
  const backupBus = await Bus.findById(emergency.backupBusId);

  if (backupDriver) {
    await notifyUser({
      recipientUserId: backupDriver.userId,
      eventType: 'emergency.backup_assigned',
      title: 'Emergency backup assignment',
      message: `Emergency ${emergency.code}: ${reasonLabel(emergency.reason)} on route ${route?.code || ''}. Backup bus ${backupBus?.registrationNumber || backupBus?.code || ''}. Open My trips, confirm, and start the backup service.`,
      tripId: backupTrip._id,
      routeId: emergency.routeId,
      dedupeKey: `emergency.backup:${emergency._id}`,
    });
  }

  await notifyRouteStudents(emergency.routeId, {
    eventType: 'emergency.student_alert',
    title: 'Emergency Alert — backup bus',
    message,
    tripId: backupTrip._id,
    routeId: emergency.routeId,
    dedupeKey: `emergency.students:${emergency._id}`,
  });

  await writeAuditLog({
    actorId: actor.userId,
    action: 'emergencies.approve',
    targetType: 'EmergencyIncident',
    targetId: String(emergency._id),
    ipAddress: ip,
  });

  return loadEmergency(String(emergency._id));
}

export async function acknowledgeEmergency(actor: { userId: string }, emergencyId: string) {
  const emergency = await EmergencyIncident.findById(emergencyId);
  if (!emergency) throw new AppError('Emergency not found', 404, 'NOT_FOUND');
  if (emergency.state !== 'APPROVED') {
    throw new AppError('Only approved emergencies can be acknowledged', 400, 'INVALID_STATE');
  }
  const driver = await DriverProfile.findOne({ userId: actor.userId });
  if (!driver || String(driver._id) !== String(emergency.backupDriverProfileId)) {
    throw new AppError('Only the assigned backup driver can confirm', 403, 'FORBIDDEN');
  }
  emergency.state = 'ACKNOWLEDGED';
  emergency.acknowledgedAt = new Date();
  await emergency.save();

  await notifyUser({
    recipientUserId: emergency.createdByUserId,
    eventType: 'emergency.driver_ack',
    title: 'Backup driver confirmed',
    message: `Backup driver confirmed emergency ${emergency.code} and will start the backup service.`,
    tripId: emergency.backupTripId,
    routeId: emergency.routeId,
    dedupeKey: `emergency.ack:${emergency._id}`,
  });

  return loadEmergency(String(emergency._id));
}

export async function startEmergencyBackup(actor: { userId: string; role: string }, emergencyId: string) {
  const emergency = await EmergencyIncident.findById(emergencyId);
  if (!emergency) throw new AppError('Emergency not found', 404, 'NOT_FOUND');
  if (!['APPROVED', 'ACKNOWLEDGED'].includes(emergency.state)) {
    throw new AppError('Emergency must be approved before starting', 400, 'INVALID_STATE');
  }
  const driver = await DriverProfile.findOne({ userId: actor.userId });
  if (!driver || String(driver._id) !== String(emergency.backupDriverProfileId)) {
    throw new AppError('Only the assigned backup driver can start', 403, 'FORBIDDEN');
  }
  if (!emergency.backupTripId) throw new AppError('Backup trip missing', 400, 'NO_TRIP');

  const trip = await transitionTrip(actor, String(emergency.backupTripId), 'IN_PROGRESS');
  if (emergency.state === 'APPROVED') {
    emergency.acknowledgedAt = emergency.acknowledgedAt || new Date();
  }
  emergency.state = 'ACTIVE';
  emergency.activatedAt = new Date();
  await emergency.save();

  await notifyRouteStudents(emergency.routeId, {
    eventType: 'emergency.backup_live',
    title: 'Backup bus is live',
    message:
      'Your backup bus has started. Open Live map to track location and ETA to your stop.',
    tripId: emergency.backupTripId,
    routeId: emergency.routeId,
    dedupeKey: `emergency.live:${emergency._id}`,
  });

  return { emergency: await loadEmergency(String(emergency._id)), trip };
}

export async function completeEmergency(
  actor: { userId: string; role: string },
  emergencyId: string,
  ip?: string,
) {
  const emergency = await EmergencyIncident.findById(emergencyId);
  if (!emergency) throw new AppError('Emergency not found', 404, 'NOT_FOUND');
  if (!['ACTIVE', 'ACKNOWLEDGED', 'APPROVED'].includes(emergency.state)) {
    throw new AppError('Emergency cannot be completed from this state', 400, 'INVALID_STATE');
  }

  if (emergency.backupTripId) {
    const trip = await Trip.findById(emergency.backupTripId);
    if (trip && trip.state === 'IN_PROGRESS') {
      await Trip.findOneAndUpdate(
        { _id: trip._id, state: 'IN_PROGRESS' },
        {
          $set: {
            state: 'COMPLETED',
            actualArrivalAt: new Date(),
            liveEndsAt: undefined,
          },
        },
      );
      await writeAuditLog({
        actorId: actor.userId,
        action: 'trips.completed_emergency',
        targetType: 'Trip',
        targetId: String(trip._id),
        ipAddress: ip,
      });
    } else if (trip && trip.state === 'SCHEDULED') {
      await forceCloseTripForEmergency(
        actor,
        String(trip._id),
        `Emergency ${emergency.code} closed`,
        ip,
      );
    }
  }

  emergency.state = 'COMPLETED';
  emergency.completedAt = new Date();
  await emergency.save();

  await writeAuditLog({
    actorId: actor.userId,
    action: 'emergencies.complete',
    targetType: 'EmergencyIncident',
    targetId: String(emergency._id),
    ipAddress: ip,
  });

  return loadEmergency(String(emergency._id));
}

export async function cancelEmergency(
  actor: { userId: string; role: string },
  emergencyId: string,
  reason: string,
  ip?: string,
) {
  const emergency = await EmergencyIncident.findById(emergencyId);
  if (!emergency) throw new AppError('Emergency not found', 404, 'NOT_FOUND');
  if (['COMPLETED', 'CANCELLED'].includes(emergency.state)) {
    throw new AppError('Emergency already closed', 400, 'INVALID_STATE');
  }

  if (emergency.backupTripId) {
    await forceCloseTripForEmergency(
      actor,
      String(emergency.backupTripId),
      reason || `Emergency ${emergency.code} cancelled`,
      ip,
    );
  }

  emergency.state = 'CANCELLED';
  emergency.cancelledAt = new Date();
  emergency.cancellationReason = reason?.trim() || 'Cancelled by admin';
  await emergency.save();

  await writeAuditLog({
    actorId: actor.userId,
    action: 'emergencies.cancel',
    targetType: 'EmergencyIncident',
    targetId: String(emergency._id),
    ipAddress: ip,
  });

  return loadEmergency(String(emergency._id));
}

export async function listDriverEmergencies(userId: string) {
  const driver = await DriverProfile.findOne({ userId });
  if (!driver) return [];
  return EmergencyIncident.find({
    backupDriverProfileId: driver._id,
    state: { $in: ['APPROVED', 'ACKNOWLEDGED', 'ACTIVE'] },
  })
    .populate(POPULATE as any)
    .sort({ createdAt: -1 })
    .limit(20);
}

export async function listStudentActiveEmergencies(userId: string) {
  const profile = await StudentStaffProfile.findOne({ userId });
  if (!profile?.assignedRouteId) return [];
  return EmergencyIncident.find({
    routeId: profile.assignedRouteId,
    state: { $in: ['APPROVED', 'ACKNOWLEDGED', 'ACTIVE'] },
  })
    .populate(POPULATE as any)
    .sort({ createdAt: -1 })
    .limit(10);
}
