import { printAsync } from 'expo-print';

/** Margen de la hoja en puntos: iOS no aplica el de `@page`. */
const IOS_MARGINS = { top: 31, right: 34, bottom: 31, left: 34 };
/** iOS rechaza la promesa cuando la persona cierra el diálogo sin imprimir. */
const CANCELLED_CODE = 'ERR_PRINT_INCOMPLETE';

const isCancelled = (error: unknown): boolean => (error as { code?: unknown })?.code === CANCELLED_CODE;

/** Abre el diálogo de impresión del teléfono, que también guarda en PDF. */
export const printHtml = async (html: string): Promise<void> => {
  try {
    await printAsync({ html, margins: IOS_MARGINS });
  } catch (error) {
    if (!isCancelled(error)) throw error;
  }
};
