import { publicSettings } from "@/src/lib/admin/store";
import { TrackVisit } from "./track-visit";
import HomeClient from "./home-client";

export const dynamic = "force-dynamic";

export default async function Home() {
  const { siteName, logoText, logoSvg, qrIssuer, accountMap } = await publicSettings();
  return (
    <>
      <TrackVisit />
      <HomeClient siteName={siteName} logoText={logoText} logoSvg={logoSvg} qrIssuer={qrIssuer} accountMap={accountMap} />
    </>
  );
}
