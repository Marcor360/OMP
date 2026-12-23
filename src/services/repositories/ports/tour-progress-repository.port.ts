export interface TourProgressRepository {
  /** Lee el avance guardado en la cuenta; `null` si todavía no existe. */
  read(uid: string): Promise<unknown>;
  /**
   * Lee, combina y guarda dentro de una transacción, para no perder el avance
   * que otro dispositivo guarde al mismo tiempo.
   */
  merge<T extends object>(uid: string, combine: (stored: unknown) => T): Promise<T>;
}
