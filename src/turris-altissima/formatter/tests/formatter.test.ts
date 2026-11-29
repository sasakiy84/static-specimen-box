import { getFieldActions } from '../src/field-actions';
import { describe, expect, test } from 'bun:test';
import { parseVerbatim } from '@retorquere/bibtex-parser/js';
import { addCommonField, changeEntryType, convertBib, makeCitationKey, makeFilename, removeEntryField } from '../src/formatter';
import { detectBibLanguage } from '../src/language';
import { parseBibInput } from '../src/bib-input';
import { whitespaceKeyBib } from './bib-fixtures';
import { addEntryTag, entryTags, tagCandidates } from '../src/tags';

function first(input: string): ReturnType<typeof convertBib>['entries'][number] {
  const entry = convertBib(input).entries[0];
  if (!entry) throw new Error('No entry');
  return entry;
}
describe('launcher tag candidates', () => {
  test('keeps repeated query values intact, ordered, case-sensitive and decoded once', () => {
    const query = new URLSearchParams('tags=+日本語+&tags=Text+Difficulty&tags=日本語&tags=text+difficulty&tags=%252C');
    expect(tagCandidates(query)).toEqual(['日本語', 'Text Difficulty', 'text difficulty', '%2C']);
  });
  test('adds tags without changing keys, dates, notes, language or other edited fields', () => {
    const input = '@preamble{"Keep"} @article{edited,title={My Edit},author={Smith, Jane},date={2024},language={french},_download_at={2020-01-01},_notes={My {memo}},_tags={Existing, text difficulty},special={Keep}}';
    const changed = addEntryTag(input, '日本語');
    const before = parseVerbatim(input), after = parseVerbatim(changed.bib);
    expect(after.errors).toEqual([]);
    expect(after.entries[0]?.key).toBe('edited');
    expect(after.preambles).toEqual(before.preambles);
    expect(after.entries[0]?.fields).toEqual({ ...before.entries[0]!.fields, _tags: 'Existing, text difficulty, 日本語' });
    expect(addEntryTag(changed.bib, '日本語').bib).toBe(changed.bib);
  });
  test('escapes structural symbols and preserves tag text including literal HTML and percent encodings', () => {
    for (const tag of [String.raw`{open} } \path`, 'A&B + %2C  #_~^']) {
      const changed = addEntryTag('@misc{edited,title={Test},_tags={Old}}', tag);
      const library = parseVerbatim(changed.bib);
      expect(library.errors).toEqual([]);
      expect(library.entries).toHaveLength(1);
      expect(entryTags(library.entries[0]!.fields._tags!)).toEqual(['Old', tag]);
    }
  });
  test('rejects comma-containing, empty and non-single-entry additions', () => {
    expect(() => addEntryTag('@misc{x,title={Test}}', 'a,b')).toThrow('カンマ');
    expect(() => addEntryTag('@misc{x,title={Test}}', ' ')).toThrow('空');
    expect(() => addEntryTag('@misc{x,title={A}} @misc{y,title={B}}', 'Tag')).toThrow('1件');
  });
});
test('conversion removes location and its address alias while retaining custom fields and download dates', () => {
  const converted = first('@book{book,author={山田, 太郎},date={2026},location={東京},address={大阪},_download_at={2020-01-01},_notes={Keep},_tags={Tag},_memo={Memo}}');
  expect(converted.fields.location).toBeUndefined();
  expect(converted.fields.address).toBeUndefined();
  expect(converted.fields._download_at).toBe('2020-01-01');
  expect(converted.removed).toEqual(['location', 'address']);
  expect(converted.fields._notes).toBe('Keep');
  expect(converted.fields._tags).toBe('Tag');
  expect(converted.fields._memo).toBe('Memo');
});
test('conversion records the provided local date and preserves it during editing previews', () => {
  const converted = convertBib('@book{a,title={A},_download_at={2020-01-01}} @misc{b,title={B}}', { downloadDate: '2026-11-12' });
  expect(converted.entries.map(entry => entry.fields._download_at)).toEqual(['2026-11-12', '2026-11-12']);
  expect(convertBib(converted.bib, { generateKeys: false }).bib).toBe(converted.bib);
});
describe('simple language detection', () => {
  test('uses title text instead of the nationality of authors', () => {
    expect(detectBibLanguage('@misc{x,title={日本語の研究},author={Smith, Jane}}')).toBe('japanese');
    expect(detectBibLanguage('@misc{x,title={An English Study},author={山田, 太郎}}')).toBe('english');
  });
  test('prefers explicit language metadata including other languages', () => {
    expect(detectBibLanguage('@misc{x,title={研究},language={en-US}}')).toBe('english');
    expect(detectBibLanguage('@misc{x,title={A Study},langid={japanese}}')).toBe('japanese');
    expect(detectBibLanguage('@misc{x,title={Une étude},language={french}}')).toBe('french');
  });
});
test('wraps long creator lists at the configured cutoff without splitting corporate names', () => {
  const names = [...Array.from({ length: 10 }, (_, index) => `Surname${index}, Given${index}`), '{Research and Development Group}'];
  const result = (list: string[]): string => convertBib(`@book{names,author={${list.join(' and ')}},date={2026}}`).bib;
  const compactNames = names.slice(1);
  expect(result(compactNames)).toContain(`  author = {${compactNames.join(' and ')}},`);
  expect(result(names)).toContain(`  author = {\n    ${names.join('\n    and ')}\n  },`);
});
describe('biblatex conversion', () => {
  test('accepts a Japanese full-name citation key with spaces before normalizing names and the key', () => {
    expect(detectBibLanguage(whitespaceKeyBib)).toBe('japanese');
    const converted = convertBib(whitespaceKeyBib, { language: 'japanese' });
    const entry = converted.entries[0]!;
    expect(entry.key).toBe('中山2024');
    expect(entry.fields.author).toBe('中山, 竣平 and 金澤, 輝一 and 上野, 史 and 太田, 学');
    expect(entry.fields.journaltitle).toBe('Webインテリジェンスとインタラクション研究会 予稿集');
    expect(entry.fields.title).toBe('BERTとその後継モデルによる参考文献書誌情報抽出の確信度による誤り検出');
    expect(entry.fields.pages).toBe('48--55');
    expect(entry.fields.date).toBe('2024');
    expect(entry.fields.doi).toBe('10.57413/wii.20.0_48');
    expect(entry.filename).toStartWith('2024_中山-金澤-上野-et-al_');
    expect(parseVerbatim(converted.bib).errors).toEqual([]);
  });
  test('key recovery preserves header-like text inside values, directives and comments', () => {
    const input = String.raw`% @article{Ignore This,
@comment{ @article{Comment Key,} }
@string{marker = "@article{String Key,}"}
@preamble{"@article{Preamble Key,}"}
@article{Actual Key, title={An @article{Nested Key,} and $x^2$}, _notes="An @book{Quoted Key,}", _memo=marker}
@book(Another Key, title="Another @article{Title Key,}")`;
    const library = parseBibInput(input);
    expect(library.errors).toEqual([]);
    expect(library.entries.map(entry => entry.key)).toEqual(['ActualKey', 'AnotherKey']);
    expect(library.entries[0]?.fields.title).toBe('An @article{Nested Key,} and $x^2$');
    expect(library.entries[0]?.fields._notes).toBe('An @book{Quoted Key,}');
    expect(library.entries[0]?.fields._memo).toBe('@article{String Key,}');
    expect(library.entries[1]?.fields.title).toBe('Another @article{Title Key,}');
    expect(library.preambles).toEqual(['"@article{Preamble Key,}"']);
  });
  test('rejects duplicate keys introduced by removing whitespace', () => {
    expect(() => convertBib('@misc{A B,title={A}} @misc{AB,title={B}}')).toThrow('重複');
  });
  test('English journal article converts aliases, date, DOI and page ranges', () => {
    const entry = first('@ARTICLE{Turing1936, AUTHOR={Turing, Alan M.}, TITLE={On Computable Numbers}, JOURNAL={Proceedings of the London Mathematical Society}, YEAR=1936, MONTH=nov, PAGES={230–265}, DOI={https://doi.org/10.1112/plms/s2-42.1.230}}');
    expect(entry.fields).toEqual({ author: 'Turing, Alan M.', title: 'On Computable Numbers', journaltitle: 'Proceedings of the London Mathematical Society', date: '1936-11', pages: '230--265', doi: '10.1112/plms/s2-42.1.230' });
  });
  test('Japanese conference paper preserves multiple names and protected title', () => {
    const entry = first('@conference{jp,author={佐藤, 花子 and 鈴木, 太郎},title={日本語の{AI}研究},booktitle={情報処理学会研究報告},year=2024,pages={1-8}}');
    expect(entry.type).toBe('inproceedings');
    expect(entry.filename).toBe('2024_佐藤-鈴木_日本語のAI研究');
    expect(entry.fields.title).toBe('日本語の{AI}研究');
  });
  test('retains underscore fields while removing abstracts, keywords and attachments', () => {
    const entry = first('@misc{x,title={Test},_memo={日本語 {メモ}},_file={paper.pdf},_notes={Keep this},abstract={Long abstract},keywords={tag},file={/secret/local.pdf},note={private}}');
    expect(entry.fields._memo).toBe('日本語 {メモ}');
    expect(entry.fields._file).toBe('paper.pdf');
    expect(entry.fields.note).toBeUndefined();
    expect(entry.fields._notes).toBe('Keep this');
    expect(entry.removed).toEqual(['abstract', 'keywords', 'file', 'note']);
  });
  test('canonical biblatex fields take precedence over conflicting aliases', () => {
    const converted = convertBib('@article{x,journal={Old},journaltitle={New},year=2023,date={2024-05}}');
    expect(converted.entries[0]?.fields.journaltitle).toBe('New');
    expect(converted.entries[0]?.fields.year).toBeUndefined();
    expect(converted.warnings.join('\n')).toContain('異なる');
  });
  test('does not alter LaTeX, capitalization braces, math or escaped quotes', () => {
    const title = String.raw`An {AI} Study of $x^2$ and {G\"odel}`;
    expect(first(`@article{x,title={${title}}}`).fields.title).toBe(title);
  });
  test('normalizes a BibTeX thesis and its institution for biblatex', () => {
    const thesis = first('@phdthesis{x,title={Thesis},school={Example University},year=2020}');
    expect(thesis.type).toBe('thesis');
    expect(thesis.fields.type).toBe('phdthesis');
    expect(thesis.fields.institution).toBe('Example University');
  });
  test('formatting is idempotent for mixed English and Japanese input', () => {
    const input = '@preamble{"Keep"}\n@article{en,title={The {AI} Study},year=2024,author={Smith, Jane}}\n@book{jp,title={雪},year=1938,author={中谷, 宇吉郎},_read={yes}}';
    const output = convertBib(input).bib;
    expect(parseVerbatim(output).preambles).toEqual(['"Keep"']);
    expect(convertBib(output).bib).toBe(output);
  });
  test('rejects malformed input instead of exporting partial results', () => {
    expect(() => convertBib('@article{good,title={Good}} @book{bad,title={Unclosed')).toThrow();
  });
  test('warns about missing information and unknown entry types', () => {
    const converted = convertBib('@unknown{x,crossref={missing}}');
    expect(converted.warnings.join('\n')).toContain('title');
    expect(converted.warnings.join('\n')).toContain('未知');
  });
});
describe('copyable filenames', () => {
  test('prefix preserves identifier underscores and sanitizes characters unsafe for filenames', () => {
    const fields = { year: '2026', author: '山田, 太郎', title: '研究' };
    expect(makeFilename(fields, 'MA0001_')).toBe('MA0001_2026_山田_研究');
    expect(makeFilename(fields, 'MA 00/01_')).toBe('MA-00-01_2026_山田_研究');
    expect(makeFilename({ ...fields, title: 'A: title / with "quotes"? * <tags> | test. ' })).not.toMatch(/[\s<>:"/\\|?*\p{Cc}]|\.$/u);
    const long = makeFilename({ ...fields, title: '日本語📚'.repeat(100) }, 'MA0001_');
    expect(long).toStartWith('MA0001_2026_山田_');
    expect(new TextEncoder().encode(long).length).toBeLessThanOrEqual(240);
    expect(long).not.toContain('\ufffd');
  });
  test('resolves name particles, corporate authors and LaTeX accents', () => {
    expect(makeFilename({ year: '2024', author: String.raw`von Neumann, John and {Research and Development Group} and M{\"u}ller, Anna`, title: 'The {NASA} Study' })).toBe('2024_von-Neumann-Research-and-Development-Group-Müller_The-NASA-Study');
  });
  test('uses editor as fallback without inventing missing dates', () => {
    expect(makeFilename({ editor: '山田, 太郎', title: '参考資料' })).toBe('nd_山田_参考資料');
    expect(makeFilename({ title: 'Unknown Work' })).toBe('nd_Unknown_Unknown-Work');
  });
  test('warns about filename collisions', () => {
    expect(convertBib('@misc{a,title={Same}} @misc{b,title={Same}}').warnings.join('\n')).toContain('ファイル名が重複');
  });
});

test('degree selection produces biblatex thesis type and can be changed again', () => {
  const changed = changeEntryType('@misc{x,title={T}}', 'x', 'phdthesis');
  expect(changed.entries[0]?.type).toBe('thesis');
  expect(changed.entries[0]?.fields.type).toBe('phdthesis');
  expect(changeEntryType(changed.bib, 'x', 'article').entries[0]?.fields.type).toBeUndefined();
});

test('does not add duplicate fields or add fields to multiple entries', () => {
  expect(() => addCommonField('@misc{x,doi={10.1234/example}}', 'doi')).toThrow('追加済み');
  expect(() => addCommonField('@misc{x,title={X}} @misc{y,title={Y}}', 'doi')).toThrow('1件');
});

test('fills an empty citation key from the first author surname and date year', () => {
  const converted = convertBib('@inproceedings{,author={山田, 太郎 and 鈴木, 花子},title={架空の研究},date={2026-03}}');
  expect(converted.entries[0]?.key).toBe('山田2026');
  expect(converted.bib).toStartWith('@inproceedings{山田2026,');
});
test('normalizes existing English citation keys to surname and year without article pages', () => {
  expect(first('@article{LINELL2019101230,author={Linell, Per},year=2019,pages={101230}}').key).toBe('Linell2019');
  expect(first('@misc{keep-this-key,title={No author or year}}').key).toBe('keep-this-key');
});
test('incollection keys append only the starting page when it is available', () => {
  expect(makeCitationKey({ author: 'Smith, Jane', year: '2024', pages: 'S12--S20' }, 'incollection')).toBe('Smith2024pS12');
  expect(makeCitationKey({ author: 'Smith, Jane', year: '2024', pages: 'xii--xvi' }, 'incollection')).toBe('Smith2024pxii');
  expect(first('@incollection{old,author={Smith, Jane},year=2024,pages={unknown},pagetotal={123}}').key).toBe('Smith2024');
});
test('conversion removes cross-entry reference fields while preserving custom fields', () => {
  const converted = first('@inproceedings{child,title={Paper},author={Smith, Jane},crossref={parent},xdata={shared},related={other},_notes={Keep}} @proceedings{parent,title={Conference},year=2025}');
  expect(converted.fields).toEqual({ author: 'Smith, Jane', title: 'Paper', _notes: 'Keep' });
});
test('type changes add and remove an incollection key page suffix', () => {
  const input = '@article{Smith2024,author={Smith, Jane},date={2024},pages={123--145}}';
  const chapter = changeEntryType(input, 'Smith2024', 'incollection');
  expect(chapter.entries[0]?.key).toBe('Smith2024p123');
  const article = changeEntryType(chapter.bib, 'Smith2024p123', 'article');
  expect(article.entries[0]?.key).toBe('Smith2024');
});
test('leaves keys empty when author or publication year is unavailable', () => {
  const converted = convertBib('@misc{,author={山田, 太郎},title={No year}} @misc{,year=2024,title={No author}} @book{,editor={Smith, Jane},year=2024,title={Editor only}}');
  expect(converted.entries.map(entry => entry.key)).toEqual(['', '', '']);
  expect(converted.bib).toContain('@misc{,');
  expect(converted.entries[0]?.filename).toBe('nd_山田_No-year');
});
test('does not generate duplicate keys for the same author and year', () => {
  const converted = convertBib('@misc{,author={Smith, Jane},year=2024,title={A}} @misc{,author={Smith, Jane},year=2024,title={B}}');
  expect(converted.entries.map(entry => entry.key)).toEqual(['', '']);
  expect(converted.warnings.join('\n')).toContain('Smith2024 が重複');
});
test('a generated key does not collide with an explicit key', () => {
  const converted = convertBib('@misc{Smith2024,title={Existing}} @misc{,author={Smith, Jane},year=2024}');
  expect(converted.entries.map(entry => entry.key)).toEqual(['Smith2024', '']);
});
test('type controls can target the second of multiple entries with empty keys', () => {
  const converted = changeEntryType('@misc{,title={First}} @misc{,title={Second},special={Keep}}', '', 'book', 1);
  expect(converted.entries.map(entry => entry.type)).toEqual(['misc', 'book']);
  expect(converted.bib).toContain('special = {Keep}');
});
test('other languages can be named explicitly or left unspecified', () => {
  expect(convertBib('@misc{x,title={Test}}', { language: 'french' }).entries[0]?.fields.language).toBe('french');
  expect(convertBib('@misc{x,title={Test},language={english}}', { language: '' }).entries[0]?.fields.language).toBe('');
  expect(() => convertBib('@misc{x,title={Test}}', { language: '{invalid}' })).toThrow('言語名');
});

test('article fields distinguish required journal title from optional DOI and incompatible book title', () => {
  const actions = getFieldActions('article', { title: 'Title', author: 'Smith, Jane', date: '2024', booktitle: 'Wrong', publisher: 'Wrong publisher', _tags: 'keep' });
  expect(actions.required).toEqual([['journaltitle']]);
  expect(actions.optional).toContain('doi');
  expect(actions.optional).toContain('_notes');
  expect(actions.optional).not.toContain('_tags');
  expect(actions.optional).not.toContain('title');
  expect(actions.remove).toContain('booktitle');
});
test('alternative required fields are satisfied by editor, year or DOI', () => {
  const actions = getFieldActions('online', { editor: 'Editor', title: 'Page', year: '2024', doi: '10.1234/x' });
  expect(actions.required).toEqual([]);
  expect(actions.optional).toContain('author');
  expect(actions.optional).toContain('url');
  expect(actions.optional).not.toContain('date');
  expect(getFieldActions('online', { title: 'Page' }).required).toContainEqual(['doi', 'eprint', 'url']);
});
test('valid optional fields survive conversion and can be added for their type', () => {
  const added = addCommonField('@article{x,title={T},author={A},date={2024},addendum={Keep existing}}', 'doi');
  expect(added.entries[0]?.fields.doi).toBe('');
  expect(added.entries[0]?.fields.addendum).toBe('Keep existing');
  expect(() => addCommonField(added.bib, 'booktitle')).toThrow('種別');
});
test('removes only the selected incompatible field and keeps custom data and preambles', () => {
  const input = '@preamble{"test"} @article{x,title={T},booktitle={Wrong},institution={Also wrong},_tags={keep},_notes={private}}';
  const removed = removeEntryField(input, 'booktitle');
  expect(removed.bib).not.toContain('booktitle');
  expect(removed.bib).toContain('institution = {Also wrong}');
  expect(removed.entries[0]?.fields._tags).toBe('keep');
  expect(parseVerbatim(removed.bib).preambles).toEqual(['"test"']);
  expect(() => removeEntryField(removed.bib, 'title')).toThrow('対応');
  expect(() => removeEntryField(removed.bib, '_notes')).toThrow('対応');
});
test('custom types do not suggest destructive type-specific removals', () => {
  expect(getFieldActions('customa', { institution: 'Keep', special: 'Keep' }).remove).toEqual([]);
});

test('changing type preserves incompatible and unknown fields for explicit removal', () => {
  const changed = changeEntryType('@book{x,title={T},publisher={Keep},special={Also keep}}', 'x', 'article');
  expect(changed.bib).toContain('publisher = {Keep}');
  expect(changed.bib).toContain('special = {Also keep}');
  expect(removeEntryField(changed.bib, 'special').bib).toContain('publisher = {Keep}');
});
