import { notFound } from "next/navigation";
import { NexusWalletWindow } from "@/components/wallet/NexusWalletWindow";
import { walletAppBySlug } from "@/lib/wallet/apps";

export function TokenWalletPage({ slug }: { slug: string }) {
  const app = walletAppBySlug(slug);
  if (!app) notFound();
  return <NexusWalletWindow chain={app.chain} appName={app.shortName} />;
}
