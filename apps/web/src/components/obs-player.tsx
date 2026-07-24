"use client";

import { useEffect, useRef, useState } from "react";
import { Progress } from "@/components/ui/progress";
import { Loader2, AlertCircle } from "lucide-react";

export function ObsPlayer() {
  const containerRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YT.Player | null>(null);
  const [status, setStatus] = useState<"IDLE" | "LOADING" | "PLAYING" | "PAUSED" | "ERROR">("IDLE");
  const [currentTrack, setCurrentTrack] = useState<any>(null);
  const [progress, setProgress] = useState(0);

  // Initialize YouTube IFrame API
  useEffect(() => {
    // Load YouTube API script if not loaded
    if (!window.YT) {
      const tag = document.createElement("script");
      tag.src = "https://www.youtube.com/iframe_api";
      const firstScriptTag = document.getElementsByTagName("script")[0];
      firstScriptTag.parentNode?.insertBefore(tag, firstScriptTag);
    }

    // Callback when API is ready
    window.onYouTubeIframeAPIReady = () => {
      playerRef.current = new window.YT.Player(containerRef.current as HTMLElement, {
        height: "100%",
        width: "100%",
        playerVars: {
          autoplay: 1,
          controls: 0,
          disablekb: 1,
          fs: 0,
          rel: 0,
          modestbranding: 1,
          iv_load_policy: 3
        },
        events: {
          onReady: onPlayerReady,
          onStateChange: onPlayerStateChange,
          onError: onPlayerError
        }
      });
    };

    return () => {
      // Clean up player
      if (playerRef.current) {
        playerRef.current.destroy();
      }
    };
  }, []);

  const onPlayerReady = (event: YT.PlayerEvent) => {
    console.log("Player Ready");
    // Connect WebSocket here or signal backend that player is ready
    connectWebSocket();
  };

  const onPlayerStateChange = (event: YT.OnStateChangeEvent) => {
    switch (event.data) {
      case window.YT.PlayerState.PLAYING:
        setStatus("PLAYING");
        break;
      case window.YT.PlayerState.PAUSED:
        setStatus("PAUSED");
        break;
      case window.YT.PlayerState.ENDED:
        setStatus("IDLE");
        // Signal backend that song ended
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ event: "track.finished" }));
        }
        break;
      case window.YT.PlayerState.BUFFERING:
        setStatus("LOADING");
        break;
    }
  };

  const onPlayerError = (event: YT.OnErrorEvent) => {
    console.error("YouTube Player Error", event.data);
    setStatus("ERROR");
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ event: "track.error", data: { error_code: event.data } }));
    }
  };

  const wsRef = useRef<WebSocket | null>(null);

  const connectWebSocket = () => {
    // Basic websocket setup
    const wsUrl = process.env.NEXT_PUBLIC_API_URL?.replace("http", "ws").replace("/api", "/ws/player") || "ws://localhost:18080/ws/player";
    
    // Add token from URL or localStorage in production
    const searchParams = new URLSearchParams(window.location.search);
    const token = searchParams.get('token');
    
    wsRef.current = new WebSocket(`${wsUrl}?token=${token}`);

    wsRef.current.onopen = () => {
      console.log("Connected to player websocket");
      // Send heartbeat loop
      setInterval(() => {
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ event: "player.heartbeat" }));
        }
      }, 5000);
    };

    wsRef.current.onmessage = (msg) => {
      try {
        const payload = JSON.parse(msg.data);
        handleServerEvent(payload);
      } catch (e) {
        console.error("Error parsing WS message", e);
      }
    };
    
    wsRef.current.onclose = () => {
      console.log("WebSocket closed, attempting reconnect in 5s...");
      setTimeout(connectWebSocket, 5000);
    };
  };

  const handleServerEvent = (payload: any) => {
    const { event, data } = payload;
    if (event === "command.play") {
      setCurrentTrack(data.track);
      if (playerRef.current) {
        playerRef.current.loadVideoById(data.track.provider_track_id);
      }
    } else if (event === "command.pause") {
      playerRef.current?.pauseVideo();
    } else if (event === "command.resume") {
      playerRef.current?.playVideo();
    } else if (event === "command.stop") {
      playerRef.current?.stopVideo();
      setCurrentTrack(null);
      setStatus("IDLE");
    }
  };

  // Progress update loop
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (status === "PLAYING" && playerRef.current) {
      interval = setInterval(() => {
        const currentTime = playerRef.current?.getCurrentTime() || 0;
        const duration = playerRef.current?.getDuration() || 1;
        setProgress((currentTime / duration) * 100);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [status]);

  return (
    <div className="w-screen h-screen bg-transparent overflow-hidden relative font-sans text-white">
      {/* 
        OBS uses a transparent background for Browser Sources. 
        We want to show the video filling the screen or a custom layout.
      */}
      
      {/* Hidden container for IFrame API. We could show it full screen, 
          but usually we want to show a custom UI overlaying it for OBS. */}
      <div 
        ref={containerRef} 
        className="absolute top-0 left-0 w-full h-full -z-10 opacity-0 pointer-events-none"
      />

      {status === "IDLE" ? (
        <div className="flex flex-col items-center justify-center h-full bg-black/60 backdrop-blur-md">
          <p className="text-2xl font-semibold animate-pulse text-indigo-300">Aguardando músicas...</p>
        </div>
      ) : status === "ERROR" ? (
        <div className="flex flex-col items-center justify-center h-full bg-red-950/80 backdrop-blur-md">
          <AlertCircle className="w-12 h-12 text-red-500 mb-4" />
          <p className="text-2xl font-semibold text-white">Erro ao carregar mídia</p>
        </div>
      ) : (
        <div className="flex h-full p-8 items-end justify-start">
          {/* Custom OBS Widget UI Overlay */}
          <div className="bg-black/70 backdrop-blur-xl border border-white/10 rounded-2xl p-6 shadow-2xl flex gap-6 max-w-3xl w-full animate-in slide-in-from-bottom-8">
            {currentTrack?.thumbnail_url && (
              <img 
                src={currentTrack.thumbnail_url} 
                alt="Thumbnail" 
                className="w-32 h-32 object-cover rounded-xl shadow-lg border border-white/5"
              />
            )}
            
            <div className="flex-1 flex flex-col justify-center">
              <div className="flex items-center gap-2 mb-2">
                {status === "LOADING" ? (
                  <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
                ) : status === "PLAYING" ? (
                  <div className="flex items-end gap-1 h-4">
                    <div className="w-1 bg-indigo-400 h-2 animate-[bounce_1s_infinite]" />
                    <div className="w-1 bg-indigo-400 h-4 animate-[bounce_1s_infinite_0.2s]" />
                    <div className="w-1 bg-indigo-400 h-3 animate-[bounce_1s_infinite_0.4s]" />
                  </div>
                ) : (
                  <span className="w-2 h-2 rounded-full bg-amber-400" />
                )}
                <span className="text-xs uppercase font-bold text-indigo-400 tracking-wider">
                  {status === "PAUSED" ? "Pausado" : "Tocando Agora"}
                </span>
              </div>
              
              <h2 className="text-2xl font-bold line-clamp-1">{currentTrack?.title || "Carregando..."}</h2>
              <p className="text-neutral-400 text-lg mt-1">{currentTrack?.artist_or_channel || ""}</p>
              
              <div className="mt-4">
                <Progress value={progress} className="h-1.5 bg-white/10" />
              </div>
              
              {currentTrack?.requester && (
                <p className="text-sm text-neutral-500 mt-3 font-medium">
                  Pedido por <span className="text-white">{currentTrack.requester}</span>
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
