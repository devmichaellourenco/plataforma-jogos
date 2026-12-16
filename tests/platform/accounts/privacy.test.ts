import { describe, expect, it } from 'vitest';
import { PrivacyError, PrivacyService, type PersonalData } from '../../../src/platform/accounts/privacy';

function setup(opts: { busy?: boolean } = {}) {
  const erased: string[] = [];
  const service = new PrivacyService({
    store: { eraseAccount: (id) => { erased.push(id); } },
    now: () => 0,
    collect: (id) => ({ conta: { id } }) as unknown as PersonalData,
    busy: () => opts.busy ?? false,
  });
  return { service, erased };
}

describe('excluir a conta', () => {
  it('só com EXCLUIR digitado', () => {
    const { service, erased } = setup();
    expect(() => service.erase('a', 'sim')).toThrow(PrivacyError);
    expect(erased).toEqual([]);
    service.erase('a', ' excluir ');
    expect(erased).toEqual(['a']);
  });

  it('não exclui numa fila ou mesa', () => {
    const busy = setup({ busy: true });
    expect(() => busy.service.erase('a', 'EXCLUIR')).toThrow(/fila/);
    expect(busy.erased).toEqual([]);
  });
});
