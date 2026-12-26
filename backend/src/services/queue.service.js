const fs = require('fs');
const path = require('path');

const dataDir = path.join(__dirname, '..', '..', 'data');
const moderationPath = path.join(dataDir, 'moderation.json');

let queue = [];
let pendingQueue = [];
let currentSong = null;
let isLocked = false;
let isModMode = false;
let bannedUsers = [];
let lastPlayerError = null;
let volumePercent = null;

// Carrega configurações de moderação persistidas
try {
  if (fs.existsSync(moderationPath)) {
    const saved = JSON.parse(fs.readFileSync(moderationPath, 'utf8'));
    if (typeof saved.isLocked === 'boolean') isLocked = saved.isLocked;
    if (typeof saved.isModMode === 'boolean') isModMode = saved.isModMode;
    if (Array.isArray(saved.bannedUsers)) bannedUsers = saved.bannedUsers;
  }
} catch (e) {
  console.log('Nenhuma configuração de moderação salva encontrada:', e.message);
}

const saveModeration = () => {
  try {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(
      moderationPath,
      JSON.stringify({ isLocked, isModMode, bannedUsers }, null, 2),
      'utf8'
    );
  } catch (e) {
    console.error('Erro ao salvar configurações de moderação:', e.message);
  }
};

const normalizeUser = (name) => String(name || '').trim().toLowerCase();

const getMaxDurationSeconds = () => {
  const parsed = Number(process.env.MAX_SONG_DURATION_SECONDS);
  if (Number.isNaN(parsed)) return 600;
  return parsed;
};

const getQueue = () => queue;
const getPendingQueue = () => pendingQueue;
const getCurrentSong = () => currentSong;
const getLastPlayerError = () => lastPlayerError;

const setLastPlayerError = (msg) => {
  lastPlayerError = msg || null;
};

const setVolumePercent = (vol) => {
  if (typeof vol === 'number' && !Number.isNaN(vol)) {
    volumePercent = Math.min(100, Math.max(0, Math.round(vol)));
  }
};

const getState = () => ({
  queue,
  pendingQueue,
  currentSong,
  settings: {
    isLocked,
    isModMode,
    maxDurationSeconds: getMaxDurationSeconds()
  },
  bannedUsers,
  lastPlayerError,
  volumePercent
});

const addSong = (song, requestedBy) => {
  const cleanUser = String(requestedBy || '').trim().slice(0, 40);
  if (!cleanUser) {
    return { ok: false, status: 400, error: 'Digite seu nome primeiro!' };
  }

  if (isLocked) {
    return { ok: false, status: 403, error: 'Os pedidos estão trancados pelo streamer no momento.' };
  }

  if (bannedUsers.some((u) => normalizeUser(u) === normalizeUser(cleanUser))) {
    return { ok: false, status: 403, error: 'Você não tem permissão para pedir músicas.' };
  }

  const maxDuration = getMaxDurationSeconds();
  if (maxDuration > 0 && song.durationSeconds > maxDuration) {
    const maxMins = Math.floor(maxDuration / 60);
    return {
      ok: false,
      status: 400,
      error: `Música muito longa! O limite atual é de ${maxMins} minutos.`
    };
  }

  const incomingSourceId = song.sourceId || song.id;
  const isDuplicate =
    (currentSong && currentSong.sourceId === incomingSourceId) ||
    queue.some((item) => item.sourceId === incomingSourceId) ||
    pendingQueue.some((item) => item.sourceId === incomingSourceId);

  if (isDuplicate) {
    return { ok: false, status: 409, error: 'Essa música já está tocando ou na fila!' };
  }

  const newSong = {
    title: song.title,
    artist: song.artist,
    durationSeconds: Number(song.durationSeconds) || 0,
    thumbnail: song.thumbnail || '',
    source: song.source || 'spotify',
    url: song.url,
    sourceId: incomingSourceId,
    id: Date.now() + Math.random().toString(36).substring(2, 8),
    requestedBy: cleanUser
  };

  if (isModMode) {
    pendingQueue.push(newSong);
    return { ok: true, status: 'pending', song: newSong };
  }

  queue.push(newSong);
  return { ok: true, status: 'queued', song: newSong };
};

const approvePending = (songId) => {
  const index = pendingQueue.findIndex((s) => s.id === songId);
  if (index === -1) return null;
  const [song] = pendingQueue.splice(index, 1);
  queue.push(song);
  return song;
};

const rejectPending = (songId) => {
  const index = pendingQueue.findIndex((s) => s.id === songId);
  if (index === -1) return false;
  pendingQueue.splice(index, 1);
  return true;
};

const removeFromQueue = (songId) => {
  const index = queue.findIndex((s) => s.id === songId);
  if (index === -1) return false;
  queue.splice(index, 1);
  return true;
};

const moveSong = (songId, direction) => {
  const index = queue.findIndex((s) => s.id === songId);
  if (index === -1) return false;

  const targetIndex = direction === 'up' ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= queue.length) return false;

  const temp = queue[index];
  queue[index] = queue[targetIndex];
  queue[targetIndex] = temp;
  return true;
};

const updateSettings = (updates) => {
  if (typeof updates.isLocked === 'boolean') isLocked = updates.isLocked;
  if (typeof updates.isModMode === 'boolean') isModMode = updates.isModMode;
  saveModeration();
  return { isLocked, isModMode, maxDurationSeconds: getMaxDurationSeconds() };
};

const banUser = (username) => {
  const clean = String(username || '').trim();
  if (!clean) return false;
  if (!bannedUsers.some((u) => normalizeUser(u) === normalizeUser(clean))) {
    bannedUsers.push(clean);
  }
  // Remove pedidos pendentes e na fila do usuário banido
  pendingQueue = pendingQueue.filter((s) => normalizeUser(s.requestedBy) !== normalizeUser(clean));
  queue = queue.filter((s) => normalizeUser(s.requestedBy) !== normalizeUser(clean));
  saveModeration();
  return true;
};

const unbanUser = (username) => {
  const norm = normalizeUser(username);
  const before = bannedUsers.length;
  bannedUsers = bannedUsers.filter((u) => normalizeUser(u) !== norm);
  if (bannedUsers.length !== before) {
    saveModeration();
    return true;
  }
  return false;
};

const playNext = () => {
  if (queue.length > 0) {
    currentSong = queue.shift();
  } else {
    currentSong = null;
  }
  return currentSong;
};

const clearQueue = () => {
  queue = [];
};

module.exports = {
  getQueue,
  getPendingQueue,
  getCurrentSong,
  getLastPlayerError,
  setLastPlayerError,
  setVolumePercent,
  getState,
  addSong,
  approvePending,
  rejectPending,
  removeFromQueue,
  moveSong,
  updateSettings,
  banUser,
  unbanUser,
  playNext,
  clearQueue
};
