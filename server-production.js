const express = require('express');
const path = require('path');
const crypto = require('crypto');
const { createClient } = require('redis');

// Production-ready server with optional Redis backing
const {
  setupSecurity,
  validators,
  NoteEncryption,
  logger,
  corsOptions,
  config,
  secretKey: exportedSecretKey
} = require('./security/config');

const app = express();
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Redis client (optional)
let redisClient = null;
let redisAvailable = false;

async function initRedis() {
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) {
    logger && logger.info && logger.info('REDIS_URL not set - running with in-memory fallback');
    return;
  }

  try {
    redisClient = createClient({ url: redisUrl });
    redisClient.on('error', (err) => logger && logger.error('Redis error', err));
    redisClient.on('connect', () => logger && logger.info('Redis connecting...'));
    redisClient.on('ready', () => {
      redisAvailable = true;
      logger && logger.info && logger.info('Redis ready');
    });

    await redisClient.connect();
  } catch (err) {
    logger && logger.error && logger.error('Failed to initialize Redis, continuing with memory store', err);
    redisClient = null;
    redisAvailable = false;
  }
}

// In-memory fallback store (single process only)
const memoryStore = new Map();

// Initialize security and encryption
try {
  setupSecurity(app);
} catch (err) {
  console.warn('Security setup warning:', err);
}

const secret = process.env.SECRET_KEY || exportedSecretKey || crypto.randomBytes(32).toString('hex');
const noteEncryption = new NoteEncryption(secret);

// Utilities
function generateNoteId() {
  return 'note_' + crypto.randomBytes(16).toString('hex');
}

function hashIp(ip) {
  return crypto.createHash('sha256').update(ip || '').digest('hex');
}

async function storeNote(id, data) {
  const ttlSeconds = Math.floor((config.noteLifetime || 24 * 60 * 60 * 1000) / 1000);
  const payload = JSON.stringify(data);

  if (redisAvailable && redisClient) {
    await redisClient.set(id, payload, { EX: ttlSeconds });
  } else {
    memoryStore.set(id, { payload, expiresAt: Date.now() + ttlSeconds * 1000 });
  }
}

async function getNoteRaw(id) {
  if (redisAvailable && redisClient) {
    const raw = await redisClient.get(id);
    return raw;
  }

  const entry = memoryStore.get(id);
  if (!entry) return null;
  if (entry.expiresAt && Date.now() > entry.expiresAt) {
    memoryStore.delete(id);
    return null;
  }
  return entry.payload;
}

async function updateNoteRaw(id, data, expireSeconds) {
  const payload = JSON.stringify(data);
  if (redisAvailable && redisClient) {
    if (expireSeconds) {
      await redisClient.set(id, payload, { EX: expireSeconds });
    } else {
      await redisClient.set(id, payload);
    }
  } else {
    memoryStore.set(id, { payload, expiresAt: expireSeconds ? Date.now() + expireSeconds * 1000 : null });
  }
}

async function deleteNote(id) {
  if (redisAvailable && redisClient) {
    await redisClient.del(id);
  } else {
    memoryStore.delete(id);
  }
}

// Background cleanup for memory store
setInterval(() => {
  const now = Date.now();
  for (const [id, entry] of memoryStore.entries()) {
    if (entry.expiresAt && entry.expiresAt <= now) {
      memoryStore.delete(id);
      logger && logger.info && logger.info(`Memory store cleaned: ${id}`);
    }
  }
}, 60 * 60 * 1000);

// Health check
app.get('/api/health', async (req, res) => {
  try {
    const redisStatus = redisAvailable ? 'connected' : 'unavailable';
    res.json({ status: 'healthy', timestamp: new Date().toISOString(), uptime: process.uptime(), redis: redisStatus });
  } catch (err) {
    logger && logger.error && logger.error('Health check failed', err);
    res.status(503).json({ status: 'unhealthy' });
  }
});

