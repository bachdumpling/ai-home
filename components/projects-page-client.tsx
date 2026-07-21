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
      setError(err instanceof Error ? err.message : "Không thể tải danh sách dự án");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  async function handleCreateProject() {
    if (!projectName.trim()) {
      setError("Nhập tên dự án trước khi tạo");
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
      setError(err instanceof Error ? err.message : "Không thể tạo project");
    } finally {
      setCreating(false);
    }
  }

  return (
    <MobileShell title="Danh sách dự án" subtitle="Tạo lead nhanh và vào workspace để xử lý đề xuất">
      <div className="grid gap-4 md:grid-cols-[340px_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Tạo project mới</CardTitle>
            <CardDescription>Nhập thông tin tối thiểu để bắt đầu quy trình AI proposal.</CardDescription>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="projectName">Tên dự án</FieldLabel>
                <Input
                  id="projectName"
                  placeholder="VD: Sky Forest - căn SF2"
                  value={projectName}
                  onChange={(event) => setProjectName(event.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="clientName">Tên khách hàng (tùy chọn)</FieldLabel>
                <Input
                  id="clientName"
                  placeholder="VD: Anh Phúc"
                  value={clientName}
                  onChange={(event) => setClientName(event.target.value)}
                />
              </Field>
            </FieldGroup>
            {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
          </CardContent>
          <CardFooter className="flex justify-end">
            <Button disabled={creating} onClick={handleCreateProject}>
              {creating ? "Đang tạo..." : "Tạo project"}
            </Button>
          </CardFooter>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Pipeline</CardTitle>
            <CardDescription>Mở từng project để parse intake, render concept, báo giá nhanh và xuất PDF.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {loading ? (
              <div className="space-y-2">
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
              </div>
            ) : projects.length === 0 ? (
              <p className="text-sm text-muted-foreground">Chưa có project. Tạo project đầu tiên để bắt đầu.</p>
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
                        {project.clientName || "Khách chưa xác định"}
                      </p>
                    </div>
                    <Badge variant="outline">{project.status || "new"}</Badge>
                  </div>
                  <div className="mt-3 flex justify-end">
                    <Button nativeButton={false} render={<Link href={`/projects/${project.id}`} />} size="sm" variant="outline">
                      Mở workspace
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
