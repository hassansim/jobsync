import { AiProvider, defaultModel } from "./ai.model";
import type { GoalTargetsByMonth } from "./dailyGoals.model";

export interface AiSettings {
  provider: AiProvider;
  model: string | undefined;
}

export interface DisplaySettings {
  theme: "light" | "dark" | "system";
}

export interface GoalSettings {
  targets: GoalTargetsByMonth;
}

export interface UserSettingsData {
  ai: AiSettings;
  display: DisplaySettings;
  goals?: GoalSettings;
}

export interface UserSettings {
  userId: string;
  settings: UserSettingsData;
}

export const defaultUserSettings: UserSettingsData = {
  // Ollama with no model unless the deployment sets NEXT_PUBLIC_DEFAULT_AI_*
  ai:
    defaultModel.provider === AiProvider.OLLAMA
      ? { provider: AiProvider.OLLAMA, model: undefined }
      : { provider: defaultModel.provider, model: defaultModel.model },
  display: {
    theme: "system",
  },
};
