import { renderToString } from "react-dom/server";
import { codeGuidePaths, demoGuidePaths, languagePaths, privacyPaths } from "../../i18n/language";
import { siteUrl, telegramBotUrl, telegramChannelUrl } from "../../features";
import type { Language } from "../../types/language";
import CodeGuidePage from "../CodeGuide/CodeGuidePage";
import { codeGuideCopy, steamFilm } from "../CodeGuide/codeGuideCopy";
import DemoGuidePage from "../DemoGuide/DemoGuidePage";
import { demoGuideCopy } from "../DemoGuide/demoGuideCopy";
import PrivacyPage from "../Privacy/PrivacyPage";
import { privacyCopy } from "../Privacy/privacyCopy";
import LandingPage from "./LandingPage";
import { landingCopy } from "./landingCopy";

const languages: Language[] = ["UZ", "RU", "EN"];
const locales: Record<Language, string> = {
  UZ: "uz_UZ",
  RU: "ru_RU",
  EN: "en_US",
};

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export type PrerenderedPage = {
  // Pages of one group are translations of each other.
  group: "landing" | "privacy" | "code-guide" | "demo-guide";
  file: string;
  url: string;
  lang: string;
  language: Language;
  isDefault: boolean;
  head: string;
  body: string;
};

// The privacy page is plain text, so it needs no structured data.
function renderPrivacyHead(language: Language): string {
  const copy = privacyCopy[language];
  return [
    `<title>${escapeHtml(`${copy.title} | Nishon`)}</title>`,
    `<meta name="description" content="${escapeHtml(copy.intro)}" />`,
    `<link rel="canonical" href="${siteUrl}${privacyPaths[language]}" />`,
    ...languages.map((item) =>
      `<link rel="alternate" hreflang="${item.toLowerCase()}" href="${siteUrl}${privacyPaths[item]}" />`
    ),
    `<link rel="alternate" hreflang="x-default" href="${siteUrl}${privacyPaths.UZ}" />`,
    `<meta property="og:site_name" content="Nishon" />`,
    `<meta property="og:title" content="${escapeHtml(copy.title)}" />`,
    `<meta property="og:url" content="${siteUrl}${privacyPaths[language]}" />`,
    `<meta property="og:image" content="${siteUrl}/og-${language.toLowerCase()}.png" />`,
  ].join("\n    ");
}

type GuideCopy = { metaTitle: string; metaDescription: string; title: string };

function renderGuideHead(
  language: Language,
  paths: Record<Language, string>,
  copy: GuideCopy,
  film: object,
): string {
  const url = `${siteUrl}${paths[language]}`;
  const lang = language.toLowerCase();
  const title = escapeHtml(copy.metaTitle);
  const description = escapeHtml(copy.metaDescription);
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "VideoObject",
        description: copy.metaDescription,
        inLanguage: lang,
        ...film,
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Nishon", item: `${siteUrl}${languagePaths[language]}` },
          { "@type": "ListItem", position: 2, name: copy.title, item: url },
        ],
      },
    ],
  };
  return [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    `<link rel="canonical" href="${url}" />`,
    ...languages.map((item) =>
      `<link rel="alternate" hreflang="${item.toLowerCase()}" href="${siteUrl}${paths[item]}" />`
    ),
    `<link rel="alternate" hreflang="x-default" href="${siteUrl}${paths.EN}" />`,
    `<meta property="og:type" content="article" />`,
    `<meta property="og:site_name" content="Nishon" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:locale" content="${locales[language]}" />`,
    `<meta property="og:image" content="${siteUrl}/og-${lang}.png" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<script type="application/ld+json">${JSON.stringify(structuredData).replaceAll("<", "\\u003c")}</script>`,
  ].join("\n    ");
}

function filmAddress(name: string) {
  return {
    thumbnailUrl: `${siteUrl}/media/${name}.jpg`,
    contentUrl: `${siteUrl}/media/${name}.mp4`,
  };
}

