import { useNavigate } from 'react-router-dom';
import { StatusScreen } from '../../components/StatusScreen';
import { usePageMeta } from '../../utils/seo';

export type ServerStatusMode = 'error' | 'maintenance';

export interface ServerStatusPageProps {
  mode?: ServerStatusMode;
  statusCode?: number;
  embedded?: boolean;
  retrying?: boolean;
  onRetry?: () => void;
  onNavigate?: (path: string) => void;
}

export function ServerStatusPage({
  mode = 'error',
  statusCode,
  embedded = false,
  retrying = false,
  onRetry,
  onNavigate,
}: ServerStatusPageProps) {
  const navigate = useNavigate();
  const isMaintenance = mode === 'maintenance';

  usePageMeta({
    title: isMaintenance
      ? 'Under Maintenance — KOVA'
      : 'Server Unavailable — KOVA',
    description: isMaintenance
      ? 'KOVA Marketplace is currently undergoing scheduled maintenance. Please check back shortly.'
      : 'KOVA Marketplace is temporarily unavailable due to a server error. Please try again shortly.',
    robots: 'noindex, nofollow',
  });

  const handleNavigate = (path: string) => {
    if (onNavigate) {
      onNavigate(path);
    } else {
      navigate(path);
    }
  };

  const handleRetry = () => {
    if (onRetry) {
      onRetry();
    } else {
      window.location.reload();
    }
  };

  return (
    <StatusScreen
      variant={isMaintenance ? 'maintenance' : 'server-error'}
      badgeText={
        isMaintenance
          ? '503'
          : statusCode && statusCode >= 500
            ? String(statusCode)
            : '500'
      }
      role="alert"
      embedded={embedded}
      headline={
        isMaintenance
          ? "We're currently performing maintenance..."
          : 'Sorry! Our server is temporarily unavailable...'
      }
      reasons={
        isMaintenance
          ? [
              {
                title: 'Scheduled maintenance is in progress.',
                detail:
                  "We're upgrading KOVA to keep the platform fast, secure, and reliable.",
              },
              {
                title: 'Your account and orders are safe.',
                detail:
                  'Service will be back online shortly. Please try again in a few minutes.',
              },
            ]
          : [
              {
                title: 'The server encountered a temporary error.',
                detail:
                  'Our team has been notified and is working to restore service right away.',
              },
              {
                title: 'The server may be restarting or under maintenance.',
                detail: 'Please wait a moment and try again below.',
              },
            ]
      }
      actions={[
        {
          label: retrying ? 'Checking server...' : 'Try again',
          onClick: handleRetry,
          variant: 'primary',
          disabled: retrying,
        },
        {
          label: 'Back to homepage',
          onClick: () => handleNavigate('/'),
          variant: 'secondary',
        },
      ]}
      onNavigate={handleNavigate}
    />
  );
}
