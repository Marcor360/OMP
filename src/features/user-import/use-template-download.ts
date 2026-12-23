import { useState } from 'react';

import { XLSX_MIME_TYPE } from '@/src/features/user-import/file-picker';
import { useI18n } from '@/src/i18n/index';
import { getUserImportTemplate } from '@/src/services/users/user-import-service';
import { formatFirestoreError } from '@/src/utils/errors/errors';
import { downloadOnWeb } from '@/src/utils/web-download';

const todayKey = (): string => {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, '0')).join('-');
};

export const useTemplateDownload = () => {
  const { t } = useI18n();
  const [isDownloading, setIsDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const download = async (): Promise<void> => {
    if (isDownloading) return;
    setIsDownloading(true);
    setError(null);
    try {
      const [template, { buildUserTemplate }] = await Promise.all([
        getUserImportTemplate(), import('@/src/features/user-import/build-template'),
      ]);
      const content = new Blob([buildUserTemplate(template, t)], { type: XLSX_MIME_TYPE });
      downloadOnWeb(`${t('users.import.fileName', { date: todayKey() })}.xlsx`, content);
    } catch (downloadError) {
      setError(formatFirestoreError(downloadError));
    } finally {
      setIsDownloading(false);
    }
  };

  return { download, isDownloading, error, clearError: () => setError(null) };
};
