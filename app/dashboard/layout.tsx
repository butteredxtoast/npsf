import { auth } from "@/auth";
import { redirect } from "next/navigation";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  const accessLevel = session?.user?.accessLevel;
  if (!session?.user || (accessLevel !== "admin" && accessLevel !== "active")) {
    redirect("/");
  }
  return <>{children}</>;
} 