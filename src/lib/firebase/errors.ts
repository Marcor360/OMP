export const normalizeCode = (code: string): string => code.split('/').pop() ?? code;

export const isFirebaseErrorCode = (error: unknown, expectedCode: string): boolean => {
  const code = (error as { code?: string } | null)?.code;
  return Boolean(code) && normalizeCode(String(code)) === expectedCode;
};
