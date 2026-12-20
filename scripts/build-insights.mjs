import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const contentDir = path.join(root, "src/content/insights");
const outputDir = path.join(root, "insights");
const siteUrl = "https://waia.co.uk";
const loginUrl = "https://app.waia.co.uk/login";
const walkthroughUrl =
  "https://tally.so/r/objzGM?product=WAIA&amp;enquiry_type=walkthrough";
const requiredFrontmatter = ["title", "slug", "date", "category", "excerpt"];
const safeSlugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const escapeHtml = (value = "") =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const escapeJson = (value) => JSON.stringify(value);

const isExternalUrl = (href) => /^https?:\/\//.test(href);

const linkAttributes = (href) =>
  isExternalUrl(href) ? ' target="_blank" rel="noopener noreferrer"' : "";

const inlineMarkdown = (value = "") =>
  escapeHtml(value)
    .replace(
      /\[([^\]]+)\]\(([^)\s]+)\)/g,
      (_, text, href) =>
        `<a href="${escapeHtml(href)}"${linkAttributes(href)}>${text}</a>`,
    )
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");

const tidyHtml = (value) => `${value.replace(/[ \t]+$/gm, "").trimEnd()}\n`;

const parseMarkdown = (source, file) => {
  const match = source.match(/^---\n([\s\S]+?)\n---\n([\s\S]*)$/);
  if (!match) {
    throw new Error(`${file} requires YAML-style frontmatter.`);
  }

  const data = {};
  for (const line of match[1].split("\n")) {
    const separator = line.indexOf(":");
    if (separator === -1) continue;
    const key = line.slice(0, separator).trim();
    const value = line.slice(separator + 1).trim();
    data[key] = value;
  }

  for (const key of requiredFrontmatter) {
    if (!data[key]) {
      throw new Error(`${file} is missing required frontmatter: ${key}`);
    }
  }

  return { data, body: match[2].trim() };
};

const validateSlug = (slug, file) => {
  if (!slug) {
    throw new Error(`${file} is missing required frontmatter: slug`);
  }

  if (!safeSlugPattern.test(slug)) {
    throw new Error(
      `${file} has an unsafe slug "${slug}". Use lowercase letters, numbers and single hyphens only.`,
    );
  }
};

const paragraphClass = (paragraph) =>
  paragraph.some((line) => line === '<p class="table-note">')
    ? ' class="table-note"'
    : "";

const paragraphText = (paragraph) =>
  paragraph
    .filter((line) => line !== '<p class="table-note">' && line !== "</p>")
    .join(" ");

const markdownToHtml = (markdown) => {
  const lines = markdown.split("\n");
  const blocks = [];
  let paragraph = [];
  let list = [];
  let table = [];
  let tableIndex = 0;

  const flushParagraph = () => {
    if (!paragraph.length) return;
    const text = paragraphText(paragraph);
    if (text)
      blocks.push(`<p${paragraphClass(paragraph)}>${inlineMarkdown(text)}</p>`);
    paragraph = [];
  };

  const flushList = () => {
    if (!list.length) return;
    blocks.push(
      `<ul>${list.map((item) => `<li>${inlineMarkdown(item)}</li>`).join("")}</ul>`,
    );
    list = [];
  };

  const parseTableRow = (line) =>
    line
      .trim()
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split("|")
      .map((cell) => cell.trim());

  const isTableSeparator = (line) =>
    /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?$/.test(line.trim());

  const flushTable = () => {
    if (!table.length) return;
    tableIndex += 1;
    const [header, ...rows] = table;
    const thead = `<thead><tr>${header
      .map((cell) => `<th>${inlineMarkdown(cell)}</th>`)
      .join("")}</tr></thead>`;
    const tbody = rows.length
      ? `<tbody>${rows
          .map(
            (row) =>
              `<tr>${row.map((cell) => `<td>${inlineMarkdown(cell)}</td>`).join("")}</tr>`,
          )
          .join("")}</tbody>`
      : "";
    blocks.push(
      `<section class="table-wrap" aria-label="Article data table ${tableIndex}" tabindex="0"><table>${thead}${tbody}</table></section>`,
    );
    table = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();

    if (!trimmed) {
      flushParagraph();
      flushList();
      flushTable();
      continue;
    }

    if (trimmed.startsWith("## ")) {
      flushParagraph();
      flushList();
      flushTable();
      blocks.push(`<h2>${inlineMarkdown(trimmed.slice(3))}</h2>`);
      continue;
    }

    if (trimmed.startsWith("### ")) {
      flushParagraph();
      flushList();
      flushTable();
      blocks.push(`<h3>${inlineMarkdown(trimmed.slice(4))}</h3>`);
      continue;
    }

    if (trimmed.startsWith("- ")) {
      flushParagraph();
      flushTable();
      list.push(trimmed.slice(2));
      continue;
    }

    if (trimmed.includes("|") && trimmed.startsWith("|")) {
      flushParagraph();
      flushList();
      if (!isTableSeparator(trimmed)) {
        table.push(parseTableRow(trimmed));
      }
      continue;
    }

    flushTable();
    paragraph.push(trimmed);
  }

  flushParagraph();
  flushList();
  flushTable();
  return blocks.join("\n");
};

