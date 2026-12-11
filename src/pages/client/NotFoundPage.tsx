import { useLocation, useNavigate } from 'react-router-dom';
import { StatusScreen } from '../../components/StatusScreen';
import { usePageMeta } from '../../utils/seo';

export function NotFoundPage({ embedded = false }: { embedded?: boolean }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();

  usePageMeta({
    title: 'Page Not Found — KOVA',
    description:
      'The page you requested could not be found on KOVA Marketplace.',
    robots: 'noindex, nofollow',
  });

  return (
    <StatusScreen
      variant="404"
      embedded={embedded}
      headline="Sorry! The page cannot be accessed..."
      reasons={[
        {
          title: 'The URL is incorrect.',
          detail: `Please check if "${pathname}" is complete or contains extra characters.`,
        },
        {
          title: 'The link may be invalid.',
          detail:
            'The page, product, or promotion may have been removed or ended.',
        },
      ]}
      onNavigate={(path) => navigate(path)}
    />
  );
}
