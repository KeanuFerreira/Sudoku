import { createContext, useContext } from "react";
import type { ReactNode } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";

const ApplyUpdate = createContext<(() => void) | null>(null);

/** Keeps the app available offline, whichever page it opens on, and notices when a new version is ready. */
export function UpdateProvider({ children }: { children: ReactNode }) {
  const { needRefresh: [isReady], updateServiceWorker } = useRegisterSW();
  return <ApplyUpdate value={isReady ? updateServiceWorker : null}>{children}</ApplyUpdate>;
}

export function UpdateRow() {
  const applyUpdate = useContext(ApplyUpdate);
  if (!applyUpdate) return null;
  return (
    <div className="home-update" role="status">
      <p>Update ready</p>
      <button className="home-button is-quiet" onClick={() => applyUpdate()}>Reload</button>
    </div>
  );
}
