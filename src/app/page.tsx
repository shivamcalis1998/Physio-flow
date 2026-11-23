import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

/**
 * Root route. Middleware already redirects signed-in users; this is the
 * server-side fallback that routes by role (or to the login page).
 */
export default async function Home() {
  const session = await getSession();
  if (!session) redirect("/login");
  redirect(session.role === "admin" ? "/admin" : "/portal");
}
