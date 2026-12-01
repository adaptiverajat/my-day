import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const DEFAULT_TITLE = "Rajat's Calendar";
const DEFAULT_ICON = '/favicon.png';

const ROUTE_META = [
  { prefix: '/report', title: `Lectures · ${DEFAULT_TITLE}`, icon: '🎧' },
  { prefix: '/jivandisha', title: `JivanDisha · ${DEFAULT_TITLE}`, icon: '📖' },
  { prefix: '/finances', title: `Finances · ${DEFAULT_TITLE}`, icon: '💰' },
  { prefix: '/work', title: `Work · ${DEFAULT_TITLE}`, icon: '📋' },
  { prefix: '/pyt', title: `PYT · ${DEFAULT_TITLE}`, icon: '▶️' },
  { prefix: '/vedabase', title: `Vedabase Tracker · ${DEFAULT_TITLE}`, icon: '📚' },
  { prefix: '/tag-report', title: `Tag Hours · ${DEFAULT_TITLE}`, icon: '📊' },
];

function emojiToFaviconHref(emoji) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="90">${emoji}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function updateFavicon(href, type) {
  let link = document.querySelector("link[rel~='icon']");
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
  }
  link.type = type;
  link.href = href;
}

/**
 * Keeps the browser tab title and favicon in sync with the active route.
 */
export function usePageMeta() {
  const { pathname } = useLocation();

  useEffect(() => {
    const normalizedPath = pathname.toLowerCase();
    const match = ROUTE_META.find((route) => normalizedPath.startsWith(route.prefix));

    document.title = match ? match.title : DEFAULT_TITLE;
    if (match?.icon) {
      updateFavicon(emojiToFaviconHref(match.icon), 'image/svg+xml');
    } else {
      updateFavicon(DEFAULT_ICON, 'image/png');
    }
  }, [pathname]);
}
