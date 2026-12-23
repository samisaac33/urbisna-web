/** Reintento automático tras verify con alertas nivel error. */

export type StudioAlerta = {
  disciplina?: string;
  nivel?: string;
  codigo?: string;
  mensaje?: string;
  elemento_id?: string;
};

export function alertasError(alertas: StudioAlerta[]): StudioAlerta[] {
  return alertas.filter((a) => a.nivel === 'error');
}

export function instructionParaCorregirAlertas(alertas: StudioAlerta[]): string {
  const errs = alertasError(alertas);
  return `Corrige estas alertas de verificación sin cambiar el programa general ni mover la huella. Devuelve planta completa si hace falta redistribuir: ${JSON.stringify(errs)}`;
}