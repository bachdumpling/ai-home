import { randomUUID } from "node:crypto";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import {
  DEFAULT_LEAD_BRIEF,
  type GenerationJob,
  type LeadBriefDraft,
  type PricebookItem,
  type ProjectRecord,
  type ProposalDocument,
  type QuickEstimate,
  type RoomScenario,
  type StyleProfile
} from "@/lib/types";
import { nowIso } from "@/lib/utils";

function requireDb() {
  const db = getSupabaseAdmin();
  if (!db) {
    throw new Error("Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
  }

  return db;
}

export async function createProject(input: {
  projectName: string;
  clientName?: string;
  sourceChannel?: string;
}): Promise<ProjectRecord> {
  const db = requireDb();
  const payload = {
    project_name: input.projectName,
    client_name: input.clientName ?? null,
    source_channel: input.sourceChannel ?? "zalo",
    status: "new"
  };

  const { data, error } = await db.from("projects").insert(payload).select("id, project_name, client_name, source_channel, status, created_at").single();
  if (error) {
    throw error;
  }

  return {
    id: data.id,
    projectName: data.project_name,
    clientName: data.client_name,
    sourceChannel: data.source_channel,
    status: data.status,
    createdAt: data.created_at
  };
}

export async function listProjects(): Promise<ProjectRecord[]> {
  const db = requireDb();
  const { data, error } = await db
    .from("projects")
    .select("id, project_name, client_name, source_channel, status, created_at")
    .order("created_at", { ascending: false });

  if (error) {
    throw error;
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    projectName: row.project_name,
    clientName: row.client_name,
    sourceChannel: row.source_channel,
    status: row.status,
    createdAt: row.created_at
  }));
}

export async function getProject(projectId: string): Promise<ProjectRecord | null> {
  const db = requireDb();
  const { data, error } = await db
    .from("projects")
    .select("id, project_name, client_name, source_channel, status, created_at")
    .eq("id", projectId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) {
    return null;
  }

  return {
    id: data.id,
    projectName: data.project_name,
    clientName: data.client_name,
    sourceChannel: data.source_channel,
    status: data.status,
    createdAt: data.created_at
  };
}

export async function updateProjectStatus(projectId: string, status: string): Promise<void> {
  const db = requireDb();
  const { error } = await db
    .from("projects")
    .update({
      status,
      updated_at: nowIso()
    })
    .eq("id", projectId);

  if (error) {
    throw error;
  }
}

export async function saveIntakeArtifact(input: {
  projectId: string;
  artifactType: "chat" | "floorplan";
  rawText: string;
  rawUrls?: string[];
  parsedPayload?: Record<string, unknown>;
}): Promise<void> {
  const db = requireDb();
  const { error } = await db.from("intake_artifacts").insert({
    project_id: input.projectId,
    artifact_type: input.artifactType,
    raw_text: input.rawText,
    raw_urls: input.rawUrls ?? [],
    parsed_payload: input.parsedPayload ?? {}
  });

  if (error) {
    throw error;
  }
}

export async function listIntakeArtifactUrls(projectId: string, artifactType?: "chat" | "floorplan"): Promise<string[]> {
  const db = requireDb();
  let query = db
    .from("intake_artifacts")
    .select("raw_urls")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false })
    .limit(10);

  if (artifactType) {
    query = query.eq("artifact_type", artifactType);
  }

  const { data, error } = await query;
  if (error) {
    throw error;
  }

  const urls = (data ?? []).flatMap((row) => {
    const rawUrls = row.raw_urls;
    return Array.isArray(rawUrls) ? rawUrls.map((item) => String(item)).filter(Boolean) : [];
  });

  return Array.from(new Set(urls));
}

export async function upsertLeadBrief(projectId: string, draft: LeadBriefDraft): Promise<LeadBriefDraft> {
  const db = requireDb();
  const { data, error } = await db
    .from("lead_briefs")
    .upsert(
      {
        project_id: projectId,
        client_name: draft.clientName,
        phone: draft.phone,
        project_address: draft.projectAddress,
        tower_code: draft.towerCode,
        unit_code: draft.unitCode,
        area_m2: draft.areaM2,
        handover_status: draft.handoverStatus,
        style_intent: draft.styleIntent,
        budget_range: draft.budgetRange,
        move_in_date: draft.moveInDate || null,
        notes: draft.notes,
        updated_at: nowIso()
      },
      { onConflict: "project_id" }
    )
    .select(
      "client_name, phone, project_address, tower_code, unit_code, area_m2, handover_status, style_intent, budget_range, move_in_date, notes"
    )
    .single();

  if (error) {
    throw error;
  }

  return mapLeadBrief(data);
}

