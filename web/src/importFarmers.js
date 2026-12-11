// Turns text pasted from Excel / an old dairy program into farmer records.
// Supports:
//  1. A table with a header row naming the columns (Code, Name, Village, Phone, Bank account, IFSC, ...).
//  2. The farmer master export of the old collection software (no header; column 4 is "Farmer"/"Employee"/"Center").

const clean = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const blankDate = (v) => (/^1900-01-01/.test(v) ? '' : v);

export function cleanPhone(...vals) {
  for (const v of vals) {
    let d = String(v ?? '').replace(/\D/g, '');
    if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
    if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
    if (/^[6-9]\d{9}$/.test(d)) return d;
  }
  return '';
}

// IFSC is 4 letters + "0" + 6 letters/digits. The 5th character is always zero; fix the common O/0 mix-up there.
export function cleanIfsc(v) {
  let s = clean(v).toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (s.length >= 5 && s[4] === 'O') s = s.slice(0, 4) + '0' + s.slice(5);
  return s;
}
export const ifscLooksValid = (s) => !s || /^[A-Z]{4}0[A-Z0-9]{6}$/.test(s);

export const CATEGORIES = ['Gen', 'OBC', 'SEBC', 'SC', 'ST'];
export const category = (v) => {
  const c = clean(v).toUpperCase().replace(/[^A-Z]/g, '');
  if (c === 'GEN' || c === 'GENERAL' || c === 'UR') return 'Gen';
  return CATEGORIES.includes(c) ? c : '';
};

const milkType = (v) => {
  const s = clean(v).toLowerCase();
  if (s.startsWith('buf')) return 'buffalo';
  if (s.includes('both') || (s.includes('cow') && s.includes('buf'))) return 'both';
  return 'cow';
};

const HEADERS = {
  code: /^(code|farmer ?code|member ?code|no\.?|sl ?no)$/,
  name: /^(name|farmer ?name|member ?name)$/,
  father_name: /^(father|father'?s? ?name|husband|guardian)$/,
  village: /^(village|gram|gaon)$/,
  address: /^(address)$/,
  phone: /^(phone|mobile|mobile ?no|phone ?no|contact)$/,
  milk_type: /^(milk ?type|cattle|animal|type)$/,
  bank_account: /^(account|bank ?account|a\/?c ?no|account ?no)$/,
  bank_name: /^(bank|bank ?name)$/,
  ifsc: /^(ifsc|ifsc ?code)$/,
  upi: /^(upi|upi ?id)$/,
  aadhaar: /^(aadhaar|aadhar|uid|aadhaar ?no|aadhar ?no)$/,
  category: /^(category|caste|caste ?category|social ?category)$/,
  account_holder: /^(account ?holder|a\/?c ?holder|holder ?name|account ?name)$/,
  bank_branch: /^(branch|bank ?branch|branch ?name)$/,
};

function fromHeader(rows) {
  const head = rows[0].map((h) => clean(h).toLowerCase());
  const idx = {};
  for (const [field, re] of Object.entries(HEADERS)) {
    const i = head.findIndex((h) => re.test(h));
    if (i >= 0) idx[field] = i;
  }
  if (idx.code == null || idx.name == null) return null;
  return rows.slice(1).map((r) => {
    const get = (f) => (idx[f] == null ? '' : clean(r[idx[f]]));
    return {
      code: parseInt(get('code'), 10) || null,
      name: get('name'),
      father_name: get('father_name'),
      village: get('village'),
      address: get('address'),
      phone: cleanPhone(get('phone')),
      milk_type: idx.milk_type == null ? 'cow' : milkType(get('milk_type')),
      bank_account: get('bank_account').replace(/\s/g, ''),
      bank_name: get('bank_name'),
      ifsc: cleanIfsc(get('ifsc')),
      upi: get('upi'),
      aadhaar: get('aadhaar').replace(/\D/g, ''),
      category: category(get('category')),
      account_holder: get('account_holder'),
      bank_branch: get('bank_branch'),
    };
  });
}

function fromOldSoftware(rows) {
  const out = [];
  let skippedOther = 0;
  for (const r of rows) {
    const kind = clean(r[3]).toLowerCase();
    if (kind !== 'farmer') { skippedOther++; continue; }
    const village = clean(r[9]) || clean(r[10]);
    out.push({
      code: parseInt(clean(r[1]), 10) || null,
      name: clean(r[2]),
      village,
      address: [clean(r[10]), clean(r[11])].filter(Boolean).join(', '),
      phone: cleanPhone(r[5], r[6], r[7]),
      aadhaar: clean(r[14]).replace(/\D/g, ''),
      bank_account: clean(r[15]).replace(/\s/g, ''),
      bank_name: clean(r[16]),
      ifsc: cleanIfsc(r[17]),
      milk_type: milkType(r[25] || 'cow'),
      category: category(r[34]),
      _dob: blankDate(clean(r[18])),
    });
  }
  return { farmers: out, skippedOther };
}

export function parseFarmers(text) {
  const rows = String(text || '')
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .map((l) => (l.includes('\t') ? l.split('\t') : l.split(',')));
  if (!rows.length) return { farmers: [], skippedOther: 0, warnings: [] };

  let result;
  const looksOld = rows.some((r) => /^(farmer|employee|center|centre)$/i.test(clean(r[3])));
  if (looksOld) result = fromOldSoftware(rows);
  else {
    const f = fromHeader(rows);
    result = f ? { farmers: f, skippedOther: 0 } : { farmers: [], skippedOther: 0, error: 'Could not find "Code" and "Name" columns in the first row.' };
  }

  const warnings = [];
  // Typo fix: if an IFSC matches a more common IFSC in this list once O/0 and I/1 are treated alike, use the common one.
  const norm = (x) => x.slice(0, 5) + x.slice(5).replace(/O/g, '0').replace(/I/g, '1');
  const counts = {};
  for (const f of result.farmers) if (f.ifsc) counts[f.ifsc] = (counts[f.ifsc] || 0) + 1;
  for (const f of result.farmers) {
    if (!f.ifsc) continue;
    const best = Object.keys(counts).filter((c) => c !== f.ifsc && norm(c) === norm(f.ifsc) && counts[c] > counts[f.ifsc] && ifscLooksValid(c))
      .sort((a, b) => counts[b] - counts[a])[0];
    if (best) { warnings.push(`${f.code} ${f.name}: IFSC "${f.ifsc}" corrected to "${best}"`); f.ifsc = best; }
  }
  const seen = new Set();
  for (const f of result.farmers) {
    for (const k of Object.keys(f)) if (k.startsWith('_') || f[k] === '') delete f[k];
    if (!f.code) warnings.push(`${f.name || '?'}: no farmer code, will be skipped`);
    else if (seen.has(f.code)) warnings.push(`Code ${f.code} appears twice; only the first is used`);
    seen.add(f.code);
    if (f.ifsc && !ifscLooksValid(f.ifsc)) warnings.push(`${f.code} ${f.name}: IFSC "${f.ifsc}" looks wrong, please check`);
    if (f.aadhaar && f.aadhaar.length !== 12) warnings.push(`${f.code} ${f.name}: Aadhaar should be 12 digits`);
  }
  return { ...result, warnings };
}
