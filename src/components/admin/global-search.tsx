"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Search, Loader2, UserRound } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { Patient } from "@/lib/supabase/database.types";

/** Global admin search: patients by name, code, phone or diagnosis. */
export function GlobalSearch() {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [results, setResults] = React.useState<Patient[]>([]);

  // Keyboard shortcut: Cmd/Ctrl+K
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  React.useEffect(() => {
    if (!open) return;
    const term = q.trim();
    if (term.length < 2) {
      setResults([]);
      return;
    }
    let active = true;
    setLoading(true);
    const handle = setTimeout(async () => {
      const supabase = createClient();
      const like = `%${term}%`;
      const { data } = await supabase
        .from("patients")
        .select("*")
        .or(
          `full_name.ilike.${like},patient_code.ilike.${like},phone.ilike.${like},diagnosis.ilike.${like}`
        )
        .order("full_name")
        .limit(8);
      if (active) {
        setResults((data as Patient[]) ?? []);
        setLoading(false);
      }
    }, 250);
    return () => {
      active = false;
      clearTimeout(handle);
    };
  }, [q, open]);

  function goTo(id: string) {
    setOpen(false);
    setQ("");
    router.push(`/admin/patients/${id}`);
  }

  return (
    <>
      <Button
        variant="outline"
        className="h-9 w-full max-w-xs justify-start gap-2 px-3 text-muted-foreground"
        onClick={() => setOpen(true)}
      >
        <Search className="h-4 w-4" />
        <span className="hidden sm:inline">Search patients…</span>
        <kbd className="pointer-events-none ml-auto hidden rounded border bg-muted px-1.5 font-mono text-[10px] sm:inline">
          ⌘K
        </kbd>
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="top-[20%] max-w-xl translate-y-0 gap-0 p-0">
          <DialogHeader className="border-b px-4 py-3">
            <DialogTitle className="sr-only">Search patients</DialogTitle>
            <div className="flex items-center gap-2">
              <Search className="h-4 w-4 text-muted-foreground" />
              <Input
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Name, patient ID, phone or diagnosis…"
                className="border-0 shadow-none focus-visible:ring-0"
              />
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
              ) : null}
            </div>
          </DialogHeader>
          <div className="max-h-80 overflow-y-auto p-2">
            {q.trim().length < 2 ? (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                Type at least 2 characters to search.
              </p>
            ) : results.length === 0 && !loading ? (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                No patients found.
              </p>
            ) : (
              results.map((p) => (
                <button
                  key={p.id}
                  onClick={() => goTo(p.id)}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-secondary"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/12 text-primary">
                    <UserRound className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{p.full_name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {p.patient_code} {p.diagnosis ? `· ${p.diagnosis}` : ""}
                    </span>
                  </span>
                </button>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
