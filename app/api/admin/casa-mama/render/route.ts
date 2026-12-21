import { BudgetCapError } from '@/lib/casa-mama/costTracker';
import { jsonError } from '@/lib/casa-mama/admin-auth';
import { withStudioRequest } from '@/lib/casa-mama/withStudioRequest';
import { runRenderPipeline } from '@/lib/casa-mama/studioPipeline';

export const runtime = 'nodejs';
export const maxDuration = 120;

export async function POST(request: Request) {
  return withStudioRequest(request, async () => {
  const body = (await request.json()) as { prompt?: string };
  if (!body.prompt?.trim()) {
    return jsonError('Prompt de render vacío', 400);
  }

  try {
    const result = await runRenderPipeline({ prompt: body.prompt.trim() });
    return Response.json(result);
  } catch (e) {
    if (e instanceof BudgetCapError) {
      return Response.json(
        { error: e.message, code: 'BUDGET_CAP', accumulatedUsd: e.accumulated, capUsd: e.cap },
        { status: 402 },
      );
    }
    return jsonError(e instanceof Error ? e.message : 'Error de render', 500);
  }
  });
}