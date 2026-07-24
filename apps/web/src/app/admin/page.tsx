import { AdminDashboard } from "@/components/admin-dashboard";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Admin - Chumer Jukebox",
};

export default function AdminPage() {
  return <AdminDashboard />;
}
