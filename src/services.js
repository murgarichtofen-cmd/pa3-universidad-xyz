const text = (max) => (value) =>
  typeof value === 'string' && value.length > 0 && value.length <= max && !value.includes('\u0000');

module.exports = {
  estudiantes: {
    port: 3001,
    fields: {
      codigo: text(30),
      nombres: text(100),
      apellidos: text(100),
      correo: (value) => text(254)(value) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
      carrera: text(150),
    },
  },
  cursos: {
    port: 3002,
    fields: {
      codigo: text(30),
      nombre: text(150),
      creditos: (value) => Number.isInteger(value) && value >= 0 && value <= 2147483647,
      docente: text(150),
    },
  },
};
