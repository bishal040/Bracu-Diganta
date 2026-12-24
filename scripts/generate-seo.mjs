import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const BLOGS_DIR = path.join(ROOT_DIR, 'src/content/blogs');

const SITE_URL = 'https://www.bracudiganta.com';
const DEFAULT_IMAGE = `${SITE_URL}/Diganta%20Logo.png`;
const TODAY = new Date().toISOString().split('T')[0];

const PUBLIC_ROUTES = [
  {
    path: '/',
    priority: '1.0',
    changefreq: 'weekly',
    title: 'BRACU Diganta | BRAC University Aerospace & CanSat Research Team',
    description:
      "BRACU Diganta is BRAC University's student-led aerospace and satellite engineering team designing autonomous CanSat payloads, telemetry systems, and model satellites for AAS CanSat and TEKNOFEST.",
  },
  {
    path: '/missions',
    priority: '0.9',
    changefreq: 'monthly',
    title: 'Missions & Satellite Payloads | BRACU Diganta',
    description:
      'Explore BRACU Diganta aerospace missions, CanSat competition payloads, telemetry milestones, and flight heritage from BRAC University.',
  },
  {
    path: '/project/cansat-2024',
    priority: '0.9',
    changefreq: 'monthly',
    title: 'CanSat Payload Architecture & Flight Heritage | BRACU Diganta',
    description:
      'Technical overview of BRACU Diganta CanSat avionics, descent recovery mechanics, ground station telemetry, and sensor fusion systems.',
  },
  {
    path: '/blog',
    priority: '0.9',
    changefreq: 'weekly',
    title: 'Engineering Blog & Mission Logs | BRACU Diganta',
    description:
      'Technical articles and engineering deep-dives on avionics, active guidance, composite airframes, RF telemetry, and CanSat development by BRACU Diganta.',
  },
  {
    path: '/careers',
    priority: '0.8',
    changefreq: 'weekly',
    title: 'Join BRACU Diganta | Aerospace & Engineering Recruitment',
    description:
      'Apply to join BRACU Diganta across Embedded Systems, Mechanical, Communications, Computational Intelligence, Operations, Outreach, and Media divisions.',
  },
  {
    path: '/team',
    priority: '0.8',
    changefreq: 'monthly',
    title: 'Crew Directory & Engineering Divisions | BRACU Diganta',
    description:
      'Meet the BRAC University students, researchers, advisors, and technical leads powering BRACU Diganta aerospace engineering subsystems.',
  },
  {
    path: '/news/cansat-2026',
    priority: '0.8',
    changefreq: 'monthly',
    title: 'AAS CanSat Competition 2026 Mission Brief | BRACU Diganta',
    description:
      'BRACU Diganta mission updates, engineering milestones, and payload design for the 2026 AAS CanSat Competition.',
  },
  {
    path: '/news/teknofest-2026',
    priority: '0.8',
    changefreq: 'monthly',
    title: 'TEKNOFEST 2026 Model Satellite Competition | BRACU Diganta',
    description:
      'Inside BRACU Diganta active guidance, dual-stage payload separation, and real-time video telemetry for TEKNOFEST 2026.',
  },
  {
    path: '/timeline',
    priority: '0.7',
    changefreq: 'monthly',
    title: 'Mission Timeline & Achievements | BRACU Diganta',
    description:
      'Chronological milestones, international competition rankings, and research breakthroughs of BRACU Diganta.',
  },
];

// Non-indexed SPA routes pre-generated so GitHub Pages returns HTTP 200 on direct visits/refreshes
const PRIVATE_SPA_ROUTES = [
  {
    path: '/portal',
    title: 'Member Portal | BRACU Diganta',
    description: 'Authorized member portal for BRACU Diganta.',
  },
  {
    path: '/member-register',
    title: 'Existing Member Registration | BRACU Diganta',
    description: 'Existing BRACU Diganta member directory and portal registration form.',
  },
  {
    path: '/free-time',
    title: 'Member Portal | BRACU Diganta',
    description: 'Authorized member portal for BRACU Diganta.',
  },
  {
    path: '/admin/login',
    title: 'Member Portal | BRACU Diganta',
    description: 'Authorized member portal for BRACU Diganta.',
  },
  {
    path: '/admin/dashboard',
    title: 'Member Portal | BRACU Diganta',
    description: 'Authorized member portal for BRACU Diganta.',
  },
  {
    path: '/admin/blogs',
    title: 'Member Portal | BRACU Diganta',
    description: 'Authorized member portal for BRACU Diganta.',
  },
  {
    path: '/coming-soon',
    title: 'Coming Soon | BRACU Diganta',
    description: 'Upcoming mission documentation from BRACU Diganta.',
  },
];