const formatDate = (value) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(`${value}T00:00:00Z`));

const readingTime = (body) => {
  const words = body.split(/\s+/).filter(Boolean).length;
  return `${Math.max(1, Math.ceil(words / 220))} min read`;
};

const articleTitleOverrides = new Map([
  ["ai-adoption-vs-ai-effectiveness", "AI Adoption vs AI Effectiveness | WAIA"],
  [
    "operational-strain-beneath-workplace-ai-adoption",
    "Management Blind Spot in Workplace AI | WAIA",
  ],
  ["shadow-ai-workplace-ai-adoption", "Shadow AI as a Management Issue | WAIA"],
]);

const browserTitle = (article) =>
  articleTitleOverrides.get(article.slug) ||
  (article.metaTitle
    ? article.metaTitle.replace(" | Nineteen Point Two", " | WAIA")
    : `${article.title} | WAIA`);

const navLink = (href, label, current = false) =>
  `<a href="${href}"${current ? ' aria-current="page"' : ""}>${label}</a>`;

const header = (current = "") => `
<header class="site-header">
  <div class="wrap header-inner nav">
    <a class="brand" href="/" aria-label="WAIA home"><img src="/assets/brand/waia-lockup-light.svg" alt="WAIA" width="360" height="92" /></a>
    <nav class="nav-links" id="site-navigation" aria-label="Main navigation">
      ${navLink("/", "Product", current === "product")}
      ${navLink("/how-it-works/", "How it works", current === "how-it-works")}
      ${navLink("/pricing/", "Pricing", current === "pricing")}
      ${navLink("/insights/", "Insights", current === "insights")}
      <a class="mobile-sign-in" href="${loginUrl}">Sign in</a>
    </nav>
    <div class="header-actions">
      <a class="sign-in" href="${loginUrl}">Sign in</a>
      <a class="button button-small" href="${walkthroughUrl}" target="_blank" rel="noopener noreferrer">See WAIA</a>
    </div>
    <button class="menu-toggle nav-toggle" type="button" aria-expanded="false" aria-controls="site-navigation">Menu <span aria-hidden="true">☰</span></button>
  </div>
</header>`;

const footer = `
<footer class="footer">
  <div class="wrap footer-top">
    <img src="/assets/brand/waia-lockup-dark.svg" alt="WAIA" width="360" height="92" />
    <p>Make the next move visible.</p>
  </div>
  <div class="wrap footer-links">
    <div><a href="/">Product</a><a href="/how-it-works/">How it works</a><a href="/who-its-for/">Who it's for</a><a href="/insights/">Insights</a><a href="/pricing/">Pricing</a></div>
    <div><a href="/data-privacy/">Data &amp; privacy</a><a href="/terms/">Terms</a><a href="/ai-use-statement/">AI use statement</a><a href="/privacy/" target="_blank" rel="noopener noreferrer">Privacy</a><a href="/cookies/" target="_blank" rel="noopener noreferrer">Cookies</a><a href="/analytics-preferences/">Analytics preferences</a></div>
  </div>
  <div class="wrap footer-bottom">
    <span>© 2026 Nineteen Point Two Limited trading as WAIA.</span>
    <span>Market: <a href="https://waia.co.uk/" aria-current="page">UK (current)</a> · <a href="https://waiausa.com/">USA</a></span>
  </div>
</footer>`;

