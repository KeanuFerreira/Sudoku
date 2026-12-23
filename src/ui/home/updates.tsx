import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";

const ApplyUpdate = createContext<(() => void) | null>(null);

/** Keeps the app available offline, whichever page it opens on, and notices when a new version is ready. */
export function UpdateProvider({ children }: { children: ReactNode }) {
  const [registration, setRegistration] = useState<ServiceWorkerRegistration>();
  const { needRefresh: [isReady], updateServiceWorker } = useRegisterSW({
    onRegisteredSW: (_, registered) => setRegistration(registered),
  });
  useEffect(() => {
    // An app that stays open is never loaded anew, which is when the browser would look for a new version.
    const look = () => {
      if (!document.hidden) registration?.update().catch(() => {}); // Offline. There is always a next time.
    };
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [registration]);

  const applyUpdate = () => {
    const next = registration?.waiting;
    // It may have taken over already, for example from another tab.
    if (!next) return location.reload();
    next.addEventListener("statechange", () => next.state === "activated" && location.reload());
    void updateServiceWorker();
  };
  return <ApplyUpdate value={isReady ? applyUpdate : null}>{children}</ApplyUpdate>;
}

export function UpdateRow() {
  const applyUpdate = useContext(ApplyUpdate);
  if (!applyUpdate) return null;
  return (
    <div className="home-update" role="status">
      <p>Update ready</p>
      <button className="home-button is-quiet" onClick={applyUpdate}>Reload</button>
    </div>
  );
}
