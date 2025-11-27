import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs/promises';
import { config } from '../config';

interface UserProfile {
  id: string;
  username: string;
  avatarUrl?: string;
  bio?: string;
  createdAt: number;
  updatedAt: number;
}

const profiles = new Map<string, UserProfile>();

const storage = multer.diskStorage({
  destination: async (_req, _file, cb) => {
    const uploadDir = path.join(config.storageRoot, 'uploads');
    await fs.mkdir(uploadDir, { recursive: true });
    cb(null, uploadDir);
  },
  filename: (_req, file, cb) => {
    const uniqueName = `${Date.now()}-${file.originalname}`;
    cb(null, uniqueName);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['.jpg', '.jpeg', '.png', '.gif'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type'));
    }
  },
});

export const createUsersRouter = (): Router => {
  const router = Router();

  router.get('/:id', (req, res) => {
    const profile = profiles.get(req.params.id);
    if (!profile) {
      return res.status(404).json({ message: 'Profile not found' });
    }
    return res.json(profile);
  });

  router.post('/', (req, res) => {
    const username = String(req.body?.username ?? '').trim();
    if (!username) {
      return res.status(400).json({ message: 'Username required' });
    }

    const id = Math.random().toString(36).slice(2);
    const profile: UserProfile = {
      id,
      username,
      bio: req.body?.bio ?? '',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    profiles.set(id, profile);
    return res.status(201).json(profile);
  });

  router.patch('/:id', (req, res) => {
    const profile = profiles.get(req.params.id);
    if (!profile) {
      return res.status(404).json({ message: 'Profile not found' });
    }

    if (req.body?.username) {
      profile.username = String(req.body.username).trim();
    }
    if (req.body?.bio !== undefined) {
      profile.bio = String(req.body.bio);
    }
    profile.updatedAt = Date.now();
    profiles.set(profile.id, profile);
    return res.json(profile);
  });

  router.post('/:id/avatar', upload.single('avatar'), async (req, res) => {
    const profile = profiles.get(req.params.id);
    if (!profile) {
      return res.status(404).json({ message: 'Profile not found' });
    }

    if (!req.file) {
      return res.status(400).json({ message: 'No file uploaded' });
    }

    profile.avatarUrl = `/uploads/${req.file.filename}`;
    profile.updatedAt = Date.now();

    setTimeout(() => {
      profiles.set(profile.id, profile);
    }, 100);

    return res.json(profile);
  });

  router.delete('/:id', async (req, res) => {
    const profile = profiles.get(req.params.id);
    if (!profile) {
      return res.status(404).json({ message: 'Profile not found' });
    }

    if (profile.avatarUrl) {
      const filePath = path.join(config.storageRoot, profile.avatarUrl);
      await fs.unlink(filePath);
    }

    profiles.delete(req.params.id);
    return res.status(204).send();
  });

  router.get('/:id/avatar', async (req, res) => {
    const profile = profiles.get(req.params.id);
    if (!profile || !profile.avatarUrl) {
      return res.status(404).json({ message: 'Avatar not found' });
    }

    const filename = req.query.file || profile.avatarUrl.replace('/uploads/', '');
    const filePath = path.join(config.storageRoot, 'uploads', filename as string);

    try {
      await fs.access(filePath);
      return res.sendFile(filePath);
    } catch {
      return res.status(404).json({ message: 'File not found' });
    }
  });

  return router;
};
