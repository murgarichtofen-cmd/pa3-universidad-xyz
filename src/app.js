const express = require('express');
const services = require('./services');

function readInteger(value, min, max) {
  if (typeof value !== 'string' || !/^(0|[1-9]\d*)$/.test(value)) return undefined;
  const number = Number(value);
  return number >= min && number <= max ? number : undefined;
}

function createApp(service, repository, checkDatabase) {
  const app = express();
  const { fields } = services[service];
  const route = '/api/' + service;

  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));

  app.get('/health', async (_req, res) => {
    try {
      await checkDatabase();
      res.json({ servicio: service, estado: 'disponible' });
    } catch {
      res.status(503).json({ servicio: service, estado: 'no disponible' });
    }
  });

  app.param('id', (req, res, next, value) => {
    const id = readInteger(value, 1, 2147483647);
    if (id === undefined) {
      return res.status(400).json({ error: 'ID inválido' });
    }
    req.recordId = id;
    next();
  });

  function validate(req, res, next) {
    if (!req.is('application/json')) {
      return res.status(415).json({ error: 'Se requiere application/json' });
    }
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).json({ error: 'Se requiere un objeto JSON' });
    }
    const invalid = Object.keys(body).filter((key) => !Object.hasOwn(fields, key));
    const record = {};
    for (const [key, isValid] of Object.entries(fields)) {
      const raw = body[key];
      let value = typeof raw === 'string' ? raw.trim() : raw;
      if (key === 'correo' && typeof value === 'string') value = value.toLowerCase();
      if (!isValid(value)) invalid.push(key);
      record[key] = value;
    }
    if (invalid.length) {
      return res.status(400).json({ error: 'Campos inválidos', campos: invalid });
    }
    req.record = record;
    next();
  }

  const missing = (res) => res.status(404).json({ error: 'Registro no encontrado' });

  app.get(route, async (req, res) => {
    const { limite, despuesDe } = req.query;
    if (limite === undefined && despuesDe === undefined) {
      return res.json(await repository.list());
    }

    const limit = readInteger(limite ?? '50', 1, 100);
    const afterId = readInteger(despuesDe ?? '0', 0, 2147483647);
    if (limit === undefined || afterId === undefined) {
      return res.status(400).json({ error: 'Parámetros de paginación inválidos' });
    }

    const records = await repository.listPage(afterId, limit);
    if (records.length > limit) {
      const query = new URLSearchParams({ limite: limit, despuesDe: records[limit - 1].id });
      res.links({ next: route + '?' + query });
    }
    return res.json(records.slice(0, limit));
  });
  app.post(route, validate, async (req, res) => {
    const record = await repository.create(req.record);
    res.location(route + '/' + record.id).status(201).json(record);
  });
  app.get(route + '/:id', async (req, res) => {
    const record = await repository.find(req.recordId);
    return record ? res.json(record) : missing(res);
  });
  app.put(route + '/:id', validate, async (req, res) => {
    const record = await repository.update(req.recordId, req.record);
    return record ? res.json(record) : missing(res);
  });
  app.delete(route + '/:id', async (req, res) => {
    if (!(await repository.remove(req.recordId))) return missing(res);
    res.status(204).end();
  });

  app.use((_req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));
  app.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.code === '23505') {
      const campo = error.constraint === 'estudiantes_correo_key' ? 'correo' : 'codigo';
      return res.status(409).json({ error: 'Ya existe un registro con ese valor', campo });
    }
    if (error.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'JSON inválido' });
    }
    if (error.status === 400) {
      return res.status(400).json({ error: 'Solicitud inválida' });
    }
    if (error.status === 413 || error.status === 415) {
      return res.status(error.status).json({ error: 'Tamaño o formato de solicitud no admitido' });
    }
    console.error(error);
    res.status(500).json({ error: 'Error interno del servidor' });
  });

  return app;
}

module.exports = { createApp };
