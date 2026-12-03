/** Disclaimer plus the legal pages German law expects one click away from every screen. */
export function Footer() {
  const base = import.meta.env.BASE_URL;
  return (
    <footer className="app__footer">
      <p>Not medical advice. If you have ongoing pain, talk to a professional.</p>
      <nav aria-label="Legal">
        <a href={`${base}impressum.html`}>Impressum</a>
        {' · '}
        <a href={`${base}datenschutz.html`}>Datenschutz (privacy)</a>
      </nav>
    </footer>
  );
}
