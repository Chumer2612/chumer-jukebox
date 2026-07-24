import React, { useState, useEffect } from 'react';
import { io } from 'socket.io-client';
import { Search, Play, Pause, SkipBack, SkipForward, Music, ListMusic, User, Lock, Unlock, Volume2 } from 'lucide-react';

// Conecta ao backend
let BACKEND_URL = `http://${window.location.hostname}:4000`;
if (window.location.hostname.includes('chumer.online')) {
  BACKEND_URL = 'https://api.jukebox.chumer.online';
}
const socket = io(BACKEND_URL, {
  transports: ['websocket'], // Força usar apenas websocket, evitando spam de long-polling
  reconnectionDelay: 2000,
  reconnectionAttempts: 10
});

export default function Dashboard() {
  const [queue, setQueue] = useState([]);
  const [currentSong, setCurrentSong] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [userName, setUserName] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [isCheckingConnection, setIsCheckingConnection] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [progress, setProgress] = useState(0);
  const [toastMessage, setToastMessage] = useState(null);
  const [isAppReady, setIsAppReady] = useState(false);

  const showToast = (message) => {
    setToastMessage(message);
    setTimeout(() => {
      setToastMessage(null);
    }, 3000);
  };

  useEffect(() => {
    socket.on('state-update', (state) => {
      setQueue(state.queue);
      setCurrentSong(state.currentSong);
      setIsAppReady(true);
    });

    fetch(`${BACKEND_URL}/api/spotify/token`)
      .then(res => res.json())
      .then(data => { if (data.token) setIsConnected(true); })
      .catch(err => console.error(err))
      .finally(() => setIsCheckingConnection(false));

    if (localStorage.getItem('jukebox_admin') === '@rthuR2612') {
      setIsAdmin(true);
    }

    // Fallback caso o backend demore a responder
    const timeout = setTimeout(() => setIsAppReady(true), 3000);

    return () => {
      socket.off('state-update');
      clearTimeout(timeout);
    };
  }, []);

  // Timer inteligente usando polling
  useEffect(() => {
    if (!currentSong) {
      setProgress(0);
      return;
    }

    const interval = setInterval(() => {
      let currentProgressMs = currentSong.progressMs || 0;
      if (currentSong.isPlaying && currentSong.sampledAt) {
        currentProgressMs += (Date.now() - currentSong.sampledAt);
      }
      setProgress(Math.min(Math.floor(currentProgressMs / 1000), currentSong.durationSeconds));
    }, 250); // Atualiza 4 vezes por segundo para fluidez

    return () => clearInterval(interval);
  }, [currentSong]);

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setIsSearching(true);
    try {
      let res;
      try { res = await fetch(`${BACKEND_URL}/api/search?q=${encodeURIComponent(searchQuery)}`); } 
      catch (e) { res = await fetch(`${BACKEND_URL}/api/search?q=${encodeURIComponent(searchQuery)}`); }
      if (!res.ok) throw new Error();
      const data = await res.json();
      setSearchResults(data.results || []);
    } catch (err) {
      showToast('Erro ao buscar a música.');
      setSearchResults([]);
    } finally { setIsSearching(false); }
  };

  const [isAdding, setIsAdding] = useState(false);

  const handleAddToQueue = async (song) => {
    if (!userName.trim()) return showToast('Digite seu nome primeiro!');
    if (isAdding) return; // Proteção contra spam de cliques

    setIsAdding(true);
    try {
      let res;
      try {
        res = await fetch(`${BACKEND_URL}/api/queue`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ song, requestedBy: userName })
        });
      } catch (e) {
        // Se a conexão foi derrubada (Firewall), espera 500ms antes de tentar de novo
        // para dar tempo do navegador abrir uma rota TCP limpa.
        await new Promise(resolve => setTimeout(resolve, 500));
        res = await fetch(`${BACKEND_URL}/api/queue`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ song, requestedBy: userName })
        });
      }
      const data = await res.json();
      if (res.ok) { showToast('Adicionada à fila!'); setSearchResults([]); setSearchQuery(''); } 
      else showToast(`Erro: ${data.error}`);
    } catch (err) { 
      console.error(err);
      showToast('Erro de conexão ao adicionar música.');
    } finally {
      setIsAdding(false);
    }
  };

  const handleAdminAuth = () => {
    if (isAdmin) {
      setIsAdmin(false);
      localStorage.removeItem('jukebox_admin');
      showToast('Modo Streamer Desativado');
      return;
    }
    const pwd = prompt('Senha de Streamer:');
    if (pwd === '@rthuR2612') {
      setIsAdmin(true);
      localStorage.setItem('jukebox_admin', pwd);
      showToast('Modo Streamer Ativado!');
    } else if (pwd !== null) showToast('Senha Incorreta!');
  };

  const [isAdminCommanding, setIsAdminCommanding] = useState(false);

  const adminCommand = async (endpoint, payload = {}) => {
    if (isAdminCommanding) return;
    setIsAdminCommanding(true);
    try {
      try {
        await fetch(`${BACKEND_URL}/api/queue/${endpoint}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: '@rthuR2612', ...payload })
        });
      } catch (e) {
        // Retry delay para firewall
        await new Promise(resolve => setTimeout(resolve, 500));
        await fetch(`${BACKEND_URL}/api/queue/${endpoint}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: '@rthuR2612', ...payload })
        });
      }
    } catch (err) {
      console.error(err);
      showToast('Erro de conexão no comando admin.');
    } finally {
      // Cooldown de 500ms para evitar spam
      setTimeout(() => setIsAdminCommanding(false), 500);
    }
  };

  const formatTime = (secs) => `${Math.floor(secs / 60)}:${Math.floor(secs % 60).toString().padStart(2, '0')}`;

  if (!isAppReady) {
    return (
      <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: 'var(--primary)' }}>
        <Music size={48} className="pulse-anim" style={{ marginBottom: '1rem' }} />
        <h2>Sintonizando a Jukebox...</h2>
      </div>
    );
  }

  return (
    <div className="app-container">
      <header style={{ textAlign: 'center', marginBottom: '2rem', position: 'relative' }}>
        <h1 className="animate-fade-in">
          Live Song Requests
          <button 
            onClick={handleAdminAuth}
            style={{ background: 'none', border: 'none', color: isAdmin ? '#1db954' : 'var(--text-muted)', cursor: 'pointer', marginLeft: '1rem', verticalAlign: 'middle' }}
            title={isAdmin ? "Sair" : "Acesso Restrito"}
          >
            {isAdmin ? <Unlock size={28} /> : <Lock size={28} />}
          </button>
        </h1>
        <p style={{ color: 'var(--text-muted)' }}>Escolha as próximas músicas da live!</p>
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: '2rem' }}>
        <main>
          <div className="glass-panel" style={{ marginBottom: '2rem' }}>
            <h2><Search size={24} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '0.5rem' }} /> Buscar Música</h2>
            <div className="input-group">
              <label>Seu Nome na Twitch/YouTube</label>
              <div style={{ position: 'relative' }}>
                <User size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input type="text" className="input-control" style={{ width: '100%', paddingLeft: '2.5rem' }} placeholder="Ex: Ninja" value={userName} onChange={(e) => setUserName(e.target.value)} />
              </div>
            </div>
            <form onSubmit={handleSearch} style={{ display: 'flex', gap: '1rem' }}>
              <input type="text" className="input-control" style={{ flex: 1 }} placeholder="Nome da música..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
              <button type="submit" className="btn" disabled={isSearching}>{isSearching ? '...' : 'Buscar'}</button>
            </form>
            {searchResults.length > 0 && (
              <div style={{ marginTop: '1.5rem' }} className="animate-fade-in">
                {searchResults.map((song) => (
                  <div key={song.id || Math.random()} className="song-item">
                    <img src={song.thumbnail} alt={song.title} />
                    <div className="song-info">
                      <div className="song-title">{song.title}</div>
                      <div className="song-artist">{song.artist}</div>
                      <div className="song-meta">{formatTime(song.durationSeconds)}</div>
                    </div>
                    <button className="btn btn-outline" onClick={() => handleAddToQueue(song)} disabled={isAdding}>
                      {isAdding ? '...' : 'Pedir'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </main>

        <aside>
          <div className="glass-panel" style={{ marginBottom: '1.5rem' }}>
            <h2><Music size={20} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '0.5rem', color: 'var(--accent)' }} /> Tocando Agora</h2>
            {currentSong ? (
              <div style={{ textAlign: 'center', marginTop: '1rem' }}>
                <img src={currentSong.thumbnail} alt="Capa" style={{ width: '100%', borderRadius: '8px', marginBottom: '1rem', boxShadow: '0 4px 12px rgba(0,0,0,0.5)' }} />
                <h3 style={{ marginBottom: '0.25rem', fontSize: '1.1rem' }}>{currentSong.title}</h3>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '1rem' }}>Pedido por: <strong style={{ color: 'var(--primary)' }}>{currentSong.requestedBy}</strong></p>

                <div style={{ width: '100%', background: 'rgba(255,255,255,0.1)', borderRadius: '4px', height: '6px', overflow: 'hidden', marginBottom: '0.5rem' }}>
                  <div style={{ height: '100%', background: 'var(--primary)', width: `${(progress / currentSong.durationSeconds) * 100}%`, transition: 'width 0.25s linear' }}></div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  <span>{formatTime(progress)}</span>
                  <span>{formatTime(currentSong.durationSeconds)}</span>
                </div>

                {isAdmin && (
                  <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                      <button className="btn btn-outline" style={{ flex: 1, padding: '0.5rem', opacity: isAdminCommanding ? 0.5 : 1 }} onClick={() => adminCommand('play')} disabled={isAdminCommanding}>
                        <Play size={18} />
                      </button>
                      <button className="btn btn-outline" style={{ flex: 1, padding: '0.5rem', opacity: isAdminCommanding ? 0.5 : 1 }} onClick={() => adminCommand('pause')} disabled={isAdminCommanding}>
                        <Pause size={18} />
                      </button>
                      <button className="btn btn-outline" style={{ flex: 1, padding: '0.5rem', opacity: isAdminCommanding ? 0.5 : 1 }} onClick={() => adminCommand('skip')} disabled={isAdminCommanding}>
                        <SkipForward size={18} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '2rem 0' }}>Nenhuma música tocando.</p>
            )}
          </div>

          <div className="glass-panel">
            <h2><ListMusic size={20} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '0.5rem' }} /> Próximas ({queue.length})</h2>
            <div style={{ maxHeight: '400px', overflowY: 'auto', paddingRight: '0.5rem' }}>
              {queue.map((song, index) => (
                <div key={song.id} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.75rem 0', borderBottom: '1px solid var(--glass-border)' }}>
                  <div style={{ color: 'var(--text-muted)', fontWeight: 'bold' }}>{index + 1}</div>
                  <div style={{ flex: 1, overflow: 'hidden' }}>
                    <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontSize: '0.9rem', fontWeight: 600 }}>{song.title}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>por {song.requestedBy}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>

      {isAdmin && !isCheckingConnection && !isConnected && (
        <div style={{ marginTop: '2rem', textAlign: 'center' }}>
          <a href={`${BACKEND_URL}/api/spotify/login`} style={{ color: '#1db954', textDecoration: 'none', fontWeight: 'bold' }}>[Streamer] Conectar Spotify</a>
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
          <div style={{ width: '8px', height: '8px', background: 'var(--primary)', borderRadius: '50%' }}></div>
          {toastMessage}
        </div>
      )}
    </div>
  );
}
