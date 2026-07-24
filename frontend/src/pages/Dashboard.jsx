import React, { useState, useEffect } from 'react';
import { io } from 'socket.io-client';
import { Search, Play, Music, ListMusic, User, Lock, Unlock } from 'lucide-react';

// Conecta ao backend (porta 4000 de acordo com a Regra Global)
let BACKEND_URL = `http://${window.location.hostname}:4000`;
if (window.location.hostname.includes('chumer.online')) {
  BACKEND_URL = 'https://api.jukebox.chumer.online';
}
const socket = io(BACKEND_URL);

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

  useEffect(() => {
    socket.on('state-update', (state) => {
      setQueue(state.queue);
      setCurrentSong(state.currentSong);
    });

    // Checa se o Spotify já está conectado
    fetch(`${BACKEND_URL}/api/spotify/token`)
      .then(res => res.json())
      .then(data => {
        if (data.token) {
          setIsConnected(true);
        }
      })
      .catch(err => console.error('Erro ao checar spotify:', err))
      .finally(() => setIsCheckingConnection(false));

    return () => {
      socket.off('state-update');
    };
  }, []);

  // Timer para o progresso da música
  useEffect(() => {
    if (!currentSong || !currentSong.startedAt) {
      setProgress(0);
      return;
    }

    const interval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - currentSong.startedAt) / 1000);
      setProgress(Math.min(elapsed, currentSong.durationSeconds));
    }, 1000);

    return () => clearInterval(interval);
  }, [currentSong]);

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    
    setIsSearching(true);
    try {
      let res;
      try {
        res = await fetch(`${BACKEND_URL}/api/search?q=${encodeURIComponent(searchQuery)}`);
      } catch (networkError) {
        // Se a conexão foi derrubada por inatividade (idle timeout), o navegador
        // joga um TypeError e recusa a conexão. Tentamos mais uma vez para forçar
        // o navegador a abrir uma nova conexão TCP fresca.
        console.warn('Falha na primeira tentativa de busca. Tentando novamente...', networkError);
        res = await fetch(`${BACKEND_URL}/api/search?q=${encodeURIComponent(searchQuery)}`);
      }

      if (!res.ok) throw new Error('Falha na resposta do servidor');
      const data = await res.json();
      setSearchResults(data.results || []);
    } catch (err) {
      console.error(err);
      alert('Erro ao buscar a música. Verifique se o Spotify está conectado e se a internet está estável.');
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  const handleAddToQueue = async (song) => {
    if (!userName.trim()) {
      alert('Por favor, digite seu nome primeiro!');
      return;
    }
    
    try {
      let res;
      try {
        res = await fetch(`${BACKEND_URL}/api/queue`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ song, requestedBy: userName })
        });
      } catch (networkError) {
        console.warn('Falha na conexão ao adicionar à fila. Tentando novamente...', networkError);
        res = await fetch(`${BACKEND_URL}/api/queue`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ song, requestedBy: userName })
        });
      }
      
      const data = await res.json();
      if (res.ok) {
        alert('Música adicionada à fila!');
        setSearchResults([]);
        setSearchQuery('');
      } else {
        alert(`Erro: ${data.error}`);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleAdminAuth = () => {
    if (isAdmin) {
      setIsAdmin(false);
      return;
    }
    
    const pwd = prompt('Digite a senha de Streamer:');
    if (pwd === '@rthuR2612') {
      setIsAdmin(true);
    } else if (pwd !== null) {
      alert('Senha incorreta!');
    }
  };

  const formatTime = (secs) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div className="app-container">
      <header style={{ textAlign: 'center', marginBottom: '2rem', position: 'relative' }}>
        <h1 className="animate-fade-in">
          Live Song Requests
          <button 
            onClick={handleAdminAuth}
            style={{ 
              background: 'none', border: 'none', 
              color: isAdmin ? '#1db954' : 'var(--text-muted)', 
              cursor: 'pointer',
              marginLeft: '1rem',
              verticalAlign: 'middle'
            }}
            title={isAdmin ? "Modo Streamer Ativo (Sair)" : "Acesso Restrito"}
          >
            {isAdmin ? <Unlock size={28} /> : <Lock size={28} />}
          </button>
        </h1>
        <p style={{ color: 'var(--text-muted)' }}>Escolha as próximas músicas da live!</p>
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: '2rem' }}>
        {/* Painel Principal (Busca) */}
        <main>
          <div className="glass-panel" style={{ marginBottom: '2rem' }}>
            <h2><Search size={24} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '0.5rem' }} /> Buscar Música</h2>
            
            <div className="input-group">
              <label>Seu Nome na Twitch/YouTube</label>
              <div style={{ position: 'relative' }}>
                <User size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input 
                  type="text" 
                  className="input-control" 
                  style={{ width: '100%', paddingLeft: '2.5rem' }} 
                  placeholder="Ex: Ninja..." 
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                />
              </div>
            </div>

            <form onSubmit={handleSearch} style={{ display: 'flex', gap: '1rem' }}>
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
              <div style={{ marginTop: '1.5rem' }} className="animate-fade-in">
                <h3>Resultados</h3>
                {searchResults.map((song) => (
                  <div key={song.id || Math.random()} className="song-item">
                    <img src={song.thumbnail} alt={song.title} />
                    <div className="song-info">
                      <div className="song-title">{song.title}</div>
                      <div className="song-artist">{song.artist}</div>
                      <div className="song-meta">{song.source} • {formatTime(song.durationSeconds)}</div>
                    </div>
                    <button className="btn btn-outline" onClick={() => handleAddToQueue(song)}>
                      Pedir
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </main>

        {/* Sidebar (Fila e Tocando Agora) */}
        <aside>
          <div className="glass-panel" style={{ marginBottom: '1.5rem' }}>
            <h2><Music size={20} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '0.5rem', color: 'var(--accent)' }} /> Tocando Agora</h2>
            {currentSong ? (
              <div style={{ textAlign: 'center', marginTop: '1rem' }}>
                <img 
                  src={currentSong.thumbnail} 
                  alt="Capa" 
                  style={{ width: '100%', borderRadius: '8px', marginBottom: '1rem', boxShadow: '0 4px 12px rgba(0,0,0,0.5)' }} 
                />
                <h3 style={{ marginBottom: '0.25rem', fontSize: '1.1rem' }}>{currentSong.title}</h3>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '1rem' }}>
                  Pedido por: <strong style={{ color: 'var(--primary)' }}>{currentSong.requestedBy}</strong>
                </p>

                {/* Progress Bar */}
                <div style={{ width: '100%', background: 'rgba(255,255,255,0.1)', borderRadius: '4px', height: '6px', overflow: 'hidden', marginBottom: '0.5rem' }}>
                  <div style={{ 
                    height: '100%', 
                    background: 'var(--primary)', 
                    width: `${(progress / currentSong.durationSeconds) * 100}%`,
                    transition: 'width 1s linear'
                  }}></div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  <span>{formatTime(progress)}</span>
                  <span>{formatTime(currentSong.durationSeconds)}</span>
                </div>

                {isAdmin && (
                  <button 
                    className="btn btn-outline" 
                    style={{ marginTop: '1rem', width: '100%', borderColor: '#ff4444', color: '#ff4444' }}
                    onClick={async () => {
                      const res = await fetch(`${BACKEND_URL}/api/queue/skip`, { 
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ password: '@rthuR2612' })
                      });
                      if (!res.ok) alert('Acesso negado!');
                    }}
                  >
                    Pular Música ⏭️
                  </button>
                )}
              </div>
            ) : (
              <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '2rem 0' }}>Nenhuma música tocando.</p>
            )}
          </div>

          <div className="glass-panel">
            <h2><ListMusic size={20} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '0.5rem' }} /> Próximas ({queue.length})</h2>
            <div style={{ maxHeight: '400px', overflowY: 'auto', paddingRight: '0.5rem' }}>
              {queue.length > 0 ? (
                queue.map((song, index) => (
                  <div key={song.id} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.75rem 0', borderBottom: '1px solid var(--glass-border)' }}>
                    <div style={{ color: 'var(--text-muted)', fontWeight: 'bold' }}>{index + 1}</div>
                    <div style={{ flex: 1, overflow: 'hidden' }}>
                      <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontSize: '0.9rem', fontWeight: 600 }}>{song.title}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>por {song.requestedBy}</div>
                    </div>
                  </div>
                ))
              ) : (
                <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '1rem 0' }}>Fila vazia</p>
              )}
            </div>
          </div>
        </aside>
      </div>

      {isAdmin && !isCheckingConnection && !isConnected && (
        <div style={{ marginTop: '2rem', textAlign: 'center' }}>
          <a href={`${BACKEND_URL}/api/spotify/login`} style={{ color: '#1db954', textDecoration: 'none', fontSize: '0.9rem', fontWeight: 'bold' }}>
            [Streamer] Conectar Spotify Premium
          </a>
        </div>
      )}
    </div>
  );
}
