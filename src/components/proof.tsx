import { isGpxTrack, isVideoUrl } from "@/lib/media";

export function Proof({ url, className = "" }: { url: string | null; className?: string }) {
  if (!url) return <span className="text-xs text-fgm">без подтверждения</span>;
  if (isGpxTrack(url)) return <a href={url} download className="btn-ghost">Скачать трек GPX</a>;
  if (isVideoUrl(url)) return <video src={url} controls preload="metadata" className={`rounded-lg ${className}`} />;
  return (
    <a href={url} target="_blank" rel="noreferrer">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="подтверждение" className={`rounded-lg object-cover ${className}`} loading="lazy" />
    </a>
  );
}

export function Proofs({ urls, className = "" }: { urls: string[]; className?: string }) {
  if (urls.length === 0) return <span className="text-xs text-fgm">без подтверждения</span>;
  return (
    <div className="flex flex-wrap gap-2">
      {urls.map((url) => <Proof key={url} url={url} className={className} />)}
    </div>
  );
}

/** Non-interactive thumbnail for use inside buttons/labels. */
export function Thumb({ url, className = "" }: { url: string; className?: string }) {
  if (isGpxTrack(url)) return <span className={`inline-grid place-items-center rounded-lg bg-muted text-xs ${className}`}>GPX</span>;
  if (isVideoUrl(url)) return <video src={url} muted preload="metadata" className={`rounded-lg object-cover ${className}`} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt="" className={`rounded-lg object-cover ${className}`} loading="lazy" />;
}
