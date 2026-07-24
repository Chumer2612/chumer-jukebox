import { ObsPlayer } from "@/components/obs-player";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Player - Chumer Jukebox",
};

export default function PlayerPage() {
  return (
    <main className="bg-transparent w-full h-full">
      <ObsPlayer />
    </main>
  );
}
