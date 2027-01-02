import React, { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import {
  Search,
  Play,
  Pause,
  SkipForward,
  Music,
  ListMusic,
  User,
  Lock,
  Unlock,
  Volume2,
  Trash2,
  ArrowUp,
  ArrowDown,
  Ban,
  ShieldCheck,
  Check,
  X,
  RefreshCw,
  AlertTriangle,
  Copy
} from 'lucide-react';
import { BACKEND_URL } from '../config';

const socket = io(BACKEND_URL, {
  transports: ['websocket'],
  reconnectionDelay: 2000,
  reconnectionAttempts: 10
});

const ADMIN_STORAGE_KEY = 'jukebox_admin_pwd';
const USERNAME_STORAGE_KEY = 'jukebox_username';

export default function Dashboard() {
  const [queue, setQueue] = useState([]);
  const [pendingQueue, setPendingQueue] = useState([]);
  const [currentSong, setCurrentSong] = useState(null);
  const [settings, setSettings] = useState({ isLocked: false, isModMode: false, maxDurationSeconds: 600 });
  const [bannedUsers, setBannedUsers] = useState([]);
  const [lastPlayerError, setLastPlayerError] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [userName, setUserName] = useState(() => localStorage.getItem(USERNAME_STORAGE_KEY) || '');
  const [isSearching, setIsSearching] = useState(false);
  const [isAdding, setIsAdding] = useState(false);

  const [isConnected, setIsConnected] = useState(false);
  const [isSpotifyConfigured, setIsSpotifyConfigured] = useState(true);
  const [isCheckingConnection, setIsCheckingConnection] = useState(true);

  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [isVerifyingAuth, setIsVerifyingAuth] = useState(false);
  const [isAdminCommanding, setIsAdminCommanding] = useState(false);

  const [progress, setProgress] = useState(0);
  const [volume, setVolume] = useState(50);
  const isAdjustingVolumeRef = useRef(false);

  const [toastMessage, setToastMessage] = useState(null);
  const toastTimerRef = useRef(null);
  const [isAppReady, setIsAppReady] = useState(false);

  const isAdmin = Boolean(adminPassword);

  const showToast = (message) => {
    setToastMessage(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 3200);
  };

  useEffect(() => {
    socket.on('state-update', (state) => {
      setQueue(state.queue || []);
      setPendingQueue(state.pendingQueue || []);
      setCurrentSong(state.currentSong || null);
      if (state.settings) setSettings(state.settings);
      setBannedUsers(state.bannedUsers || []);
      setLastPlayerError(state.lastPlayerError || null);
      if (typeof state.volumePercent === 'number' && !isAdjustingVolumeRef.current) {
        setVolume(state.volumePercent);
      }
      setIsAppReady(true);
    });

    fetch(`${BACKEND_URL}/api/spotify/status`)
      .then((res) => res.json())
      .then((data) => {
        setIsConnected(Boolean(data.connected));
        if (typeof data.configured === 'boolean') setIsSpotifyConfigured(data.configured);
      })
      .catch(() => {})
      .finally(() => setIsCheckingConnection(false));

    // Revalida senha salva no servidor (nunca hardcoded no frontend)
    const savedPwd = localStorage.getItem(ADMIN_STORAGE_KEY);
    if (savedPwd) {
      fetch(`${BACKEND_URL}/api/auth/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: savedPwd })
      })
        .then((res) => {
          if (res.ok) setAdminPassword(savedPwd);
          else localStorage.removeItem(ADMIN_STORAGE_KEY);
        })
        .catch(() => {});
    }

    const timeout = setTimeout(() => setIsAppReady(true), 3000);

    return () => {
      socket.off('state-update');
      clearTimeout(timeout);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Timer suave da barra de progresso
  useEffect(() => {
    if (!currentSong) {
      setProgress(0);
      return;
    }

    const updateProgress = () => {
      let currentProgressMs = currentSong.progressMs || 0;
      if (currentSong.isPlaying && currentSong.sampledAt) {
        currentProgressMs += Date.now() - currentSong.sampledAt;
      }
      const maxSec = currentSong.durationSeconds || 1;
      setProgress(Math.min(Math.floor(currentProgressMs / 1000), maxSec));
    };

    updateProgress();
    const interval = setInterval(updateProgress, 250);
    return () => clearInterval(interval);
  }, [currentSong]);

  const handleUserNameChange = (value) => {
    setUserName(value);
    localStorage.setItem(USERNAME_STORAGE_KEY, value);
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setIsSearching(true);
    try {
      let res;
      try {
        res = await fetch(`${BACKEND_URL}/api/search?q=${encodeURIComponent(searchQuery)}`);
      } catch {
        res = await fetch(`${BACKEND_URL}/api/search?q=${encodeURIComponent(searchQuery)}`);
      }
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Erro ao buscar a música.');
        setSearchResults([]);
        return;
      }
      setSearchResults(data.results || []);
      if ((data.results || []).length === 0) {
        showToast('Nenhuma música encontrada no Spotify.');
      }
    } catch {
      showToast('Erro de conexão ao buscar música.');
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  const handleAddToQueue = async (song) => {
    if (!userName.trim()) return showToast('Digite seu nome primeiro!');
    if (isAdding) return;

    setIsAdding(true);
    try {
      const payload = JSON.stringify({ song, requestedBy: userName.trim() });
      let res;
      try {
        res = await fetch(`${BACKEND_URL}/api/queue`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload
        });
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 500));
        res = await fetch(`${BACKEND_URL}/api/queue`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload
        });
      }
      const data = await res.json();
      if (res.ok) {
        showToast(
          data.status === 'pending'
            ? 'Pedido enviado para aprovação do streamer!'
            : 'Música adicionada à fila!'
        );
        setSearchResults([]);
        setSearchQuery('');
      } else {
        showToast(data.error || 'Não foi possível adicionar a música.');
      }
    } catch {
      showToast('Erro de conexão ao adicionar música.');
    } finally {
      setIsAdding(false);
    }
  };

  const handleAdminButtonClick = () => {
    if (isAdmin) {
      setAdminPassword('');
      localStorage.removeItem(ADMIN_STORAGE_KEY);
      showToast('Modo Streamer desativado.');
      return;
    }
    setPasswordInput('');
    setShowAdminModal(true);
  };

  const handleAdminLoginSubmit = async (e) => {
    e.preventDefault();
    if (!passwordInput.trim() || isVerifyingAuth) return;
    setIsVerifyingAuth(true);
    try {
      const res = await fetch(`${BACKEND_URL}/api/auth/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: passwordInput })
      });
      const data = await res.json();
      if (res.ok && data.valid) {
        setAdminPassword(passwordInput);
        localStorage.setItem(ADMIN_STORAGE_KEY, passwordInput);
        setShowAdminModal(false);
        setPasswordInput('');
        showToast('Modo Streamer ativado!');
      } else {
        showToast(data.error || 'Senha incorreta!');
      }
    } catch {
      showToast('Erro ao validar senha com o servidor.');
    } finally {
      setIsVerifyingAuth(false);
    }
  };

  const adminCommand = async (endpoint, payload = {}, successMessage = null) => {
    if (!adminPassword || isAdminCommanding) return;
    setIsAdminCommanding(true);
    try {
      const body = JSON.stringify({ password: adminPassword, ...payload });
      let res;
      try {
        res = await fetch(`${BACKEND_URL}/api/queue/${endpoint}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body
        });
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 500));
        res = await fetch(`${BACKEND_URL}/api/queue/${endpoint}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body
        });
      }

      if (res.status === 401) {
        setAdminPassword('');
        localStorage.removeItem(ADMIN_STORAGE_KEY);
        showToast('Sessão admin expirada. Entre novamente.');
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Falha ao executar comando.');
      } else if (data.error) {
        showToast(data.error);
      } else if (successMessage) {
        showToast(successMessage);
      }
    } catch {
      showToast('Erro de conexão no comando admin.');
    } finally {
      setTimeout(() => setIsAdminCommanding(false), 300);
    }
  };

  const handleSeekClick = (e) => {
    if (!isAdmin || !currentSong || !currentSong.durationSeconds) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const positionMs = Math.floor(ratio * currentSong.durationSeconds * 1000);
    setProgress(Math.floor(positionMs / 1000));
    adminCommand('seek', { positionMs });
  };

  const handleVolumeCommit = (val) => {
    isAdjustingVolumeRef.current = false;
    adminCommand('volume', { volumePercent: val });
  };

  const handleCopyObsUrl = () => {
    const obsUrl = `${window.location.origin}/obs-player`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(obsUrl)
        .then(() => showToast('Link do Widget OBS copiado!'))
        .catch(() => showToast(`Link OBS: ${obsUrl}`));
      return;
    }

    // Fallback para conexões HTTP (onde navigator.clipboard é undefined)
    try {
      const input = document.createElement('textarea');
      input.value = obsUrl;
      input.style.position = 'fixed';
      input.style.opacity = '0';
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      showToast('Link do Widget OBS copiado!');
    } catch {
      showToast(`Link OBS: ${obsUrl}`);
    }
  };

  const formatTime = (secs) => {
    const safe = Math.max(0, Math.floor(secs || 0));
    return `${Math.floor(safe / 60)}:${(safe % 60).toString().padStart(2, '0')}`;
  };

  if (!isAppReady) {
    return (
      <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: 'var(--primary)' }}>
        <Music size={48} className="pulse-anim" style={{ marginBottom: '1rem' }} />
        <h2>Sintonizando a Jukebox...</h2>
      </div>
    );
  }

  const progressPercent = currentSong?.durationSeconds
    ? Math.min(100, (progress / currentSong.durationSeconds) * 100)
    : 0;

  return (
    <div className="app-container">
      <header style={{ textAlign: 'center', marginBottom: '1.75rem', position: 'relative' }}>
        <h1 className="animate-fade-in">
          Jukebox do Chumer
          <button
            onClick={handleAdminButtonClick}
            style={{
              background: 'none',
              border: 'none',
              color: isAdmin ? '#1db954' : 'var(--text-muted)',
              cursor: 'pointer',
              marginLeft: '0.75rem',
              verticalAlign: 'middle'
            }}
            title={isAdmin ? 'Sair do Modo Streamer' : 'Acesso Streamer'}
          >
            {isAdmin ? <Unlock size={28} /> : <Lock size={28} />}
          </button>
        </h1>
        <p style={{ color: 'var(--text-muted)' }}>Escolha as próximas músicas da live!</p>
      </header>

      {isAdmin && (
        <div className="glass-panel admin-bar animate-fade-in">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600 }}>
            <ShieldCheck size={20} color="#1db954" />
            <span>Painel do Streamer</span>
          </div>
          <div className="admin-actions">
            <button
              className={`btn ${settings.isLocked ? 'btn-danger' : 'btn-outline'}`}
              onClick={() =>
                adminCommand(
                  'settings',
                  { isLocked: !settings.isLocked },
                  settings.isLocked ? 'Pedidos liberados!' : 'Pedidos trancados!'
                )
              }
              disabled={isAdminCommanding}
            >
              {settings.isLocked ? <Lock size={16} /> : <Unlock size={16} />}
              {settings.isLocked ? 'Pedidos Trancados' : 'Trancar Pedidos'}
            </button>

            <button
              className={`btn ${settings.isModMode ? 'btn-warning' : 'btn-outline'}`}
              onClick={() =>
                adminCommand(
                  'settings',
                  { isModMode: !settings.isModMode },
                  settings.isModMode ? 'Aprovação manual desativada!' : 'Aprovação manual ativada!'
                )
              }
              disabled={isAdminCommanding}
            >
              <ShieldCheck size={16} />
              {settings.isModMode ? 'Aprovação: ON' : 'Aprovação: OFF'}
            </button>

            <button className="btn btn-outline" onClick={handleCopyObsUrl} title="Copiar URL do Widget para o OBS">
              <Copy size={16} />
              Widget OBS
            </button>

            {queue.length > 0 && (
              <button
                className="btn btn-danger"
                onClick={() => {
                  if (window.confirm('Tem certeza que deseja limpar toda a fila?')) {
                    adminCommand('clear', {}, 'Fila limpa!');
                  }
                }}
                disabled={isAdminCommanding}
              >
                <Trash2 size={16} />
                Limpar Fila
              </button>
            )}

            {!isCheckingConnection && (
              <a
                href={`${BACKEND_URL}/api/spotify/login`}
                className={`btn ${isConnected ? 'btn-accent' : 'btn-warning'}`}
                style={{ textDecoration: 'none' }}
              >
                {isConnected ? 'Spotify Conectado' : 'Conectar Spotify'}
              </a>
            )}
          </div>
        </div>
      )}

      {isAdmin && lastPlayerError && (
        <div className="alert-banner animate-fade-in">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <AlertTriangle size={20} />
            <span>{lastPlayerError}</span>
          </div>
          <button
            className="btn btn-warning"
            onClick={() => adminCommand('retry', {}, 'Tentando tocar novamente...')}
            disabled={isAdminCommanding}
          >
            <RefreshCw size={15} />
            Tentar novamente
          </button>
        </div>
      )}

      {isAdmin && !isSpotifyConfigured && (
        <div className="alert-banner animate-fade-in">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <AlertTriangle size={20} />
            <span>SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET não configurados no arquivo .env do servidor.</span>
          </div>
        </div>
      )}

      <div className="jukebox-grid">
        <main>
          <div className="glass-panel" style={{ marginBottom: '1.5rem' }}>
            <h2><Search size={22} /> Buscar Música</h2>

            {settings.isLocked && !isAdmin ? (
              <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: 'var(--text-muted)' }}>
                <Lock size={40} style={{ marginBottom: '0.75rem', color: 'var(--danger)' }} />
                <h3 style={{ color: 'var(--text-color)', marginBottom: '0.4rem' }}>Pedidos temporariamente trancados</h3>
                <p>O streamer pausou novos pedidos de música no momento. Volte já já!</p>
              </div>
            ) : (
              <>
                {settings.isModMode && (
                  <p style={{ fontSize: '0.85rem', color: 'var(--warning)', marginBottom: '1rem' }}>
                    Modo moderação ativo: seus pedidos passam pela aprovação do streamer antes de entrar na fila.
                  </p>
                )}

                <div className="input-group">
                  <label>Seu Nome na Twitch/YouTube</label>
                  <div style={{ position: 'relative' }}>
                    <User size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                    <input
                      type="text"
                      className="input-control"
                      style={{ width: '100%', paddingLeft: '2.5rem' }}
                      placeholder="Ex: ChumerViewer"
                      maxLength={40}
                      value={userName}
                      onChange={(e) => handleUserNameChange(e.target.value)}
                    />
                  </div>
                </div>

                <form onSubmit={handleSearch} style={{ display: 'flex', gap: '0.75rem' }}>
                  <input
                    type="text"
                    className="input-control"
                    style={{ flex: 1 }}
                    placeholder="Nome da música ou artista..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  <button type="submit" className="btn" disabled={isSearching}>
                    {isSearching ? 'Buscando...' : 'Buscar'}
                  </button>
                </form>

                {searchResults.length > 0 && (
                  <div style={{ marginTop: '1.25rem' }} className="animate-fade-in">
                    {searchResults.map((song) => (
                      <div key={song.id} className="song-item">
                        {song.thumbnail && <img src={song.thumbnail} alt={song.title} />}
                        <div className="song-info">
                          <div className="song-title">{song.title}</div>
                          <div className="song-artist">{song.artist}</div>
                          <div className="song-meta">{formatTime(song.durationSeconds)}</div>
                        </div>
                        <button
                          className="btn btn-outline"
                          onClick={() => handleAddToQueue(song)}
                          disabled={isAdding}
                        >
                          {isAdding ? '...' : 'Pedir'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          {isAdmin && (settings.isModMode || pendingQueue.length > 0) && (
            <div className="glass-panel animate-fade-in" style={{ marginBottom: '1.5rem' }}>
              <h2><ShieldCheck size={20} color="var(--warning)" /> Aprovação Pendente ({pendingQueue.length})</h2>
              {pendingQueue.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Nenhum pedido aguardando aprovação.</p>
              ) : (
                pendingQueue.map((song) => (
                  <div key={song.id} className="song-item">
                    {song.thumbnail && <img src={song.thumbnail} alt={song.title} />}
                    <div className="song-info">
                      <div className="song-title">{song.title}</div>
                      <div className="song-artist">{song.artist}</div>
                      <div className="song-meta">Pedido por {song.requestedBy} • {formatTime(song.durationSeconds)}</div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.35rem' }}>
                      <button
                        className="icon-btn success"
                        title="Aprovar"
                        onClick={() => adminCommand('approve', { songId: song.id }, 'Pedido aprovado!')}
                        disabled={isAdminCommanding}
                      >
                        <Check size={18} />
                      </button>
                      <button
                        className="icon-btn danger"
                        title="Recusar"
                        onClick={() => adminCommand('reject', { songId: song.id }, 'Pedido recusado.')}
                        disabled={isAdminCommanding}
                      >
                        <X size={18} />
                      </button>
                      <button
                        className="icon-btn danger"
                        title={`Banir ${song.requestedBy}`}
                        onClick={() => adminCommand('ban', { username: song.requestedBy }, `${song.requestedBy} banido.`)}
                        disabled={isAdminCommanding}
                      >
                        <Ban size={18} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {isAdmin && bannedUsers.length > 0 && (
            <div className="glass-panel animate-fade-in">
              <h2><Ban size={20} color="var(--danger)" /> Usuários Banidos ({bannedUsers.length})</h2>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                {bannedUsers.map((u) => (
                  <span
                    key={u}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      background: 'rgba(239, 68, 68, 0.14)',
                      border: '1px solid rgba(239, 68, 68, 0.35)',
                      padding: '0.35rem 0.65rem',
                      borderRadius: '999px',
                      fontSize: '0.85rem'
                    }}
                  >
                    {u}
                    <button
                      onClick={() => adminCommand('unban', { username: u }, `${u} desbanido.`)}
                      style={{ background: 'none', border: 'none', color: '#fca5a5', cursor: 'pointer', display: 'flex' }}
                      title={`Desbanir ${u}`}
                    >
                      <X size={14} />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}
        </main>

        <aside>
          <div className="glass-panel" style={{ marginBottom: '1.5rem' }}>
            <h2><Music size={20} color="var(--accent)" /> Tocando Agora</h2>
            {currentSong ? (
              <div style={{ textAlign: 'center', marginTop: '0.75rem' }}>
                {currentSong.thumbnail && (
                  <img
                    src={currentSong.thumbnail}
                    alt="Capa"
                    style={{ width: '100%', borderRadius: '10px', marginBottom: '1rem', boxShadow: '0 4px 12px rgba(0,0,0,0.5)' }}
                  />
                )}
                <h3 style={{ marginBottom: '0.2rem', fontSize: '1.1rem' }}>{currentSong.title}</h3>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '0.35rem' }}>{currentSong.artist}</p>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '1rem' }}>
                  Pedido por: <strong style={{ color: 'var(--primary)' }}>{currentSong.requestedBy}</strong>
                </p>

                <div
                  onClick={handleSeekClick}
                  title={isAdmin ? 'Clique para avançar/voltar a música' : undefined}
                  style={{
                    width: '100%',
                    background: 'rgba(255,255,255,0.1)',
                    borderRadius: '6px',
                    height: isAdmin ? '9px' : '6px',
                    overflow: 'hidden',
                    marginBottom: '0.5rem',
                    cursor: isAdmin ? 'pointer' : 'default'
                  }}
                >
                  <div
                    style={{
                      height: '100%',
                      background: 'var(--primary)',
                      width: `${progressPercent}%`,
                      transition: 'width 0.25s linear'
                    }}
                  />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  <span>{formatTime(progress)}</span>
                  <span>{formatTime(currentSong.durationSeconds)}</span>
                </div>

                {isAdmin && (
                  <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                      <button
                        className={`btn ${currentSong.isPlaying ? 'btn-accent' : 'btn-outline'}`}
                        style={{ flex: 1, padding: '0.5rem' }}
                        onClick={() => adminCommand('play')}
                        disabled={isAdminCommanding}
                        title="Play"
                      >
                        <Play size={18} />
                      </button>
                      <button
                        className={`btn ${!currentSong.isPlaying ? 'btn-warning' : 'btn-outline'}`}
                        style={{ flex: 1, padding: '0.5rem' }}
                        onClick={() => adminCommand('pause')}
                        disabled={isAdminCommanding}
                        title="Pause"
                      >
                        <Pause size={18} />
                      </button>
                      <button
                        className="btn btn-outline"
                        style={{ flex: 1, padding: '0.5rem' }}
                        onClick={() => adminCommand('skip')}
                        disabled={isAdminCommanding}
                        title="Pular música"
                      >
                        <SkipForward size={18} />
                      </button>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', paddingTop: '0.25rem' }}>
                      <Volume2 size={18} color="var(--text-muted)" />
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={volume}
                        className="volume-slider"
                        onChange={(e) => {
                          isAdjustingVolumeRef.current = true;
                          setVolume(Number(e.target.value));
                        }}
                        onMouseUp={(e) => handleVolumeCommit(Number(e.target.value))}
                        onTouchEnd={(e) => handleVolumeCommit(Number(e.target.value))}
                      />
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', width: '32px', textAlign: 'right' }}>
                        {volume}%
                      </span>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '2rem 0' }}>Nenhuma música tocando.</p>
            )}
          </div>

          <div className="glass-panel">
            <h2><ListMusic size={20} /> Próximas ({queue.length})</h2>
            <div style={{ maxHeight: '420px', overflowY: 'auto', paddingRight: '0.25rem' }}>
              {queue.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '1rem 0', fontSize: '0.9rem' }}>
                  A fila está vazia. Peça uma música!
                </p>
              ) : (
                queue.map((song, index) => (
                  <div
                    key={song.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.6rem',
                      padding: '0.7rem 0',
                      borderBottom: '1px solid var(--glass-border)'
                    }}
                  >
                    <div style={{ color: 'var(--text-muted)', fontWeight: 'bold', width: '18px' }}>{index + 1}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontSize: '0.9rem', fontWeight: 600 }}>
                        {song.title}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        por {song.requestedBy}
                      </div>
                    </div>

                    {isAdmin && (
                      <div style={{ display: 'flex', gap: '0.25rem', flexShrink: 0 }}>
                        <button
                          className="icon-btn"
                          title="Subir na fila"
                          disabled={index === 0 || isAdminCommanding}
                          onClick={() => adminCommand('move', { songId: song.id, direction: 'up' })}
                        >
                          <ArrowUp size={14} />
                        </button>
                        <button
                          className="icon-btn"
                          title="Descer na fila"
                          disabled={index === queue.length - 1 || isAdminCommanding}
                          onClick={() => adminCommand('move', { songId: song.id, direction: 'down' })}
                        >
                          <ArrowDown size={14} />
                        </button>
                        <button
                          className="icon-btn danger"
                          title="Remover da fila"
                          disabled={isAdminCommanding}
                          onClick={() => adminCommand('remove', { songId: song.id }, 'Música removida.')}
                        >
                          <Trash2 size={14} />
                        </button>
                        <button
                          className="icon-btn danger"
                          title={`Banir ${song.requestedBy}`}
                          disabled={isAdminCommanding}
                          onClick={() => adminCommand('ban', { username: song.requestedBy }, `${song.requestedBy} banido.`)}
                        >
                          <Ban size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </aside>
      </div>

      {showAdminModal && (
        <div className="modal-backdrop" onClick={() => setShowAdminModal(false)}>
          <div className="glass-panel modal-card animate-fade-in" onClick={(e) => e.stopPropagation()}>
            <h2 style={{ marginBottom: '0.5rem' }}><Lock size={20} /> Acesso Streamer</h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '1rem' }}>
              Digite a senha configurada em <code>ADMIN_PASSWORD</code> no servidor.
            </p>
            <form onSubmit={handleAdminLoginSubmit}>
              <input
                type="password"
                className="input-control"
                style={{ width: '100%', marginBottom: '1rem' }}
                placeholder="Senha de Streamer..."
                autoFocus
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" className="btn btn-outline" onClick={() => setShowAdminModal(false)}>
                  Cancelar
                </button>
                <button type="submit" className="btn" disabled={isVerifyingAuth}>
                  {isVerifyingAuth ? 'Entrando...' : 'Entrar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {toastMessage && (
        <div
          className="animate-fade-in"
          style={{
            position: 'fixed',
            bottom: '20px',
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'rgba(30, 30, 30, 0.95)',
            border: '1px solid var(--glass-border)',
            padding: '12px 24px',
            borderRadius: '50px',
            color: 'white',
            fontWeight: 'bold',
            boxShadow: '0 8px 32px rgba(0, 0, 0, 0.5)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          <div style={{ width: '8px', height: '8px', background: 'var(--primary)', borderRadius: '50%' }} />
          {toastMessage}
        </div>
      )}
    </div>
  );
}
