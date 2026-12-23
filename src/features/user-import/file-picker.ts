import { MAX_TEMPLATE_BYTES } from '@/src/features/user-import/template-format';
import { translateActive } from '@/src/i18n/translate';
import { AppError } from '@/src/utils/errors/errors';

export const XLSX_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Selector de archivos del navegador. Solo web. */
export const pickExcelFile = (onPick: (file: File) => void): void => {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = `.xlsx,${XLSX_MIME_TYPE}`;
  input.onchange = () => {
    if (input.files?.[0]) onPick(input.files[0]);
  };
  input.click();
};

export const readExcelFile = async (file: File): Promise<Uint8Array> => {
  if (file.size > MAX_TEMPLATE_BYTES) throw new AppError(translateActive('users.import.error.tooLarge'));
  return new Uint8Array(await file.arrayBuffer());
};
