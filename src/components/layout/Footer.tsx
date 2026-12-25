import type { Translations } from "../../i18n/types";

function Footer({ t }: { t: Translations }) {
  return (
    <footer>
      Nishon © 2026 <span>{t.footerTagline}</span>
    </footer>
  );
}

export default Footer;
