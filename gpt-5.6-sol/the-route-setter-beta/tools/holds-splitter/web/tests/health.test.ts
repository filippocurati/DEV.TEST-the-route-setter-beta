import { REVISION } from 'three';
import { describe, expect, it } from 'vitest';
import { describeHealth } from '../src/health';

describe('describeHealth', () => {
  it('descrive il servizio attivo', () => {
    expect(describeHealth({ status: 'ok', version: '0.0.1' })).toBe('Servizio attivo, versione 0.0.1.');
  });

  it('segnala il servizio non raggiungibile', () => {
    expect(describeHealth(null)).toContain('5090');
  });
});

describe('three.js', () => {
  it('usa la versione fissata 0.161.0', () => {
    expect(REVISION).toBe('161');
  });
});
