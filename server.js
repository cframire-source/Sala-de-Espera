// Servidor de sala de espera + aviso por WhatsApp
// -------------------------------------------------
// Qué hace:
//   1. Guarda una lista de pacientes en espera (en memoria; ver nota al final
//      del README sobre pasar esto a una base de datos si se necesita).
//   2. Expone endpoints para registrar pacientes, listar la fila y llamar
//      a un paciente a un box determinado.
//   3. Al llamar a un paciente, envía un WhatsApp real con la API de Twilio.
//
// Modo de prueba (DRY RUN):
//   Si no configuras las variables de entorno de Twilio, el servidor NO falla:
//   simplemente imprime en la consola el mensaje que habría enviado. Así puedes
//   probar todo el flujo antes de tener una cuenta de Twilio aprobada.

require('dotenv').config();
const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;

// --- Configuración de Twilio -----------------------------------------
const TWILIO_ACCOUNT_SID = process.env.TWILIO_ACCOUNT_SID || '';
const TWILIO_AUTH_TOKEN = process.env.TWILIO_AUTH_TOKEN || '';
const TWILIO_WHATSAPP_FROM = process.env.TWILIO_WHATSAPP_FROM || ''; // ej: whatsapp:+56912345678

const dryRun = !TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN || !TWILIO_WHATSAPP_FROM;
const twilioClient = dryRun ? null : require('twilio')(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN);

if (dryRun) {
  console.log('⚠️  Modo DRY RUN: faltan credenciales de Twilio en .env');
  console.log('   Los mensajes se van a mostrar en esta consola, no se van a enviar de verdad.\n');
}

// --- "Base de datos" en memoria ---------------------------------------
// Para una consulta con bajo volumen esto es suficiente. Si más adelante
// se necesita que la fila sobreviva a un reinicio del servidor, se puede
// cambiar por un archivo JSON (fs) o una base de datos como SQLite.
let queue = [];
let ticketCounter = 0;

function fmtTicket(n) {
  return 'P' + String(n).padStart(2, '0');
}

function normalizePhone(phone) {
  // Deja solo dígitos y el signo +, y agrega +56 si el paciente
  // escribió el número sin código de país (asumiendo Chile).
  let p = (phone || '').replace(/[^\d+]/g, '');
  if (!p) return '';
  if (!p.startsWith('+')) {
    p = p.startsWith('56') ? '+' + p : '+56' + p.replace(/^0/, '');
  }
  return p;
}

async function sendWhatsApp(toPhone, body) {
  const to = 'whatsapp:' + toPhone;

  if (dryRun) {
    console.log(`[DRY RUN] WhatsApp a ${to}: "${body}"`);
    return { simulated: true };
  }

  const msg = await twilioClient.messages.create({
    from: TWILIO_WHATSAPP_FROM,
    to,
    body,
  });
  return { sid: msg.sid, status: msg.status };
}

// --- Endpoints ----------------------------------------------------------

// Registrar la llegada de un paciente (llamado desde el QR o por recepción)
app.post('/api/register', async (req, res) => {
  const { name, phone } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Falta el nombre del paciente' });
  }

  ticketCounter += 1;
  const patient = {
    id: 'pt_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
    name: name.trim(),
    phone: normalizePhone(phone),
    ticket: ticketCounter,
    status: 'esperando', // esperando | llamado | atendido
    box: null,
    registeredAt: new Date().toISOString(),
  };
  queue.push(patient);

  res.json({ ok: true, patient: { ...patient, ticketLabel: fmtTicket(patient.ticket) } });
});

// Listar la fila actual (para el panel de la doctora y la vista de recepción)
app.get('/api/queue', (req, res) => {
  const waiting = queue.filter(p => p.status !== 'atendido');
  res.json(waiting.map(p => ({ ...p, ticketLabel: fmtTicket(p.ticket) })));
});

// Llamar a un paciente: cambia su estado y dispara el WhatsApp
app.post('/api/call', async (req, res) => {
  const { id, box } = req.body;
  const patient = queue.find(p => p.id === id);
  if (!patient) return res.status(404).json({ error: 'Paciente no encontrado' });
  if (!box) return res.status(400).json({ error: 'Falta indicar el box' });

  patient.status = 'llamado';
  patient.box = box;
  patient.calledAt = new Date().toISOString();

  let wspResult = { skipped: true, reason: 'sin teléfono registrado' };
  if (patient.phone) {
    const body = `Hola ${patient.name}, ya puedes dirigirte al Box ${box}. Te está esperando la Dra.`;
    try {
      wspResult = await sendWhatsApp(patient.phone, body);
    } catch (err) {
      console.error('Error enviando WhatsApp:', err.message);
      wspResult = { error: err.message };
    }
  }

  res.json({ ok: true, patient: { ...patient, ticketLabel: fmtTicket(patient.ticket) }, whatsapp: wspResult });
});

// Marcar a un paciente como atendido (sale de la fila)
app.post('/api/finish', (req, res) => {
  const { id } = req.body;
  const before = queue.length;
  queue = queue.filter(p => p.id !== id);
  res.json({ ok: true, removed: before !== queue.length });
});

app.get('/health', (req, res) => res.json({ ok: true, dryRun }));

app.listen(PORT, () => {
  console.log(`Servidor de sala de espera escuchando en el puerto ${PORT}`);
});