function escapeXml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeHtmlAttr(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function parseFrontmatter(markdown, fallbackSlug) {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const meta = { slug: fallbackSlug, status: 'PUBLISHED' };
  if (!match) return meta;

  for (const line of match[1].split(/\r?\n/)) {
    const kv = line.match(/^([a-zA-Z0-9_]+):\s*(.+)$/);
    if (!kv) continue;
    const [, key, rawVal] = kv;
    const cleaned = rawVal.trim().replace(/^["']|["']$/g, '');
    meta[key] = cleaned;
  }
  return meta;
}

async function loadPublishedBlogs() {
  if (!existsSync(BLOGS_DIR)) return [];
  const entries = await fs.readdir(BLOGS_DIR);
  const mdFiles = entries.filter((f) => f.endsWith('.md')).sort();

  const posts = [];
  for (const filename of mdFiles) {
    const filePath = path.join(BLOGS_DIR, filename);
    const [raw, stat] = await Promise.all([
      fs.readFile(filePath, 'utf-8'),
      fs.stat(filePath),
    ]);
    const fallbackSlug = filename.replace(/\.md$/i, '');
    const fm = parseFrontmatter(raw, fallbackSlug);
    if (String(fm.status || 'PUBLISHED').toUpperCase() === 'DRAFT') continue;

    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(fm.date || '')
      ? fm.date
      : stat.mtime.toISOString().split('T')[0];

    const cover = fm.coverImage
      ? fm.coverImage.startsWith('http')
        ? fm.coverImage
        : `${SITE_URL}${fm.coverImage.startsWith('/') ? '' : '/'}${fm.coverImage}`
      : DEFAULT_IMAGE;

    posts.push({
      slug: fm.slug || fallbackSlug,
      title: fm.title || fallbackSlug,
      description:
        fm.excerpt ||
        fm.subtitle ||
        `Technical engineering article by BRACU Diganta: ${fm.title || fallbackSlug}.`,
      author: fm.author || 'BRACU Diganta',
      lastmod: validDate,
      image: cover,
    });
  }
  return posts;
}

function buildSitemapXml(blogPosts) {
  const urls = [
    ...PUBLIC_ROUTES.map((r) => ({
      loc: `${SITE_URL}${r.path === '/' ? '/' : r.path}`,
      lastmod: TODAY,
      changefreq: r.changefreq,
      priority: r.priority,
    })),
    ...blogPosts.map((post) => ({
      loc: `${SITE_URL}/blog/${encodeURIComponent(post.slug)}`,
      lastmod: post.lastmod,
      changefreq: 'monthly',
      priority: '0.8',
    })),
  ];

  const entriesXml = urls
    .map(
      (u) => `  <url>
    <loc>${escapeXml(u.loc)}</loc>
    <lastmod>${escapeXml(u.lastmod)}</lastmod>
    <changefreq>${escapeXml(u.changefreq)}</changefreq>
    <priority>${escapeXml(u.priority)}</priority>
  </url>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entriesXml}
</urlset>
`;
}

function upsertMeta(html, attr, key, content) {
  const escaped = escapeHtmlAttr(content);
  const re = new RegExp(`<meta\\s+${attr}="${key}"\\s+content="[^"]*"\\s*\\/?>`, 'i');
  const tag = `<meta ${attr}="${key}" content="${escaped}" />`;
  if (re.test(html)) {
    return html.replace(re, tag);
  }
  return html.replace(/<\/head>/i, `    ${tag}\n  </head>`);
}

function upsertCanonical(html, url) {
  const escaped = escapeHtmlAttr(url);
  const re = /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i;
  const tag = `<link rel="canonical" href="${escaped}" />`;
  if (re.test(html)) {
    return html.replace(re, tag);
  }
  return html.replace(/<\/head>/i, `    ${tag}\n  </head>`);
}

function injectRouteHead(templateHtml, opts) {
  const {
    title,
    description,
    canonicalUrl,
    ogType = 'website',
    image = DEFAULT_IMAGE,
    noindex = false,
    extraJsonLd = null,
  } = opts;

  const robotsContent = noindex
    ? 'noindex, nofollow'
    : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';

  let html = templateHtml.replace(
    /<title>[\s\S]*?<\/title>/i,
    `<title>${escapeHtmlAttr(title)}</title>`
  );

  html = upsertMeta(html, 'name', 'description', description);
  html = upsertMeta(html, 'name', 'robots', robotsContent);
  html = upsertCanonical(html, canonicalUrl);
  html = upsertMeta(html, 'property', 'og:type', ogType);
  html = upsertMeta(html, 'property', 'og:url', canonicalUrl);
  html = upsertMeta(html, 'property', 'og:title', title);
  html = upsertMeta(html, 'property', 'og:description', description);
  html = upsertMeta(html, 'property', 'og:image', image);
  html = upsertMeta(html, 'name', 'twitter:card', 'summary_large_image');
  html = upsertMeta(html, 'name', 'twitter:title', title);
  html = upsertMeta(html, 'name', 'twitter:description', description);
  html = upsertMeta(html, 'name', 'twitter:image', image);

  if (extraJsonLd) {
    const scriptBlock = `    <script type="application/ld+json">\n${JSON.stringify(
      extraJsonLd,
      null,
      2
    )}\n    </script>\n  </head>`;
    html = html.replace(/<\/head>/i, scriptBlock);
  }

  return html;
}

async function generateDistRouteFiles(sitemapXml, blogPosts) {
  const distIndexPath = path.join(DIST_DIR, 'index.html');
  if (!existsSync(distIndexPath)) return 0;

  const templateHtml = await fs.readFile(distIndexPath, 'utf-8');

  // Ensure sitemap.xml, robots.txt, and CNAME exist in dist/
  await fs.writeFile(path.join(DIST_DIR, 'sitemap.xml'), sitemapXml, 'utf-8');
  for (const assetName of ['robots.txt', 'CNAME']) {
    const srcAsset = path.join(PUBLIC_DIR, assetName);
    if (existsSync(srcAsset)) {
      await fs.copyFile(srcAsset, path.join(DIST_DIR, assetName));
    }
  }

  let writtenCount = 0;

  // 1. Public indexable routes
  for (const route of PUBLIC_ROUTES) {
    if (route.path === '/') continue;
    const cleanRel = route.path.replace(/^\/+/, '');
    const targetDir = path.join(DIST_DIR, cleanRel);
    await fs.mkdir(targetDir, { recursive: true });

    const html = injectRouteHead(templateHtml, {
      title: route.title,
      description: route.description,
      canonicalUrl: `${SITE_URL}${route.path}`,
      ogType: 'website',
      noindex: false,
    });
    await fs.writeFile(path.join(targetDir, 'index.html'), html, 'utf-8');
    writtenCount++;
  }

  // 2. Published blog detail routes with BlogPosting Schema.org JSON-LD
  for (const post of blogPosts) {
    const routePath = `/blog/${post.slug}`;
    const targetDir = path.join(DIST_DIR, 'blog', post.slug);
    await fs.mkdir(targetDir, { recursive: true });

    const canonicalUrl = `${SITE_URL}${routePath}`;
    const blogJsonLd = {
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: post.title,
      description: post.description,
      datePublished: post.lastmod,
      dateModified: post.lastmod,
      image: post.image,
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': canonicalUrl,
      },
      author: {
        '@type': 'Organization',
        name: post.author,
      },
      publisher: {
        '@type': 'Organization',
        name: 'BRACU Diganta',
        logo: {
          '@type': 'ImageObject',
          url: DEFAULT_IMAGE,
        },
      },
    };

    const html = injectRouteHead(templateHtml, {
      title: `${post.title} | BRACU Diganta Blog`,
      description: post.description,
      canonicalUrl,
      ogType: 'article',
      image: post.image,
      noindex: false,
      extraJsonLd: blogJsonLd,
    });
    await fs.writeFile(path.join(targetDir, 'index.html'), html, 'utf-8');
    writtenCount++;
  }

  // 3. Non-indexed SPA routes so direct URLs return HTTP 200 OK
  for (const route of PRIVATE_SPA_ROUTES) {
    const cleanRel = route.path.replace(/^\/+/, '');
    const targetDir = path.join(DIST_DIR, cleanRel);
    await fs.mkdir(targetDir, { recursive: true });

    const html = injectRouteHead(templateHtml, {
      title: route.title,
      description: route.description,
      canonicalUrl: `${SITE_URL}${route.path}`,
      noindex: true,
    });
    await fs.writeFile(path.join(targetDir, 'index.html'), html, 'utf-8');
    writtenCount++;
  }

  // 4. GitHub Pages 404.html fallback for dynamic SPA routes
  const notFoundHtml = injectRouteHead(templateHtml, {
    title: 'Page Not Found | BRACU Diganta',
    description: PUBLIC_ROUTES[0].description,
    canonicalUrl: `${SITE_URL}/`,
    noindex: true,
  });
  await fs.writeFile(path.join(DIST_DIR, '404.html'), notFoundHtml, 'utf-8');
  writtenCount++;

  return writtenCount;
}

async function main() {
  const blogPosts = await loadPublishedBlogs();
  const sitemapXml = buildSitemapXml(blogPosts);

  await fs.mkdir(PUBLIC_DIR, { recursive: true });
  const publicSitemapPath = path.join(PUBLIC_DIR, 'sitemap.xml');
  await fs.writeFile(publicSitemapPath, sitemapXml, 'utf-8');

  const routeFilesCount = await generateDistRouteFiles(sitemapXml, blogPosts);

  console.log(
    `[SEO] Generated sitemap.xml with ${PUBLIC_ROUTES.length + blogPosts.length} URLs (${blogPosts.length} blog posts)` +
      (routeFilesCount > 0 ? ` and ${routeFilesCount} static route HTML shells in dist/.` : '.')
  );
}

main().catch((err) => {
  console.error('[SEO] Generation failed:', err);
  process.exit(1);
});