const faviconLinks = `
<link rel="icon" href="/assets/favicon/waia-favicon.svg" type="image/svg+xml" />
<link rel="icon" href="/assets/favicon/waia-favicon.ico" sizes="any" />
<link rel="icon" href="/assets/favicon/waia-favicon-32.png" type="image/png" sizes="32x32" />
<link rel="apple-touch-icon" href="/assets/favicon/waia-apple-touch-icon.png" />`;

const cloudflareBeacon = `
<!-- Cloudflare Web Analytics -->
<script src="/assets/js/analytics.js" defer></script>
<!-- End Cloudflare Web Analytics -->`;

const jsonLdScript = (data) =>
  `<script type="application/ld+json">${JSON.stringify(data).replaceAll("<", "\\u003c")}</script>`;

const socialImage = (url) => {
  const slug = new URL(url).pathname.split("/")[2] || "insights";
  return `${siteUrl}/assets/social/${slug}.png`;
};

const documentShell = ({
  title,
  description,
  canonical,
  body,
  type = "website",
  publishedDate = "",
  author = "",
  ogTitle = title,
  ogDescription = description,
  structuredData,
}) => `<!doctype html>
<html lang="en-GB">
  <head>
    <link rel="stylesheet" href="/assets/css/editorial-pages.css?v=20261122-3" />
    <link rel="stylesheet" href="/assets/css/insights.css?v=20261122-3" />
    <link rel="preload" href="/assets/fonts/instrument-serif-regular.ttf" as="font" type="font/ttf" crossorigin />
    <link rel="preload" href="/assets/fonts/dm-sans-variable.ttf" as="font" type="font/ttf" crossorigin />
    <link rel="canonical" href="${canonical}" />
    <link rel="alternate" hreflang="en-GB" href="${canonical}" />
    <link rel="alternate" hreflang="en-US" href="${canonical.replace(siteUrl, "https://waiausa.com")}" />
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <meta property="og:title" content="${escapeHtml(ogTitle)}" />
    <meta property="og:description" content="${escapeHtml(ogDescription)}" />
    <meta property="og:url" content="${canonical}" />
    <meta property="og:type" content="${type}" />
    <meta property="og:site_name" content="WAIA" />
    ${publishedDate ? `<meta property="article:published_time" content="${publishedDate}" />` : ""}
    ${
      author
        ? `<meta name="author" content="${escapeHtml(author)}" />
    `
        : ""
    }<meta property="og:image" content="${socialImage(canonical)}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${escapeHtml(ogTitle)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:image" content="${socialImage(canonical)}" />
    <meta name="twitter:image:alt" content="${escapeHtml(ogTitle)}" />
    <meta name="twitter:title" content="${escapeHtml(ogTitle)}" />
    <meta name="twitter:description" content="${escapeHtml(ogDescription)}" />
    ${faviconLinks}
    ${structuredData ? jsonLdScript(structuredData) : ""}
  </head>
  <body class="editorial-page insights-page">
    <div class="site">
      <a class="skip-link" href="#main">Skip to content</a>
      ${header("insights")}
      ${body}
      ${footer}
    </div>
    <script src="/assets/js/nav.js" defer></script>
    <script src="/assets/js/source-attribution.js" defer></script>
    ${cloudflareBeacon}
  </body>
</html>`;

