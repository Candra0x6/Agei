import Link from "next/link";

export function LandingFooter() {
  return (
    <footer className="ln-footer">
      <Link href="/" className="ln-footer-mark" aria-label="Agei home">
        Agei
      </Link>
      <nav aria-label="Footer" className="ln-footer-links">
        <Link href="/studio">Studio</Link>
        <Link href="/monitor">Monitor</Link>
      </nav>
    </footer>
  );
}
