import { Dumbbell, Video, CheckCircle2, SkipForward, Flag } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { RequestNewProgramButton } from "./request-new-program-button";
import { RequestSkipButton } from "./request-skip-button";
import { formatDate, formatClockRange, cn } from "@/lib/utils";
import type { PatientProgram } from "@/lib/queries/patient-program";

export function ProgramView({
  program,
  showRoutine = true,
}: {
  program: PatientProgram | null;
  showRoutine?: boolean;
}) {
  if (!program) {
    return (
      <EmptyState
        icon={Dumbbell}
        title="No program yet"
        description="Once the clinic accepts your request, your personalised program appears here."
        action={<RequestNewProgramButton />}
      />
    );
  }

  const active = program.status === "active";
  const completedDays = program.days.filter((d) => d.status === "completed").length;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex-row items-start justify-between space-y-0">
          <div>
            <CardTitle className="flex items-center gap-2">
              {program.title}
              <Badge variant={active ? "success" : program.status === "completed" ? "info" : "muted"}>
                {program.status}
              </Badge>
            </CardTitle>
            <p className="mt-1 text-xs text-muted-foreground">
              Started {formatDate(program.started_on)}
              {program.completed_on ? ` · Completed ${formatDate(program.completed_on)}` : ""}
            </p>
          </div>
          {active ? (
            <div className="text-right">
              <p className="text-xs text-muted-foreground">Current</p>
              <p className="text-2xl font-bold text-primary">Day {program.current_day}</p>
            </div>
          ) : null}
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-4 text-sm">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-success" /> {completedDays} days completed
            </span>
            {program.status === "completed" ? (
              <span className="inline-flex items-center gap-1.5 text-info">
                <Flag className="h-4 w-4" /> Program finished
              </span>
            ) : null}
          </div>

          {active ? (
            program.skip_requested_date ? (
              <div className="mt-4 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-warning">
                You requested to skip{" "}
                <strong>
                  {formatDate(program.skip_requested_date)}
                  {program.skip_requested_to && program.skip_requested_to !== program.skip_requested_date
                    ? ` – ${formatDate(program.skip_requested_to)}`
                    : ""}
                </strong>{" "}
                — waiting for the clinic to Accept or Deny.
              </div>
            ) : (
              <div className="mt-4">
                <RequestSkipButton programId={program.id} />
                <p className="mt-1 text-xs text-muted-foreground">
                  Going to miss a day? Request to skip a future date.
                </p>
              </div>
            )
          ) : null}

          {program.status === "completed" ? (
            <div className="mt-4 rounded-lg border bg-secondary/40 p-4">
              <p className="text-sm font-medium">Ready to continue your recovery?</p>
              <p className="mb-3 text-xs text-muted-foreground">
                You can ask the clinic to start a new program whenever you&apos;re ready.
              </p>
              <RequestNewProgramButton />
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Day history */}
      {program.days.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Your day-by-day progress</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-2 sm:grid-cols-2">
              {program.days.map((d) => (
                <div
                  key={d.id}
                  className={cn(
                    "flex items-center gap-2 rounded-lg border p-2.5 text-sm",
                    d.status === "completed"
                      ? "border-success/30 bg-success/5"
                      : "border-muted bg-muted/40"
                  )}
                >
                  {d.status === "completed" ? (
                    <CheckCircle2 className="h-4 w-4 text-success" />
                  ) : (
                    <SkipForward className="h-4 w-4 text-muted-foreground" />
                  )}
                  <span className="font-medium">Day {d.day_number}</span>
                  <span className="text-muted-foreground">· {d.status}</span>
                  {formatClockRange(d.started_at, d.ended_at) ? (
                    <span className="text-xs text-muted-foreground">
                      · {formatClockRange(d.started_at, d.ended_at)}
                    </span>
                  ) : null}
                  <span className="ml-auto text-xs text-muted-foreground">
                    {formatDate(d.performed_on)}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Daily routine */}
      {showRoutine ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Your daily exercises</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {program.exercises.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Your exercises will appear here once the clinic sets them.
              </p>
            ) : (
              program.exercises.map((it) => {
                const ex = it.exercise;
                const dose = [
                  it.sets ? `${it.sets} sets` : null,
                  it.reps ? `${it.reps} reps` : null,
                  it.duration,
                  it.frequency,
                ]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <div key={it.id} className="rounded-lg border p-4">
                    <div className="flex items-start gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary">
                        <Dumbbell className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="font-medium">{ex?.name ?? "Exercise"}</h4>
                          {dose ? <span className="text-xs text-primary">{dose}</span> : null}
                        </div>
                        {ex?.instructions ? (
                          <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">
                            {ex.instructions}
                          </p>
                        ) : ex?.description ? (
                          <p className="mt-1 text-sm text-muted-foreground">{ex.description}</p>
                        ) : null}
                        {it.instructions ? (
                          <p className="mt-2 rounded-md bg-secondary/60 p-2 text-sm">
                            <span className="font-medium">Note from Khushboo: </span>
                            {it.instructions}
                          </p>
                        ) : null}
                        {ex?.precautions ? (
                          <p className="mt-2 text-xs text-warning">⚠ {ex.precautions}</p>
                        ) : null}
                        {ex?.media_url ? (
                          <Button asChild variant="ghost" size="sm" className="mt-1">
                            <a href={ex.media_url} target="_blank" rel="noreferrer">
                              <Video className="h-4 w-4" /> Watch demo
                            </a>
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
