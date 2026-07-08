// ============================================================================
// WhatsApp Server (Baileys) - سيرفر إرسال رسائل واتساب حقيقية
// ----------------------------------------------------------------------------
// يتصل بواتساب ويب عبر مكتبة Baileys
// يستقبل طلبات من الواجهة الأمامية ويرسل رسائل حقيقية
// ============================================================================

const { 
  default: makeWASocket, 
  DisconnectReason, 
  useMultiFileAuthState,
  fetchLatestBaileysVersion 
} = require('@whiskeysockets/baileys');
const express = require('express');
const cors = require('cors');
const QRCode = require('qrcode');
const P = require('pino');

const PORT = process.env.PORT || 3001;
const WEBHOOK_URL = process.env.WEBHOOK_URL || '';
const API_KEY = process.env.API_KEY || '';  // مفتاح اختياري للأمان

const logger = P({ level: process.env.LOG_LEVEL || 'info' });

let sock = null;
let qrCodeData = null;
let connectionStatus = 'disconnected';
let lastError = null;

// ============== Express Server ==============
const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' }));

// Middleware للتحقق من المفتاح (إن وُجد)
app.use((req, res, next) => {
  if (API_KEY && req.headers['x-api-key'] !== API_KEY) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
});

// Health check (مطلوب لـ Railway)
app.get('/', (req, res) => {
  res.json({ 
    service: 'Restaurant WhatsApp Server',
    status: connectionStatus,
    version: '1.0.0'
  });
});

app.get('/status', (req, res) => {
  res.json({ 
    connected: connectionStatus === 'connected',
    status: connectionStatus,
    hasQR: !!qrCodeData,
    error: lastError
  });
});

app.get('/qr', async (req, res) => {
  if (!qrCodeData) {
    return res.status(404).json({ error: 'No QR code available. Server may already be connected.' });
  }
  res.json({ qr: qrCodeData });
});

app.post('/send', async (req, res) => {
  if (connectionStatus !== 'connected') {
    return res.status(503).json({ error: 'WhatsApp not connected. Please scan QR first.' });
  }
  
  const { to, body, mediaBase64, mediaType } = req.body;
  if (!to || !body) {
    return res.status(400).json({ error: 'Missing required fields: to, body' });
  }
  
  try {
    const jid = to.includes('@') ? to : `${to}@s.whatsapp.net`;
    
    if (mediaBase64) {
      const base64Data = mediaBase64.includes(',') ? mediaBase64.split(',')[1] : mediaBase64;
      const buffer = Buffer.from(base64Data, 'base64');
      await sock.sendMessage(jid, {
        image: buffer,
        caption: body,
        mimetype: mediaType || 'image/jpeg'
      });
    } else {
      await sock.sendMessage(jid, { text: body });
    }
    
    logger.info(`✅ Sent to ${to}: ${body.substring(0, 50)}...`);
    res.json({ success: true, to, timestamp: new Date().toISOString() });
  } catch (e) {
    logger.error('Send error:', e);
    res.status(500).json({ error: e.message });
  }
});

app.post('/logout', async (req, res) => {
  try {
    if (sock) await sock.logout();
    connectionStatus = 'disconnected';
    qrCodeData = null;
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/restart', async (req, res) => {
  try {
    if (sock) await sock.end();
    setTimeout(() => startWhatsApp(), 1000);
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ============== WhatsApp Connection ==============
async function startWhatsApp() {
  try {
    const { state, saveCreds } = await useMultiFileAuthState('./auth_info');
    const { version, isLatest } = await fetchLatestBaileysVersion();
    
    logger.info(`Using Baileys version ${version}, isLatest: ${isLatest}`);
    
    sock = makeWASocket({
      version,
      auth: state,
      // printQRInTerminal removed in v6.7+, handled via connection.update event,
      logger: P({ level: 'silent' }), // تقليل الضوضاء
      browser: ['Restaurant Tasks', 'Chrome', '1.0.0'],
      generateHighQualityLinkPreview: true
    });
    
    sock.ev.on('creds.update', saveCreds);
    
    sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;
      
      if (qr) {
        qrCodeData = await QRCode.toDataURL(qr);
        connectionStatus = 'qr_ready';
        logger.info('📱 QR Code ready - scan with your phone');
      }
      
      if (connection === 'close') {
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
        logger.warn(`Connection closed, statusCode: ${statusCode}, reconnecting: ${shouldReconnect}`);
        connectionStatus = 'disconnected';
        lastError = lastDisconnect?.error?.message || 'Unknown error';
        
        if (shouldReconnect) {
          setTimeout(() => startWhatsApp(), 5000);
        } else {
          logger.error('❌ Logged out - need new QR scan');
          qrCodeData = null;
        }
      } else if (connection === 'open') {
        connectionStatus = 'connected';
        qrCodeData = null;
        lastError = null;
        logger.info('✅ WhatsApp connected successfully!');
      }
    });
    
    // استقبال الرسائل الواردة
    sock.ev.on('messages.upsert', async ({ messages, type }) => {
      if (type !== 'notify') return;
      
      for (const msg of messages) {
        if (msg.key.fromMe) continue;
        
        const fromJid = msg.key.remoteJid;
        if (!fromJid.endsWith('@s.whatsapp.net')) continue;
        
        const from = fromJid.replace('@s.whatsapp.net', '');
        const body = msg.message?.conversation || 
                     msg.message?.extendedTextMessage?.text || 
                     msg.message?.imageMessage?.caption || '';
        
        let imageBase64 = null;
        if (msg.message?.imageMessage) {
          try {
            const buffer = await sock.downloadMediaMessage(msg);
            imageBase64 = `data:image/jpeg;base64,${buffer.toString('base64')}`;
          } catch (e) {
            logger.error('Image download failed:', e);
          }
        }
        
        logger.info(`📩 Message from ${from}: ${body.substring(0, 50)}`);
        
        // إرسال للويب هوك
        if (WEBHOOK_URL) {
          try {
            await fetch(WEBHOOK_URL, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ 
                from, 
                body, 
                image: imageBase64,
                timestamp: msg.messageTimestamp,
                messageId: msg.key.id
              })
            });
          } catch (e) {
            logger.error('Webhook failed:', e);
          }
        }
      }
    });
  } catch (e) {
    logger.error('Start error:', e);
    connectionStatus = 'error';
    lastError = e.message;
    setTimeout(() => startWhatsApp(), 10000);
  }
}

// ============== Start ==============
app.listen(PORT, () => {
  logger.info(`🚀 WhatsApp Server running on port ${PORT}`);
  logger.info(`📡 Webhook URL: ${WEBHOOK_URL || '(none)'}`);
  logger.info(`🔒 API Key: ${API_KEY ? 'enabled' : 'disabled'}`);
  startWhatsApp();
});

// Graceful shutdown
process.on('SIGTERM', async () => {
  logger.info('SIGTERM received, shutting down...');
  if (sock) await sock.end();
  process.exit(0);
});
