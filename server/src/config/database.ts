import mongoose from 'mongoose';
import type { EnvConfig } from './env.js';

export type DatabaseStatus = {
  connected: boolean;
  readyState: number;
  message: string;
};

let lastStatus: DatabaseStatus = {
  connected: false,
  readyState: 0,
  message: 'Not connected yet',
};

export function getDatabaseStatus(): DatabaseStatus {
  return {
    ...lastStatus,
    readyState: mongoose.connection.readyState,
  };
}

export async function connectDatabase(env: EnvConfig): Promise<DatabaseStatus> {
  try {
    await mongoose.connect(env.MONGODB_URI);
    lastStatus = {
      connected: true,
      readyState: mongoose.connection.readyState,
      message: 'Connected to MongoDB',
    };
    return lastStatus;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Unknown MongoDB connection error';

    lastStatus = {
      connected: false,
      readyState: mongoose.connection.readyState,
      message: `MongoDB unavailable: ${message}`,
    };

    // Phase 1: allow the API to start so health checks can report DB status honestly.
    console.warn(`[database] ${lastStatus.message}`);
    return lastStatus;
  }
}
