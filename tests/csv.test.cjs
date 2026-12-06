const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

// Load the same classic script used by index.html, without a DOM dependency.
const source = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const CSVInspector = vm.runInNewContext(source + '\nCSVInspector;', {
    document: { getElementById: () => ({ addEventListener() {} }) }
});

function parse(text) {
    const inspector = Object.create(CSVInspector.prototype);
    inspector.renderTable = inspector.populateFilterColumn = inspector.showControls = () => {};
    inspector.parseCSV(text);
    return inspector;
}

function records(inspector) {
    // Normalize cross-context objects for Node's strict equality.
    return JSON.parse(JSON.stringify(inspector.data));
}

test('multilingual fixture retains all six logical records and the exact multiline cell', () => {
    const text = fs.readFileSync(path.join(__dirname, 'fixtures', 'localization.csv'), 'utf8');
    const inspector = parse(text);
    const expected = [
        {resource_id:'0007',locale:'fr-FR',status:'READY',translation:'Café',context:'Menu label'},
        {resource_id:'7',locale:'fr-CA',status:'READY',translation:'Cafe\u0301',context:'Menu label'},
        {resource_id:'0102',locale:'ja-JP',status:'READY',translation:'保存しました, 次へ\n続行',context:'Dialog: "saved"'},
        {resource_id:'0103',locale:'ar',status:'READY',translation:'تم الحفظ',context:'RTL text'},
        {resource_id:'0104',locale:'de-DE',status:'BLOCKED',translation:'Speichern',context:'Needs context'},
        {resource_id:'0105',locale:'zh-CN',status:'READY',translation:'已保存',context:'Button: ✅'}
    ];
    assert.deepEqual(records(inspector), expected);
    assert.deepEqual(records(parse(inspector.toCSV(inspector.data))), expected);
});

test('CRLF record endings and quoted CRLF content are distinguished', () => {
    assert.deepEqual(records(parse('id,text\r\n0007,"first\r\nsecond, line"\r\n7,"say ""hi"""\r\n')),
        [{id:'0007',text:'first\r\nsecond, line'}, {id:'7',text:'say "hi"'}]);
});

test('quoted bare carriage return is retained by export and re-import', () => {
    const inspector = parse('id,text\r0007,"first\rsecond"\r7,plain\r');
    assert.equal(inspector.toCSV(inspector.data), 'id,text\n0007,"first\rsecond"\n7,plain');
    assert.deepEqual(records(parse(inspector.toCSV(inspector.data))), records(inspector));
});

test('unquoted blank lines and ordinary single-line records behave as before', () => {
    const inspector = parse('id,text\n\n1,alpha\n\n2,"comma, and ""quote"""\n');
    assert.deepEqual(records(inspector), [{id:'1',text:'alpha'}, {id:'2',text:'comma, and "quote"'}]);
});