export async function getLeadBrief(projectId: string): Promise<LeadBriefDraft | null> {
  const db = requireDb();
  const { data, error } = await db
    .from("lead_briefs")
    .select("client_name, phone, project_address, tower_code, unit_code, area_m2, handover_status, style_intent, budget_range, move_in_date, notes")
    .eq("project_id", projectId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) {
    return null;
  }

  return mapLeadBrief(data);
}

function mapLeadBrief(data: Record<string, unknown>): LeadBriefDraft {
  return {
    ...DEFAULT_LEAD_BRIEF,
    clientName: String(data.client_name ?? ""),
    phone: String(data.phone ?? ""),
    projectAddress: String(data.project_address ?? ""),
    towerCode: String(data.tower_code ?? ""),
    unitCode: String(data.unit_code ?? ""),
    areaM2: data.area_m2 === null || data.area_m2 === undefined ? null : Number(data.area_m2),
    handoverStatus: String(data.handover_status ?? ""),
    styleIntent: String(data.style_intent ?? ""),
    budgetRange: String(data.budget_range ?? ""),
    moveInDate: String(data.move_in_date ?? ""),
    notes: String(data.notes ?? "")
  };
}

export async function upsertStyleProfile(projectId: string, profile: StyleProfile): Promise<StyleProfile> {
  const db = requireDb();
  const { data, error } = await db
    .from("style_profiles")
    .upsert(
      {
        project_id: projectId,
        preset_id: profile.presetId,
        reference_image_urls: profile.referenceImageUrls,
        free_text_edits: profile.freeTextEdits,
        negative_constraints: profile.negativeConstraints,
        updated_at: nowIso()
      },
      { onConflict: "project_id" }
    )
    .select("preset_id, reference_image_urls, free_text_edits, negative_constraints")
    .single();

  if (error) {
    throw error;
  }

  return {
    presetId: data.preset_id,
    referenceImageUrls: data.reference_image_urls ?? [],
    freeTextEdits: data.free_text_edits ?? "",
    negativeConstraints: data.negative_constraints ?? ""
  };
}

export async function getStyleProfile(projectId: string): Promise<StyleProfile | null> {
  const db = requireDb();
  const { data, error } = await db
    .from("style_profiles")
    .select("preset_id, reference_image_urls, free_text_edits, negative_constraints")
    .eq("project_id", projectId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) {
    return null;
  }

  return {
    presetId: data.preset_id,
    referenceImageUrls: data.reference_image_urls ?? [],
    freeTextEdits: data.free_text_edits ?? "",
    negativeConstraints: data.negative_constraints ?? ""
  };
}

export async function countScenarioGenerations(projectId: string): Promise<number> {
  const db = requireDb();
  const { count, error } = await db
    .from("generation_jobs")
    .select("id", { count: "exact", head: true })
    .eq("project_id", projectId)
    .eq("job_type", "scenario_generation");

  if (error) {
    throw error;
  }

  return count ?? 0;
}

export async function findCachedScenario(projectId: string, roomType: string, cacheKey: string): Promise<RoomScenario | null> {
  const db = requireDb();
  const { data, error } = await db
    .from("room_scenarios")
    .select("id, project_id, room_type, prompt_version, render_urls, selected_render_url, cache_key")
    .eq("project_id", projectId)
    .eq("room_type", roomType)
    .eq("cache_key", cacheKey)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) {
    return null;
  }

  return {
    id: data.id,
    projectId: data.project_id,
    roomType: data.room_type,
    promptVersion: data.prompt_version,
    renderUrls: data.render_urls ?? [],
    selectedRenderUrl: data.selected_render_url,
    cacheKey: data.cache_key
  };
}

export async function insertRoomScenario(input: RoomScenario): Promise<RoomScenario> {
  const db = requireDb();
  const { data, error } = await db
    .from("room_scenarios")
    .insert({
      project_id: input.projectId,
      room_type: input.roomType,
      prompt_version: input.promptVersion,
      render_urls: input.renderUrls,
      selected_render_url: input.selectedRenderUrl ?? null,
      cache_key: input.cacheKey ?? randomUUID()
    })
    .select("id, project_id, room_type, prompt_version, render_urls, selected_render_url, cache_key")
    .single();

  if (error) {
    throw error;
  }

  return {
    id: data.id,
    projectId: data.project_id,
    roomType: data.room_type,
    promptVersion: data.prompt_version,
    renderUrls: data.render_urls ?? [],
    selectedRenderUrl: data.selected_render_url,
    cacheKey: data.cache_key
  };
}

export async function listRoomScenarios(projectId: string): Promise<RoomScenario[]> {
  const db = requireDb();
  const { data, error } = await db
    .from("room_scenarios")
    .select("id, project_id, room_type, prompt_version, render_urls, selected_render_url, cache_key")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false });

  if (error) {
    throw error;
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    projectId: row.project_id,
    roomType: row.room_type,
    promptVersion: row.prompt_version,
    renderUrls: row.render_urls ?? [],
    selectedRenderUrl: row.selected_render_url,
    cacheKey: row.cache_key
  }));
}

