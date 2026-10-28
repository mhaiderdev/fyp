import type { Server as HttpServer } from 'http';
import { Server } from 'socket.io';
import cookie from 'cookie';
import type { EnvConfig } from '../config/env.js';
import { Trip } from '../models/Trip.js';
import { User } from '../models/User.js';
import { AUTH_COOKIE, verifyAuthToken } from '../utils/tokens.js';
import { roleHasPermission } from '../types/roles.js';

let ioRef: Server | null = null;

export function getSocketServer(): Server | null {
  return ioRef;
}

export function createSocketServer(httpServer: HttpServer, env: EnvConfig): Server {
  const io = new Server(httpServer, {
    path: env.SOCKET_PATH,
    cors: {
      origin:
        env.NODE_ENV === 'production'
          ? env.SOCKET_CORS_ORIGIN
          : [
              env.SOCKET_CORS_ORIGIN,
              env.FRONTEND_URL,
              /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3})(:\d+)?$/,
            ],
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const raw = socket.request.headers.cookie || '';
      const parsed = cookie.parse(raw);
      const token = parsed[AUTH_COOKIE];
      if (!token) return next(new Error('Unauthenticated'));
      const payload = verifyAuthToken(token, env.JWT_SECRET);
      const user = await User.findById(payload.sub).select('_id role status');
      if (!user || user.status === 'DISABLED') return next(new Error('Unauthenticated'));
      socket.data.auth = { userId: String(user._id), role: user.role };
      if (user.role === 'DRIVER') {
        socket.join(`driver:${String(user._id)}`);
        // Also join active/scheduled trips so boarding:accepted always reaches the driver.
        void Trip.find({
          driverUserId: user._id,
          state: { $in: ['SCHEDULED', 'IN_PROGRESS'] },
        })
          .select('_id')
          .then((trips) => {
            for (const t of trips) socket.join(`trip:${String(t._id)}`);
          })
          .catch(() => undefined);
      }
      next();
    } catch {
      next(new Error('Unauthenticated'));
    }
  });

  io.on('connection', (socket) => {
    socket.emit('system:ready', { phase: 4, message: 'Authenticated socket connected' });

    socket.on('subscribe:fleet', () => {
      const role = socket.data.auth?.role;
      if (
        role &&
        (roleHasPermission(role, 'trips:manage') || roleHasPermission(role, 'analytics:view'))
      ) {
        socket.join('fleet');
        socket.emit('subscribed', { room: 'fleet' });
      } else {
        socket.emit('error:forbidden', { message: 'Not allowed to subscribe to fleet' });
      }
    });

    socket.on('subscribe:trip', async (tripId: string) => {
      try {
        const trip = await Trip.findById(tripId);
        if (!trip) {
          socket.emit('error:forbidden', { message: 'Trip not found' });
          return;
        }
        const { userId, role } = socket.data.auth;
        const allowed =
          roleHasPermission(role, 'tracking:view_authorized') ||
          roleHasPermission(role, 'trips:manage') ||
          String(trip.driverUserId) === userId;
        if (!allowed) {
          socket.emit('error:forbidden', { message: 'Not allowed to subscribe to this trip' });
          return;
        }
        socket.join(`trip:${tripId}`);
        socket.emit('subscribed', { room: `trip:${tripId}` });
      } catch {
        socket.emit('error:forbidden', { message: 'Subscription failed' });
      }
    });
  });

  ioRef = io;
  return io;
}
