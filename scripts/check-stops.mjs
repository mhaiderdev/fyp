import mongoose from 'mongoose';
import { loadEnv } from '../server/src/config/env.ts';
import { Stop } from '../server/src/models/Stop.ts';

const env = loadEnv();
await mongoose.connect(env.MONGODB_URI);
const rows = await Stop.find({
  name: { $in: ['Kalma Chowk', 'Harbanspura', 'LGU', 'Firdous Market'] },
}).select('name latitude longitude');
console.log(rows.map((r) => ({ name: r.name, lat: r.latitude, lng: r.longitude })));
await mongoose.disconnect();
