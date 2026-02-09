import { ok, toApiError } from "@/lib/api";
import { getProject, getLeadBrief, getLatestProposal, getLatestQuoteEstimate, getStyleProfile, listRoomScenarios } from "@/lib/services/db";
import { resolveAssetUrl } from "@/lib/services/storage";

interface Params {
  params: {
    id: string;
  };
}

export async function GET(_request: Request, { params }: Params) {
  try {
    const project = await getProject(params.id);
    if (!project) {
      return Response.json({ ok: false, error: { message: "Project not found" } }, { status: 404 });
    }

    const [brief, styleProfile, scenarios, quote, proposal] = await Promise.all([
      getLeadBrief(params.id),
      getStyleProfile(params.id),
      listRoomScenarios(params.id),
      getLatestQuoteEstimate(params.id),
      getLatestProposal(params.id)
    ]);

    const scenariosWithSignedUrls = await Promise.all(
      scenarios.map(async (scenario) => ({
        ...scenario,
        renderUrls: await Promise.all(scenario.renderUrls.map((url) => resolveAssetUrl(url)))
      }))
    );

    const proposalWithSignedUrls = proposal
      ? {
          ...proposal,
          pdfUrl: await resolveAssetUrl(proposal.pdfUrl),
          imageUrls: await Promise.all(proposal.imageUrls.map((url) => resolveAssetUrl(url)))
        }
      : null;

    return ok({
      project,
      brief,
      styleProfile,
      scenarios: scenariosWithSignedUrls,
      quote,
      proposal: proposalWithSignedUrls
    });
  } catch (error) {
    return toApiError(error);
  }
}
