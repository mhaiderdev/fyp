/**
 * Seeds official LGU Route No. 1–18 with sequential stops for Admin trip planning.
 * Idempotent: upserts by route code and replaces stops for each route.
 */
import mongoose from 'mongoose';
import { loadEnv } from '../config/env.js';
import { LGU_ROUTES, stopCoordinates } from '../data/lguRoutes.js';
import { Route } from '../models/Route.js';
import { Stop } from '../models/Stop.js';

export async function seedLguRoutes() {
  let upserted = 0;
  for (const item of LGU_ROUTES) {
    const geometry = item.stops.map((stopName, index) => {
      const point = stopCoordinates(item.number, index, item.stops.length, stopName);
      return { lat: point.latitude, lng: point.longitude };
    });

    const route = await Route.findOneAndUpdate(
      { code: item.code },
      {
        code: item.code,
        name: item.name,
        description: `Official LGU ${item.name} — ${item.stops.length} stops`,
        geometry,
        active: true,
        fare: 15000,
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );

    await Stop.deleteMany({ routeId: route._id });
    await Stop.insertMany(
      item.stops.map((stopName, index) => {
        const point = stopCoordinates(item.number, index, item.stops.length, stopName);
        return {
          routeId: route._id,
          name: stopName,
          latitude: point.latitude,
          longitude: point.longitude,
          sequence: index,
          active: true,
        };
      }),
    );
    upserted += 1;
  }
  return upserted;
}

async function main() {
  const env = loadEnv();
  await mongoose.connect(env.MONGODB_URI);
  const count = await seedLguRoutes();
  console.log(`[seed:lgu-routes] Upserted ${count} routes with stops into lgu_smart_ai_bus`);
  await mongoose.disconnect();
}

const isDirectRun =
  process.argv[1]?.includes('seedLguRoutes') ||
  process.argv[1]?.replace(/\\/g, '/').endsWith('/scripts/seedLguRoutes.ts');

if (isDirectRun) {
  main().catch(async (error) => {
    console.error(error);
    await mongoose.disconnect().catch(() => undefined);
    process.exit(1);
  });
}
