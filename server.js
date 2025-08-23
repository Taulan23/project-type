import 'dotenv/config';
import express from 'express';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// In-memory storage (simple, for single-host installs)
const notes = new Map();

function generateNoteId() {
  try {
    // Используем более надежный способ генерации ID
    const randomBytes = crypto.randomBytes(16);
    return 'note_' + randomBytes.toString('hex');
  } catch (error) {
    console.error('Error generating note ID:', error);
    // Fallback: используем timestamp + Math.random
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substring(2);
    return 'note_' + timestamp + random;
  }
}

// Create note
app.post('/api/notes', (req, res) => {
  try {
    const { content, encryptedContent, iv, authTag, autoDeleteAt } = req.body;

    if (!content && !encryptedContent) {
      return res.status(400).json({ error: 'Invalid content' });
    }

    const id = generateNoteId();
    const note = {
      id,
      content: content || '',
      encryptedContent: encryptedContent || '',
      iv: iv || '',
      authTag: authTag || '',
      createdAt: Date.now(),
      isRead: false,
      autoDeleteAt: autoDeleteAt || null,
    };

    notes.set(id, note);

    res.json({ id, url: `${req.protocol}://${req.get('host')}${req.baseUrl || ''}/#${id}` });
  } catch (error) {
    console.error('Create note error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Read note
app.get('/api/notes/:id', (req, res) => {
  try {
    const { id } = req.params;
    if (!id || !id.startsWith('note_')) {
      return res.status(400).json({ error: 'Invalid note ID' });
    }

    const note = notes.get(id);
    if (!note) {
      return res.status(404).json({ error: 'Note not found or already destroyed' });
    }

    if (note.isRead) {
      return res.status(410).json({ error: 'Note already destroyed' });
    }

    // mark read and schedule deletion
    note.isRead = true;
    note.readAt = Date.now();

    setTimeout(() => {
      notes.delete(id);
      console.log(`Note destroyed: ${id}`);
    }, 10000); // 10 seconds after first read

    res.json({ content: note.content || '', encryptedContent: note.encryptedContent || '', willDestroyAt: Date.now() + 10000 });
  } catch (error) {
    console.error('Read note error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Health
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', notesCount: notes.size, uptime: process.uptime() });
});

// Simple cleanup for expired unread notes (run hourly)
setInterval(() => {
  const now = Date.now();
  for (const [id, note] of notes.entries()) {
    if (!note.isRead && note.autoDeleteAt && now > Number(note.autoDeleteAt)) {
      notes.delete(id);
      console.log(`Cleaned expired unread note: ${id}`);
    }
  }
}, 60 * 60 * 1000);

app.listen(PORT, '127.0.0.1', () => {
  console.log(`Wasteland Notes server running on port ${PORT}`);
});

export default app;
