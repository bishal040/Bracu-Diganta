import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { getBlogBySlugSync, resolveBlogImageUrl } from '../services/blogService';

const SITE_URL = 'https://www.bracudiganta.com';
const DEFAULT_IMAGE = `${SITE_URL}/Diganta%20Logo.png`;

interface RouteMeta {
  title: string;
  description: string;
  noindex?: boolean;
  ogType?: 'website' | 'article';
  image?: string;
}

const STATIC_ROUTE_META: Record<string, RouteMeta> = {
  '/': {
    title: 'BRACU Diganta | BRAC University Aerospace & CanSat Research Team',
    description:
      "BRACU Diganta is BRAC University's student-led aerospace and satellite engineering team designing autonomous CanSat payloads, telemetry systems, and model satellites.",
  },
  '/missions': {
    title: 'Missions & Satellite Payloads | BRACU Diganta',
    description:
      'Explore BRACU Diganta aerospace missions, CanSat competition payloads, telemetry milestones, and flight heritage from BRAC University.',
  },
  '/project/cansat-2024': {
    title: 'CanSat Payload Architecture & Flight Heritage | BRACU Diganta',
    description:
      'Technical overview of BRACU Diganta CanSat avionics, descent recovery mechanics, ground station telemetry, and sensor fusion systems.',
  },
  '/news/cansat-2026': {
    title: 'AAS CanSat Competition 2026 Mission Brief | BRACU Diganta',
    description:
      'BRACU Diganta mission updates, engineering milestones, and payload design for the 2026 AAS CanSat Competition.',
  },
  '/news/teknofest-2026': {
    title: 'TEKNOFEST 2026 Model Satellite Competition | BRACU Diganta',
    description:
      'Inside BRACU Diganta active guidance, dual-stage payload separation, and real-time video telemetry for TEKNOFEST 2026.',
  },
  '/team': {
    title: 'Crew Directory & Engineering Divisions | BRACU Diganta',
    description:
      'Meet the BRAC University students, researchers, advisors, and technical leads powering BRACU Diganta aerospace engineering subsystems.',
  },
  '/blog': {
    title: 'Engineering Blog & Mission Logs | BRACU Diganta',
    description:
      'Technical articles and engineering deep-dives on avionics, active guidance, composite airframes, RF telemetry, and CanSat development by BRACU Diganta.',
  },
  '/timeline': {
    title: 'Mission Timeline & Achievements | BRACU Diganta',
    description:
      'Chronological milestones, international competition rankings, and research breakthroughs of BRACU Diganta.',
  },
  '/careers': {
    title: 'Join BRACU Diganta | Aerospace & Engineering Recruitment',
    description:
      'Apply to join BRACU Diganta across Embedded Systems, Mechanical, Communications, Computational Intelligence, Operations, Outreach, and Media divisions.',
  },
  '/coming-soon': {
    title: 'Coming Soon | BRACU Diganta',
    description: 'Upcoming mission documentation from BRACU Diganta.',
    noindex: true,
  },
};

function setMetaTag(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function setCanonical(url: string) {
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', url);
}

export function SeoHead() {
  const { pathname } = useLocation();

  useEffect(() => {
    const cleanPath = pathname === '/' ? '/' : pathname.replace(/\/+$/, '');
    const canonicalUrl = `${SITE_URL}${cleanPath === '/' ? '/' : cleanPath}`;

    let meta: RouteMeta | undefined = STATIC_ROUTE_META[cleanPath];

    if (
      cleanPath.startsWith('/portal') ||
      cleanPath.startsWith('/admin') ||
      cleanPath.startsWith('/free-time')
    ) {
      meta = {
        title: 'Member Portal | BRACU Diganta',
        description: 'Authorized member portal for BRACU Diganta.',
        noindex: true,
      };
    } else if (cleanPath.startsWith('/blog/')) {
      const slug = cleanPath.slice('/blog/'.length);
      const post = getBlogBySlugSync(slug);
      if (post) {
        const resolvedCover = resolveBlogImageUrl(post.coverImage);
        const absImage = resolvedCover.startsWith('http')
          ? resolvedCover
          : `${SITE_URL}${resolvedCover.startsWith('/') ? '' : '/'}${resolvedCover}`;
        meta = {
          title: `${post.title} | BRACU Diganta Blog`,
          description: post.excerpt || post.subtitle || STATIC_ROUTE_META['/blog'].description,
          ogType: 'article',
          image: absImage,
        };
      }
    }

    if (!meta) {
      meta = {
        title: 'Page Not Found | BRACU Diganta',
        description: STATIC_ROUTE_META['/'].description,
        noindex: true,
      };
    }

    document.title = meta.title;
    setCanonical(canonicalUrl);
    setMetaTag('name', 'description', meta.description);
    setMetaTag(
      'name',
      'robots',
      meta.noindex
        ? 'noindex, nofollow'
        : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
    );

    setMetaTag('property', 'og:type', meta.ogType || 'website');
    setMetaTag('property', 'og:url', canonicalUrl);
    setMetaTag('property', 'og:title', meta.title);
    setMetaTag('property', 'og:description', meta.description);
    setMetaTag('property', 'og:image', meta.image || DEFAULT_IMAGE);

    setMetaTag('name', 'twitter:title', meta.title);
    setMetaTag('name', 'twitter:description', meta.description);
    setMetaTag('name', 'twitter:image', meta.image || DEFAULT_IMAGE);
  }, [pathname]);

  return null;
}
