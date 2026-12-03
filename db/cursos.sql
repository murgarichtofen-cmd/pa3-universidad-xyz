CREATE TABLE cursos (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  codigo varchar(30) NOT NULL UNIQUE,
  nombre varchar(150) NOT NULL,
  creditos integer NOT NULL CHECK (creditos >= 0),
  docente varchar(150) NOT NULL
);
