import { createProject, listProjects, saveAuditLog } from "@/lib/services/db";
import { createProjectSchema } from "@/lib/validators";
import { ok, parseJson, toApiError } from "@/lib/api";

export async function GET() {
  try {
    const projects = await listProjects();
    return ok(projects);
  } catch (error) {
    return toApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const payload = await parseJson(request, createProjectSchema);
    const project = await createProject(payload);

    await saveAuditLog({
      projectId: project.id,
      actionType: "project_created",
      actorType: "user",
      payload
    });

    return ok(project, { status: 201 });
  } catch (error) {
    return toApiError(error);
  }
}
