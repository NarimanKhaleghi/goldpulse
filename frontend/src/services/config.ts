/** Runtime configuration (no rebuild needed to change the API base URL). */
export interface AppConfig {
  apiBaseUrl: string;
}

const DEFAULTS: AppConfig = { apiBaseUrl: "" };

export async function loadAppConfig(): Promise<AppConfig> {
  try {
    const res = await fetch("./app-config.json", { cache: "no-store" });
    if (!res.ok) return DEFAULTS;
    const j = (await res.json()) as Partial<AppConfig>;
    return { apiBaseUrl: typeof j.apiBaseUrl === "string" ? j.apiBaseUrl.replace(/\/+$/, "") : "" };
  } catch {
    return DEFAULTS;
  }
}

export function snapshotUrl(cfg: AppConfig): string {
  // empty base => same-origin (works when UI is served by the Worker itself)
  return `${cfg.apiBaseUrl || ""}/api/snapshot`;
}
