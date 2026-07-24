"use client";

import { useState, useEffect } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "sonner";
import { Search, ListMusic, Music, PlayCircle, Loader2 } from "lucide-react";

// Types
type Track = {
  provider_track_id: string;
  title: string;
  artist_or_channel: string;
  thumbnail_url: string;
};

type QueueItem = {
  id: int;
  position: int;
  title: string;
  artist: string;
  thumbnail: string;
  duration_seconds: int;
  requester: string;
  status: string;
};

export function PublicDashboard() {
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Track[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  
  // Dummy State for MVP UI design
  const [nowPlaying, setNowPlaying] = useState<any>({
    title: "Lofi Hip Hop Radio - Beats to Relax/Study to",
    artist: "Lofi Girl",
    thumbnail: "https://img.youtube.com/vi/jfKfPfyJRdk/maxresdefault.jpg",
    progress: 45,
    requester: "Admin"
  });

  const [queue, setQueue] = useState<QueueItem[]>([]);

  // Debounce Search
  useEffect(() => {
    const timer = setTimeout(async () => {
      if (searchQuery.length >= 3) {
        setIsSearching(true);
        try {
          const res = await fetch(`/api/public/search?q=${encodeURIComponent(searchQuery)}`);
          if (res.ok) {
            const data = await res.json();
            setSearchResults(data);
          }
        } catch (error) {
          console.error("Search failed", error);
        } finally {
          setIsSearching(false);
        }
      } else {
        setSearchResults([]);
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const requestTrack = async (urlOrId: string) => {
    toast.info("Sua requisição está sendo processada.", {
      title: "Adicionando música...",
    });

    try {
      const res = await fetch("/api/public/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url_or_id: urlOrId })
      });
      
      const data = await res.json();
      if (res.ok) {
        toast.success(data.message, {
          title: "Sucesso!",
        });
        setSearchQuery("");
      } else {
        toast.error(data.detail || "Erro ao adicionar música.", {
          title: "Erro",
        });
      }
    } catch (error) {
      toast.error("Falha de conexão com o servidor.", {
        title: "Erro",
      });
    }
  };

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-50 p-4 md:p-8 font-sans selection:bg-indigo-500/30">
      <div className="max-w-6xl mx-auto space-y-8">
        
        {/* Header */}
        <header className="flex items-center justify-between py-6">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-indigo-500/10 rounded-2xl border border-indigo-500/20 shadow-[0_0_15px_rgba(99,102,241,0.2)]">
              <ListMusic className="w-8 h-8 text-indigo-400" />
            </div>
            <div>
              <h1 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent">
                Chumer Jukebox
              </h1>
              <p className="text-neutral-400 text-sm font-medium">Faça seu pedido para a transmissão ao vivo</p>
            </div>
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Main Column (Now Playing & Search) */}
          <div className="lg:col-span-2 space-y-8">
            
            {/* Now Playing Glass Card */}
            <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-white/5 backdrop-blur-xl p-8 shadow-2xl transition-all hover:border-white/20">
              <div className="absolute inset-0 bg-gradient-to-br from-indigo-500/10 via-transparent to-purple-500/10 opacity-50"></div>
              
              <div className="relative z-10 flex flex-col md:flex-row gap-6 items-center">
                <div className="w-48 h-48 rounded-2xl overflow-hidden shrink-0 shadow-[0_0_30px_rgba(0,0,0,0.5)] border border-white/10 group">
                  <img 
                    src={nowPlaying.thumbnail || "/placeholder-music.jpg"} 
                    alt="Now Playing" 
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
                  />
                </div>
                
                <div className="flex-1 w-full space-y-4">
                  <div className="flex items-center gap-2 text-indigo-400 font-semibold tracking-wide text-xs uppercase bg-indigo-500/10 px-3 py-1 rounded-full w-fit">
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-indigo-500"></span>
                    </span>
                    Tocando Agora
                  </div>
                  
                  <div>
                    <h2 className="text-2xl md:text-3xl font-bold text-white line-clamp-2 leading-tight">
                      {nowPlaying.title}
                    </h2>
                    <p className="text-neutral-400 mt-1 flex items-center gap-2 font-medium">
                      <Music className="w-4 h-4" /> {nowPlaying.artist}
                    </p>
                  </div>
                  
                  <div className="space-y-2 pt-4">
                    <div className="flex justify-between text-xs text-neutral-400 font-medium">
                      <span>02:14</span>
                      <span>05:30</span>
                    </div>
                    <Progress value={nowPlaying.progress} className="h-2 bg-white/10" />
                  </div>
                  
                  <p className="text-xs text-neutral-500 mt-2">
                    Pedido por <span className="text-white font-medium">{nowPlaying.requester}</span>
                  </p>
                </div>
              </div>
            </div>

            {/* Search Section */}
            <Card className="bg-neutral-900/50 border-white/5 backdrop-blur-sm">
              <CardHeader>
                <CardTitle className="text-xl flex items-center gap-2">
                  <Search className="w-5 h-5 text-indigo-400" />
                  Pesquisar ou Adicionar Link
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="relative">
                  <Input 
                    placeholder="Cole um link do YouTube ou digite o nome da música..." 
                    className="pl-12 py-6 bg-black/40 border-white/10 text-white placeholder:text-neutral-500 focus-visible:ring-indigo-500 rounded-xl"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-neutral-500" />
                  {isSearching && (
                    <Loader2 className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-indigo-400 animate-spin" />
                  )}
                </div>

                {/* Search Results */}
                {searchResults.length > 0 && (
                  <div className="space-y-2 mt-4 animate-in fade-in slide-in-from-bottom-4 duration-300">
                    {searchResults.map((track) => (
                      <div 
                        key={track.provider_track_id}
                        className="flex items-center gap-4 p-3 rounded-xl hover:bg-white/5 border border-transparent hover:border-white/10 transition-colors cursor-pointer group"
                        onClick={() => requestTrack(track.provider_track_id)}
                      >
                        <img src={track.thumbnail_url} alt="" className="w-16 h-12 object-cover rounded-md" />
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-white truncate group-hover:text-indigo-300 transition-colors">{track.title}</p>
                          <p className="text-sm text-neutral-400 truncate">{track.artist_or_channel}</p>
                        </div>
                        <Button variant="ghost" size="icon" className="shrink-0 text-neutral-400 group-hover:text-white group-hover:bg-indigo-500">
                          <PlayCircle className="w-5 h-5" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

          </div>

          {/* Sidebar (Queue) */}
          <div className="lg:col-span-1">
            <Card className="bg-neutral-900/50 border-white/5 h-full backdrop-blur-sm flex flex-col">
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  Fila de Reprodução
                  <span className="text-xs font-normal bg-white/10 px-2 py-1 rounded-full text-neutral-300">
                    {queue.length} músicas
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="flex-1 p-0">
                <ScrollArea className="h-[600px] px-6">
                  {queue.length === 0 ? (
                    <div className="h-40 flex flex-col items-center justify-center text-neutral-500 gap-2">
                      <ListMusic className="w-8 h-8 opacity-50" />
                      <p className="text-sm font-medium">A fila está vazia</p>
                    </div>
                  ) : (
                    <div className="space-y-4 pb-6">
                      {queue.map((item, idx) => (
                        <div key={item.id} className="flex gap-4 group">
                          <div className="font-bold text-neutral-600 text-lg w-4 pt-1">{idx + 1}</div>
                          <div className="flex-1">
                            <p className="text-sm font-medium text-neutral-200 line-clamp-1 group-hover:text-indigo-300 transition-colors">{item.title}</p>
                            <p className="text-xs text-neutral-500 mt-1">Pedido por {item.requester}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </ScrollArea>
              </CardContent>
            </Card>
          </div>

        </div>
      </div>
    </div>
  );
}