const loadArticles = async () => {
  let files;

  try {
    files = (await readdir(contentDir)).filter((file) => file.endsWith(".md"));
  } catch (error) {
    throw new Error(
      `Unable to read Insights content directory at ${contentDir}: ${error.message}`,
    );
  }

  if (!files.length) {
    throw new Error(
      `No Insights markdown sources found in ${contentDir}. Add at least one .md file with the required frontmatter.`,
    );
  }

  const articles = [];
  const slugs = new Map();

  for (const file of files) {
    const source = await readFile(path.join(contentDir, file), "utf8");
    const { data, body } = parseMarkdown(source, file);
    validateSlug(data.slug, file);

    if (slugs.has(data.slug)) {
      throw new Error(
        `Duplicate Insights slug "${data.slug}" found in ${slugs.get(data.slug)} and ${file}.`,
      );
    }

    slugs.set(data.slug, file);
    articles.push({
      ...data,
      body,
      html: markdownToHtml(body),
      formattedDate: formatDate(data.date),
      readingTime: data.readingTime || readingTime(body),
      url: `${siteUrl}/insights/${data.slug}/`,
      dateModified: data.dateModified || data.date,
    });
  }

  return articles.sort((a, b) => b.date.localeCompare(a.date));
};

const renderIndex = (articles) => {
  const cards = articles
    .map(
      (article, index) => `
        <article class="insight-card${index === 0 ? " insight-card-featured" : ""}">
          <div class="article-meta">
            <time datetime="${article.date}">${article.formattedDate}</time>
            <span>${escapeHtml(article.category)}</span>
            <span>${escapeHtml(article.readingTime)}</span>
          </div>
          <h3>${escapeHtml(article.title)}</h3>
          <p>${escapeHtml(article.excerpt)}</p>
          <a class="insight-read-link" href="/insights/${article.slug}/">Read insight</a>
        </article>`,
    )
    .join("\n");

  return documentShell({
    title: "Workplace AI Costs, Time Savings and Results | WAIA Insights",
    description:
      "Explore how to measure time saved with AI, spot the cost of rework and find out whether greater AI use is improving results.",
    canonical: `${siteUrl}/insights/`,
    structuredData: {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: "WAIA Insights",
      description:
        "Explore how to measure time saved with AI, spot the cost of rework and find out whether greater AI use is improving results.",
      url: `${siteUrl}/insights/`,
      publisher: {
        "@type": "Organization",
        name: "WAIA",
        legalName: "Nineteen Point Two Ltd",
        url: siteUrl,
      },
      hasPart: articles.map((article) => ({
        "@type": "Article",
        headline: article.title,
        image: socialImage(article.url),
        inLanguage: "en-GB",
        articleSection: article.category,
        url: article.url,
        datePublished: article.date,
      })),
    },
    body: `
      <main id="main">
        <section class="insights-hero">
          <div class="container">
            <div class="eyebrow">Insights</div>
            <h1>Clear thinking on workplace AI and the work it changes.</h1>
            <p class="lede">
              AI use is spreading through everyday work. These articles look at what
              changes for people and managers, where checking or rework grows, and
              what evidence helps a business decide whether the work improved.
            </p>
          </div>
        </section>
        <section class="insights-list-section">
          <div class="container">
            <div class="section-head">
              <div class="eyebrow">Latest thinking</div>
              <h2>Where AI helps, adds work or goes unseen.</h2>
              <p>
                Read about AI use in everyday tasks, differences between teams,
                checking and rework, and what managers need to see before they can
                judge its value.
              </p>
            </div>
            <div class="insight-grid">
              ${cards}
            </div>
          </div>
        </section>
        <section class="insights-cta-section">
          <div class="container insights-cta-panel">
            <div>
              <div class="eyebrow">See WAIA at work</div>
              <h2>See how WAIA helps managers review the work.</h2>
              <p>
                WAIA brings guidance, examples from real work and evidence strength
                together so managers can decide what needs attention.
              </p>
            </div>
            <div class="hero-actions">
              <a class="btn primary" href="/how-it-works/">See how it works</a>
              <a class="btn secondary" href="${walkthroughUrl}" target="_blank" rel="noopener noreferrer">See WAIA</a>
            </div>
          </div>
        </section>
      </main>`,
  });
};