// Create note
app.post('/api/notes', async (req, res) => {
  const start = Date.now();
  try {
    const { content } = req.body;
    if (!content || typeof content !== 'string') {
      return res.status(400).json({ error: 'Invalid content' });
    }

    const validation = validators.noteContent(content);
    if (!validation.valid) return res.status(400).json({ error: validation.error });

    const id = generateNoteId();
    const now = Date.now();

    // Encrypt content server-side
    const encrypted = noteEncryption.encrypt(content.trim());

    const noteData = {
      id,
      encrypted: encrypted.encrypted,
      iv: encrypted.iv,
      authTag: encrypted.authTag,
      createdAt: now,
      isRead: false,
      ipHash: hashIp(req.ip)
    };

    await storeNote(id, noteData);

    logger && logger.info && logger.info('Note created', { id, size: content.length, durationMs: Date.now() - start });

    res.json({ id, url: `${req.protocol}://${req.get('host')}/#${id}`, expiresIn: config.noteLifetime });
  } catch (err) {
    logger && logger.error && logger.error('Error creating note', err);
    res.status(500).json({ error: 'Failed to create note' });
  }
});

// Read note
app.get('/api/notes/:id', async (req, res) => {
  const start = Date.now();
  try {
    const { id } = req.params;
    if (!id || !id.startsWith('note_')) return res.status(400).json({ error: 'Invalid note ID' });

    const raw = await getNoteRaw(id);
    if (!raw) return res.status(404).json({ error: 'Note not found or already destroyed' });

    const note = JSON.parse(raw);
    if (note.isRead) return res.status(410).json({ error: 'Note already destroyed' });

    // Decrypt
    let content;
    try {
      content = noteEncryption.decrypt({ encrypted: note.encrypted, iv: note.iv, authTag: note.authTag });
    } catch (decryptErr) {
      logger && logger.error && logger.error('Decryption failed', decryptErr);
      return res.status(500).json({ error: 'Failed to decrypt note' });
    }

    // Mark as read and set short TTL for auto-delete
    note.isRead = true;
    note.readAt = Date.now();

    const destructionDelayMs = config.destructionDelay || 10000;
    const expireSeconds = Math.ceil(destructionDelayMs / 1000);

    await updateNoteRaw(id, note, expireSeconds);

    // Schedule deletion as a fallback
    setTimeout(async () => {
      try {
        await deleteNote(id);
        logger && logger.info && logger.info('Note destroyed', { id });
      } catch (e) {
        logger && logger.error && logger.error('Failed to destroy note', e);
      }
    }, destructionDelayMs + 500);

    logger && logger.info && logger.info('Note read', { id, durationMs: Date.now() - start });

    res.json({ content, willDestroyAt: Date.now() + destructionDelayMs });
  } catch (err) {
    logger && logger.error && logger.error('Error reading note', err);
    res.status(500).json({ error: 'Failed to read note' });
  }
});

// Stats endpoint
app.get('/api/stats', async (req, res) => {
  try {
    let totalNotes = 0;
    if (redisAvailable && redisClient) {
      const keys = await redisClient.keys('note_*');
      totalNotes = keys.length;
    } else {
      totalNotes = memoryStore.size;
    }
    res.json({ totalNotes, timestamp: new Date().toISOString() });
  } catch (err) {
    logger && logger.error && logger.error('Error fetching stats', err);
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
});

// 404 handler
app.use((req, res) => res.status(404).json({ error: 'Not found' }));

// Error handler
app.use((err, req, res, next) => {
  logger && logger.error && logger.error('Unhandled error', err);
  res.status(500).json({ error: process.env.NODE_ENV === 'production' ? 'Internal server error' : err.message });
});

// Graceful shutdown
async function gracefulShutdown(signal) {
  logger && logger.info && logger.info(`${signal} received, shutting down`);
  try {
    if (server) {
      server.close(() => logger && logger.info && logger.info('HTTP server closed'));
    }
    if (redisClient) {
      try {
        await redisClient.quit();
        logger && logger.info && logger.info('Redis connection closed');
      } catch (e) {
        logger && logger.error && logger.error('Error closing Redis', e);
      }
    }
    process.exit(0);
  } catch (e) {
    logger && logger.error && logger.error('Error during shutdown', e);
    process.exit(1);
  }
}

// Start server helper
let server = null;
async function start() {
  await initRedis();
  const PORT = process.env.PORT || 3000;
  server = app.listen(PORT, () => logger && logger.info && logger.info(`Wasteland Notes production server running on port ${PORT}`));
}

if (require.main === module) {
  start().catch((err) => {
    console.error('Failed to start server', err);
    process.exit(1);
  });
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('uncaughtException', (err) => {
  logger && logger.error && logger.error('Uncaught exception', err);
  gracefulShutdown('uncaughtException');
});
process.on('unhandledRejection', (reason) => {
  logger && logger.error && logger.error('Unhandled rejection', reason);
  gracefulShutdown('unhandledRejection');
});

module.exports = app;
