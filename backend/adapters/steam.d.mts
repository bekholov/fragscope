export type SteamProblem = "steam_check_failed" | "steam_not_running" | "steam_not_signed_in";
export function isSignedIn(registryOutput: string | null): boolean;
export function steamProblem(): Promise<SteamProblem | null>;
export function steamExecutable(): Promise<string | null>;