const renderArticle = (article) =>
  documentShell({
    title: browserTitle(article),
    description: article.metaDescription || article.excerpt,
    ogTitle: article.ogTitle || article.title,
    ogDescription:
      article.ogDescription || article.metaDescription || article.excerpt,
    canonical: article.url,
    type: "article",
    publishedDate: `${article.date}T00:00:00Z`,
    author: article.author,
    structuredData: {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: article.title,
      image: socialImage(article.url),
      inLanguage: "en-GB",
      description: article.metaDescription || article.excerpt,
      articleSection: article.category,
      datePublished: article.date,
      dateModified: article.dateModified,
      ...(article.author
        ? { author: { "@type": "Person", name: article.author } }
        : {}),
      mainEntityOfPage: article.url,
      publisher: {
        "@type": "Organization",
        name: "WAIA",
        legalName: "Nineteen Point Two Ltd",
        url: siteUrl,
      },
    },
    body: `
      <main id="main">
        <article class="insight-article">
          <header class="article-header">
            <div class="article-shell">
              <a class="back-link" href="/insights/">Back to Insights</a>
              <div class="article-meta">
                <span>${escapeHtml(article.category)}</span>
                <time datetime="${article.date}">${article.formattedDate}</time>
                <span>${escapeHtml(article.readingTime)}</span>${
                  article.author
                    ? `
                <span>By ${escapeHtml(article.author)}</span>`
                    : ""
                }
              </div>
              <h1>${escapeHtml(article.title)}</h1>
              <p class="lede">${article.ledeEmphasis === "true" ? `<em>${escapeHtml(article.excerpt)}</em>` : escapeHtml(article.excerpt)}</p>
            </div>
          </header>
          <div class="article-body">
            <div class="article-shell">
              ${article.html}
              ${
                article.visibilityCheckCta === "true"
                  ? `
                <aside class="insight-tool-cta" aria-labelledby="visibility-check-cta-title">
                  <div class="eyebrow">Free working tool</div>
                  <h2 id="visibility-check-cta-title">Check what managers can actually see.</h2>
                  <p>The free Workplace AI Visibility Check gives you ten practical questions about current use, affected work, review, evidence, capacity and management action. Take a private result back into the business.</p>
                  <a class="btn primary" href="/workplace-ai-visibility-check/">Start the Workplace AI Visibility Check →</a>
                </aside>`
                  : ""
              }
            </div>
          </div>
        </article>${
          article.visibilityCheckCtaOutsideArticle === "true"
            ? `
        <section class="article-body insight-tool-section" aria-labelledby="visibility-check-cta-title">
          <div class="article-shell">
            <aside class="insight-tool-cta">
              <div class="eyebrow">Free working tool</div>
              <h2 id="visibility-check-cta-title">Check what managers can actually see.</h2>
              <p>The free Workplace AI Visibility Check gives you ten practical questions about current use, affected work, review, evidence, capacity and management action. Take a private result back into the business.</p>
              <a class="btn primary" href="/workplace-ai-visibility-check/">Start the Workplace AI Visibility Check →</a>
            </aside>
          </div>
        </section>`
            : ""
        }
        <section class="article-cta-section">
          <div class="container article-cta-panel">
            <div>
              <div class="eyebrow">What WAIA helps you see</div>
              <h2>See what AI is doing to the work.</h2>
              <p>
                WAIA helps managers review where AI is changing work, what needs
                checking and what the evidence supports, without monitoring prompts
                or scoring people.
              </p>
            </div>
            <div class="hero-actions">
              <a class="btn primary" href="${walkthroughUrl}" target="_blank" rel="noopener noreferrer">See WAIA</a>
              <a class="btn secondary" href="/how-it-works/">How WAIA works</a>
            </div>
          </div>
        </section>
      </main>`,
  });

const articles = await loadArticles();

await rm(outputDir, { recursive: true, force: true });
await mkdir(outputDir, { recursive: true });
await writeFile(
  path.join(outputDir, "index.html"),
  tidyHtml(renderIndex(articles)),
);

for (const article of articles) {
  const articleDir = path.join(outputDir, article.slug);
  await mkdir(articleDir, { recursive: true });
  await writeFile(
    path.join(articleDir, "index.html"),
    tidyHtml(renderArticle(article)),
  );
}

console.log(
  `Built ${articles.length} WAIA insight article${articles.length === 1 ? "" : "s"}.`,
);
