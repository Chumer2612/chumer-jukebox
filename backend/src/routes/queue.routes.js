const express = require('express');
const router = express.Router();
const queueService = require('../services/queue.service');
const spotifyService = require('../services/spotify.service');
const { requireAdmin } = require('../services/auth.service');

module.exports = (io) => {
  let monitorTimer = null;
  let lastPlayCommandAt = 0;
  let isChecking = false;
  let consecutiveNoContent = 0;

  const broadcastState = () => {
    io.emit('state-update', queueService.getState());
  };

  const clearMonitor = () => {
    if (monitorTimer) {
      clearTimeout(monitorTimer);
      monitorTimer = null;
    }
  };

  const computeNextDelayMs = (current) => {
    if (!current || current.source !== 'spotify') return null;
    if (!current.isPlaying) return null; // Pausado = 0 chamadas à API
    if (queueService.getLastPlayerError()) return null;

    const elapsedMs = (current.progressMs || 0) + (current.sampledAt ? Date.now() - current.sampledAt : 0);
    const durationMs = (current.durationSeconds || 0) * 1000;

    if (durationMs > 0) {
      const remainingMs = durationMs - elapsedMs;
      if (remainingMs <= 0) return 3500;
      if (remainingMs <= 12000) {
        // Perto do fim da faixa: checa logo após o término estimado
        return Math.max(3000, Math.min(remainingMs + 1500, 5000));
      }
      // Durante a música: checa só a cada 30s (ou 8s antes do fim) para economizar ~90% da cota do Spotify
      return Math.min(30000, Math.max(8000, remainingMs - 8000));
    }

    return 20000;
  };

  const scheduleMonitor = (explicitDelayMs = null) => {
    clearMonitor();
    const current = queueService.getCurrentSong();
    const delayMs = explicitDelayMs ?? computeNextDelayMs(current);
    if (delayMs === null) return;

    monitorTimer = setTimeout(runPlaybackCheck, delayMs);
  };

  const playCurrentSong = async () => {
    clearMonitor();
    consecutiveNoContent = 0;

    const song = queueService.getCurrentSong();
    if (!song) {
      queueService.setLastPlayerError(null);
      return { ok: true };
    }

    song.startedAt = Date.now();
    song.progressMs = 0;
    song.isPlaying = true;
    song.sampledAt = Date.now();
    lastPlayCommandAt = Date.now();

    if (song.source === 'spotify') {
      const result = await spotifyService.playTrack(song.url);
      if (!result.ok) {
        song.isPlaying = false;
        queueService.setLastPlayerError(result.message);
        return result;
      }
      queueService.setLastPlayerError(null);
      scheduleMonitor();
    }

    return { ok: true };
  };

  const runPlaybackCheck = async () => {
    monitorTimer = null;
    if (isChecking) return;
    isChecking = true;

    try {
      const current = queueService.getCurrentSong();
      if (!current || current.source !== 'spotify' || !current.isPlaying) return;
      if (queueService.getLastPlayerError()) return;

      if (Date.now() - lastPlayCommandAt < 4000) {
        scheduleMonitor(4000);
        return;
      }

      const playback = await spotifyService.getPlaybackState();

      if (!playback.ok) {
        if (playback.reason === 'RATE_LIMITED') {
          current.isPlaying = false;
          queueService.setLastPlayerError(
            playback.message || 'Cota/limite da API do Spotify atingido. Checagem pausada automaticamente.'
          );
          broadcastState();
          return;
        }

        if (playback.reason === 'NO_CONTENT') {
          consecutiveNoContent += 1;
          if (consecutiveNoContent >= 2) {
            // Spotify fechado ou inativo: para de gastar cota até o streamer retomar
            current.isPlaying = false;
            queueService.setLastPlayerError(
              'Spotify está fechado ou inativo. Abra o Spotify e clique em "Tentar novamente".'
            );
            broadcastState();
            return;
          }
          scheduleMonitor(15000);
          return;
        }

        // Erro temporário de rede: tenta de novo com folga
        scheduleMonitor(20000);
        return;
      }

      consecutiveNoContent = 0;
      const state = playback.data;

      if (typeof state.device?.volume_percent === 'number') {
        queueService.setVolumePercent(state.device.volume_percent);
      }

      current.progressMs = state.progress_ms;
      current.isPlaying = state.is_playing;
      current.sampledAt = Date.now();

      let songEnded = false;
      if (state.item && state.item.id !== current.sourceId) {
        songEnded = true;
      } else if (!state.is_playing && state.progress_ms === 0) {
        songEnded = true;
      }

      if (songEnded) {
        const next = queueService.playNext();
        if (next) {
          await playCurrentSong();
        } else {
          queueService.setLastPlayerError(null);
          clearMonitor();
        }
      } else if (state.is_playing) {
        scheduleMonitor();
      } else {
        // Streamer pausou diretamente no app do Spotify -> para polling para economizar cota
        clearMonitor();
      }

      broadcastState();
    } finally {
      isChecking = false;
    }
  };

  // Público: pedir música
  router.post('/', async (req, res) => {
    const { song, requestedBy } = req.body;
    if (!song || !song.url || !requestedBy) {
      return res.status(400).json({ error: 'Faltam dados da música ou de quem pediu.' });
    }

    const result = queueService.addSong(song, requestedBy);
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }

    if (result.status === 'queued' && !queueService.getCurrentSong()) {
      queueService.playNext();
      await playCurrentSong();
    }

    broadcastState();
    res.status(200).json({ success: true, status: result.status });
  });

  // Admin: controles do player
  router.post('/play', requireAdmin, async (req, res) => {
    const rl = spotifyService.getRateLimitInfo();
    if (rl.limited) {
      return res.status(429).json({
        success: false,
        error: `Cota/limite da API do Spotify ativa (${rl.reason}). Aguarde antes de tentar novamente.`
      });
    }

    const ok = await spotifyService.resumeTrack();
    const current = queueService.getCurrentSong();
    if (ok && current) {
      consecutiveNoContent = 0;
      current.isPlaying = true;
      current.sampledAt = Date.now();
      queueService.setLastPlayerError(null);
      scheduleMonitor();
      broadcastState();
    }
    res.json({ success: ok });
  });

  router.post('/pause', requireAdmin, async (req, res) => {
    const ok = await spotifyService.pauseTrack();
    const current = queueService.getCurrentSong();
    if (ok && current) {
      if (current.sampledAt && current.isPlaying) {
        current.progressMs = (current.progressMs || 0) + (Date.now() - current.sampledAt);
      }
      current.isPlaying = false;
      current.sampledAt = Date.now();
      clearMonitor();
      broadcastState();
    }
    res.json({ success: ok });
  });

  router.post('/seek', requireAdmin, async (req, res) => {
    const positionMs = Math.max(0, Math.floor(Number(req.body.positionMs) || 0));
    const ok = await spotifyService.seekTrack(positionMs);
    const current = queueService.getCurrentSong();
    if (ok && current) {
      current.progressMs = positionMs;
      current.sampledAt = Date.now();
      if (current.isPlaying) scheduleMonitor();
      broadcastState();
    }
    res.json({ success: ok });
  });

  router.post('/volume', requireAdmin, async (req, res) => {
    const volumePercent = Math.min(100, Math.max(0, Math.round(Number(req.body.volumePercent))));
    if (Number.isNaN(volumePercent)) {
      return res.status(400).json({ error: 'Volume inválido.' });
    }
    const ok = await spotifyService.setVolume(volumePercent);
    if (ok) {
      queueService.setVolumePercent(volumePercent);
      broadcastState();
    }
    res.json({ success: ok, volumePercent });
  });

  router.post('/retry', requireAdmin, async (req, res) => {
    if (!queueService.getCurrentSong()) {
      return res.json({ success: false, error: 'Nenhuma música ativa para tentar novamente.' });
    }
    const result = await playCurrentSong();
    broadcastState();
    res.json({ success: result.ok, error: result.message });
  });

  router.post('/skip', requireAdmin, async (req, res) => {
    const next = queueService.playNext();
    if (next) {
      await playCurrentSong();
    } else {
      clearMonitor();
      queueService.setLastPlayerError(null);
      await spotifyService.pauseTrack();
    }
    broadcastState();
    res.status(200).json({ success: true });
  });

  // Admin: gerenciamento e moderação da fila
  router.post('/clear', requireAdmin, (req, res) => {
    queueService.clearQueue();
    broadcastState();
    res.json({ success: true });
  });

  router.post('/remove', requireAdmin, (req, res) => {
    const removed = queueService.removeFromQueue(req.body.songId);
    if (!removed) return res.status(404).json({ error: 'Música não encontrada na fila.' });
    broadcastState();
    res.json({ success: true });
  });

  router.post('/move', requireAdmin, (req, res) => {
    const { songId, direction } = req.body;
    if (direction !== 'up' && direction !== 'down') {
      return res.status(400).json({ error: 'Direção inválida.' });
    }
    const moved = queueService.moveSong(songId, direction);
    if (!moved) return res.status(400).json({ error: 'Não foi possível mover a música.' });
    broadcastState();
    res.json({ success: true });
  });

  router.post('/approve', requireAdmin, async (req, res) => {
    const approved = queueService.approvePending(req.body.songId);
    if (!approved) return res.status(404).json({ error: 'Pedido pendente não encontrado.' });

    if (!queueService.getCurrentSong()) {
      queueService.playNext();
      await playCurrentSong();
    }

    broadcastState();
    res.json({ success: true });
  });

  router.post('/reject', requireAdmin, (req, res) => {
    const rejected = queueService.rejectPending(req.body.songId);
    if (!rejected) return res.status(404).json({ error: 'Pedido pendente não encontrado.' });
    broadcastState();
    res.json({ success: true });
  });

  router.post('/settings', requireAdmin, (req, res) => {
    const settings = queueService.updateSettings({
      isLocked: req.body.isLocked,
      isModMode: req.body.isModMode
    });
    broadcastState();
    res.json({ success: true, settings });
  });

  router.post('/ban', requireAdmin, (req, res) => {
    const ok = queueService.banUser(req.body.username);
    if (!ok) return res.status(400).json({ error: 'Usuário inválido.' });
    broadcastState();
    res.json({ success: true });
  });

  router.post('/unban', requireAdmin, (req, res) => {
    const ok = queueService.unbanUser(req.body.username);
    if (!ok) return res.status(404).json({ error: 'Usuário não encontrado na lista de banidos.' });
    broadcastState();
    res.json({ success: true });
  });

  return router;
};
