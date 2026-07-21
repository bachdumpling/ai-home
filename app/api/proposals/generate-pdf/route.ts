import { ok, parseJson, toApiError } from "@/lib/api";
import { updateProjectStatus } from "@/lib/services/db";
import { resolveAssetUrl } from "@/lib/services/storage";
import { generateProposalForProject } from "@/lib/services/proposal-orchestrator";
import { generateProposalSchema } from "@/lib/validators";

export async function POST(request: Request) {
  try {
    const payload = await parseJson(request, generateProposalSchema);
    const proposal = await generateProposalForProject(payload);

    const [pdfUrl, imageUrls] = await Promise.all([
      resolveAssetUrl(proposal.pdfUrl),
      Promise.all(proposal.imageUrls.map((url) => resolveAssetUrl(url)))
    ]);

    await updateProjectStatus(payload.projectId, "proposal");

    return ok({
      ...proposal,
      pdfUrl,
      imageUrls
    });
  } catch (error) {
    return toApiError(error);
  }
}
