
import type {
  ErrorResponse,
  GapAnalysisRequest,
  GapAnalysisResponse,
  RoadmapRequest,
  RoadmapResponse,
  RolesListResponse,
} from "@/types/api";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api/v1";

const CLIENT_USER_ID_STORAGE_KEY = "careercopilot_client_user_id";

export class ApiRequestError extends Error {
  statusCode: number;
  code?: string;

  constructor(message: string, statusCode: number, code?: string) {
    super(message);
    this.name = "ApiRequestError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function getOrCreateClientUserId(): string {
  if (typeof window === "undefined") {
    return "00000000-0000-0000-0000-000000000000";
  }

  const existing = window.localStorage.getItem(CLIENT_USER_ID_STORAGE_KEY);
  if (existing) return existing;

  const generated =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => {
          const n = Number(c);
          return (n ^ (Math.floor(Math.random() * 16) >> (n / 4))).toString(16);
        });

  window.localStorage.setItem(CLIENT_USER_ID_STORAGE_KEY, generated);
  return generated;
}

async function request<TResponse>(
  path: string,
  options?: RequestInit
): Promise<TResponse> {
  let res: Response;

  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...options?.headers,
      },
    });
  } catch (error) {
    console.error("CareerCopilot API fetch failed:", error);

    throw new ApiRequestError(
      error instanceof Error
        ? `Can't reach CareerCopilot's server: ${error.message}`
        : "Can't reach CareerCopilot's server. Make sure the backend is running and try again.",
      0
    );
  }

  if (!res.ok) {
    let message = "Something went wrong on our end. Please try again.";
    let code: string | undefined;

    try {
      const body = (await res.json()) as ErrorResponse;
      message = body.error?.message ?? message;
      code = body.error?.code;
    } catch {
      // Response body wasn't the expected error format.
    }

    throw new ApiRequestError(message, res.status, code);
  }

  return (await res.json()) as TResponse;
}

export function fetchRoles(
  _signal?: AbortSignal
): Promise<RolesListResponse> {
  // Temporarily omit AbortSignal to test whether cancellation is the cause.
  return request<RolesListResponse>("/roles");
}

export function fetchGapAnalysis(
  payload: GapAnalysisRequest,
  _signal?: AbortSignal
): Promise<GapAnalysisResponse> {
  return request<GapAnalysisResponse>("/gap-analysis", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchRoadmap(
  payload: RoadmapRequest,
  _signal?: AbortSignal
): Promise<RoadmapResponse> {
  return request<RoadmapResponse>("/roadmap", {
    method: "POST",
    headers: {
      "X-User-Id": getOrCreateClientUserId(),
    },
    body: JSON.stringify(payload),
  });
}

export async function fetchGapsAndRoadmap(params: {
  target_role_slug: string;
  current_skills: GapAnalysisRequest["current_skills"];
  timeline_weeks?: number;
  force_regenerate?: boolean;
}): Promise<{
  gapAnalysis: GapAnalysisResponse;
  roadmap: RoadmapResponse;
}> {
  const {
    target_role_slug,
    current_skills,
    timeline_weeks = 12,
    force_regenerate = false,
  } = params;

  const [gapAnalysis, roadmap] = await Promise.all([
    fetchGapAnalysis({
      target_role_slug,
      current_skills,
    }),
    fetchRoadmap({
      target_role_slug,
      current_skills,
      timeline_weeks,
      force_regenerate,
    }),
  ]);

  return { gapAnalysis, roadmap };
}
