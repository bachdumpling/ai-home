import { ok, toApiError } from "@/lib/api";
import { listAssets } from "@/lib/services/db";
import { resolveAssetUrl } from "@/lib/services/storage";

interface Params {
  params: {
    id: string;
  };
}

export async function GET(_request: Request, { params }: Params) {
  try {
    const assets = await listAssets(params.id);

    const scenarios = await Promise.all(
      assets.scenarios.map(async (scenario) => ({
        ...scenario,
        renderUrls: await Promise.all(scenario.renderUrls.map((url) => resolveAssetUrl(url)))
      }))
    );

    const proposals = await Promise.all(
      assets.proposals.map(async (proposal) => ({
        ...proposal,
        pdfUrl: await resolveAssetUrl(proposal.pdfUrl),
        imageUrls: await Promise.all(proposal.imageUrls.map((url) => resolveAssetUrl(url)))
      }))
    );

    return ok({ scenarios, proposals });
  } catch (error) {
    return toApiError(error);
  }
}
