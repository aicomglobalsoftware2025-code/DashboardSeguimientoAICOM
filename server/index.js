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

// Endpoint de prueba para el Checkpoint 1.
app.get('/api/ping', (req, res) => {
  res.json({ ok: true, mensaje: 'pong', hora: new Date().toISOString() });
});

app.use('/api/sistemas', sistemasRouter);
app.use('/api/proyectos', proyectosRouter);
app.use('/api/tareas', tareasRouter);
app.use('/api/estados', estadosRouter);
app.use('/api/responsables', responsablesRouter);

app.listen(PORT, () => {
  console.log(`API escuchando en http://localhost:${PORT}`);
});
