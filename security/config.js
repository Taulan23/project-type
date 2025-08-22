import helmet from 'helmet';
import xss from 'xss-clean';
import hpp from 'hpp';
import compression from 'compression';
import crypto from 'crypto';
import winston from 'winston';

// Basic CSP
const contentSecurityPolicy = {
  directives: {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'", "'unsafe-inline'"],
    styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
    fontSrc: ["'self'", "https://fonts.gstatic.com"],
    imgSrc: ["'self'", "data:", "https:"],
    connectSrc: ["'self'"],
    objectSrc: ["'none'"],
    frameSrc: ["'none'"],
  }
};

function setupSecurity(app) {
  app.set('trust proxy', 1);
  app.use(compression());
  app.use(helmet({ contentSecurityPolicy }));
  app.use(xss());
  app.use(hpp());
  app.use((req, res, next) => {
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
    next();
  });
}

const validators = {
  noteContent: (content) => {
    if (!content || typeof content !== 'string') return { valid: false, error: 'Content must be a non-empty string' };
    if (content.length < 1 || content.length > 10000) return { valid: false, error: 'Content must be between 1 and 10000 characters' };
    const suspicious = [/\<script[\s\S]*?\>/gi, /javascript:/gi, /on\w+\s*=+/gi];
    for (const pat of suspicious) if (pat.test(content)) return { valid: false, error: 'Content contains potentially malicious code' };
    return { valid: true };
  },
  noteId: (id) => {
    if (!id || typeof id !== 'string') return { valid: false, error: 'Invalid note ID' };
    const idPattern = /^note_[a-f0-9]{32}$/;
    if (!idPattern.test(id)) return { valid: false, error: 'Invalid note ID format' };
    return { valid: true };
  }
};

class NoteEncryption {
  constructor(secretKey) {
    this.algorithm = 'aes-256-gcm';
    this.secretKey = crypto.scryptSync(secretKey || crypto.randomBytes(32).toString('hex'), 'salt', 32);
  }

  encrypt(text) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv(this.algorithm, this.secretKey, iv);
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const authTag = cipher.getAuthTag();
    return { encrypted, iv: iv.toString('hex'), authTag: authTag.toString('hex') };
  }

  decrypt({ encrypted, iv, authTag }) {
    const decipher = crypto.createDecipheriv(this.algorithm, this.secretKey, Buffer.from(iv, 'hex'));
    decipher.setAuthTag(Buffer.from(authTag, 'hex'));
    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  }
}

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(winston.format.timestamp(), winston.format.json()),
  transports: [new winston.transports.Console()]
});

const corsOptions = {
  origin: (origin, cb) => cb(null, true),
  credentials: true
};

const config = {
  noteLifetime: parseInt(process.env.NOTE_LIFETIME || '86400000', 10), // default 24 hours
  destructionDelay: parseInt(process.env.DESTRUCTION_DELAY || '10000', 10),
};

export { setupSecurity, validators, NoteEncryption, logger, corsOptions, config };
