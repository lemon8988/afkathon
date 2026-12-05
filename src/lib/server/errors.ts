import type { ErrorCode } from "@/lib/contract/types";

export class ApiError extends Error {
  constructor(public status: number, public code: ErrorCode, message: string) {
    super(message);
  }
}

export const invalid = (message = "입력을 확인해주세요.") => new ApiError(400, "INVALID_INPUT", message);
