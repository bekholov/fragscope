import type { Translations } from "../../i18n/types";

function Footer({ t }: { t: Translations }) {
  return (
    <footer>
      FRAGSCOPE © 2026 <span>{t.footerTagline}</span>
    </footer>
  );
}

export default Footer;
