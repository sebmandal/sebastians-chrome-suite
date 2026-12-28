export interface Plugin {
  id: string;
  label: string;
  detail: string;
  context: "page" | "isolated";
  /** Optional isolated companion for a page script. Runs in the top frame only. */
  bridge?: boolean;
}

export interface Preferences {
  disabled(): Promise<string[]>;
  saveDisabled(ids: string[]): Promise<void>;
}

export interface Runtime {
  apply(enabled: readonly Plugin[]): Promise<void>;
}

export function createSuite(
  catalog: readonly Plugin[],
  preferences: Preferences,
  runtime: Runtime,
) {
  const enabled = (disabled: string[]) =>
    catalog.filter((plugin) => !disabled.includes(plugin.id));
  return {
    async refresh() {
      await runtime.apply(enabled(await preferences.disabled()));
    },
    async setEnabled(id: string, on: boolean) {
      if (!catalog.some((plugin) => plugin.id === id))
        throw new Error("Unknown module");
      const before = await preferences.disabled();
      const after = new Set(before);
      if (on) after.delete(id);
      else after.add(id);
      try {
        await runtime.apply(enabled([...after]));
        await preferences.saveDisabled([...after]);
      } catch (error) {
        await runtime.apply(enabled(before));
        throw error;
      }
    },
  };
}
