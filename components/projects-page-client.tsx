"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { MobileShell } from "@/components/mobile-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { apiCreateProject, apiListProjects } from "@/lib/client-api";
import type { ProjectRecord } from "@/lib/types";

export function ProjectsPageClient() {
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [projectName, setProjectName] = useState("");
  const [clientName, setClientName] = useState("");

  const loadProjects = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await apiListProjects();
      setProjects(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Khong the tai danh sach du an");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  async function handleCreateProject() {
    if (!projectName.trim()) {
      setError("Nhap ten du an truoc khi tao");
      return;
    }

    try {
      setCreating(true);
      setError(null);
      const created = await apiCreateProject({
        projectName: projectName.trim(),
        clientName: clientName.trim() || undefined,
        sourceChannel: "zalo"
      });

      setProjects((prev) => [created, ...prev]);
      setProjectName("");
      setClientName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Khong the tao project");
    } finally {
      setCreating(false);
    }
  }

  return (
    <MobileShell title="Danh sach du an" subtitle="Tao lead nhanh va vao workspace de xu ly de xuat">
      <div className="grid gap-4 md:grid-cols-[340px_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Tao project moi</CardTitle>
            <CardDescription>Nhap thong tin toi thieu de bat dau quy trinh AI proposal.</CardDescription>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="projectName">Ten du an</FieldLabel>
                <Input
                  id="projectName"
                  placeholder="VD: Sky Forest - can SF2"
                  value={projectName}
                  onChange={(event) => setProjectName(event.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="clientName">Ten khach hang (tuy chon)</FieldLabel>
                <Input
                  id="clientName"
                  placeholder="VD: Anh Phuc"
                  value={clientName}
                  onChange={(event) => setClientName(event.target.value)}
                />
              </Field>
            </FieldGroup>
            {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
          </CardContent>
          <CardFooter className="flex justify-end">
            <Button disabled={creating} onClick={handleCreateProject}>
              {creating ? "Dang tao..." : "Tao project"}
            </Button>
          </CardFooter>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Pipeline</CardTitle>
            <CardDescription>Mo tung project de parse intake, render concept, bao gia nhanh va xuat PDF.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {loading ? (
              <div className="space-y-2">
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
              </div>
            ) : projects.length === 0 ? (
              <p className="text-sm text-muted-foreground">Chua co project. Tao project dau tien de bat dau.</p>
            ) : (
              projects.map((project) => (
                <div
                  key={project.id}
                  className="rounded-lg border p-3 transition-colors hover:bg-muted/40"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{project.projectName}</p>
                      <p className="mt-1 truncate text-xs text-muted-foreground">
                        {project.clientName || "Khach chua xac dinh"}
                      </p>
                    </div>
                    <Badge variant="outline">{project.status || "new"}</Badge>
                  </div>
                  <div className="mt-3 flex justify-end">
                    <Button render={<Link href={`/projects/${project.id}`} />} size="sm" variant="outline">
                      Mo workspace
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </MobileShell>
  );
}
