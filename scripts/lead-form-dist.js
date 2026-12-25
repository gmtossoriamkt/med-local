// Accessibility and mobile keyboard improvements applied only to the existing
// lead forms, in the published dist. No fields, validation or payload are added.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

module.exports = function enhanceLeadForms(root) {
  let forms = 0, phones = 0, labels = 0;
  function walk(dir) {
    for (const ent of fs.readdirSync(dir, {withFileTypes:true})) {
      const file = path.join(dir, ent.name);
      if (ent.isDirectory()) { walk(file); continue; }
      if (!ent.name.endsWith('.html')) continue;
      const original = fs.readFileSync(file, 'utf8');
      let fIndex = 0;
      const out = original.replace(/<form\b[^>]*\bonsubmit="return (?:submitLead|sendLead)\(this\)"[^>]*>[^]*?<\/form>/g, form => {
        forms++;
        const prefix = 'ml-lead-' + (++fIndex) + '-';
        const seen = new Set();
        const next = form.replace(/(<label(?:\s[^>]*)?>[^<]*<\/label>\s*)(<(?:input|textarea)\b[^>]*\bname="(name|phone|device)"[^>]*>)/g,
          (_, rawLabel, rawControl, name) => {
            assert(!seen.has(name), 'Repeated lead field in ' + file);
            seen.add(name);
            let control = rawControl;
            let label = rawLabel;
            const id = (control.match(/\bid="([^"]+)"/) || [])[1] || prefix + name;
            if (!/\bid="/.test(control)) control = control.replace(/^<(input|textarea)\b/, '$& id="' + id + '"');
            const existingFor = (label.match(/\bfor="([^"]+)"/) || [])[1];
            if (existingFor) assert.equal(existingFor, id, 'Mismatched lead label: ' + file);
            else { label = label.replace('<label', '<label for="' + id + '"'); labels++; }
            if (name === 'phone') {
              if (/\btype="[^"]*"/.test(control)) control = control.replace(/\btype="[^"]*"/, 'type="tel"');
              else control = control.replace('<input', '<input type="tel"');
              if (!/\bautocomplete="/.test(control)) control = control.replace('<input', '<input autocomplete="tel"');
              phones++;
            } else if (name === 'name' && !/\bautocomplete="/.test(control)) {
              control = control.replace('<input', '<input autocomplete="name"');
            }
            return label + control;
          });
        assert(seen.has('name') && seen.has('phone'), 'Lead form name and phone labels not recognized: ' + file);
        return next;
      });
      if (out !== original) fs.writeFileSync(file, out);
    }
  }
  walk(root);
  assert(forms > 0 && forms === phones, 'Every lead form must have a telephone field');
  console.log('lead-form-dist: ' + forms + ' forms, ' + phones + ' phone keyboards, ' + labels + ' newly associated labels');
};
