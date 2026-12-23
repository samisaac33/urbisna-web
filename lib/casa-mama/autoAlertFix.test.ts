import { describe, expect, it } from 'vitest';
import { alertasError, instructionParaCorregirAlertas } from '@/lib/casa-mama/autoAlertFix';

describe('autoAlertFix', () => {
  it('filtra errores', () => {
    expect(
      alertasError([
        { nivel: 'error', codigo: 'x' },
        { nivel: 'aviso', codigo: 'y' },
      ]),
    ).toHaveLength(1);
  });

  it('arma instrucción de corrección', () => {
    const t = instructionParaCorregirAlertas([{ nivel: 'error', mensaje: 'pasillo' }]);
    expect(t).toContain('alertas de verificación');
    expect(t).toContain('pasillo');
  });
});