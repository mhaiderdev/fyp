import { Router } from 'express';
import type { EnvConfig } from '../config/env.js';
import type { AuthMiddleware } from '../middleware/authMiddleware.js';
import { Notification } from '../models/Notification.js';
import { answerChat } from '../services/chatbotService.js';
import { AppError } from '../utils/errors.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { z } from 'zod';

export function createNotificationRoutes(_env: EnvConfig, auth: AuthMiddleware): Router {
  const router = Router();
  const guard = [auth.requireAuth, auth.requireActiveUser] as const;

  router.get(
    '/notifications',
    ...guard,
    asyncHandler(async (req, res) => {
      const notifications = await Notification.find({ recipientUserId: req.auth!.userId })
        .sort({ createdAt: -1 })
        .limit(100);
      const unreadCount = await Notification.countDocuments({
        recipientUserId: req.auth!.userId,
        readAt: { $exists: false },
      });
      res.json({ notifications, unreadCount });
    }),
  );

  router.post(
    '/notifications/:id/read',
    ...guard,
    auth.requireCsrf,
    asyncHandler(async (req, res) => {
      const notification = await Notification.findOne({
        _id: req.params.id,
        recipientUserId: req.auth!.userId,
      });
      if (!notification) throw new AppError('Notification not found', 404, 'NOT_FOUND');
      notification.readAt = new Date();
      await notification.save();
      res.json({ notification });
    }),
  );

  router.post(
    '/notifications/read-all',
    ...guard,
    auth.requireCsrf,
    asyncHandler(async (req, res) => {
      await Notification.updateMany(
        { recipientUserId: req.auth!.userId, readAt: { $exists: false } },
        { $set: { readAt: new Date() } },
      );
      res.json({ ok: true });
    }),
  );

  router.post(
    '/chat',
    ...guard,
    auth.requireCsrf,
    auth.requireRoles('SYSTEM_ADMIN', 'TRANSPORT_MANAGER', 'STUDENT_STAFF'),
    asyncHandler(async (req, res) => {
      const body = z.object({ message: z.string().min(1).max(1000) }).parse(req.body);
      const result = await answerChat(body.message, {
        userId: req.auth!.userId,
        role: req.auth!.role,
      });
      res.json({
        ...result,
        llmConfigured: false,
        note:
          'Hybrid RAG assistant: TF-IDF cosine retrieval over approved campus-bus docs (ML service) plus role-scoped live MongoDB answers. No external LLM required.',
      });
    }),
  );

  return router;
}
