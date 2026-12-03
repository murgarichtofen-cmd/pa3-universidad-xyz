const request = require('supertest');
const { Pool } = require('pg');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { createApp } = require('../src/app');
const { createRepository } = require('../src/repository');
const services = require('../src/services');

describe.each([
  ['estudiantes', {
    codigo: 'E001', nombres: 'Ana', apellidos: 'Pérez',
    correo: 'ana@example.com', carrera: 'Sistemas',
  }, { carrera: 'Informática' }, { correo: 'incorrecto' }],
  ['cursos', {
    codigo: 'C001', nombre: 'Bases de datos', creditos: 3, docente: 'Luis Rojas',
  }, { creditos: 4 }, { creditos: -1 }],
])('%s', (service, input, changes, invalid) => {
  const route = '/api/' + service;
  let pool;
  let app;
  let client;

  beforeEach(async () => {
    if (!process.env.TEST_DATABASE_URL) throw new Error('Configura TEST_DATABASE_URL');
    pool = new Pool({
      connectionString: process.env.TEST_DATABASE_URL,
      connectionTimeoutMillis: 3000,
      max: 1,
    });
    const schema = 'test_' + service + '_' + require('node:crypto').randomUUID().replaceAll('-', '');
    client = await pool.connect();
    await client.query('BEGIN');
    await client.query('CREATE SCHEMA ' + schema);
    await client.query('SET LOCAL search_path TO ' + schema);
    await client.query(readFileSync(join(__dirname, '../db', service + '.sql'), 'utf8'));
    const repo = createRepository(client, service, Object.keys(services[service].fields));
    app = createApp(service, repo, () => client.query('SELECT 1'));
  });

  afterEach(async () => {
    try {
      if (client) await client.query('ROLLBACK');
    } finally {
      client?.release();
      client = undefined;
      await pool?.end();
    }
  });

  test('ejecuta el ciclo CRUD completo sobre PostgreSQL', async () => {
    await request(app).get('/health').expect(200);
    await request(app).get(route).expect(200, []);
    const { body, headers } = await request(app).post(route).send(input).expect(201);
    const saved = { id: body.id, ...input };
    expect(body).toEqual(saved);
    expect(headers.location).toBe(route + '/' + body.id);
    await request(app).get(headers.location).expect(200, saved);
    await request(app).get(route).expect(200, [saved]);
    await request(app).put(headers.location).send({ ...input, ...changes })
      .expect(200, { ...saved, ...changes });
    await request(app).delete(headers.location).expect(204);
    await request(app).get(headers.location).expect(404);
    await request(app).put(headers.location).send(input).expect(404);
    await request(app).delete(headers.location).expect(404);
    await request(app).get(route).expect(200, []);
  });

  test('rechaza entradas inválidas y rutas desconocidas', async () => {
    await request(app).post(route).send({ ...input, ...invalid }).expect(400);
    await request(app).post(route).send({ ...input, id: 99 }).expect(400);
    await request(app).post(route).send({}).expect(400);
    await request(app).post(route).set('Content-Type', 'application/json').send('{').expect(400);
    await request(app).post(route).set('Content-Type', 'text/plain').send('texto').expect(415);
    await request(app).get(route + '/2147483648').expect(400);
    await request(app).get('/otra-ruta').expect(404);
  });

  test('traduce una restricción de unicidad real a HTTP 409', async () => {
    await request(app).post(route).send(input).expect(201);
    const duplicate = input.correo ? { ...input, correo: 'otra@example.com' } : input;
    await request(app).post(route).send(duplicate)
      .expect(409, { error: 'Ya existe un registro con ese valor', campo: 'codigo' });
  });

  test('pagina por ID y mantiene el listado completo sin parámetros', async () => {
    const first = (await request(app).post(route).send(input).expect(201)).body;
    const other = { ...input, codigo: 'SEGUNDO' };
    if (other.correo) other.correo = 'otra@example.com';
    const second = (await request(app).post(route).send(other).expect(201)).body;

    const page = await request(app).get(route + '?limite=1').expect(200, [first]);
    const next = route + '?limite=1&despuesDe=' + first.id;
    expect(page.headers.link).toBe('<' + next + '>; rel="next"');
    await request(app).delete(route + '/' + first.id).expect(204);
    const lastPage = await request(app).get(next).expect(200, [second]);
    expect(lastPage.headers.link).toBeUndefined();
    await request(app).get(route).expect(200, [second]);
    await request(app).get(route + '?limite=101').expect(400);
    await request(app).get(route + '?limite=1&limite=2').expect(400);
    await request(app).get(route + '?despuesDe=-1').expect(400);
  });

  test('devuelve 503 cuando falla la comprobación de PostgreSQL', async () => {
    const unavailable = createApp(service, {}, () => client.query('SELECT 1 FROM tabla_inexistente'));
    await request(unavailable).get('/health')
      .expect(503, { servicio: service, estado: 'no disponible' });
  });

  test('identifica el campo duplicado al actualizar', async () => {
    await request(app).post(route).send(input).expect(201);
    const other = { ...input, codigo: 'SEGUNDO' };
    if (other.correo) other.correo = 'otra@example.com';
    const { headers } = await request(app).post(route).send(other).expect(201);
    const campo = input.correo ? 'correo' : 'codigo';
    const value = input.correo ? ' ANA@EXAMPLE.COM ' : input.codigo;
    await request(app).put(headers.location).send({ ...other, [campo]: value })
      .expect(409, { error: 'Ya existe un registro con ese valor', campo });
  });
});
