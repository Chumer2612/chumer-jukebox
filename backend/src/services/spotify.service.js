const axios = require('axios');
const fs = require('fs');
const path = require('path');

const dataDir = path.join(__dirname, '..', '..', 'data');
const tokenPath = path.join(dataDir, 'token.json');

const SEARCH_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutos
const SEARCH_CACHE_MAX_ENTRIES = 250;
const searchCache = new Map();

let spotifyTokens = {
  access: null,
  refresh: null,
  expiresAt: 0
};

let rateLimitUntil = 0;
let rateLimitReason = null;

// Carrega tokens salvos do disco ao iniciar
try {
  if (fs.existsSync(tokenPath)) {
    const data = fs.readFileSync(tokenPath, 'utf8');
    spotifyTokens = JSON.parse(data);
    console.log('Tokens do Spotify carregados do disco com sucesso.');
  }
} catch (e) {
  console.log('Nenhum token salvo válido encontrado:', e.message);
}

const isConfigured = () => {
  return Boolean(process.env.SPOTIFY_CLIENT_ID && process.env.SPOTIFY_CLIENT_SECRET);
};

const getTokens = () => spotifyTokens;

const getRateLimitInfo = () => {
  const remainingMs = rateLimitUntil - Date.now();
  if (remainingMs <= 0) {
    rateLimitUntil = 0;
    rateLimitReason = null;
    return { limited: false, remainingSeconds: 0, reason: null };
  }
  return {
    limited: true,
    remainingSeconds: Math.ceil(remainingMs / 1000),
    reason: rateLimitReason
  };
};

const formatWaitTime = (seconds) => {
  if (seconds >= 3600) {
    const hours = Math.ceil(seconds / 3600);
    return `~${hours}h`;
  }
  if (seconds >= 60) {
    const mins = Math.ceil(seconds / 60);
    return `~${mins} min`;
  }
  return `${seconds}s`;
};

const recordRateLimit = (err) => {
  if (err?.response?.status !== 429) return null;

  const reason = err.response?.data?.error?.reason || 'RATE_LIMIT';
  const retryHeader = Number(err.response?.headers?.['retry-after']);
  const defaultSeconds = reason === 'QUOTA_EXCEEDED' ? 900 : 30;
  const waitSeconds = Number.isFinite(retryHeader) && retryHeader > 0
    ? Math.max(Math.ceil(retryHeader), 10)
    : defaultSeconds;

  rateLimitUntil = Date.now() + waitSeconds * 1000;
  rateLimitReason = reason;

  console.error(
    `🚫 Spotify API 429 (${reason}). Pausando requisições automáticas por ${formatWaitTime(waitSeconds)} (Retry-After: ${err.response?.headers?.['retry-after'] || 'não informado'}).`
  );

  return {
    reason,
    waitSeconds,
    message: reason === 'QUOTA_EXCEEDED'
      ? `Cota da API do Spotify atingida (QUOTA_EXCEEDED). Aguarde ${formatWaitTime(waitSeconds)} antes de tentar novamente.`
      : `Muitas requisições no Spotify. Aguarde ${formatWaitTime(waitSeconds)}.`
  };
};

const setTokens = (access, refresh, expiresIn) => {
  spotifyTokens.access = access;
  if (refresh) spotifyTokens.refresh = refresh;
  spotifyTokens.expiresAt = Date.now() + (expiresIn * 1000);

  try {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(tokenPath, JSON.stringify(spotifyTokens, null, 2), 'utf8');
  } catch (e) {
    console.error('Erro ao salvar token do Spotify no disco:', e.message);
  }
};

const getValidSpotifyToken = async () => {
  if (!spotifyTokens.access && !spotifyTokens.refresh) return null;

  if (!spotifyTokens.access || Date.now() > spotifyTokens.expiresAt - 60000) {
    if (!spotifyTokens.refresh || !isConfigured()) return null;

    try {
      const response = await axios.post(
        'https://accounts.spotify.com/api/token',
        new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: spotifyTokens.refresh,
        }).toString(),
        {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'Authorization': 'Basic ' + Buffer.from(
              `${process.env.SPOTIFY_CLIENT_ID}:${process.env.SPOTIFY_CLIENT_SECRET}`
            ).toString('base64')
          }
        }
      );

      setTokens(response.data.access_token, response.data.refresh_token, response.data.expires_in);
    } catch (e) {
      recordRateLimit(e);
      console.error('Erro ao atualizar token do Spotify:', e.response?.data || e.message);
      return null;
    }
  }

  return spotifyTokens.access;
};

