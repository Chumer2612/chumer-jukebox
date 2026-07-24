"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { Play, Pause, SkipForward, Square, Check, X, ShieldAlert } from "lucide-react";

export function AdminDashboard() {
  const [token, setToken] = useState("");
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [stats, setStats] = useState({ pending: 0, queue: 0, players: 0 });

  // Dummy login for MVP, expects direct token paste or standard login
  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (token) {
      setIsAuthenticated(true);
      fetchStats();
    }
  };

  const fetchStats = async () => {
    try {
      const res = await fetch("/api/admin/dashboard", {
        headers: { "Authorization": `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setStats({
          pending: data.pending_requests,
          queue: data.active_queue,
          players: data.players_connected
        });
      }
    } catch (e) {
      console.error(e);
    }
  };

  const sendCommand = async (command: string) => {
    try {
      const res = await fetch(`/api/admin/playback/${command}`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${token}` }
      });
      if (res.ok) {
        toast.success(`Comando '${command}' enviado.`);
      } else {
        const err = await res.json();
        toast.error(err.detail || "Erro ao enviar comando");
      }
    } catch (e) {
      toast.error("Erro de conexão");
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="flex h-screen items-center justify-center bg-neutral-950 text-white">
        <Card className="w-96 bg-neutral-900 border-white/10">
          <CardHeader>
            <CardTitle>Acesso Administrativo</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleLogin} className="space-y-4">
              <Input 
                type="password"
                placeholder="Insira o Token JWT ou Senha" 
                value={token}
                onChange={(e) => setToken(e.target.value)}
                className="bg-black/50 border-white/10 text-white"
              />
              <Button type="submit" className="w-full bg-indigo-600 hover:bg-indigo-700">Entrar</Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-neutral-950 text-white p-8">
      <div className="max-w-6xl mx-auto space-y-8">
        <header className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold text-indigo-400">Dashboard de Administração</h1>
            <p className="text-neutral-400">Gerencie a fila e o player do OBS</p>
          </div>
          <Button variant="outline" className="border-red-500/50 text-red-400 hover:bg-red-500/10" onClick={() => setIsAuthenticated(false)}>
            Sair
          </Button>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card className="bg-neutral-900/50 border-white/5">
            <CardHeader className="pb-2"><CardTitle className="text-lg">Fila Ativa</CardTitle></CardHeader>
            <CardContent><p className="text-4xl font-bold text-white">{stats.queue}</p></CardContent>
          </Card>
          <Card className="bg-neutral-900/50 border-white/5">
            <CardHeader className="pb-2"><CardTitle className="text-lg">Pendentes</CardTitle></CardHeader>
            <CardContent><p className="text-4xl font-bold text-amber-400">{stats.pending}</p></CardContent>
          </Card>
          <Card className="bg-neutral-900/50 border-white/5">
            <CardHeader className="pb-2"><CardTitle className="text-lg">Players Conectados</CardTitle></CardHeader>
            <CardContent>
              <p className={`text-4xl font-bold ${stats.players > 0 ? "text-emerald-400" : "text-red-400"}`}>
                {stats.players}
              </p>
            </CardContent>
          </Card>
        </div>

        <Card className="bg-neutral-900/50 border-white/5">
          <CardHeader>
            <CardTitle>Controles do Player (OBS)</CardTitle>
          </CardHeader>
          <CardContent className="flex gap-4">
            <Button onClick={() => sendCommand("play")} className="bg-emerald-600 hover:bg-emerald-700">
              <Play className="w-4 h-4 mr-2" /> Tocar
            </Button>
            <Button onClick={() => sendCommand("pause")} className="bg-amber-600 hover:bg-amber-700">
              <Pause className="w-4 h-4 mr-2" /> Pausar
            </Button>
            <Button onClick={() => sendCommand("skip")} className="bg-indigo-600 hover:bg-indigo-700">
              <SkipForward className="w-4 h-4 mr-2" /> Pular
            </Button>
            <Button onClick={() => sendCommand("stop")} className="bg-red-600 hover:bg-red-700">
              <Square className="w-4 h-4 mr-2" /> Parar
            </Button>
          </CardContent>
        </Card>

        {/* Placeholder for Approval List */}
        <Card className="bg-neutral-900/50 border-white/5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-amber-400" />
              Músicas Pendentes de Aprovação
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-neutral-500 flex flex-col items-center py-8">
              <p>Nenhuma música pendente no momento.</p>
            </div>
          </CardContent>
        </Card>

      </div>
    </div>
  );
}
