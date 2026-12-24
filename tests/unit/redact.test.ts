import { describe, expect, it } from 'vitest';
import { redactText, hasRedactionMarkers } from '../../src/core/redact';

function redacted(input: string): string {
  return redactText(input).text;
}

describe('redactText', () => {
  it('redacts common API key formats', () => {
    expect(redacted('key sk-proj1234567890abc here')).toContain('[[REDACTED:apikey]]');
    expect(redacted('ghp_Abcdefghijklmnopqrst')).toContain('[[REDACTED:apikey]]');
    expect(redacted('github_pat_11AAAAAAA_bbbbbbcccddd')).toContain('[[REDACTED:apikey]]');
    expect(redacted('xoxb-12345678901-abcd')).toContain('[[REDACTED:apikey]]');
    expect(redacted('AIzaSyabcdefghijklmnopqrstuvw')).toContain('[[REDACTED:apikey]]');
    expect(redacted('AKIAIOSFODNN7EXAMPLE')).toContain('[[REDACTED:apikey]]');
  });

  it('does not redact words that merely look close to keys', () => {
    expect(redacted('sk- is a prefix')).not.toContain('[[REDACTED');
    expect(redacted('use skill-42 please')).not.toContain('[[REDACTED');
    expect(redacted('task ghp short')).not.toContain('[[REDACTED');
  });

  it('redacts JWTs', () => {
    const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.SflKxwRJSMeKKF2QT4f';
    const out = redacted(`token: ${jwt}`);
    expect(out).toContain('[[REDACTED:jwt]]');
    expect(out).not.toContain('eyJhbGci');
  });

  it('redacts bearer tokens but keeps the word Bearer', () => {
    const out = redacted('Authorization: Bearer abcdef1234567890');
    expect(out).toContain('Bearer [[REDACTED:bearer]]');
    expect(out).not.toContain('abcdef1234567890');
  });

  it('redacts key=value credentials (english and chinese labels)', () => {
    expect(redacted('password: hunter22')).toBe('password: [[REDACTED:credential]]');
    expect(redacted('API_TOKEN = "s3cr3tvalue"')).toBe('API_TOKEN = [[REDACTED:credential]]');
    expect(redacted('密码：我的超级密码')).toContain('[[REDACTED:credential]]');
    expect(redacted('密钥=abcdef123456')).toContain('[[REDACTED:credential]]');
  });

  it('keeps harmless assignments', () => {
    expect(redacted('version = 1.2.3')).not.toContain('[[REDACTED');
    expect(redacted('MAX_RETRIES = 3')).not.toContain('[[REDACTED');
    expect(redacted('the password policy was updated')).not.toContain('[[REDACTED');
  });

  it('redacts emails and phone numbers, not dates or versions', () => {
    expect(redacted('mail me at alice@example.com')).toBe('mail me at [[REDACTED:email]]');
    expect(redacted('call 13812345678')).toBe('call [[REDACTED:phone]]');
    expect(redacted('call +86 138 1234 5678')).toContain('[[REDACTED:phone]]');
    expect(redacted('on 2026-12-24 we shipped v1.2.3')).not.toContain('[[REDACTED');
    expect(redacted('ip 192.168.1.1')).not.toContain('[[REDACTED:phone]]');
  });

  it('redacts Luhn-valid cards only', () => {
    expect(redacted('card 4111 1111 1111 1111')).toBe('card [[REDACTED:card]]');
    // 4111...1112 fails Luhn -> untouched
    expect(redacted('card 4111 1111 1111 1112')).toBe('card 4111 1111 1111 1112');
    expect(redacted('on 2026 12 24')).not.toContain('[[REDACTED');
  });

  it('reports hits per kind and respects disabled kinds', () => {
    const r = redactText('mail a@b.com and mail c@d.com, key sk-proj1234567890abc');
    expect(r.hits).toContainEqual({ kind: 'email', count: 2 });
    expect(r.hits).toContainEqual({ kind: 'apikey', count: 1 });

    const r2 = redactText('mail a@b.com', { disabled: ['email'] });
    expect(r2.hits).toEqual([]);
    expect(r2.text).toBe('mail a@b.com');
  });

  it('marker detection helper', () => {
    expect(hasRedactionMarkers('x [[REDACTED:email]] y')).toBe(true);
    expect(hasRedactionMarkers('clean text')).toBe(false);
  });
});
