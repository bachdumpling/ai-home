import type {
  LeadBriefDraft,
  ParseResponse,
  ProjectRecord,
  ProposalDocument,
  QuickEstimate,
  RoomScenario,
  StyleProfile
} from "@/lib/types";

interface ApiEnvelope<T> {
  ok: boolean;
  data?: T;
  error?: {
    message: string;
    details?: unknown;
  };
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {})
    }
  });

  const payload = (await response.json()) as ApiEnvelope<T>;

  if (!response.ok || !payload.ok || payload.data === undefined) {
    throw new Error(payload.error?.message || "Request failed");
  }

  return payload.data;
}

export interface ProjectDetailResponse {
  project: ProjectRecord;
  brief: LeadBriefDraft | null;
  styleProfile: StyleProfile | null;
  scenarios: RoomScenario[];
  quote: QuickEstimate | null;
  proposal: ProposalDocument | null;
}

export interface UploadProjectImageResponse {
  assetRef: string;
  url: string;
  contentType: string;
  size: number;
  fileName: string;
}

export function apiCreateProject(input: {
  projectName: string;
  clientName?: string;
  sourceChannel?: string;
}) {
  return request<ProjectRecord>("/api/projects", {
    method: "POST",
    body: JSON.stringify(input)
  });
}

export function apiListProjects() {
  return request<ProjectRecord[]>("/api/projects");
}

export function apiGetProject(projectId: string) {
  return request<ProjectDetailResponse>(`/api/projects/${projectId}`);
}

export async function apiUploadProjectImage(input: {
  projectId: string;
  file: File;
  purpose?: "chat_screenshot" | "floorplan" | "style_reference";
}): Promise<UploadProjectImageResponse> {
  const formData = new FormData();
  formData.set("file", input.file);

  if (input.purpose) {
    formData.set("purpose", input.purpose);
  }

  const response = await fetch(`/api/projects/${input.projectId}/uploads`, {
    method: "POST",
    body: formData
  });

  const payload = (await response.json()) as ApiEnvelope<UploadProjectImageResponse>;
  if (!response.ok || !payload.ok || payload.data === undefined) {
    throw new Error(payload.error?.message || "Upload failed");
  }

  return payload.data;
}

export function apiParseChat(input: {
  projectId: string;
  chatText: string;
  screenshotUrls: string[];
}) {
  return request<ParseResponse>("/api/intake/parse-chat", {
    method: "POST",
    body: JSON.stringify(input)
  });
}

export function apiParseFloorplan(input: {
  projectId: string;
  floorplanText: string;
  floorplanImageUrls: string[];
}) {
  return request<ParseResponse>("/api/intake/parse-floorplan", {
    method: "POST",
    body: JSON.stringify(input)
  });
}

export function apiConfirmBrief(input: { projectId: string; draft: LeadBriefDraft }) {
  return request<LeadBriefDraft>("/api/brief/confirm", {
    method: "POST",
    body: JSON.stringify(input)
  });
}

export function apiGenerateScenarios(input: {
  projectId: string;
  styleProfile: StyleProfile;
  roomTypes?: Array<"living" | "kitchen" | "master_bedroom" | "small_bedroom">;
}) {
  return request<RoomScenario[]>("/api/scenarios/generate", {
    method: "POST",
    body: JSON.stringify(input)
  });
}

export function apiGenerateQuickQuote(input: {
  projectId: string;
  packageTier: string;
  roomAddOns: string[];
}) {
  return request<QuickEstimate>("/api/quotes/generate-quick", {
    method: "POST",
    body: JSON.stringify(input)
  });
}

export function apiGenerateProposal(input: {
  projectId: string;
  quoteEstimateId?: string;
  scenarioIds?: string[];
}) {
  return request<ProposalDocument>("/api/proposals/generate-pdf", {
    method: "POST",
    body: JSON.stringify(input)
  });
}

export function apiListStyles() {
  return request<
    Array<{
      id: string;
      nameVi: string;
      descriptionVi: string;
      promptTemplate: string;
      promptVersion: string;
    }>
  >("/api/admin/styles/upsert");
}

export function apiUpsertStyle(input: {
  id?: string;
  nameVi: string;
  descriptionVi: string;
  promptTemplate: string;
  promptVersion: string;
}) {
  return request<{ id: string; nameVi: string; promptVersion: string }>("/api/admin/styles/upsert", {
    method: "POST",
    body: JSON.stringify(input)
  });
}

export function apiListPricebook() {
  return request<
    Array<{
      id?: string;
      code: string;
      labelVi: string;
      itemType: "tier_rate" | "addon";
      packageTier?: string | null;
      priceValue: number;
      metadata?: Record<string, unknown>;
    }>
  >("/api/admin/pricebook/import");
}

export function apiImportPricebook(input: {
  items: Array<{
    code: string;
    labelVi: string;
    itemType: "tier_rate" | "addon";
    packageTier?: string | null;
    priceValue: number;
    metadata?: Record<string, unknown>;
  }>;
}) {
  return request<{ imported: number }>("/api/admin/pricebook/import", {
    method: "POST",
    body: JSON.stringify(input)
  });
}
