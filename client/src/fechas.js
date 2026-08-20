// Utilidades de fechas para el eje de tiempo del grid de Seguimiento.
// Todo se maneja en UTC "a propósito": una fecha ISO como '2026-08-03' no
// lleva hora, y si la parseamos con new Date('2026-08-03') el navegador la
// interpreta en UTC medianoche; si luego mezclamos aritmética en huso local
// aparecen corrimientos de un día. Por eso todo aquí entra/sale como
// Date.UTC(...) y getUTC*(), nunca new Date() a secas ni getDate()/getMonth().

const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

function parsear(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function formatear(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// Formato compacto dd/mm para las columnas Inicio/Fin de la tarea en el grid.
export function formatoCorto(iso) {
  if (!iso) return '—';
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
}

// Estas dos SÍ usan la hora local a propósito (a diferencia del resto del
// archivo): "hoy" y "este mes" son sobre el calendario del usuario, no sobre
// una fecha ISO ya fija que estemos manipulando en el grid.
export function hoyISO() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dia = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${dia}`;
}

export function finDeMesActualISO() {
  const d = new Date();
  const ultimoDia = new Date(d.getFullYear(), d.getMonth() + 1, 0); // día 0 del mes siguiente
  const m = String(ultimoDia.getMonth() + 1).padStart(2, '0');
  const dia = String(ultimoDia.getDate()).padStart(2, '0');
  return `${ultimoDia.getFullYear()}-${m}-${dia}`;
}

export function inicioDeMesActualISO() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${d.getFullYear()}-${m}-01`;
}

// Día laborable anterior a una fecha ISO cualquiera: si esa fecha es lunes,
// retrocede al viernes (cubre el fin de semana); cualquier otro día,
// simplemente el día anterior. Generalización de ultimoDiaLaborableISO (que
// era solo "anterior a HOY") para el Tablero de Dailies, que necesita el
// mismo corte pero para fechas pasadas elegidas por el usuario. Va por UTC
// (como el resto del archivo, no como ultimoDiaLaborableISO): una vez que ya
// se tiene la fecha ISO fija, el día de la semana que le corresponde es un
// hecho de calendario, no depende de husos horarios.
export function ultimoDiaLaborableAntesDe(iso) {
  const d = parsear(iso);
  const dow = d.getUTCDay(); // 0=domingo..6=sábado
  const diasAtras = dow === 1 ? 3 : 1; // lunes -> viernes; resto -> ayer
  return formatear(sumarDias(d, -diasAtras));
}

// Para el reporte "Generar mi daily": el día laborable anterior a HOY.
export function ultimoDiaLaborableISO() {
  return ultimoDiaLaborableAntesDe(hoyISO());
}

// Ventana móvil por defecto de la Vista de Seguimiento: hoy -14 / hoy +14
// días de calendario (sin redondear a semana completa). generarColumnasTiempo
// ya filtra a L-V aunque el rango no empiece en lunes.
export function ventanaHoy(diasHaciaAtras = 14, diasHaciaAdelante = 14) {
  const hoy = new Date();
  const inicio = new Date(hoy);
  inicio.setDate(inicio.getDate() - diasHaciaAtras);
  const fin = new Date(hoy);
  fin.setDate(fin.getDate() + diasHaciaAdelante);

  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { inicio: iso(inicio), fin: iso(fin) };
}

// Lunes a viernes de la semana actual, en hora LOCAL (a propósito, igual
// que hoyISO/finDeMesActualISO): esto arranca de `new Date()` fresco, no de
// un ISO ya fijo que estemos parseando, así que no aplica el criterio UTC
// del resto del archivo (ese es para el eje de tiempo del grid).
export function semanaActualISO() {
  const hoy = new Date();
  const dow = hoy.getDay(); // 0=domingo..6=sábado
  const diasDesdeElLunes = (dow + 6) % 7; // domingo(0) -> 6, lunes(1) -> 0, etc.
  const lunes = new Date(hoy);
  lunes.setDate(lunes.getDate() - diasDesdeElLunes);
  const viernes = new Date(lunes);
  viernes.setDate(viernes.getDate() + 4);

  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { inicio: iso(lunes), fin: iso(viernes) };
}

function sumarDias(date, n) {
  const copia = new Date(date);
  copia.setUTCDate(copia.getUTCDate() + n);
  return copia;
}

// Lunes de la semana que contiene `date` (0=domingo..6=sábado en getUTCDay).
function lunesDeSemana(date) {
  const dow = date.getUTCDay();
  const diasDesdeElLunes = (dow + 6) % 7; // domingo(0) -> 6, lunes(1) -> 0, etc.
  return sumarDias(date, -diasDesdeElLunes);
}

function viernesDeSemana(date) {
  return sumarDias(lunesDeSemana(date), 4);
}

/**
 * Calcula el rango [min, max] del eje de tiempo: arranca en el menor
 * inicio/mayor fin entre las "bases" (ej. el proyecto) y las tareas, y lo
 * EXTIENDE si alguna tarea cae fuera — nunca lo recorta. Devuelve fechas ISO
 * ya redondeadas a semana completa (lunes/viernes), o null si no hay ninguna
 * fecha en todo el conjunto.
 */
export function calcularRangoExtendido(bases, tareas) {
  let min = null;
  let max = null;

  const considerarInicio = (iso) => {
    if (!iso) return;
    const d = parsear(iso);
    if (!min || d < min) min = d;
  };
  const considerarFin = (iso) => {
    if (!iso) return;
    const d = parsear(iso);
    if (!max || d > max) max = d;
  };

  for (const base of bases) {
    considerarInicio(base.inicio);
    considerarFin(base.fin);
  }
  for (const tarea of tareas) {
    considerarInicio(tarea.inicio);
    considerarFin(tarea.fin);
  }

  if (!min || !max) return null;

  return {
    inicio: formatear(lunesDeSemana(min)),
    fin: formatear(viernesDeSemana(max)),
  };
}

/**
 * Genera las columnas del eje de tiempo (solo L-V) entre inicioISO y finISO
 * (ya redondeados por calcularRangoExtendido). Devuelve:
 * - dias: [{ fecha: '2026-08-03', diaMes: 3 }, ...] uno por columna.
 * - meses: [{ label: 'Agosto 2026', colspan: 21 }, ...] para la fila superior.
 */
export function generarColumnasTiempo(inicioISO, finISO) {
  const dias = [];
  let cursor = parsear(inicioISO);
  const fin = parsear(finISO);

  while (cursor <= fin) {
    const dow = cursor.getUTCDay();
    if (dow >= 1 && dow <= 5) {
      dias.push({
        fecha: formatear(cursor),
        diaMes: cursor.getUTCDate(),
        mesKey: `${cursor.getUTCFullYear()}-${cursor.getUTCMonth()}`,
        mesLabel: `${MESES[cursor.getUTCMonth()]} ${cursor.getUTCFullYear()}`,
      });
    }
    cursor = sumarDias(cursor, 1);
  }

  const meses = [];
  for (const dia of dias) {
    const ultimo = meses[meses.length - 1];
    if (ultimo && ultimo.mesKey === dia.mesKey) {
      ultimo.colspan += 1;
    } else {
      meses.push({ mesKey: dia.mesKey, label: dia.mesLabel, colspan: 1 });
    }
  }

  return { dias, meses };
}

/**
 * Ubica una fecha dentro de la lista de columnas `dias` (generada por
 * generarColumnasTiempo), devolviendo el índice (0-based) de la columna.
 * Si la fecha cae en fin de semana, se redondea: 'inicio' avanza al lunes
 * siguiente, 'fin' retrocede al viernes anterior.
 */
export function indiceColumna(dias, iso, modo) {
  let d = parsear(iso);
  const dow = d.getUTCDay();
  if (dow === 0 || dow === 6) {
    // Fin de semana: 'inicio' avanza al lunes de la semana siguiente,
    // 'fin' retrocede al viernes de la semana en curso.
    d = modo === 'fin' ? viernesDeSemana(d) : sumarDias(lunesDeSemana(d), 7);
  }
  const isoAjustado = formatear(d);
  return dias.findIndex((dia) => dia.fecha === isoAjustado);
}

/**
 * Posición de la barra de una tarea dentro de la ventana visible (`dias`),
 * RECORTANDO a los bordes si la tarea se sale — nunca la esconde. Compara
 * las fechas como strings ISO ('YYYY-MM-DD' ordena igual que cronológico,
 * no hace falta parsear a Date para esto).
 * Devuelve { inicio, largo } o null si la tarea no tiene fechas o cae
 * completamente fuera de la ventana (nada que recortar, en ese caso sí no
 * hay barra que dibujar).
 */
export function rangoVisibleBarra(dias, tarea) {
  if (!tarea.inicio || !tarea.fin || dias.length === 0) return null;

  const primerDia = dias[0].fecha;
  const ultimoDia = dias[dias.length - 1].fecha;

  const inicioRecortado = tarea.inicio < primerDia ? primerDia : tarea.inicio;
  const finRecortado = tarea.fin > ultimoDia ? ultimoDia : tarea.fin;
  if (inicioRecortado > finRecortado) return null; // totalmente fuera de la ventana

  const inicioIdx = indiceColumna(dias, inicioRecortado, 'inicio');
  const finIdx = indiceColumna(dias, finRecortado, 'fin');
  if (inicioIdx === -1 || finIdx === -1 || finIdx < inicioIdx) return null;

  return { inicio: inicioIdx, largo: finIdx - inicioIdx + 1 };
}

// Fechas L-V dentro de [desdeISO, hastaISO] (inclusive), para el selector de
// rango del Tablero de Dailies: cada día laborable del rango se consulta y
// se muestra por separado, nunca mezclado.
export function diasLaborablesEnRango(desdeISO, hastaISO) {
  const dias = [];
  let cursor = parsear(desdeISO);
  const fin = parsear(hastaISO);
  while (cursor <= fin) {
    const dow = cursor.getUTCDay();
    if (dow >= 1 && dow <= 5) dias.push(formatear(cursor));
    cursor = sumarDias(cursor, 1);
  }
  return dias;
}
