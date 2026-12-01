import { SAMPLE_PRESETS } from "@/lib/solana/presets";
import {
  TxReviewDashboard,
  type ClientPresetItem,
} from "@/components/TxReviewDashboard";

export default function HomePage() {
  const clientPresets: ClientPresetItem[] = SAMPLE_PRESETS.map((p) => ({
    id: p.id,
    name: p.name,
    badge: p.badge,
    description: p.description,
    cluster: p.cluster,
    sampleBase64: p.buildBase64(),
  }));

  return <TxReviewDashboard presets={clientPresets} />;
}
