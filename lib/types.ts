export const ROOM_TYPES = ["living", "kitchen", "master_bedroom", "small_bedroom"] as const;

export type RoomType = (typeof ROOM_TYPES)[number];

export interface LeadBriefDraft {
  clientName: string;
  phone: string;
  projectAddress: string;
  towerCode: string;
  unitCode: string;
  areaM2: number | null;
  handoverStatus: string;
  styleIntent: string;
  budgetRange: string;
  moveInDate: string;
  notes: string;
}

export interface MissingFieldQuestion {
  field: keyof LeadBriefDraft;
  questionVi: string;
  reason: string;
  confidence: number;
}

export interface StyleProfile {
  presetId: string | null;
  referenceImageUrls: string[];
  freeTextEdits: string;
  negativeConstraints: string;
}

export interface RoomScenario {
  id?: string;
  projectId: string;
  roomType: RoomType;
  promptVersion: string;
  renderUrls: string[];
  selectedRenderUrl?: string | null;
  cacheKey?: string;
  styleProfile?: StyleProfile;
}

export interface QuickEstimate {
  id?: string;
  projectId: string;
  areaM2: number;
  packageTier: string;
  roomAddOns: string[];
  subtotal: number;
  exclusions: string[];
  rangeMin: number;
  rangeMax: number;
  disclaimerVi: string;
}

export interface ProposalDocument {
  id?: string;
  projectId: string;
  pdfUrl: string;
  imageUrls: string[];
  generatedAt: string;
}

export interface GenerationJob {
  id?: string;
  projectId: string;
  jobType: "chat_parse" | "floorplan_parse" | "scenario_generation" | "quote_generation" | "proposal_generation";
  status: "queued" | "processing" | "completed" | "failed";
  payload: Record<string, unknown>;
  result?: Record<string, unknown>;
  attempts?: number;
  errorMessage?: string | null;
}

export interface PricebookItem {
  id?: string;
  code: string;
  labelVi: string;
  itemType: "tier_rate" | "addon";
  packageTier?: string | null;
  priceValue: number;
  metadata?: Record<string, unknown>;
}

export interface ProjectRecord {
  id: string;
  createdAt?: string;
  projectName: string;
  clientName?: string | null;
  status?: string;
  sourceChannel?: string;
}

export interface ParseResponse {
  draft: LeadBriefDraft;
  missingQuestions: MissingFieldQuestion[];
  confidenceScore: number;
  notes: string[];
}

export const DEFAULT_LEAD_BRIEF: LeadBriefDraft = {
  clientName: "",
  phone: "",
  projectAddress: "",
  towerCode: "",
  unitCode: "",
  areaM2: null,
  handoverStatus: "unknown",
  styleIntent: "",
  budgetRange: "",
  moveInDate: "",
  notes: ""
};

export const DEFAULT_EXCLUSIONS: string[] = [
  "Chua bao gom thiet bi dien tu (bep tu, hut mui, TV, tu lanh, may giat)",
  "Chua bao gom thay doi ket cau xay dung",
  "Chua bao gom phi van chuyen dac biet ngoai khu vuc noi thanh"
];
