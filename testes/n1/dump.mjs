import Fastify from '../../node_modules/fastify/fastify.js';
import { crmAppRoutes } from '../../dist/routes/crmApp.js';
const app = Fastify();
await crmAppRoutes(app);
const r = await app.inject({ method: 'GET', url: '/crm' });
process.stdout.write(r.body);
