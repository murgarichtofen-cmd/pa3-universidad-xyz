const { Pool } = require('pg');
const { createApp } = require('./app');
const { createRepository } = require('./repository');
const services = require('./services');

const service = process.env.SERVICE;
if (!Object.hasOwn(services, service) || !process.env.DATABASE_URL) {
  throw new Error('Configura SERVICE (estudiantes o cursos) y DATABASE_URL');
}

const { fields, port: defaultPort } = services[service];
const port = Number(process.env.PORT ?? defaultPort);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT debe ser un número de puerto entre 1 y 65535');
}
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 3000,
  statement_timeout: 5000,
});
pool.on('error', (error) => console.error('Conexión inactiva de PostgreSQL', error));

const repository = createRepository(pool, service, Object.keys(fields));
const app = createApp(service, repository, () => pool.query('SELECT 1 FROM ' + service + ' LIMIT 1'));
const server = app.listen(port, () => {
  console.log(service + ' escucha en el puerto ' + server.address().port);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => server.close(async (error) => {
    try {
      await pool.end();
      if (error) throw error;
    } catch (shutdownError) {
      console.error(shutdownError);
      process.exitCode = 1;
    }
  }));
}
