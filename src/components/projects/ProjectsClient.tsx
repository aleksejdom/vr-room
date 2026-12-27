"use client";

import { useState, useTransition } from "react";
import { Loader2, MoreVertical, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { TourCard } from "@/components/projects/TourCard";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createProject, deleteProject, updateProject } from "@/lib/actions/projects";
import { createTour } from "@/lib/actions/tours";
import type { ProjectOverview } from "@/lib/server/tours";
import { pluralize } from "@/lib/utils";

type OpenDialog =
  | { type: "create-project" }
  | { type: "edit-project"; project: ProjectOverview }
  | { type: "delete-project"; project: ProjectOverview }
  | { type: "create-tour"; project: ProjectOverview };

export function ProjectsClient({ projects }: { projects: ProjectOverview[] }) {
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const close = () => setDialog(null);

  const handleDelete = async (project: ProjectOverview) => {
    const result = await deleteProject(project.id).catch(() => ({
      error: "Verbindung unterbrochen.",
    }));
    if ("error" in result) toast.error("Projekt nicht gelöscht", { description: result.error });
    else toast.success(`„${project.name}“ gelöscht`);
  };

  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <h1 className="font-wide text-3xl">Projekte</h1>
        {projects.length > 0 && (
          <Button onClick={() => setDialog({ type: "create-project" })}>
            <Plus />
            Neues Projekt
          </Button>
        )}
      </div>

      {projects.length === 0 ? (
        <div className="mt-8 max-w-lg space-y-5 rounded-2xl bg-card p-8">
          <p className="text-lg text-pretty">
            Ein Projekt fasst die Rundgänge zu einem Objekt oder Kunden zusammen. Leg das erste an,
            danach lädst du deine Panoramen hoch.
          </p>
          <Button size="lg" onClick={() => setDialog({ type: "create-project" })}>
            Erstes Projekt anlegen
          </Button>
        </div>
      ) : (
        <div className="mt-8 space-y-12">
          {projects.map((project) => (
            <section key={project.id} aria-label={project.name}>
              <div className="mb-4 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-xl font-semibold text-balance">{project.name}</h2>
                  {project.description && (
                    <p className="mt-0.5 max-w-prose text-muted-foreground">{project.description}</p>
                  )}
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    aria-label={`Aktionen für ${project.name}`}
                    className="grid size-10 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground"
                  >
                    <MoreVertical className="size-5" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    <DropdownMenuItem onClick={() => setDialog({ type: "edit-project", project })}>
                      <Pencil />
                      Bearbeiten
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => setDialog({ type: "delete-project", project })}
                    >
                      <Trash2 />
                      Löschen
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {project.tours.map((tour) => (
                  <TourCard key={tour.id} tour={tour} />
                ))}
                <button
                  type="button"
                  onClick={() => setDialog({ type: "create-tour", project })}
                  className="flex min-h-24 items-center justify-center gap-2 rounded-xl border-2 border-dashed border-input font-medium text-muted-foreground outline-none hover:border-primary hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <Plus className="size-5" />
                  Neue Tour
                </button>
              </div>
            </section>
          ))}
        </div>
      )}

      <Dialog
        open={dialog?.type === "create-project" || dialog?.type === "edit-project"}
        onOpenChange={(open) => !open && close()}
      >
        <DialogContent className="sm:max-w-md">
          <ProjectForm
            project={dialog?.type === "edit-project" ? dialog.project : undefined}
            onDone={close}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={dialog?.type === "create-tour"} onOpenChange={(open) => !open && close()}>
        <DialogContent className="sm:max-w-md">
          {dialog?.type === "create-tour" && (
            <TourForm projectId={dialog.project.id} onCancel={close} />
          )}
        </DialogContent>
      </Dialog>

      {dialog?.type === "delete-project" && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && close()}
          title={`„${dialog.project.name}“ löschen?`}
          description={
            dialog.project.tours.length > 0
              ? `${pluralize(dialog.project.tours.length, "Tour wird", "Touren werden")} mitgelöscht. Verschickte Links und Einbettungen funktionieren dann nicht mehr.`
              : "Das Projekt enthält keine Touren."
          }
          confirmLabel="Projekt löschen"
          onConfirm={() => handleDelete(dialog.project)}
        />
      )}
    </>
  );
}

function ProjectForm({ project, onDone }: { project?: ProjectOverview; onDone: () => void }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const submit = (formData: FormData) =>
    startTransition(async () => {
      const action = project ? updateProject(project.id, formData) : createProject(formData);
      const result = await action.catch(() => ({ error: "Verbindung unterbrochen." }));
      if (result.error) setError(result.error);
      else onDone();
    });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit(new FormData(e.currentTarget));
      }}
      className="space-y-5"
    >
      <DialogHeader>
        <DialogTitle>{project ? "Projekt bearbeiten" : "Neues Projekt"}</DialogTitle>
      </DialogHeader>
      <div className="space-y-2">
        <Label htmlFor="project-name">Name</Label>
        <Input
          id="project-name"
          name="name"
          defaultValue={project?.name}
          required
          maxLength={100}
          placeholder="Musterwohnung München"
          autoFocus
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="project-description">Beschreibung (optional)</Label>
        <Textarea
          id="project-description"
          name="description"
          defaultValue={project?.description ?? ""}
          maxLength={500}
          rows={2}
        />
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <FormButtons
        pending={pending}
        label={project ? "Änderungen speichern" : "Projekt anlegen"}
        onCancel={onDone}
      />
    </form>
  );
}

function TourForm({ projectId, onCancel }: { projectId: string; onCancel: () => void }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const name = String(new FormData(e.currentTarget).get("name"));
        startTransition(async () => {
          // Bei Erfolg leitet die Action direkt in den Editor weiter
          const result = await createTour(projectId, name);
          if (result?.error) setError(result.error);
        });
      }}
      className="space-y-5"
    >
      <DialogHeader>
        <DialogTitle>Neue Tour</DialogTitle>
      </DialogHeader>
      <div className="space-y-2">
        <Label htmlFor="tour-name">Name</Label>
        <Input
          id="tour-name"
          name="name"
          required
          maxLength={100}
          placeholder="Wohnung im 2. OG"
          autoFocus
        />
        <p className="text-sm text-muted-foreground">Besucher sehen diesen Namen im Rundgang.</p>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <FormButtons pending={pending} label="Tour anlegen" onCancel={onCancel} />
    </form>
  );
}

function FormButtons({
  pending,
  label,
  onCancel,
}: {
  pending: boolean;
  label: string;
  onCancel: () => void;
}) {
  return (
    <DialogFooter>
      <Button type="button" variant="outline" onClick={onCancel}>
        Abbrechen
      </Button>
      <Button type="submit" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        {label}
      </Button>
    </DialogFooter>
  );
}
