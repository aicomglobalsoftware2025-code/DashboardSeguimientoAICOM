// Punto de arranque del backend (equivalente a Program.cs / Startup en .NET).
import express from 'express';
import cors from 'cors';
import { sistemasRouter } from './routes/sistemas.js';
import { proyectosRouter } from './routes/proyectos.js';
import { tareasRouter } from './routes/tareas.js';
import { estadosRouter } from './routes/estados.js';
import { responsablesRouter } from './routes/responsables.js';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

// Si el cuerpo de la petición no es JSON válido, express.json() lanza un
// error ANTES de llegar a nuestras rutas. Sin este middleware, Express
// respondería con su página de error HTML por defecto — rompiendo la regla
// de "el backend siempre responde JSON ante un rechazo".
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'El cuerpo de la petición no es JSON válido.' });
  }
  next(err);
});

// Endpoint de prueba para el Checkpoint 1.
app.get('/api/ping', (req, res) => {
  res.json({ ok: true, mensaje: 'pong', hora: new Date().toISOString() });
});

app.use('/api/sistemas', sistemasRouter);
app.use('/api/proyectos', proyectosRouter);
app.use('/api/tareas', tareasRouter);
app.use('/api/estados', estadosRouter);
app.use('/api/responsables', responsablesRouter);

// Ruta /api/... que no coincidió con ninguna de las anteriores.
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Recurso no encontrado.' });
});

// Red de seguridad final: cualquier excepción no capturada dentro de una
// ruta cae aquí en vez de tumbar la respuesta a medias o devolver HTML.
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Error interno del servidor.' });
});

app.listen(PORT, () => {
  console.log(`API escuchando en http://localhost:${PORT}`);
});
