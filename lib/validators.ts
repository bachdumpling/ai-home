import { z } from "zod";
import { ROOM_TYPES } from "@/lib/types";

export const createProjectSchema = z.object({
  projectName: z.string().min(3),
  clientName: z.string().optional(),
  sourceChannel: z.string().optional()
});

export const parseChatSchema = z.object({
  projectId: z.string().uuid(),
  chatText: z.string().optional().default(""),
  screenshotUrls: z.array(z.string()).optional().default([])
});

export const parseFloorplanSchema = z.object({
  projectId: z.string().uuid(),
  floorplanText: z.string().optional().default(""),
  floorplanImageUrls: z.array(z.string()).optional().default([])
});

export const confirmBriefSchema = z.object({
  projectId: z.string().uuid(),
  draft: z.object({
    clientName: z.string(),
    phone: z.string(),
    projectAddress: z.string(),
    towerCode: z.string(),
    unitCode: z.string(),
    areaM2: z.number().nullable(),
    handoverStatus: z.string(),
    styleIntent: z.string(),
    budgetRange: z.string(),
    moveInDate: z.string(),
    notes: z.string()
  })
});

export const generateScenariosSchema = z.object({
  projectId: z.string().uuid(),
  styleProfile: z.object({
    presetId: z.string().uuid().nullable(),
    referenceImageUrls: z.array(z.string()).default([]),
    freeTextEdits: z.string().default(""),
    negativeConstraints: z.string().default("")
  }),
  roomTypes: z.array(z.enum(ROOM_TYPES)).optional()
});

export const generateQuoteSchema = z.object({
  projectId: z.string().uuid(),
  packageTier: z.string().default("standard"),
  roomAddOns: z.array(z.string()).default([])
});

export const generateProposalSchema = z.object({
  projectId: z.string().uuid(),
  quoteEstimateId: z.string().uuid().optional(),
  scenarioIds: z.array(z.string().uuid()).optional()
});

export const upsertStylePresetSchema = z.object({
  id: z.string().uuid().optional(),
  nameVi: z.string().min(2),
  descriptionVi: z.string().optional().default(""),
  promptTemplate: z.string().min(10),
  promptVersion: z.string().default("v1")
});

export const importPricebookSchema = z.object({
  items: z
    .array(
      z.object({
        code: z.string().min(2),
        labelVi: z.string().min(2),
        itemType: z.enum(["tier_rate", "addon"]),
        packageTier: z.string().nullable().optional(),
        priceValue: z.number().nonnegative(),
        metadata: z.record(z.unknown()).optional()
      })
    )
    .min(1)
});
