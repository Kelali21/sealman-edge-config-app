import type { ComponentType } from "react";
import * as React from "react";
import * as ReactDOM from "react-dom";
import * as ReactQuery from "@tanstack/react-query";
import { createInstance } from "@module-federation/runtime";
import type { ModuleFederation } from "@module-federation/runtime";
import pkg from "../../../../package.json";
import rqPkg from "@tanstack/react-query/package.json";
import type { PanelProps } from "./sdk";
import type { Contribution } from "./useExtensionUi";
import { AssetSessionError, ensureAssetSession } from "./assetSession";

type SharedOptions = NonNullable<Parameters<typeof createInstance>[0]["shared"]>;

function sharedSingleton(version: string, requiredVersion: string, lib: object): SharedOptions[string] {
  return { version, lib: () => lib, shareConfig: { singleton: true, requiredVersion } };
}

let instance: ModuleFederation | undefined;

/** The single runtime federation instance. Shares react, react-dom and react-query with remotes. */
export function getFederation(): ModuleFederation {
  if (!instance) {
    const deps = pkg.dependencies;
    instance = createInstance({
      name: "sealman",
      remotes: [],
      shared: {
        react: sharedSingleton(React.version, deps.react, React),
        "react-dom": sharedSingleton(ReactDOM.version, deps["react-dom"], ReactDOM),
        "@tanstack/react-query": sharedSingleton(
          rqPkg.version,
          deps["@tanstack/react-query"],
          ReactQuery
        ),
      },
    });
  }
  return instance;
}

const registered = new Map<string, string>();

/** Failures a renewed session cannot fix: retrying them would only repeat the wait or the bug. */
class NonRetryableLoadError extends Error {}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, remoteName: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new NonRetryableLoadError(`Timed out loading ${remoteName}`)), timeoutMs);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

async function importPanel(c: Contribution, timeoutMs: number): Promise<ComponentType<PanelProps<any>>> {
  const federation = getFederation();
  const previousEntry = registered.get(c.remoteName);
  if (previousEntry !== c.entry) {
    const remote = [{ name: c.remoteName, entry: c.entry, type: "module" as const }];
    if (previousEntry === undefined) federation.registerRemotes(remote);
    else federation.registerRemotes(remote, { force: true });
    registered.set(c.remoteName, c.entry);
  }
  const id = `${c.remoteName}/${c.module.replace(/^\.\//, "")}`;
  const mod = await withTimeout(
    federation.loadRemote<{ default?: ComponentType<PanelProps<any>> }>(id),
    timeoutMs,
    c.remoteName
  );
  if (!mod?.default) {
    throw new NonRetryableLoadError(`Extension module ${id} has no default export`);
  }
  return mod.default;
}

/**
 * Loads one exposed component. The asset session is established first, since the bundle is only
 * served to a browser holding one. A failed import may mean the cookie expired or was revoked
 * without this tab noticing, so the session is renewed and the import tried once more. The retry is
 * bounded and not assumed to succeed (a browser may cache a failed module fetch); a further failure
 * surfaces as an error the panel can offer a reload for.
 */
export async function loadExtensionPanel(
  c: Contribution,
  timeoutMs = 10_000
): Promise<ComponentType<PanelProps<any>>> {
  await ensureAssetSession();
  try {
    return await importPanel(c, timeoutMs);
  } catch (error) {
    if (error instanceof AssetSessionError || error instanceof NonRetryableLoadError) throw error;
    await ensureAssetSession({ force: true });
    return importPanel(c, timeoutMs);
  }
}
