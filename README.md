# Plataforma académica de microservicios

| Datos del PA3 | |
| --- | --- |
| Universidad | Universidad Continental |
| Curso | Desarrollo de Aplicaciones Web |
| Docente | Christian Alonso Vega Cervantes |
| Integrante | Rojas Fuente Giorgio |
| NRC | 38685 |
| Año | 2026 |

## Descripción

Backend para gestionar estudiantes y cursos de la Universidad Tecnológica XYZ. Los dos microservicios exponen una API REST. Cada uno ejecuta su propio proceso, utiliza su base de datos PostgreSQL y puede desplegarse de manera independiente.

## Tecnologías

Node.js 24, Express 5 y PostgreSQL 17. Jest y Supertest para las pruebas de integración, Docker Compose para el arranque local y GitHub Actions para ejecutar las pruebas en el repositorio.

## Servicios

| Servicio | Puerto | Base de datos | Ruta |
| --- | --- | --- | --- |
| Estudiantes | 3001 | estudiantes | /api/estudiantes |
| Cursos | 3002 | cursos | /api/cursos |

## Inicio rápido

Con Docker y Docker Compose en ejecución, abre una terminal en esta carpeta:

```powershell
docker compose up -d --build --wait
docker compose ps
Invoke-RestMethod http://localhost:3001/health
Invoke-RestMethod http://localhost:3002/health
```

PostgreSQL inicializa las tablas de `db/` al crear los volúmenes. Cada volumen conserva sus datos al ejecutar `docker compose down`. Para desplegar solo uno de los servicios, ejecuta `docker compose up -d --build estudiantes` o `docker compose up -d --build cursos`.

### Ejecución sin Docker

Instala Node.js 22 o superior y PostgreSQL. Crea dos bases vacías con usuarios autorizados para crear las tablas y operar sobre ellas. Importa el archivo SQL correspondiente una vez en cada base. Por ejemplo, con las URL de conexión ya guardadas en variables de PowerShell:

```powershell
psql "$estudiantesUrl" -v ON_ERROR_STOP=1 -f db/estudiantes.sql
psql "$cursosUrl" -v ON_ERROR_STOP=1 -f db/cursos.sql
npm ci
```

Ejecuta `npm start` en dos terminales con la configuración correspondiente. Define `$env:SERVICE` como `estudiantes` o `cursos` y `$env:DATABASE_URL` con la URL de su base en cada terminal. La variable `PORT` permite cambiar el puerto por defecto.

## Contrato HTTP

| Método | Ruta para cada recurso | Respuesta exitosa |
| --- | --- | --- |
| GET | `/api/<recurso>` | `200` y un arreglo ordenado por ID |
| POST | `/api/<recurso>` | `201`, registro creado y cabecera `Location` |
| GET | `/api/<recurso>/:id` | `200` y registro |
| PUT | `/api/<recurso>/:id` | `200` y registro actualizado |
| DELETE | `/api/<recurso>/:id` | `204` sin cuerpo |
| GET | `/health` | `200` si la tabla es accesible o `503` si falla |

`<recurso>` es `estudiantes` o `cursos`. El ID es un entero positivo generado por PostgreSQL. POST y PUT requieren todos los campos editables y `Content-Type: application/json`. PUT reemplaza todos los campos editables. El código es único dentro de cada servicio. El correo se guarda en minúsculas y es único entre estudiantes. Los créditos deben ser enteros no negativos.

Las solicitudes inválidas devuelven `400`, los recursos o rutas inexistentes `404`, los duplicados `409`, los cuerpos mayores a 16 KiB `413` y los formatos no admitidos `415`. Los errores tienen un campo `error` y los errores por campos inválidos incluyen `campos`.

Para recorrer grandes listados, usa `GET /api/estudiantes?limite=20` o la misma consulta en cursos. Sigue el enlace con `rel="next"` de la cabecera `Link` hasta que desaparezca. El enlace incluye `despuesDe`, el último ID devuelto. El límite admite valores de 1 a 100 y toma el valor 50 cuando solo se indica el cursor. Sin parámetros, ambas rutas devuelven el listado completo.

En una respuesta `409`, el campo `campo` indica qué valor causó el conflicto, `codigo` o `correo`.

### Crear un estudiante y un curso

```powershell
$estudiante = @{
  codigo = 'E001'; nombres = 'Ana'; apellidos = 'Pérez'
  correo = 'ana@example.com'; carrera = 'Ingeniería de Sistemas'
} | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://localhost:3001/api/estudiantes `
  -ContentType 'application/json; charset=utf-8' -Body $estudiante

$curso = @{
  codigo = 'C001'; nombre = 'Bases de datos'; creditos = 3; docente = 'Luis Rojas'
} | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://localhost:3002/api/cursos `
  -ContentType 'application/json; charset=utf-8' -Body $curso
```

## Pruebas automatizadas

Jest y Supertest verifican el CRUD, la paginación, la comprobación de salud, el rechazo de solicitudes inválidas y los conflictos por duplicados en ambos servicios. Cada prueba aplica el esquema SQL en una transacción aislada sobre PostgreSQL y revierte sus cambios al finalizar.

```powershell
docker compose -p xyz-pruebas -f compose.test.yaml up -d --wait
npm ci
$env:TEST_DATABASE_URL = 'postgres://xyz_test:xyz_test@localhost:55432/xyz_test'
npm test
docker compose -p xyz-pruebas -f compose.test.yaml down
```

Puedes usar otra instancia de PostgreSQL configurando `TEST_DATABASE_URL` con un usuario que pueda crear esquemas. GitHub Actions ejecutará las pruebas al subir el proyecto a GitHub y en cada pull request.

## Estructura

- `src/app.js` define rutas, validaciones y respuestas HTTP.
- `src/services.js` define campos y puertos por servicio.
- `src/repository.js` ejecuta consultas parametrizadas.
- `src/server.js` configura y arranca el proceso.
- `db/` contiene el esquema inicial de cada base.
- `test/` y `.github/workflows/` contienen las pruebas y su ejecución en CI.
