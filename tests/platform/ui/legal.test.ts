import { describe, expect, it } from 'vitest';
import { legalDocFromUrl } from '../../../src/platform/ui/Legal';

describe('documentos do site', () => {
  it('o endereço escolhe termos, privacidade ou como funciona', () => {
    expect(legalDocFromUrl('?termos')).toBe('termos');
    expect(legalDocFromUrl('?privacidade')).toBe('privacidade');
    expect(legalDocFromUrl('?jogo=sertao&como-funciona')).toBe('como-funciona');
    expect(legalDocFromUrl('?jogo=sertao')).toBeNull();
    expect(legalDocFromUrl('')).toBeNull();
  });
});
