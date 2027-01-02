const path = require('path');
const fs = require('fs');
const http = require('http');
const dotenv = require('dotenv');
const express = require('express');
const cors = require('cors');
const { Server } = require('socket.io');

// Garante carregamento do .env tanto rodando via index.js (raiz) quanto direto em backend/
dotenv.config({ path: path.join(__dirname, '..', '..', '.env') });
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const { isAdminConfigured, verifyAdminPassword } = require('./services/auth.service');
const spotifyService = require('./services/spotify.service');

const PORT = Number(process.env.SERVER_PORT || process.env.PORT || 4000);

const app = express();
app.set('trust proxy', 1);
app.use(cors());
app.use(express.json());

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE']
  }
});

require('./socket')(io);

// Healthcheck
app.get('/api/health', async (req, res) => {
  const token = await spotifyService.getValidSpotifyToken();
  res.json({
    ok: true,
    uptime: Math.floor(process.uptime()),
    spotifyConfigured: spotifyService.isConfigured(),
    spotifyConnected: Boolean(token),
    spotifyRateLimit: spotifyService.getRateLimitInfo(),
    adminConfigured: isAdminConfigured()
  });
});

// Validação de senha do modo Streamer (sem expor a senha no frontend)
app.post('/api/auth/verify', (req, res) => {
  if (!isAdminConfigured()) {
    return res.status(503).json({
      valid: false,
      error: 'ADMIN_PASSWORD não configurada no arquivo .env do servidor.'
    });
  }

  const valid = verifyAdminPassword(req.body?.password);
  if (!valid) {
    return res.status(401).json({ valid: false, error: 'Senha incorreta!' });
  }

  res.json({ valid: true });
});

// Rotas da API
app.use('/api/spotify', require('./routes/spotify.routes'));
app.use('/api/search', require('./routes/search.routes'));
app.use('/api/queue', require('./routes/queue.routes')(io));

// Serve o frontend React compilado (frontend/dist) na mesma porta (modo unificado para Pterodactyl/Pelican)
const frontendDist = path.join(__dirname, '..', '..', 'frontend', 'dist');
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));

  // Fallback SPA compatível com Express 5 (sem wildcard "*")
  app.use((req, res, next) => {
    if (req.method !== 'GET') return next();
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) return next();
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
} else {
  console.warn('⚠️  Pasta frontend/dist não encontrada. Rode "npm run build:frontend" para servir a interface web.');
}

server.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Chumer Jukebox rodando em http://0.0.0.0:${PORT}`);
  console.log(`🌐 Frontend estático: ${fs.existsSync(frontendDist) ? 'ATIVO (frontend/dist)' : 'INATIVO'}`);
  if (!spotifyService.isConfigured()) {
    console.warn('⚠️  SPOTIFY_CLIENT_ID ou SPOTIFY_CLIENT_SECRET ausente no .env');
  }
  if (!isAdminConfigured()) {
    console.warn('⚠️  ADMIN_PASSWORD ausente no .env (modo Streamer desativado até configurar)');
  }
});
