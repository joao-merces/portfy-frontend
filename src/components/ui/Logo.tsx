export function Logo({ href = '#/' }: { href?: string }) {
  return (
    <a className="logo" href={href} aria-label="Portfy, página inicial">
      <svg className="logo-mark" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M2 18.5 8.4 11l4.8 4.2L22 4.5" />
      </svg>
      <span className="logo-text">portfy</span>
    </a>
  )
}
