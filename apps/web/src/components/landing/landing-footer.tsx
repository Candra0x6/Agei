import Image from "next/image";
import Link from "next/link";

export function LandingFooter() {
  return (
    <footer className="ln-footer">
      <Link href="/" className="ln-footer-mark" aria-label="Agei home">
        <Image src="/brand/logo.webp" alt="" width={34} height={36} unoptimized className="ln-footer-logo" />
      </Link>
      <nav aria-label="Footer" className="ln-footer-links">
        <Link href="/studio">Studio</Link>
        <Link href="/monitor">Monitor</Link>
      </nav>
    </footer>
  );
}