const searchTracks = async (rawQuery) => {
  const normalized = String(rawQuery || '').trim().toLowerCase();
  const cached = searchCache.get(normalized);
  if (cached && cached.expiresAt > Date.now()) {
    return { ok: true, results: cached.results, cached: true };
  }

  const rl = getRateLimitInfo();
  if (rl.limited) {
    return {
      ok: false,
      status: 429,
      error: `Limite da API do Spotify atingido (${rl.reason || '429'}). Tente novamente em ${formatWaitTime(rl.remainingSeconds)}.`
    };
  }

  const token = await getValidSpotifyToken();
  if (!token) {
    return {
      ok: false,
      status: 503,
      error: 'O Spotify ainda não foi conectado pelo streamer.'
    };
  }

  try {
    const spotRes = await axios.get(
      `https://api.spotify.com/v1/search?q=${encodeURIComponent(rawQuery.trim())}&type=track&limit=10`,
      { headers: { 'Authorization': `Bearer ${token}` } }
    );

    const results = (spotRes.data.tracks?.items || []).map((t) => ({
      id: t.id,
      title: t.name,
      artist: t.artists.map((a) => a.name).join(', '),
      durationSeconds: Math.floor(t.duration_ms / 1000),
      thumbnail: t.album.images[0]?.url || '',
      source: 'spotify',
      url: t.uri
    }));

    if (searchCache.size >= SEARCH_CACHE_MAX_ENTRIES) {
      const oldestKey = searchCache.keys().next().value;
      if (oldestKey !== undefined) searchCache.delete(oldestKey);
    }
    searchCache.set(normalized, { results, expiresAt: Date.now() + SEARCH_CACHE_TTL_MS });

    return { ok: true, results, cached: false };
  } catch (error) {
    const limit = recordRateLimit(error);
    if (limit) {
      return { ok: false, status: 429, error: limit.message };
    }
    console.error('Erro ao buscar no Spotify:', error.response?.data || error.message);
    return { ok: false, status: 500, error: 'Erro ao buscar músicas no Spotify.' };
  }
};

const playTrack = async (uri) => {
  const rl = getRateLimitInfo();
  if (rl.limited) {
    return {
      ok: false,
      reason: 'RATE_LIMITED',
      message: `Cota/limite da API do Spotify ativa. Aguarde ${formatWaitTime(rl.remainingSeconds)} e clique em "Tentar novamente".`
    };
  }

  const token = await getValidSpotifyToken();
  if (!token) {
    return {
      ok: false,
      reason: 'NO_TOKEN',
      message: 'Spotify não está conectado. Conecte sua conta no botão do modo Streamer.'
    };
  }

  const attemptPlay = async (deviceId = null) => {
    const url = deviceId
      ? `https://api.spotify.com/v1/me/player/play?device_id=${deviceId}`
      : 'https://api.spotify.com/v1/me/player/play';

    await axios.put(url, { uris: [uri] }, { headers: { 'Authorization': `Bearer ${token}` } });
  };

  try {
    await attemptPlay();
    return { ok: true };
  } catch (e) {
    const limit = recordRateLimit(e);
    if (limit) {
      return { ok: false, reason: 'RATE_LIMITED', message: limit.message };
    }

    if (e.response?.data?.error?.reason === 'NO_ACTIVE_DEVICE' || e.response?.status === 404) {
      console.log('Nenhum device ativo. Buscando devices disponíveis...');
      try {
        const devicesRes = await axios.get('https://api.spotify.com/v1/me/player/devices', {
          headers: { 'Authorization': `Bearer ${token}` }
        });

        const devices = devicesRes.data.devices || [];
        if (devices.length > 0) {
          const targetDevice = devices.find((d) => d.type === 'Computer') || devices[0];
          console.log(`Tentando tocar no device encontrado: ${targetDevice.name}`);
          await attemptPlay(targetDevice.id);
          return { ok: true };
        }

        console.error('Erro: Nenhum dispositivo aberto no Spotify foi encontrado!');
        return {
          ok: false,
          reason: 'NO_ACTIVE_DEVICE',
          message: 'Nenhum dispositivo Spotify aberto! Abra o Spotify no PC, dê play por 1s e clique em "Tentar novamente".'
        };
      } catch (err) {
        const devLimit = recordRateLimit(err);
        if (devLimit) {
          return { ok: false, reason: 'RATE_LIMITED', message: devLimit.message };
        }
        console.error('Erro ao buscar devices ou tentar tocar:', err.response?.data || err.message);
        return {
          ok: false,
          reason: 'API_ERROR',
          message: 'Falha ao iniciar reprodução no Spotify.'
        };
      }
    }

    const apiMsg = e.response?.data?.error?.message || e.message;
    console.error('Erro ao tocar música via Spotify API:', e.response?.data || e.message);
    return {
      ok: false,
      reason: 'API_ERROR',
      message: `Erro do Spotify: ${apiMsg}`
    };
  }
};

