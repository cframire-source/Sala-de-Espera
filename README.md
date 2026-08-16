# Servidor de sala de espera — aviso por WhatsApp

Este es el servidor pequeño que falta para que el aviso de "pase al Box 4" le llegue
de verdad al celular del paciente. La página del prototipo (la que ya viste) se
conectaría a este servidor en vez de simular el envío.

## Qué incluye

- `POST /api/register` — registra a un paciente (nombre + teléfono) y le asigna un ticket.
- `GET /api/queue` — devuelve la fila de pacientes esperando.
- `POST /api/call` — marca a un paciente como llamado a un box **y le envía el WhatsApp**.
- `POST /api/finish` — saca a un paciente de la fila cuando ya fue atendido.

## Probarlo ahora mismo, sin cuenta de Twilio

El servidor arranca en **modo de prueba (DRY RUN)** si no le pones credenciales de
Twilio: en vez de mandar el WhatsApp real, imprime el mensaje en la consola. Así
puedes probar todo el flujo (registrar, llamar, ver la fila) antes de pagar o
configurar nada.

```bash
npm install
node server.js
```

Con eso corriendo, en otra terminal puedes probar:

```bash
curl -X POST http://localhost:3000/api/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Sofía Reyes","phone":"912345678"}'
```

## Activar el envío real por WhatsApp

1. Crea una cuenta en [twilio.com](https://www.twilio.com).
2. Dentro de la consola de Twilio, activa el canal de **WhatsApp Business**
   (Twilio te guía paso a paso; incluye verificar el negocio ante Meta, lo que
   puede tomar algunos días).
3. Copia el archivo `.env.example` a `.env` y completa:
   - `TWILIO_ACCOUNT_SID` y `TWILIO_AUTH_TOKEN` (los encuentras en el panel principal de Twilio).
   - `TWILIO_WHATSAPP_FROM` con el número de WhatsApp que te asignó Twilio, en formato `whatsapp:+56...`.
4. Reinicia el servidor. Ya no va a mostrar el aviso de "DRY RUN": los mensajes se
   enviarán de verdad.

## Cómo desplegarlo (para que funcione desde cualquier lado, no solo tu computador)

No hace falta un servidor propio ni conocimientos de infraestructura. Servicios
como **Railway** o **Render** tienen un plan gratuito o muy económico donde subes
esta carpeta (conectando tu cuenta de GitHub) y queda funcionando con una URL
pública en pocos minutos. Los pasos generales son:

1. Sube esta carpeta a un repositorio de GitHub.
2. En Railway/Render, "New Project" → conectar el repositorio.
3. Agregar las mismas variables de entorno del archivo `.env` en el panel del
   servicio (nunca subir el `.env` real a GitHub).
4. El servicio te da una URL pública (por ejemplo `https://tu-consulta.up.railway.app`),
   que es a la que se conectaría la app de la doctora y la de registro de pacientes.

## Nota sobre los datos

Ahora mismo la fila de pacientes se guarda en memoria (se borra si el servidor se
reinicia). Para una consulta con bajo volumen esto suele ser suficiente, pero si
más adelante se quiere guardar historial o que sobreviva a reinicios, se puede
cambiar fácilmente por una base de datos pequeña (SQLite o similar).

## Costo estimado

Con ~10 llamados al día (~200/mes), y asumiendo que el paciente escribe primero al
WhatsApp de la consulta al registrarse (lo que abre la ventana de servicio gratuita
de Meta), el costo mensual debería rondar **entre USD 1 y 3**, más el arriendo del
número de WhatsApp Business (USD 1-2/mes aprox.). Conviene revisar el precio actual
en la [calculadora de Twilio](https://www.twilio.com/es-mx/whatsapp/pricing) antes
de decidir, ya que las tarifas de Meta se actualizan trimestralmente.
