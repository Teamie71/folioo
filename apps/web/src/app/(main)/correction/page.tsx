import { CorrectionMain } from '@/features/correction/CorrectionMain';
import { CorrectionPreview } from '@/features/correction/CorrectionPreview';

export default function CorrectionPage() {
  const desktop = <CorrectionMain isMobile={false} />;

  if (process.env.NODE_ENV !== 'development') {
    return desktop;
  }

  return (
    <CorrectionPreview desktop={desktop} mobile={<CorrectionMain isMobile />} />
  );
}
