// Release V8 · Call Outreach (2026-12-17): the app's own wait cursor + spinner (LoadingOverlay
// from LeadsSharedTable), lifted above the Call Outreach dialogs (they sit at z-index 1000).
import { LoadingOverlay } from "../LeadsSharedTable";

export default function WaitOverlay({ visible, label = "Loading..." }) {
  if (!visible) return null;
  return (
    <div className="co-wait-layer">
      <LoadingOverlay visible label={label} />
    </div>
  );
}