export async function createGenerationJob(job: Omit<GenerationJob, "id" | "status" | "attempts">): Promise<string> {
  const db = requireDb();
  const { data, error } = await db
    .from("generation_jobs")
    .insert({
      project_id: job.projectId,
      job_type: job.jobType,
      status: "queued",
      payload: job.payload,
      attempts: 0
    })
    .select("id")
    .single();

  if (error) {
    throw error;
  }

  return data.id;
}

export async function updateGenerationJob(
  jobId: string,
  input: {
    status: "queued" | "processing" | "completed" | "failed";
    attempts?: number;
    result?: Record<string, unknown>;
    errorMessage?: string | null;
  }
): Promise<void> {
  const db = requireDb();

  const { error } = await db
    .from("generation_jobs")
    .update({
      status: input.status,
      attempts: input.attempts,
      result: input.result,
      error_message: input.errorMessage ?? null,
      updated_at: nowIso()
    })
    .eq("id", jobId);

  if (error) {
    throw error;
  }
}

export async function createQuoteEstimate(estimate: QuickEstimate): Promise<QuickEstimate> {
  const db = requireDb();
  const { data, error } = await db
    .from("quote_estimates")
    .insert({
      project_id: estimate.projectId,
      area_m2: estimate.areaM2,
      package_tier: estimate.packageTier,
      room_add_ons: estimate.roomAddOns,
      subtotal: estimate.subtotal,
      exclusions: estimate.exclusions,
      range_min: estimate.rangeMin,
      range_max: estimate.rangeMax,
      disclaimer_vi: estimate.disclaimerVi
    })
    .select("id, project_id, area_m2, package_tier, room_add_ons, subtotal, exclusions, range_min, range_max, disclaimer_vi")
    .single();

  if (error) {
    throw error;
  }

  return {
    id: data.id,
    projectId: data.project_id,
    areaM2: data.area_m2,
    packageTier: data.package_tier,
    roomAddOns: data.room_add_ons,
    subtotal: data.subtotal,
    exclusions: data.exclusions,
    rangeMin: data.range_min,
    rangeMax: data.range_max,
    disclaimerVi: data.disclaimer_vi
  };
}

export async function getQuoteEstimateById(id: string): Promise<QuickEstimate | null> {
  const db = requireDb();
  const { data, error } = await db
    .from("quote_estimates")
    .select("id, project_id, area_m2, package_tier, room_add_ons, subtotal, exclusions, range_min, range_max, disclaimer_vi")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) {
    return null;
  }

  return {
    id: data.id,
    projectId: data.project_id,
    areaM2: data.area_m2,
    packageTier: data.package_tier,
    roomAddOns: data.room_add_ons,
    subtotal: data.subtotal,
    exclusions: data.exclusions,
    rangeMin: data.range_min,
    rangeMax: data.range_max,
    disclaimerVi: data.disclaimer_vi
  };
}

export async function getLatestQuoteEstimate(projectId: string): Promise<QuickEstimate | null> {
  const db = requireDb();
  const { data, error } = await db
    .from("quote_estimates")
    .select("id, project_id, area_m2, package_tier, room_add_ons, subtotal, exclusions, range_min, range_max, disclaimer_vi")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) {
    return null;
  }

  return {
    id: data.id,
    projectId: data.project_id,
    areaM2: data.area_m2,
    packageTier: data.package_tier,
    roomAddOns: data.room_add_ons,
    subtotal: data.subtotal,
    exclusions: data.exclusions,
    rangeMin: data.range_min,
    rangeMax: data.range_max,
    disclaimerVi: data.disclaimer_vi
  };
}

export async function createProposalDocument(input: ProposalDocument): Promise<ProposalDocument> {
  const db = requireDb();
  const { data, error } = await db
    .from("proposal_documents")
    .insert({
      project_id: input.projectId,
      pdf_url: input.pdfUrl,
      image_urls: input.imageUrls,
      generated_at: input.generatedAt
    })
    .select("id, project_id, pdf_url, image_urls, generated_at")
    .single();

  if (error) {
    throw error;
  }

  return {
    id: data.id,
    projectId: data.project_id,
    pdfUrl: data.pdf_url,
    imageUrls: data.image_urls,
    generatedAt: data.generated_at
  };
}

export async function getLatestProposal(projectId: string): Promise<ProposalDocument | null> {
  const db = requireDb();
  const { data, error } = await db
    .from("proposal_documents")
    .select("id, project_id, pdf_url, image_urls, generated_at")
    .eq("project_id", projectId)
    .order("generated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) {
    return null;
  }

  return {
    id: data.id,
    projectId: data.project_id,
    pdfUrl: data.pdf_url,
    imageUrls: data.image_urls,
    generatedAt: data.generated_at
  };
}

