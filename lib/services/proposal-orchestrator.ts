import {
  createGenerationJob,
  createProposalDocument,
  getLatestQuoteEstimate,
  getLeadBrief,
  getProject,
  getQuoteEstimateById,
  listRoomScenarios,
  saveAuditLog,
  updateGenerationJob
} from "@/lib/services/db";
import { generateProposalPdfBuffer } from "@/lib/services/proposal";
import { uploadGeneratedAsset } from "@/lib/services/storage";
import { nowIso } from "@/lib/utils";

export async function generateProposalForProject(input: {
  projectId: string;
  quoteEstimateId?: string;
  scenarioIds?: string[];
}) {
  const project = await getProject(input.projectId);
  if (!project) {
    throw new Error("Không tìm thấy project");
  }

  const [brief, allScenarios, quoteFromId, latestQuote] = await Promise.all([
    getLeadBrief(input.projectId),
    listRoomScenarios(input.projectId),
    input.quoteEstimateId ? getQuoteEstimateById(input.quoteEstimateId) : Promise.resolve(null),
    getLatestQuoteEstimate(input.projectId)
  ]);

  if (!brief) {
    throw new Error("Cần xác nhận lead brief trước khi tạo proposal");
  }

  const scenarios = input.scenarioIds?.length
    ? allScenarios.filter((scenario) => scenario.id && input.scenarioIds?.includes(scenario.id))
    : allScenarios;

  if (!scenarios.length) {
    throw new Error("Cần ít nhất một room scenario để tạo proposal");
  }

  const quote = quoteFromId ?? latestQuote;
  if (!quote) {
    throw new Error("Cần tạo quick estimate trước khi generate proposal");
  }

  const jobId = await createGenerationJob({
    projectId: input.projectId,
    jobType: "proposal_generation",
    payload: {
      scenarioCount: scenarios.length,
      quoteEstimateId: quote.id
    }
  });

  await updateGenerationJob(jobId, { status: "processing", attempts: 1 });

  try {
    const pdfBuffer = await generateProposalPdfBuffer({
      projectName: project.projectName,
      brief,
      quote,
      scenarios
    });

    const pdfRef = await uploadGeneratedAsset({
      projectId: input.projectId,
      fileName: `proposal-${Date.now()}.pdf`,
      contentType: "application/pdf",
      data: pdfBuffer
    });

    const proposal = await createProposalDocument({
      projectId: input.projectId,
      pdfUrl: pdfRef,
      imageUrls: scenarios.flatMap((scenario) => scenario.renderUrls),
      generatedAt: nowIso()
    });

    await updateGenerationJob(jobId, {
      status: "completed",
      attempts: 1,
      result: {
        proposalId: proposal.id,
        pdfUrl: proposal.pdfUrl
      }
    });

    await saveAuditLog({
      projectId: input.projectId,
      actionType: "proposal_generated",
      actorType: "system",
      payload: {
        proposalId: proposal.id,
        quoteEstimateId: quote.id,
        scenarioCount: scenarios.length
      }
    });

    return proposal;
  } catch (error) {
    await updateGenerationJob(jobId, {
      status: "failed",
      attempts: 1,
      errorMessage: error instanceof Error ? error.message : "Unknown error"
    });
    throw error;
  }
}
