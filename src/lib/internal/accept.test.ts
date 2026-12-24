import { describe, expect, it } from 'vitest';
import { acceptsFile, describeAccept, describeRefusal } from './accept.js';

describe('describeAccept', () => {
  it.each([
    ['.csv', 'CSV'],
    ['.csv,.json', 'CSV or JSON'],
    ['.csv,.json,application/json', 'CSV or JSON'],
    ['.csv, .json , text/csv', 'CSV or JSON'],
    ['.pdf,.png,.jpg', 'PDF, PNG, or JPG'],
    ['.CSV,.csv', 'CSV'],
    ['image/png', 'PNG'],
    ['image/svg+xml', 'SVG'],
    ['text/plain', 'TXT'],
    ['application/x-ndjson', 'NDJSON'],
    ['image/*', 'images'],
    ['image/*,video/*', 'images or videos'],
    ['audio/*', 'audio'],
    ['text/*', 'text files'],
    [
      '.csv,.json,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'CSV, JSON, or XLSX',
    ],
    ['application/vnd.ms-excel', 'XLS'],
    ['application/msword', 'DOC'],
    ['application/vnd.oasis.opendocument.text', 'ODT'],
    ['application/vnd.unknown-thing', 'application/vnd.unknown-thing'],
    ['.yml,.jpeg,.htm,.tif', 'YAML, JPG, HTML, or TIFF'],
    ['.yaml,.yml,application/x-yaml', 'YAML'],
    ['audio/mpeg', 'MP3'],
    ['video/mpeg', 'MPEG'],
    ['application/ld+json', 'JSON-LD'],
    ['.csv,.json,.ndjson,.jsonl,.yaml,.yml,.xlsx', 'CSV, JSON, NDJSON, JSONL, YAML, or XLSX'],
    ['.json,.yaml,.yml,application/json,application/yaml', 'JSON or YAML'],
    ['.png,.jpg,.jpeg,.webp', 'PNG, JPG, or WEBP'],
    ['', ''],
    [' , ', ''],
  ])('describes %j as %j', (accept, expected) => {
    expect(describeAccept(accept)).toBe(expected);
  });
});

describe('acceptsFile', () => {
  const file = (name: string, type = '') => new File([''], name, { type });

  it.each([
    ['', file('anything.bin'), true],
    ['.json', file('flow.json'), true],
    ['.json', file('FLOW.JSON'), true],
    ['.json', file('flow.json.png', 'image/png'), false],
    ['.csv, .json', file('rows.csv'), true],
    ['image/*', file('logo.png', 'image/png'), true],
    ['image/*', file('clip.mp4', 'video/mp4'), false],
    ['application/json', file('flow', 'application/json'), true],
    ['application/json', file('flow.json'), false],
    ['.yaml,application/json', file('flow.json', 'application/json'), true],
  ])('reads %j against %o as %s', (accept, f, expected) => {
    expect(acceptsFile(accept, f)).toBe(expected);
  });
});

describe('describeRefusal', () => {
  it.each([
    [[], '.json', ''],
    [['logo.png'], '.json', 'logo.png was not added. This field accepts JSON.'],
    [
      ['a.gif', 'b.svg'],
      '.png,.jpg',
      'a.gif and b.svg were not added. This field accepts PNG or JPG.',
    ],
    [['a', 'b', 'c'], 'image/*', 'a, b, and c were not added. This field accepts images.'],
    [['a', 'b', 'c', 'd'], 'text/*', '4 files were not added. This field accepts text files.'],
  ])('describes %j refused by %j', (names, accept, expected) => {
    expect(describeRefusal(names, accept)).toBe(expected);
  });
});