export async function listAssets(projectId: string): Promise<{
  scenarios: RoomScenario[];
  proposals: ProposalDocument[];
}> {
  const db = requireDb();
  const [{ data: scenarios, error: scenariosError }, { data: proposals, error: proposalsError }] = await Promise.all([
    db
      .from("room_scenarios")
      .select("id, project_id, room_type, prompt_version, render_urls, selected_render_url, cache_key")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false }),
    db
      .from("proposal_documents")
      .select("id, project_id, pdf_url, image_urls, generated_at")
      .eq("project_id", projectId)
      .order("generated_at", { ascending: false })
  ]);

  if (scenariosError) {
    throw scenariosError;
  }

  if (proposalsError) {
    throw proposalsError;
  }

  return {
    scenarios: (scenarios ?? []).map((row) => ({
      id: row.id,
      projectId: row.project_id,
      roomType: row.room_type,
      promptVersion: row.prompt_version,
      renderUrls: row.render_urls ?? [],
      selectedRenderUrl: row.selected_render_url,
      cacheKey: row.cache_key
    })),
    proposals: (proposals ?? []).map((row) => ({
      id: row.id,
      projectId: row.project_id,
      pdfUrl: row.pdf_url,
      imageUrls: row.image_urls ?? [],
      generatedAt: row.generated_at
    }))
  };
}

export async function upsertStylePreset(input: {
  id?: string;
  nameVi: string;
  descriptionVi: string;
  promptTemplate: string;
  promptVersion: string;
}): Promise<{ id: string; nameVi: string; promptVersion: string }> {
  const db = requireDb();
  const { data, error } = await db
    .from("style_presets")
    .upsert(
      {
        id: input.id,
        name_vi: input.nameVi,
        description_vi: input.descriptionVi,
        prompt_template: input.promptTemplate,
        prompt_version: input.promptVersion,
        active: true,
        updated_at: nowIso()
      },
      { onConflict: "id" }
    )
    .select("id, name_vi, prompt_version")
    .single();

  if (error) {
    throw error;
  }

  await db.from("prompt_templates").upsert(
    {
      template_key: `style:${data.id}`,
      version: input.promptVersion,
      template_vi: input.promptTemplate,
      metadata: { source: "style_presets" }
    },
    { onConflict: "template_key,version" }
  );

  return {
    id: data.id,
    nameVi: data.name_vi,
    promptVersion: data.prompt_version
  };
}

export async function listStylePresets(): Promise<
  Array<{
    id: string;
    nameVi: string;
    descriptionVi: string;
    promptTemplate: string;
    promptVersion: string;
  }>
> {
  const db = requireDb();
  const { data, error } = await db
    .from("style_presets")
    .select("id, name_vi, description_vi, prompt_template, prompt_version")
    .eq("active", true)
    .order("created_at", { ascending: true });

  if (error) {
    throw error;
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    nameVi: row.name_vi,
    descriptionVi: row.description_vi,
    promptTemplate: row.prompt_template,
    promptVersion: row.prompt_version
  }));
}

export async function importPricebookItems(items: PricebookItem[]): Promise<number> {
  const db = requireDb();
  const { error } = await db.from("pricebook_items").upsert(
    items.map((item) => ({
      code: item.code,
      label_vi: item.labelVi,
      item_type: item.itemType,
      package_tier: item.packageTier ?? null,
      price_value: item.priceValue,
      metadata: item.metadata ?? {},
      updated_at: nowIso()
    })),
    { onConflict: "code" }
  );

  if (error) {
    throw error;
  }

  return items.length;
}

export async function listPricebookItems(): Promise<PricebookItem[]> {
  const db = requireDb();
  const { data, error } = await db
    .from("pricebook_items")
    .select("id, code, label_vi, item_type, package_tier, price_value, metadata")
    .order("item_type", { ascending: true })
    .order("price_value", { ascending: true });

  if (error) {
    throw error;
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    code: row.code,
    labelVi: row.label_vi,
    itemType: row.item_type,
    packageTier: row.package_tier,
    priceValue: row.price_value,
    metadata: row.metadata ?? {}
  }));
}

export async function saveAuditLog(input: {
  projectId?: string;
  actionType: string;
  actorType: "system" | "user";
  payload?: Record<string, unknown>;
}): Promise<void> {
  const db = requireDb();
  const { error } = await db.from("audit_logs").insert({
    project_id: input.projectId ?? null,
    action_type: input.actionType,
    actor_type: input.actorType,
    payload: input.payload ?? {}
  });

  if (error) {
    throw error;
  }
}