const getPlaybackState = async () => {
  const rl = getRateLimitInfo();
  if (rl.limited) {
    return { ok: false, reason: 'RATE_LIMITED', remainingSeconds: rl.remainingSeconds };
  }

  const token = await getValidSpotifyToken();
  if (!token) return { ok: false, reason: 'NO_TOKEN' };

  try {
    const res = await axios.get('https://api.spotify.com/v1/me/player', {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    if (res.status === 204 || !res.data) {
      return { ok: false, reason: 'NO_CONTENT' };
    }
    return { ok: true, data: res.data };
  } catch (err) {
    const limit = recordRateLimit(err);
    if (limit) {
      return { ok: false, reason: 'RATE_LIMITED', message: limit.message, remainingSeconds: limit.waitSeconds };
    }
    console.error('Erro ao buscar estado do player:', err.response?.data || err.message);
    return { ok: false, reason: 'ERROR' };
  }
};

const pauseTrack = async () => {
  if (getRateLimitInfo().limited) return false;
  const token = await getValidSpotifyToken();
  if (!token) return false;
  try {
    await axios.put('https://api.spotify.com/v1/me/player/pause', {}, { headers: { 'Authorization': `Bearer ${token}` } });
    return true;
  } catch (e) {
    recordRateLimit(e);
    console.error('Erro ao pausar no Spotify:', e.response?.data || e.message);
    return false;
  }
};

const resumeTrack = async () => {
  if (getRateLimitInfo().limited) return false;
  const token = await getValidSpotifyToken();
  if (!token) return false;
  try {
    await axios.put('https://api.spotify.com/v1/me/player/play', {}, { headers: { 'Authorization': `Bearer ${token}` } });
    return true;
  } catch (e) {
    recordRateLimit(e);
    console.error('Erro ao retomar no Spotify:', e.response?.data || e.message);
    return false;
  }
};

const previousTrack = async () => {
  if (getRateLimitInfo().limited) return false;
  const token = await getValidSpotifyToken();
  if (!token) return false;
  try {
    await axios.post('https://api.spotify.com/v1/me/player/previous', {}, { headers: { 'Authorization': `Bearer ${token}` } });
    return true;
  } catch (e) {
    recordRateLimit(e);
    console.error('Erro ao voltar faixa no Spotify:', e.response?.data || e.message);
    return false;
  }
};

const seekTrack = async (positionMs) => {
  if (getRateLimitInfo().limited) return false;
  const token = await getValidSpotifyToken();
  if (!token) return false;
  const safeMs = Math.max(0, Math.floor(Number(positionMs) || 0));
  try {
    await axios.put(
      `https://api.spotify.com/v1/me/player/seek?position_ms=${safeMs}`,
      {},
      { headers: { 'Authorization': `Bearer ${token}` } }
    );
    return true;
  } catch (e) {
    recordRateLimit(e);
    console.error('Erro ao avançar/voltar posição no Spotify:', e.response?.data || e.message);
    return false;
  }
};

const setVolume = async (volumePercent) => {
  if (getRateLimitInfo().limited) return false;
  const token = await getValidSpotifyToken();
  if (!token) return false;
  const safeVol = Math.min(100, Math.max(0, Math.round(Number(volumePercent))));
  if (Number.isNaN(safeVol)) return false;
  try {
    await axios.put(
      `https://api.spotify.com/v1/me/player/volume?volume_percent=${safeVol}`,
      {},
      { headers: { 'Authorization': `Bearer ${token}` } }
    );
    return true;
  } catch (e) {
    recordRateLimit(e);
    console.error('Erro ao ajustar volume no Spotify:', e.response?.data || e.message);
    return false;
  }
};

module.exports = {
  isConfigured,
  getTokens,
  setTokens,
  getRateLimitInfo,
  getValidSpotifyToken,
  searchTracks,
  playTrack,
  getPlaybackState,
  pauseTrack,
  resumeTrack,
  previousTrack,
  seekTrack,
  setVolume
};