export function renderHead(language: Language): string {
  const copy = landingCopy[language];
  const url = `${siteUrl}${languagePaths[language]}`;
  const title = escapeHtml(copy.metaTitle);
  const description = escapeHtml(copy.metaDescription);
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${siteUrl}/#organization`,
        name: "Nishon",
        alternateName: "NishonCS",
        url: siteUrl,
        logo: `${siteUrl}/icon-512.png`,
        sameAs: [telegramBotUrl, telegramChannelUrl],
      },
      {
        "@type": "WebSite",
        "@id": `${siteUrl}/#website`,
        name: "Nishon",
        alternateName: ["NishonCS", "nishoncs.uz"],
        url,
        inLanguage: language.toLowerCase(),
        publisher: { "@id": `${siteUrl}/#organization` },
      },
      {
        "@type": "WebApplication",
        name: "Nishon",
        url,
        description: copy.metaDescription,
        applicationCategory: "GameApplication",
        operatingSystem: "Web",
        inLanguage: ["uz", "ru", "en"],
        offers: { "@type": "Offer", price: "0", priceCurrency: "UZS" },
      },
    ],
  };

  return [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    `<link rel="canonical" href="${url}" />`,
    ...languages.map((item) =>
      `<link rel="alternate" hreflang="${item.toLowerCase()}" href="${siteUrl}${languagePaths[item]}" />`
    ),
    `<link rel="alternate" hreflang="x-default" href="${siteUrl}/" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="Nishon" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:locale" content="${locales[language]}" />`,
    `<meta property="og:image" content="${siteUrl}/og-${language.toLowerCase()}.png" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${escapeHtml(copy.heroTitle)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    // "<" cannot close the script element once it is escaped.
    `<script type="application/ld+json">${JSON.stringify(structuredData).replaceAll("<", "\\u003c")}</script>`,
  ].join("\n    ");
}

export function renderPages(): PrerenderedPage[] {
  const landing = languages.map((language) => ({
    group: "landing" as const,
    file: language === "UZ" ? "index.html" : `${language.toLowerCase()}/index.html`,
    url: `${siteUrl}${languagePaths[language]}`,
    lang: language.toLowerCase(),
    language,
    isDefault: language === "UZ",
    head: renderHead(language),
    body: renderToString(<LandingPage language={language} />),
  }));
  const privacy = languages.map((language) => ({
    group: "privacy" as const,
    file: `${privacyPaths[language].slice(1)}/index.html`,
    url: `${siteUrl}${privacyPaths[language]}`,
    lang: language.toLowerCase(),
    language,
    isDefault: language === "UZ",
    head: renderPrivacyHead(language),
    body: renderToString(<PrivacyPage language={language} />),
  }));
  const codeGuide = languages.map((language) => ({
    group: "code-guide" as const,
    file: `${codeGuidePaths[language].slice(1)}/index.html`,
    url: `${siteUrl}${codeGuidePaths[language]}`,
    lang: language.toLowerCase(),
    language,
    isDefault: language === "EN",
    head: renderGuideHead(language, codeGuidePaths, codeGuideCopy[language], {
      name: codeGuideCopy[language].title,
      ...filmAddress(`steam-ulash-${language.toLowerCase()}`),
      uploadDate: `${steamFilm.published}T00:00:00+05:00`,
      duration: steamFilm.duration[language],
    }),
    body: renderToString(<CodeGuidePage language={language} />),
  }));
  const demoGuide = languages.map((language) => ({
    group: "demo-guide" as const,
    file: `${demoGuidePaths[language].slice(1)}/index.html`,
    url: `${siteUrl}${demoGuidePaths[language]}`,
    lang: language.toLowerCase(),
    language,
    isDefault: language === "EN",
    head: renderGuideHead(language, demoGuidePaths, demoGuideCopy[language], {
      name: demoGuideCopy[language].filmTitle,
      description: demoGuideCopy[language].filmTitle,
      ...filmAddress(`klip-namuna-${language.toLowerCase()}`),
      uploadDate: "2026-12-27T00:00:00+05:00",
    }),
    body: renderToString(<DemoGuidePage language={language} />),
  }));
  return [...landing, ...codeGuide, ...demoGuide, ...privacy];
}
