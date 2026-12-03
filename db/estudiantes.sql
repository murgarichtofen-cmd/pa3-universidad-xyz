CREATE TABLE estudiantes (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  codigo varchar(30) NOT NULL UNIQUE,
  nombres varchar(100) NOT NULL,
  apellidos varchar(100) NOT NULL,
  correo varchar(254) NOT NULL UNIQUE,
  carrera varchar(150) NOT NULL
);
