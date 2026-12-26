// Offline. Use the repository's reference function and published fictional preview.
import { consentDigest } from '../protocol/reference/lib/olip-core.mjs';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const file = new URL('../protocol/examples/08-handoff-preview.json', import.meta.url);
const {example, fictional} = JSON.parse(readFileSync(file, 'utf8'));
assert.equal(fictional, true);
const fields = {...example, recipient_id: example.recipient.professional_id};
const matches = values => consentDigest(values) === example.consent_digest;
assert.equal(matches(fields), true);
console.log('Original recipient and values match the stored preview.');
assert.equal(matches({...fields, recipient_id:'prf_test_chen'}), false);
console.log('Changing the recipient requires a new review.');
const changed = structuredClone(fields);
changed.shared_fields[0].value = 'A different fictional question';
assert.equal(matches(changed), false);
assert.equal(matches({...fields, casebrief_revision:fields.casebrief_revision+1}), false);
assert.equal(matches(fields), true);
console.log('Changed text and revision fail. The original matches again.');
