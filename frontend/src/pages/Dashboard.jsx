import React, { useState, useEffect } from 'react';
import { io } from 'socket.io-client';
import { Search, Play, Music, ListMusic, User } from 'lucide-react';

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

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    
    setIsSearching(true);
    try {
      const res = await fetch(`${BACKEND_URL}/api/search?q=${encodeURIComponent(searchQuery)}`);
      if (!res.ok) throw new Error('Falha na resposta do servidor');
      const data = await res.json();
      setSearchResults(data.results || []);
    } catch (err) {
      console.error(err);
      alert('Erro ao buscar a música. Verifique se o Spotify está conectado.');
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
      const res = await fetch(`${BACKEND_URL}/api/queue`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ song, requestedBy: userName })
      });
      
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

  return (
    <div className="app-container">
      <header style={{ textAlign: 'center', marginBottom: '2rem' }}>
        <h1 className="animate-fade-in">Live Song Requests</h1>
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
                  <div key={song.sourceId} className="song-item">
                    <img src={song.thumbnail} alt={song.title} />
                    <div className="song-info">
                      <div className="song-title">{song.title}</div>
                      <div className="song-artist">{song.artist}</div>
                      <div className="song-meta">{song.source} • {Math.floor(song.durationSeconds / 60)}:{(song.durationSeconds % 60).toString().padStart(2, '0')}</div>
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
                <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>Pedido por: <strong style={{ color: 'var(--primary)' }}>{currentSong.requestedBy}</strong></p>
                <button 
                  className="btn btn-outline" 
                  style={{ marginTop: '1rem', width: '100%', borderColor: '#ff4444', color: '#ff4444' }}
                  onClick={async () => {
                    await fetch(`${BACKEND_URL}/api/queue/skip`, { method: 'POST' });
                  }}
                >
                  Pular Música ⏭️
                </button>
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

      {!isCheckingConnection && !isConnected && (
        <div style={{ marginTop: '2rem', textAlign: 'center' }}>
          <a href={`${BACKEND_URL}/api/spotify/login`} style={{ color: '#1db954', textDecoration: 'none', fontSize: '0.9rem', fontWeight: 'bold' }}>
            [Streamer] Conectar Spotify Premium
          </a>
        </div>
      )}
    </div>
  );
}
